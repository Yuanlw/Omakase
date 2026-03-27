// pages/multi-room/multi-room.js
const storage = require('../../utils/storage');

Page({
    data: {
        roomId: '',
        roomCode: '',
        isHost: false,
        status: 'WAITING',
        statusText: '等待中',
        members: [],
        menu: null,
        currentResult: null,
        rollingText: '🍔',
        excludedIds: [], // 已排除的选项
        // 投票相关
        menuExpanded: false,
        myVotes: [],        // 当前用户已投的项目 ID
        voteConfig: { maxVotes: 3, timeLimit: 60 },
        voteResult: [],     // 投票结果
        hasTie: false,      // 是否有平局（第一名与第二名票数相同）
        hasVoted: {},       // 成员投票状态 { openid: true/false }
        currentOpenId: '',  // 当前用户的 openId
        isCurrentRound: false,  // 是否是当前轮（用于区分刚出结果 vs 重新进入）
        voteRemainingSeconds: 0,  // 投票剩余秒数
        isVoteResult: false,  // 当前结果是否来自投票模式
        // 准备摇奖相关
        rollReady: {},      // 成员准备状态 { openid: true/false }
        rollConfig: { timeLimit: 10 },
        rollRemainingSeconds: 0,  // 准备剩余秒数
        isReady: false,      // 当前用户是否已准备
        // 红包相关
        showSendRedPacket: false,    // 发红包弹窗
        showGrabRedPacket: false,    // 抢红包弹窗
        showRedPacketDetail: false,  // 红包详情弹窗
        redPacketForm: {             // 发红包表单
            totalAmount: 10,
            count: 0,
            type: 'lucky',
            message: '今天吃好的！'
        },
        redPacketMessages: [         // 内置祝福语模版
            '今天吃好的！',
            '请你吃大餐 🍽️',
            '恭喜发财，吃啥都行！',
            '干饭人干饭魂 🍚',
            '一起吃个开心的！',
            '美味不可辜负 🧧'
        ],
        activeRedPacket: null,       // 当前活跃红包
        redPacketGrabResult: null,   // 抢红包结果
        currentRedPacketDetail: null,// 红包详情
        isCountdownPaused: false,    // 倒计时是否暂停
        userBalance: 0               // 当前用户 O 币余额
    },

    watcher: null,          // 数据库监听器
    rollingTimer: null,     // 滚动动画定时器
    voteCountdownTimer: null, // 投票倒计时定时器
    rollCountdownTimer: null, // 准备摇奖倒计时定时器
    redPacketExpireTimer: null, // 红包过期检测定时器
    rollingEmojis: ['🍔', '🍜', '🍕', '🍣', '🌮', '🍱', '🥗', '🍝', '🍛', '🍲'],

    async onLoad(options) {
        const { roomId, code, isHost } = options;

        // 获取当前用户的 openId（必须从云函数获取真实的 openId）
        let userInfo = storage.getUserInfo();
        let currentOpenId = userInfo.openId || '';

        // 如果本地没有 openId，调用云函数获取真实的 openId
        if (!currentOpenId) {
            try {
                const res = await wx.cloud.callFunction({ name: 'getOpenId' });
                if (res.result?.openid) {
                    currentOpenId = res.result.openid;
                    // 保存到本地存储，避免每次都调用云函数
                    userInfo = { ...userInfo, openId: currentOpenId };
                    storage.saveUserInfo(userInfo);
                    console.log('[Room] Got openId from cloud:', currentOpenId);
                }
            } catch (err) {
                console.error('[Room] Failed to get openId:', err);
            }
        }

        this.setData({
            roomId: roomId,
            roomCode: code,
            isHost: isHost === '1',
            currentOpenId: currentOpenId
        });

        // 先调用 rejoin 确保用户在成员列表中（尤其是房主重新进入时）
        try {
            const rejoinRes = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'rejoin',
                    data: {
                        roomId: roomId,
                        userInfo: userInfo
                    }
                }
            });
            console.log('[Room] Rejoin result:', rejoinRes.result);
        } catch (err) {
            console.error('[Room] Rejoin error:', err);
        }

        // 加载房间数据
        await this.loadRoomData();

        // 启动实时监听
        this.startWatching();
    },

    onUnload() {
        // 清理监听器
        if (this.watcher) {
            this.watcher.close();
        }
        if (this.rollingTimer) {
            clearInterval(this.rollingTimer);
        }
        if (this.voteCountdownTimer) {
            clearInterval(this.voteCountdownTimer);
        }
        if (this.rollCountdownTimer) {
            clearInterval(this.rollCountdownTimer);
        }
        if (this.redPacketExpireTimer) {
            clearTimeout(this.redPacketExpireTimer);
        }

        // 自动离开房间（确保状态同步给其他成员）
        // 注意：这里不等待结果，因为 onUnload 需要快速返回
        if (this.data.roomId) {
            console.log('[Room] Auto-leaving room on unload');
            wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'leave',
                    data: { roomId: this.data.roomId }
                }
            }).then(res => {
                console.log('[Room] Auto-leave result:', res.result);
            }).catch(err => {
                console.error('[Room] Auto-leave error:', err);
            });
        }
    },

    /**
     * 主动加载房间数据（重新进入房间时必需）
     */
    async loadRoomData() {
        try {
            const db = wx.cloud.database();
            const { data } = await db.collection('rooms')
                .doc(this.data.roomId)
                .get();

            if (data) {
                console.log('[Room] Initial room data loaded:', data);
                this.handleRoomUpdate(data);
            } else {
                wx.showToast({
                    title: '房间不存在',
                    icon: 'none'
                });
                setTimeout(() => wx.navigateBack(), 1500);
            }
        } catch (err) {
            console.error('[Room] Load room data error:', err);
            wx.showToast({
                title: '加载失败',
                icon: 'none'
            });
        }
    },

    /**
     * 启动数据库实时监听
     */
    startWatching() {
        const db = wx.cloud.database();

        this.watcher = db.collection('rooms')
            .doc(this.data.roomId)
            .watch({
                onChange: (snapshot) => {
                    console.log('[Room] Watch onChange:', snapshot);
                    if (snapshot.docs && snapshot.docs.length > 0) {
                        this.handleRoomUpdate(snapshot.docs[0]);
                    } else if (snapshot.type === 'close') {
                        // 房间被关闭
                        this.handleRoomClosed();
                    }
                },
                onError: (err) => {
                    console.error('[Room] Watch error:', err);
                    wx.showToast({
                        title: '连接断开',
                        icon: 'none'
                    });
                }
            });
    },

    /**
 * 处理房间数据更新
 */
    handleRoomUpdate(room) {
        const prevStatus = this.data.status;
        const newStatus = room.status;

        // 根据服务端数据动态判断是否是房主
        const currentOpenId = this.data.currentOpenId;
        const isHost = room.host_openid === currentOpenId;

        // 计算成员投票状态
        const hasVoted = {};
        if (room.votes) {
            Object.keys(room.votes).forEach(openid => {
                hasVoted[openid] = room.votes[openid] && room.votes[openid].length > 0;
            });
        }

        // 计算准备摇奖状态（确保每次都同步最新数据，修复房主看不到其他成员准备状态的问题）
        const rollReady = room.rollReady || {};
        const isReady = rollReady[currentOpenId] === true;

        // 更新基础数据（包括 isHost 的动态更新）
        const baseData = {
            isHost: isHost,  // 动态更新房主状态
            status: newStatus,
            statusText: this.getStatusText(newStatus),
            members: room.members || [],
            menu: room.menu,
            voteConfig: room.voteConfig || { maxVotes: 3, timeLimit: 60 },
            voteResult: room.voteResult || [],
            hasTie: this.checkHasTie(room.voteResult || []),
            hasVoted: hasVoted,
            rollReady: rollReady,  // 始终同步准备状态
            isReady: isReady       // 始终同步当前用户的准备状态
        };

        // 同步红包数据
        const redPackets = room.redPackets || [];
        const now = Date.now();
        const activeRp = redPackets.find(rp => rp.status === 'active' && now < rp.expiresAt);
        baseData.activeRedPacket = activeRp || null;

        // 检测倒计时暂停状态
        const isPaused = !!(room.voteConfig?.pausedAt || room.rollConfig?.pausedAt);
        baseData.isCountdownPaused = isPaused;

        this.setData(baseData);

        // 红包过期自动检测
        this.syncRedPacketExpireTimer(activeRp);

        // 状态变化处理
        if (newStatus === 'VOTING') {
            // 仅在首次进入投票阶段时同步/初始化投票数据
            // 关键修复：如果已经在 VOTING 状态，不要覆盖用户正在选择的 myVotes
            // 这样可以避免其他用户提交投票时，当前用户已选的菜品被清空
            if (prevStatus !== 'VOTING') {
                // 首次进入投票状态，启动倒计时
                this.startVoteCountdown(room.voteConfig);

                // 检查服务端是否有之前的投票数据（比如重新进入房间）
                const serverVotes = room.votes && room.votes[currentOpenId];
                if (serverVotes && Array.isArray(serverVotes) && serverVotes.length > 0) {
                    // 恢复之前的投票选择
                    this.setData({
                        myVotes: serverVotes,
                        voteResult: []
                    });
                } else {
                    // 新一轮投票，初始化为空
                    this.setData({
                        myVotes: [],
                        voteResult: []
                    });
                }
            }
            // 如果已经在 VOTING 状态，不做任何 myVotes 的修改，保留用户当前的选择
        }

        // 如果当前是投票状态，检查是否全员已投
        if (newStatus === 'VOTING') {
            // 检查全员已投（不再重复同步投票数据，避免新一轮覆盖问题）
            this.checkAllVotedAndAutoEnd(room);
        }

        // 离开投票状态时清除倒计时
        if (prevStatus === 'VOTING' && newStatus !== 'VOTING') {
            this.stopVoteCountdown();
            // 仅在进入非投票结果状态时清空投票数据
            // 如果进入 VOTE_RESULT，需要保留 voteResult 用于展示
            if (newStatus !== 'VOTE_RESULT') {
                this.setData({
                    myVotes: [],
                    voteResult: [],
                    hasVoted: {}
                });
            } else {
                // 进入投票结果状态时，只清空个人投票选择，保留投票结果
                this.setData({
                    myVotes: []
                });
            }
        }

        // 房间重置时（从 RESULT/CONFIRMED/VOTE_RESULT 变为 WAITING/MENU_SYNCED）
        // 所有用户（包括非房主）都需要清空本地投票状态
        // 这确保了房主和非房主看到的数据是同步的
        const wasInResultPhase = ['RESULT', 'CONFIRMED', 'VOTE_RESULT'].includes(prevStatus);
        const isNowInWaitingPhase = ['WAITING', 'MENU_SYNCED'].includes(newStatus);
        if (wasInResultPhase && isNowInWaitingPhase) {
            console.log('[Room] Room reset detected, clearing all vote state');
            this.setData({
                myVotes: [],
                voteResult: [],
                hasVoted: {},
                isCurrentRound: false,
                currentResult: null,
                excludedIds: [],
                isVoteResult: false
            });
        }

        // 进入准备摇奖状态（首次进入时同步 rollConfig 并启动倒计时）
        if (prevStatus !== 'READY_TO_ROLL' && newStatus === 'READY_TO_ROLL') {
            // rollReady 和 isReady 已在基础数据更新中同步
            // 这里只需要同步 rollConfig 并启动倒计时
            this.setData({
                rollConfig: room.rollConfig || { timeLimit: 10 }
            });
            this.startRollCountdown(room.rollConfig);
        }


        // [已移除] rollReady 和 isReady 已在基础数据更新中同步

        // 离开准备状态时清除倒计时
        if (prevStatus === 'READY_TO_ROLL' && newStatus !== 'READY_TO_ROLL') {
            this.stopRollCountdown();
        }

        if (prevStatus !== 'ROLLING' && newStatus === 'ROLLING') {
            // 开始转动动画
            this.startRollingAnimation(room.round);
        }

        if (prevStatus === 'ROLLING' && newStatus === 'RESULT') {
            // 从摇奖动画结束进入结果状态
            this.stopRollingAnimation(room.round);
            // 标记为当前轮（刚出结果）,并且不是投票结果
            this.setData({
                isCurrentRound: true,
                isVoteResult: false
            });
        } else if (prevStatus === 'VOTE_RESULT' && newStatus === 'RESULT') {
            // 从投票结果直接确认第一名进入结果状态（跳过动画）
            const items = room.menu?.items || [];
            const resultItem = items.find(i => i.id === room.round?.target_id);
            this.setData({
                currentResult: resultItem || { name: room.round?.target_name || '???' },
                rollingText: resultItem?.name || room.round?.target_name || '???',
                isCurrentRound: true,  // 标记为当前轮（刚确认的结果）
                isVoteResult: true  // 标记为投票结果
            });
        } else if ((newStatus === 'RESULT' || newStatus === 'CONFIRMED') && !this.data.currentResult && room.round) {
            // 直接进入 RESULT 或 CONFIRMED 状态（比如重新进入房间），恢复 currentResult
            const items = room.menu?.items || [];
            const resultItem = items.find(i => i.id === room.round.target_id);
            this.setData({
                currentResult: resultItem || { name: room.round.target_name || '???' },
                rollingText: resultItem?.name || room.round.target_name || '???',
                isCurrentRound: false  // 重新进入时标记为非当前轮
            });
        }

        // 只有 CLOSED 状态才是真正的房间结束
        // IDLE 状态表示房主暂时离开，房间还在
    },

    /**
     * 获取状态文本
     */
    getStatusText(status) {
        const map = {
            'WAITING': '等待中',
            'IDLE': '房间空闲',
            'MENU_SYNCED': '准备就绪',
            'VOTING': '投票中',
            'VOTE_RESULT': '投票结果',
            'READY_TO_ROLL': '准备中',
            'ROLLING': '摇奖中...',
            'RESULT': '已出结果',
            'CONFIRMED': '已确认',
            'CLOSED': '已结束'
        };
        return map[status] || status;
    },

    /**
     * 展开/收起菜单
     */
    toggleMenuExpand() {
        this.setData({
            menuExpanded: !this.data.menuExpanded
        });
    },

    // ==========================================
    // 投票倒计时相关方法
    // ==========================================

    /**
     * 启动投票倒计时
     */
    startVoteCountdown(voteConfig) {
        // 清除可能存在的旧定时器
        this.stopVoteCountdown();

        // 如果倒计时已暂停（红包进行中），不启动定时器
        if (voteConfig?.pausedAt) {
            const elapsed = Math.floor((voteConfig.pausedAt - (voteConfig.startTime || voteConfig.pausedAt)) / 1000);
            const timeLimit = voteConfig?.timeLimit || 60;
            const remaining = Math.max(0, timeLimit - elapsed);
            this.setData({ voteRemainingSeconds: remaining, isCountdownPaused: true });
            return;
        }

        const startTime = voteConfig?.startTime || Date.now();
        const timeLimit = voteConfig?.timeLimit || 60;

        // 计算剩余时间
        const updateRemaining = () => {
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const remaining = Math.max(0, timeLimit - elapsed);
            this.setData({ voteRemainingSeconds: remaining });

            if (remaining <= 0) {
                this.stopVoteCountdown();
                // 倒计时结束，触发自动结束投票（只有房主触发，避免重复调用）
                if (this.data.isHost && this.data.status === 'VOTING') {
                    this.triggerAutoEndVote();
                }
            }
        };

        // 立即更新一次
        updateRemaining();

        // 每秒更新
        this.voteCountdownTimer = setInterval(updateRemaining, 1000);
    },

    /**
     * 停止投票倒计时
     */
    stopVoteCountdown() {
        if (this.voteCountdownTimer) {
            clearInterval(this.voteCountdownTimer);
            this.voteCountdownTimer = null;
        }
        this.setData({ voteRemainingSeconds: 0 });
    },

    /**
     * 检查是否全员已投票，自动结束
     */
    checkAllVotedAndAutoEnd(room) {
        const members = room.members || [];
        const votes = room.votes || {};
        const voteConfig = room.voteConfig || {};

        // 安全检查：如果投票刚开始（3秒内），不触发自动结束
        // 这可以防止在"再投一轮"后，由于旧投票数据未清空而误判
        const startTime = voteConfig.startTime || 0;
        const elapsed = Date.now() - startTime;
        if (elapsed < 3000) {
            console.log('[Room] Vote just started, skip auto end check');
            return;
        }

        // 统计已投票人数
        const votedCount = members.filter(m => {
            const userVotes = votes[m.openid];
            return userVotes && userVotes.length > 0;
        }).length;

        console.log('[Room] Vote progress:', votedCount, '/', members.length);

        // 全员已投（且至少有 1 人）
        if (members.length > 0 && votedCount === members.length) {
            console.log('[Room] All members voted, auto ending...');
            // 只有房主触发自动结束，避免重复调用
            if (this.data.isHost) {
                this.triggerAutoEndVote();
            }
        }
    },

    /**
     * 自动结束投票（房主调用）
     */
    async triggerAutoEndVote() {
        try {
            console.log('[Room] Triggering auto end vote');
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'endVote',
                    data: { roomId: this.data.roomId }
                }
            });
            console.log('[Room] Auto end vote result:', res.result);
        } catch (err) {
            console.error('[Room] Auto end vote error:', err);
        }
    },

    // ==========================================
    // 准备摇奖相关方法
    // ==========================================

    /**
     * 启动准备摇奖倒计时
     */
    startRollCountdown(rollConfig) {
        // 清除可能存在的旧定时器
        this.stopRollCountdown();

        // 如果倒计时已暂停（红包进行中），不启动定时器
        if (rollConfig?.pausedAt) {
            const elapsed = Math.floor((rollConfig.pausedAt - (rollConfig.startTime || rollConfig.pausedAt)) / 1000);
            const timeLimit = rollConfig?.timeLimit || 10;
            const remaining = Math.max(0, timeLimit - elapsed);
            this.setData({ rollRemainingSeconds: remaining, isCountdownPaused: true });
            return;
        }

        const startTime = rollConfig?.startTime || Date.now();
        const timeLimit = rollConfig?.timeLimit || 10;

        // 计算剩余时间
        const updateRemaining = () => {
            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const remaining = Math.max(0, timeLimit - elapsed);
            this.setData({ rollRemainingSeconds: remaining });

            if (remaining <= 0) {
                this.stopRollCountdown();
                // 倒计时结束，触发自动摇奖
                // 注意：移除了 isHost 限制，让任何在线成员都能触发超时检查
                // 这样即使房主离线，其他成员也能触发自动摇奖
                // 云函数会处理状态检查，不会重复触发
                if (this.data.status === 'READY_TO_ROLL') {
                    this.triggerAutoRoll();
                }
            }
        };

        // 立即更新一次
        updateRemaining();

        // 每秒更新
        this.rollCountdownTimer = setInterval(updateRemaining, 1000);
    },

    /**
     * 停止准备摇奖倒计时
     */
    stopRollCountdown() {
        if (this.rollCountdownTimer) {
            clearInterval(this.rollCountdownTimer);
            this.rollCountdownTimer = null;
        }
        this.setData({ rollRemainingSeconds: 0 });
    },

    /**
     * 确认准备（点击"准备摇奖"按钮）
     */
    async handleConfirmReady() {
        if (this.data.isReady) return; // 已准备，不重复操作

        try {
            wx.showLoading({ title: '准备中...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'confirmReady',
                    data: { roomId: this.data.roomId }
                }
            });

            wx.hideLoading();
            console.log('[Room] Confirm ready result:', res.result);

            if (res.result.success) {
                this.setData({ isReady: true });
                wx.vibrateShort({ type: 'light' });

                if (res.result.allReady) {
                    wx.showToast({
                        title: '开始摇奖！',
                        icon: 'success'
                    });
                }
            } else {
                wx.showToast({
                    title: res.result.message || '操作失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Confirm ready error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    /**
     * 自动触发摇奖（倒计时结束时房主调用）
     */
    async triggerAutoRoll() {
        try {
            console.log('[Room] Triggering auto roll due to timeout');
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'checkAndTriggerRoll',
                    data: { roomId: this.data.roomId }
                }
            });
            console.log('[Room] Auto roll result:', res.result);
        } catch (err) {
            console.error('[Room] Auto roll error:', err);
        }
    },

    /**
     * 发起一起摇奖（房主调用，替代原来的 handleStartRoll）
     */
    async handleInitiateRoll() {
        if (!this.data.isHost) return;

        try {
            wx.showLoading({ title: '发起摇奖...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'initiateRoll',
                    data: {
                        roomId: this.data.roomId,
                        excludeIds: this.data.excludedIds
                    }
                }
            });

            wx.hideLoading();
            console.log('[Room] Initiate roll result:', res.result);

            if (!res.result.success) {
                wx.showToast({
                    title: res.result.message || '发起失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Initiate roll error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    // ==========================================
    // 投票相关方法
    // ==========================================

    /**
     * 开始投票 (房主)
     */
    async handleStartVote() {
        if (!this.data.isHost) return;

        // 判断是否为春节特别版菜单（不限制投票数）
        const menu = this.data.menu;
        const isSpringFestival = menu?.subType === 'spring_festival' ||
            menu?.name?.includes('年味') ||
            menu?.name?.includes('年夜饭');
        // 春节版：不限制（设为菜单项总数），普通版：最多3项
        const maxVotes = isSpringFestival ? (menu?.items?.length || 99) : 3;

        try {
            wx.showLoading({ title: '开始投票...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'startVote',
                    data: {
                        roomId: this.data.roomId,
                        voteConfig: {
                            maxVotes: maxVotes,
                            timeLimit: 60
                        }
                    }
                }
            });

            wx.hideLoading();
            console.log('[Room] Start vote result:', res.result);

            if (!res.result.success) {
                wx.showToast({
                    title: res.result.message || '开始投票失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Start vote error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    /**
     * 点击投票项（切换选中状态）
     */
    handleVoteItem(e) {
        const itemId = e.currentTarget.dataset.id;
        const { myVotes, voteConfig } = this.data;
        const maxVotes = voteConfig.maxVotes || 3;

        let newVotes = [...myVotes];

        if (newVotes.includes(itemId)) {
            // 取消投票
            newVotes = newVotes.filter(id => id !== itemId);
        } else {
            // 添加投票
            if (newVotes.length >= maxVotes) {
                wx.showToast({
                    title: `最多选择${maxVotes}项`,
                    icon: 'none'
                });
                return;
            }
            newVotes.push(itemId);
        }

        this.setData({ myVotes: newVotes });
    },

    /**
     * 提交投票
     */
    async handleSubmitVote() {
        const { myVotes } = this.data;

        if (myVotes.length === 0) {
            wx.showToast({
                title: '请至少选择一项',
                icon: 'none'
            });
            return;
        }

        try {
            wx.showLoading({ title: '提交中...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'submitVote',
                    data: {
                        roomId: this.data.roomId,
                        itemIds: myVotes
                    }
                }
            });

            wx.hideLoading();
            console.log('[Room] Submit vote result:', res.result);

            if (res.result.success) {
                // 立即更新本地投票状态，避免按钮失效延迟
                const updatedHasVoted = { ...this.data.hasVoted };
                updatedHasVoted[this.data.currentOpenId] = true;
                this.setData({
                    hasVoted: updatedHasVoted
                });

                wx.showToast({
                    title: '投票成功',
                    icon: 'success'
                });
            } else {
                wx.showToast({
                    title: res.result.message || '投票失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Submit vote error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    /**
     * 结束投票 (房主)
     */
    async handleEndVote() {
        if (!this.data.isHost) return;

        try {
            wx.showLoading({ title: '统计中...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'endVote',
                    data: { roomId: this.data.roomId }
                }
            });

            wx.hideLoading();
            console.log('[Room] End vote result:', res.result);

            if (!res.result.success) {
                wx.showToast({
                    title: res.result.message || '操作失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] End vote error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    /**
     * 检查是否有平局（第一名与第二名票数相同）
     */
    checkHasTie(voteResult) {
        if (!voteResult || voteResult.length < 2) {
            return false;
        }
        // 第一名和第二名票数相同即为平局
        return voteResult[0].count === voteResult[1].count;
    },

    /**
     * 确认第一名（无平局时）
     */
    async handleConfirmTopOne() {
        if (!this.data.isHost) return;

        const voteResult = this.data.voteResult;
        if (!voteResult || voteResult.length === 0) {
            wx.showToast({ title: '没有投票结果', icon: 'none' });
            return;
        }

        try {
            wx.showLoading({ title: '确认中...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'confirmTopOne',
                    data: { roomId: this.data.roomId }
                }
            });

            wx.hideLoading();
            console.log('[Room] Confirm top one result:', res.result);

            if (!res.result.success) {
                wx.showToast({
                    title: res.result.message || '操作失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Confirm top one error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    /**
     * 再投一轮
     */
    handleReVote() {
        this.handleStartVote();
    },

    /**
     * 从投票结果中随机摇奖
     */
    async handleRollFromVote() {
        if (!this.data.isHost) return;

        try {
            wx.showLoading({ title: '准备摇奖...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'rollFromVote',
                    data: {
                        roomId: this.data.roomId,
                        topN: 3  // 从 Top 3 中随机
                    }
                }
            });

            wx.hideLoading();
            console.log('[Room] Roll from vote result:', res.result);

            if (!res.result.success) {
                wx.showToast({
                    title: res.result.message || '操作失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Roll from vote error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    // ==========================================
    // 摇奖相关方法
    // ==========================================

    /**
     * 开始转动动画
     */
    startRollingAnimation(round) {
        let index = 0;
        const emojis = this.rollingEmojis;

        // 快速切换显示
        this.rollingTimer = setInterval(() => {
            // 每次动态获取 items，避免闭包问题
            // 使用更健壮的防御性检查，确保 items 是一个有效的数组
            const menu = this.data.menu;
            const items = (menu && Array.isArray(menu.items)) ? menu.items : [];
            const safeEmojis = Array.isArray(emojis) && emojis.length > 0 ? emojis : ['🍔', '🍜', '🍕', '🍣'];

            // 交替显示 emoji 和菜名
            if (index % 2 === 0 && items.length > 0) {
                const randomItem = items[Math.floor(Math.random() * items.length)];
                if (randomItem && randomItem.name) {
                    this.setData({ rollingText: randomItem.name });
                } else {
                    // 如果 randomItem 无效，显示 emoji
                    const randomEmoji = safeEmojis[Math.floor(Math.random() * safeEmojis.length)];
                    this.setData({ rollingText: randomEmoji });
                }
            } else {
                const randomEmoji = safeEmojis[Math.floor(Math.random() * safeEmojis.length)];
                this.setData({ rollingText: randomEmoji });
            }
            index++;
        }, 100);

        // 3-4.5秒后随机停止，增加期待感 (由客户端触发)
        const rollingDuration = 3000 + Math.random() * 1500; // 3000-4500ms
        setTimeout(() => {
            if (this.data.isHost && this.data.status === 'ROLLING') {
                this.triggerShowResult();
            }
        }, rollingDuration);
    },

    /**
     * 停止动画，显示结果
     */
    stopRollingAnimation(round) {
        if (this.rollingTimer) {
            clearInterval(this.rollingTimer);
            this.rollingTimer = null;
        }

        // 查找结果项
        const items = this.data.menu?.items || [];
        const resultItem = items.find(i => i.id === round?.target_id);

        this.setData({
            currentResult: resultItem || { name: round?.target_name || '???' },
            rollingText: resultItem?.name || round?.target_name || '???'
        });

        // 震动反馈
        wx.vibrateShort({ type: 'heavy' });
    },

    /**
     * 触发显示结果 (房主调用)
     */
    async triggerShowResult() {
        try {
            await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'showResult',
                    data: { roomId: this.data.roomId }
                }
            });
        } catch (err) {
            console.error('[Room] Show result error:', err);
        }
    },

    /**
     * 房间被关闭
     */
    handleRoomClosed() {
        wx.showModal({
            title: '房间已解散',
            content: '房主已离开，房间自动解散',
            showCancel: false,
            success: () => {
                wx.navigateBack();
            }
        });
    },

    /**
     * 复制房间码
     */
    copyRoomCode() {
        wx.setClipboardData({
            data: this.data.roomCode,
            success: () => {
                wx.showToast({
                    title: '已复制',
                    icon: 'success'
                });
            }
        });
    },

    /**
     * 邀请朋友
     */
    inviteFriends() {
        wx.showShareMenu({
            withShareTicket: true,
            menus: ['shareAppMessage']
        });
    },

    /**
     * 分享给朋友
     */
    onShareAppMessage() {
        const myOpenid = getApp().globalData.myOpenid
        const referrerParam = myOpenid ? `&referrer=${myOpenid}` : ''
        return {
            title: `快来和我一起决定吃什么！房间码: ${this.data.roomCode}`,
            path: `/pages/multi-lobby/multi-lobby?joinCode=${this.data.roomCode}${referrerParam}`
        };
    },

    /**
     * 开始摇奖 (直接摇奖模式)
     */
    async handleStartRoll() {
        if (!this.data.isHost) return;

        try {
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'startRoll',
                    data: {
                        roomId: this.data.roomId,
                        excludeIds: this.data.excludedIds
                    }
                }
            });

            console.log('[Room] Start roll result:', res.result);

            if (!res.result.success) {
                wx.showToast({
                    title: res.result.message || '开始失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            console.error('[Room] Start roll error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    /**
     * 重新摇
     */
    handleReroll() {
        // 将当前结果加入排除列表
        const currentId = this.data.currentResult?.id;
        let excludedIds = [...this.data.excludedIds];

        if (currentId) {
            excludedIds.push(currentId);
        }

        // 检查可用菜单项数量
        const menuItems = this.data.menu?.items || [];
        const enabledItems = menuItems.filter(item => item.enabled !== false);

        // 如果排除列表中的项目数量 >= 可用项目数量 - 1，说明即将耗尽
        // 此时重置排除列表，开始新一轮循环
        if (excludedIds.length >= enabledItems.length) {
            console.log('[Room] All items exhausted, resetting excludedIds');
            excludedIds = [];
            wx.showToast({
                title: '已循环一轮，重新开始',
                icon: 'none',
                duration: 1500
            });
        }

        this.setData({
            excludedIds: excludedIds,
            currentResult: null
        });

        // 判断是否来自投票结果
        // 必须同时满足：1. 有投票结果 2. 当前状态允许 (VOTE_RESULT 或 RESULT)
        // 如果状态已经是 VOTING (比如点了再投一轮)，说明已经进入新一轮，不应该再基于旧结果 roll
        const canRollFromVote = this.data.voteResult &&
            this.data.voteResult.length > 0 &&
            (this.data.status === 'VOTE_RESULT' || this.data.status === 'RESULT' || this.data.status === 'CONFIRMED');

        if (canRollFromVote) {
            this.handleRollFromVote();
        } else {
            this.handleStartRoll();
        }
    },

    /**
     * 确认结果
     */
    async handleConfirm() {
        const result = this.data.currentResult;

        // 如果是房主，先调用云函数确认结果
        if (this.data.isHost) {
            try {
                await wx.cloud.callFunction({
                    name: 'roomManager',
                    data: {
                        action: 'confirmResult',
                        data: { roomId: this.data.roomId }
                    }
                });
                console.log('[Room] Result confirmed');
            } catch (err) {
                console.error('[Room] Confirm result error:', err);
            }
        }

        wx.showModal({
            title: '🎉 决定啦！',
            content: `今天就吃「${result?.name || '???'}」`,
            showCancel: true,
            cancelText: '继续玩',
            confirmText: '退出房间',
            success: (res) => {
                if (res.confirm) {
                    // 用户选择退出房间
                    wx.navigateBack();
                }
                // 选择"继续玩"则留在当前页面
            }
        });
    },

    /**
     * 重新下一轮（房间复用）
     */
    async handleNextRound() {
        if (!this.data.isHost) return;

        try {
            wx.showLoading({ title: '重置中...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'resetRoom',
                    data: { roomId: this.data.roomId }
                }
            });

            wx.hideLoading();
            console.log('[Room] Reset room result:', res.result);

            if (res.result.success) {
                // 重置本地状态（必须包含所有投票相关状态）
                this.setData({
                    isCurrentRound: false,
                    currentResult: null,
                    excludedIds: [],
                    myVotes: [],
                    voteResult: [],
                    hasVoted: {},  // 重置投票状态
                    isVoteResult: false
                });
                wx.showToast({
                    title: '开始新一轮',
                    icon: 'success'
                });
            } else {
                wx.showToast({
                    title: res.result.message || '重置失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Reset room error:', err);
            wx.showToast({
                title: '操作失败',
                icon: 'none'
            });
        }
    },

    // ==========================================
    // 红包相关方法
    // ==========================================

    /**
     * 空方法，用于 catchtap 阻止事件冒泡
     */
    noop() { },

    /**
     * 红包过期自动检测定时器同步
     */
    syncRedPacketExpireTimer(activeRp) {
        // 清除旧定时器
        if (this.redPacketExpireTimer) {
            clearTimeout(this.redPacketExpireTimer);
            this.redPacketExpireTimer = null;
        }

        if (!activeRp) return;

        const now = Date.now();
        const remaining = activeRp.expiresAt - now;
        if (remaining <= 0) {
            // 已过期，触发过期处理（尝试抢一下让服务端检测过期）
            this.triggerRedPacketExpireCheck(activeRp.id);
            return;
        }

        // 设定过期后自动触发检查
        this.redPacketExpireTimer = setTimeout(() => {
            this.triggerRedPacketExpireCheck(activeRp.id);
        }, remaining + 500); // 多等 500ms 确保服务端判定为过期
    },

    /**
     * 触发红包过期检查（通过尝试抢红包让服务端发现过期）
     */
    async triggerRedPacketExpireCheck(redPacketId) {
        try {
            await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'grabRedPacket',
                    data: {
                        roomId: this.data.roomId,
                        redPacketId: redPacketId
                    }
                }
            });
        } catch (err) {
            console.error('[Room] Red packet expire check error:', err);
        }
    },

    /**
     * 打开发红包弹窗
     */
    handleShowSendRedPacket() {
        // 获取当前余额
        this.fetchUserBalance();
        this.setData({
            showSendRedPacket: true,
            redPacketForm: {
                totalAmount: 10,
                count: this.data.members.length || 2,
                type: 'lucky',
                message: this.data.redPacketMessages[0]
            }
        });
    },

    /**
     * 关闭发红包弹窗
     */
    handleCloseSendRedPacket() {
        this.setData({ showSendRedPacket: false });
    },

    /**
     * 获取用户 O 币余额
     */
    async fetchUserBalance() {
        try {
            const res = await wx.cloud.callFunction({
                name: 'pointsManager',
                data: { action: 'getBalance' }
            });
            if (res.result?.success) {
                this.setData({ userBalance: res.result.data?.balance || 0 });
            }
        } catch (err) {
            console.error('[Room] Fetch balance error:', err);
        }
    },

    /**
     * 切换红包类型
     */
    handleRedPacketTypeChange(e) {
        this.setData({ 'redPacketForm.type': e.currentTarget.dataset.type });
    },

    /**
     * 修改红包金额
     */
    handleRedPacketAmountInput(e) {
        const val = parseInt(e.detail.value) || 0;
        this.setData({ 'redPacketForm.totalAmount': val });
    },

    /**
     * 修改红包份数
     */
    handleRedPacketCountInput(e) {
        const val = parseInt(e.detail.value) || 1;
        this.setData({ 'redPacketForm.count': val });
    },

    /**
     * 选择祝福语
     */
    handleSelectMessage(e) {
        const msg = e.currentTarget.dataset.msg;
        this.setData({ 'redPacketForm.message': msg });
    },

    /**
     * 确认发红包
     */
    async handleSendRedPacket() {
        const { totalAmount, count, type, message } = this.data.redPacketForm;

        if (totalAmount < 3) {
            wx.showToast({ title: '最少 3 O币', icon: 'none' });
            return;
        }
        if (count < 1) {
            wx.showToast({ title: '至少 1 份', icon: 'none' });
            return;
        }
        if (totalAmount < count) {
            wx.showToast({ title: '每人至少 1 O币', icon: 'none' });
            return;
        }
        if (totalAmount > this.data.userBalance) {
            wx.showToast({ title: '余额不足，当前余额 ' + this.data.userBalance + ' O币', icon: 'none' });
            return;
        }

        try {
            wx.showLoading({ title: '发红包中...' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'sendRedPacket',
                    data: {
                        roomId: this.data.roomId,
                        totalAmount: totalAmount,
                        count: count,
                        type: type,
                        message: message
                    }
                }
            });

            wx.hideLoading();

            if (res.result.success) {
                this.setData({
                    showSendRedPacket: false,
                    userBalance: res.result.balance
                });
                wx.showToast({ title: '🧧 红包发出！', icon: 'none' });
                wx.vibrateShort({ type: 'medium' });
            } else {
                wx.showToast({
                    title: res.result.message || '发送失败',
                    icon: 'none'
                });
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Send red packet error:', err);
            wx.showToast({ title: '发送失败', icon: 'none' });
        }
    },

    /**
     * 抢红包
     */
    async handleGrabRedPacket() {
        const rp = this.data.activeRedPacket;
        if (!rp) return;

        // 检查是否已抢过
        if (rp.grabbed && rp.grabbed.some(g => g.openid === this.data.currentOpenId)) {
            // 已抢过，显示详情
            this.handleShowRedPacketDetail(rp.id);
            return;
        }

        try {
            wx.showLoading({ title: '' });
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'grabRedPacket',
                    data: {
                        roomId: this.data.roomId,
                        redPacketId: rp.id
                    }
                }
            });

            wx.hideLoading();

            if (res.result.success) {
                this.setData({
                    redPacketGrabResult: {
                        amount: res.result.amount,
                        isFinished: res.result.isFinished
                    },
                    showGrabRedPacket: true
                });
                wx.vibrateShort({ type: 'heavy' });
            } else {
                if (res.result.error === 'ALREADY_GRABBED') {
                    this.handleShowRedPacketDetail(rp.id);
                } else {
                    wx.showToast({
                        title: res.result.message || '抢红包失败',
                        icon: 'none'
                    });
                }
            }
        } catch (err) {
            wx.hideLoading();
            console.error('[Room] Grab red packet error:', err);
            wx.showToast({ title: '网络错误', icon: 'none' });
        }
    },

    /**
     * 关闭抢红包结果
     */
    handleCloseGrabResult() {
        this.setData({ showGrabRedPacket: false, redPacketGrabResult: null });
    },

    /**
     * 查看红包详情
     */
    async handleShowRedPacketDetail(rpId) {
        // 如果传入事件对象则取 dataset
        const redPacketId = typeof rpId === 'string' ? rpId : (rpId?.currentTarget?.dataset?.rpid || '');
        if (!redPacketId) return;

        try {
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'getRedPacketDetail',
                    data: {
                        roomId: this.data.roomId,
                        redPacketId: redPacketId
                    }
                }
            });

            if (res.result.success) {
                this.setData({
                    currentRedPacketDetail: res.result.redPacket,
                    showRedPacketDetail: true,
                    showGrabRedPacket: false
                });
            }
        } catch (err) {
            console.error('[Room] Get red packet detail error:', err);
        }
    },

    /**
     * 关闭红包详情
     */
    handleCloseRedPacketDetail() {
        this.setData({ showRedPacketDetail: false, currentRedPacketDetail: null });
    },

    /**
     * 离开房间
     */
    handleLeave() {
        const tip = this.data.isHost
            ? '退出后房间会保留，可以通过房间码重新进入'
            : '确定要离开吗？';

        wx.showModal({
            title: '退出房间',
            content: tip,
            success: async (res) => {
                if (res.confirm) {
                    try {
                        const result = await wx.cloud.callFunction({
                            name: 'roomManager',
                            data: {
                                action: 'leave',
                                data: { roomId: this.data.roomId }
                            }
                        });
                        wx.showToast({
                            title: result.result?.message || '已退出',
                            icon: 'none'
                        });
                        wx.navigateBack();
                    } catch (err) {
                        console.error('[Room] Leave error:', err);
                        wx.navigateBack();
                    }
                }
            }
        });
    }
});
