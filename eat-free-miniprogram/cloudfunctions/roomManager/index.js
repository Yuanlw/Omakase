// cloudfunctions/roomManager/index.js
// 饭搭子模式 - 房间管理云函数
const cloud = require('wx-server-sdk');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;
const roomsCollection = db.collection('rooms');
const pointsCollection = db.collection('user_points');
const transCollection = db.collection('point_transactions');
const inviteRewardsCollection = db.collection('invite_rewards');

// ==========================================
// 邀请奖励配置
// ==========================================
const ROOM_CREATE_COST = 10;        // 创建房间扣费（超出免费额度后）
const FREE_ROOM_LIMIT = 3;          // 免费房间数量
const MAX_ACTIVE_ROOMS = 10;        // 最大同时存在的活跃房间数
const DAILY_INVITE_REWARD_CAP = 30; // 每日邀请奖励上限
const NEW_USER_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 新用户冷却 24h
// 时长梯度奖励（降序排列，匹配第一个满足条件的）
const REWARD_TIERS = [
    { minMinutes: 30, reward: 20 },
    { minMinutes: 10, reward: 20 },
    { minMinutes: 3, reward: 10 },
    { minMinutes: 1, reward: 5 },
];

// ==========================================
// 红包配置
// ==========================================
const RED_PACKET_MIN_AMOUNT = 3;      // 红包最低总额
const RED_PACKET_MAX_AMOUNT = 200;    // 红包最高总额
const RED_PACKET_MIN_PER_PERSON = 1;  // 每人最低 1 O币
const RED_PACKET_DAILY_LIMIT = 5;     // 每日发送上限
const RED_PACKET_EXPIRE_MS = 60000;   // 红包过期时间 60 秒
// 允许发红包的房间状态
const RED_PACKET_ALLOWED_STATUSES = ['WAITING', 'MENU_SYNCED', 'VOTING', 'READY_TO_ROLL', 'VOTE_RESULT'];

// ==========================================
// 工具函数
// ==========================================

/**
 * 生成 4 位房间码
 */
function generateRoomCode() {
    return Math.floor(1000 + Math.random() * 9000).toString();
}

/**
 * 验证房间码是否已存在
 */
async function isCodeExists(code) {
    const res = await roomsCollection.where({
        code: code,
        status: _.neq('CLOSED')
    }).count();
    return res.total > 0;
}

/**
 * 生成唯一房间码
 */
async function generateUniqueCode() {
    let code = generateRoomCode();
    let attempts = 0;
    while (await isCodeExists(code) && attempts < 10) {
        code = generateRoomCode();
        attempts++;
    }
    return code;
}

/**
 * 获取东八区日期字符串
 */
function getTodayStr() {
    const now = new Date();
    const offset = 8 * 60;
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    return local.toISOString().split('T')[0];
}

/**
 * 记录交易流水（容错，不阻塞主流程）
 */
async function recordTransaction(openid, type, source, amount, balanceAfter, desc) {
    try {
        await transCollection.add({
            data: {
                _openid: openid,
                type,
                source,
                amount,
                balanceAfter,
                desc,
                createdAt: db.serverDate()
            }
        });
    } catch (err) {
        console.error('[roomManager] recordTransaction error:', err);
    }
}

/**
 * 根据在房时长计算奖励金额
 */
function calculateRewardByDuration(stayMinutes) {
    for (const tier of REWARD_TIERS) {
        if (stayMinutes >= tier.minMinutes) {
            return tier.reward;
        }
    }
    return 0;
}

/**
 * 加权随机选择 - 与首页摇奖逻辑等效
 * 
 * 规则（与首页 base-engine 对齐）：
 * - 在 excludeIds（本轮短期排除）中的选项直接过滤
 * - 在 recentResultIds（最近3轮历史）中的选项权重降为 0.1
 * - 其余选项权重为 1.0
 * - 使用加权随机（weightedRandomPick）
 *
 * @param {Array}  items          - 菜单项列表（需有 .id, .enabled, .weight 字段）
 * @param {Array}  excludeIds     - 本轮已排除的 ID（短期记忆，来自"重新摇"逻辑）
 * @param {Array}  recentResultIds - 最近几轮的结果 ID（跨轮历史，来自 room.recentResultIds）
 * @returns {Object|null} 选中的菜单项
 */
function pickWithAntiRepeat(items, excludeIds = [], recentResultIds = []) {
    // 第一步：过滤本轮已排除的选项（短期记忆）
    const candidates = items.filter(item =>
        item.enabled !== false && !excludeIds.includes(item.id)
    );

    if (candidates.length === 0) return null;

    // 第二步：计算权重
    // - 最近出现过：weight = 0.1（大幅降权，但不完全排除，保留惊喜感）
    // - 其余：weight = item.weight || 1.0
    const weighted = candidates.map(item => {
        const baseWeight = (typeof item.weight === 'number' && item.weight > 0) ? item.weight : 1.0;
        const penalized = recentResultIds.includes(item.id);
        return {
            item,
            weight: penalized ? baseWeight * 0.1 : baseWeight
        };
    });

    // 第三步：加权随机
    const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
    let rand = Math.random() * totalWeight;
    for (const w of weighted) {
        rand -= w.weight;
        if (rand <= 0) return w.item;
    }
    // 保底
    return weighted[weighted.length - 1].item;
}

/**
 * 将最新摇奖结果写入房间历史记录（最多保留最近 3 条）
 * @param {Array}  recentResultIds - 当前历史
 * @param {string} newResultId     - 新结果 ID
 * @returns {Array} 更新后的历史（最多 3 条）
 */
function pushRecentResult(recentResultIds = [], newResultId) {
    const updated = [...recentResultIds, newResultId];
    return updated.slice(-3); // 只保留最近 3 条
}

// ==========================================
// Action Handlers
// ==========================================

/**
 * 创建房间
 */
async function handleCreate(openid, data) {
    const { userInfo, roomName } = data;

    // 1. 检查活跃房间数量
    const activeRoomCount = await roomsCollection.where({
        host_openid: openid,
        status: _.neq('CLOSED')
    }).count();

    if (activeRoomCount.total >= MAX_ACTIVE_ROOMS) {
        return {
            success: false,
            error: 'ROOM_LIMIT_REACHED',
            message: `最多同时拥有 ${MAX_ACTIVE_ROOMS} 个房间`
        };
    }

    // 2. 前 FREE_ROOM_LIMIT 个房间免费，超出后扣 O币
    const needsPay = activeRoomCount.total >= FREE_ROOM_LIMIT;
    let newBalance = null;

    if (needsPay) {
        const pointsRes = await pointsCollection
            .where({ _openid: openid })
            .limit(1)
            .get();

        const userPoints = pointsRes.data.length > 0 ? pointsRes.data[0] : null;
        const currentBalance = userPoints ? (userPoints.balance || 0) : 0;

        if (currentBalance < ROOM_CREATE_COST) {
            return {
                success: false,
                error: 'INSUFFICIENT_POINTS',
                message: `O币不足，需要 ${ROOM_CREATE_COST} O币，当前余额 ${currentBalance}`,
                balance: currentBalance,
                required: ROOM_CREATE_COST
            };
        }

        // 扣除 O币
        newBalance = currentBalance - ROOM_CREATE_COST;
        const newTotalSpent = (userPoints.totalSpent || 0) + ROOM_CREATE_COST;

        await pointsCollection.doc(userPoints._id).update({
            data: {
                balance: newBalance,
                totalSpent: newTotalSpent,
                updatedAt: db.serverDate()
            }
        });

        // 记录扣费流水
        await recordTransaction(
            openid, 'spend', 'room_create', ROOM_CREATE_COST, newBalance,
            `创建房间 -${ROOM_CREATE_COST} O币`
        );
    }

    // 3. 创建房间
    const code = await generateUniqueCode();
    const now = db.serverDate();

    const roomData = {
        code: code,
        roomName: roomName || '饭搭子房间',
        status: 'WAITING',
        host_openid: openid,
        members: [
            {
                openid: openid,
                nickname: userInfo?.nickName || '房主',
                avatarUrl: userInfo?.avatarUrl || '',
                avatarSeed: userInfo?.avatarSeed || '',
                isHost: true,
                joinedAt: Date.now()  // 使用时间戳，便于计算时长
            }
        ],
        rewardedMembers: [],  // 已领取奖励的成员 openid
        menu: {},
        round: {},
        created_at: now,
        updated_at: now
    };

    const res = await roomsCollection.add({ data: roomData });

    return {
        success: true,
        roomId: res._id,
        code: code,
        pointsDeducted: needsPay ? ROOM_CREATE_COST : 0,
        balance: newBalance,
        isFree: !needsPay
    };
}

/**
 * 加入房间
 * 允许在多种房间状态下加入，只要房间未关闭
 */
async function handleJoin(openid, data) {
    const { code, userInfo } = data;

    // 1. 查找房间 - 扩展允许加入的状态列表
    // 允许在以下状态加入：等待中、菜单已同步、投票中、投票结果、准备摇奖、摇奖中、已出结果、已确认
    // 只排除 CLOSED（已结束）和 IDLE（房间空闲/房主离开）状态
    const roomRes = await roomsCollection.where({
        code: code,
        status: _.in(['WAITING', 'MENU_SYNCED', 'VOTING', 'VOTE_RESULT', 'READY_TO_ROLL', 'ROLLING', 'RESULT', 'CONFIRMED'])
    }).get();

    if (roomRes.data.length === 0) {
        return { success: false, error: 'ROOM_NOT_FOUND', message: '房间不存在或已结束' };
    }

    const room = roomRes.data[0];

    // 2. 检查是否已在房间中
    const alreadyIn = room.members.some(m => m.openid === openid);
    if (alreadyIn) {
        return {
            success: true,
            roomId: room._id,
            menu: room.menu,
            message: '你已在房间中'
        };
    }

    // 3. 检查人数上限 (例如最多 10 人)
    if (room.members.length >= 10) {
        return { success: false, error: 'ROOM_FULL', message: '房间已满 (最多10人)' };
    }

    // 4. 加入房间
    const newMember = {
        openid: openid,
        nickname: userInfo?.nickName || '饭搭子',
        avatarUrl: userInfo?.avatarUrl || '',
        avatarSeed: userInfo?.avatarSeed || '',
        isHost: false,
        joinedAt: Date.now()  // 使用时间戳，便于计算在房时长
    };

    // 构建更新数据
    const updateData = {
        members: _.push(newMember),
        updated_at: db.serverDate()
    };

    // 特殊状态处理
    if (room.status === 'READY_TO_ROLL') {
        // 准备摇奖状态：将新成员加入 rollReady 列表（初始为未准备）
        updateData[`rollReady.${openid}`] = false;
        // 重置倒计时（给新人准备时间）
        updateData['rollConfig.startTime'] = Date.now();
    } else if (room.status === 'VOTING') {
        // 投票状态：给新成员一个空的投票记录，避免影响全员投票判断
        // 注：新成员需要自己投票，这里只做初始化
        updateData[`votes.${openid}`] = [];
    }

    await roomsCollection.doc(room._id).update({ data: updateData });

    return {
        success: true,
        roomId: room._id,
        menu: room.menu
    };
}

/**
 * 同步菜单 (仅房主)
 */
async function handleSyncMenu(openid, data) {
    const { roomId, menuData } = data;

    // 1. 验证房主身份
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    if (room.host_openid !== openid) {
        return { success: false, error: 'NOT_HOST', message: '只有房主可以同步菜单' };
    }

    // 2. 更新菜单（包含 groups 用于分组展示）
    await roomsCollection.doc(roomId).update({
        data: {
            menu: {
                title: menuData.name || '今日菜单',
                name: menuData.name || '今日菜单',  // 保留原始 name 作为备份
                items: menuData.items || [],
                groups: menuData.groups || null  // 分组结构（春节特别版菜单）
            },
            status: 'MENU_SYNCED',
            updated_at: db.serverDate()
        }
    });

    return { success: true };
}

/**
 * 开始摇奖 (仅房主)
 */
async function handleStartRoll(openid, data) {
    const { roomId, excludeIds = [] } = data;

    // 1. 验证房主身份
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    if (room.host_openid !== openid) {
        return { success: false, error: 'NOT_HOST', message: '只有房主可以开始' };
    }

    if (!room.menu || !room.menu.items || room.menu.items.length === 0) {
        return { success: false, error: 'NO_MENU', message: '请先同步菜单' };
    }

    // 2. 过滤可选项（同时读取跨轮历史，用于去重权重）
    const availableItems = room.menu.items.filter(item =>
        item.enabled !== false
    );

    if (availableItems.filter(item => !excludeIds.includes(item.id)).length === 0) {
        return { success: false, error: 'NO_ITEMS', message: '没有可选项了' };
    }

    // 3. 加权随机选择（与首页 base-engine + decision 等效）
    const recentResultIds = room.recentResultIds || [];
    const targetItem = pickWithAntiRepeat(availableItems, excludeIds, recentResultIds);
    if (!targetItem) {
        return { success: false, error: 'NO_ITEMS', message: '没有可选项了' };
    }

    // 4. 更新房间状态
    // 注意：round 可能是 null（旧数据），需要先删除再设置
    const newRound = {
        target_id: targetItem.id,
        target_name: targetItem.name,
        start_ts: Date.now(),
        votes: {}
    };

    // 先删除 round 字段（如果是 null 的话）
    try {
        await roomsCollection.doc(roomId).update({
            data: {
                round: _.remove()
            }
        });
    } catch (e) {
        console.log('[handleStartRoll] Remove round failed, continuing:', e.message);
    }

    // 再设置新值（同步更新 recentResultIds，跨轮历史去重）
    const updatedRecentIds = pushRecentResult(room.recentResultIds || [], targetItem.id);
    await roomsCollection.doc(roomId).update({
        data: {
            status: 'ROLLING',
            round: newRound,
            recentResultIds: updatedRecentIds,
            updated_at: db.serverDate()
        }
    });

    return {
        success: true,
        targetId: targetItem.id,
        targetName: targetItem.name
    };
}

/**
 * 结束动画，进入结果阶段
 */
async function handleShowResult(openid, data) {
    const { roomId } = data;

    await roomsCollection.doc(roomId).update({
        data: {
            status: 'RESULT',
            updated_at: db.serverDate()
        }
    });

    return { success: true };
}

/**
 * 确认结果（用户点击"就这个"后调用）
 */
async function handleConfirmResult(openid, data) {
    const { roomId } = data;

    try {
        const roomRes = await roomsCollection.doc(roomId).get();
        const room = roomRes.data;

        // 验证房主身份
        if (room.host_openid !== openid) {
            return { success: false, error: 'NOT_HOST', message: '只有房主可以确认结果' };
        }

        await roomsCollection.doc(roomId).update({
            data: {
                status: 'CONFIRMED',
                confirmedAt: db.serverDate(),
                updated_at: db.serverDate()
            }
        });

        return { success: true, message: '已确认结果' };
    } catch (e) {
        console.error('[roomManager] confirmResult error:', e);
        return { success: false, error: 'CONFIRM_ERROR', message: e.message };
    }
}

/**
 * 离开房间
 * 注意：房主离开后房间会保留，可以通过房间码重新进入
 * 非房主离开后会被记录到 memberHistory 中，以便在大厅显示历史参与的房间
 */
async function handleLeave(openid, data) {
    const { roomId } = data;
    console.log('[handleLeave] User leaving:', { openid, roomId });

    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 查找离开的成员信息
    const leavingMember = room.members.find(m => m.openid === openid);

    // 将用户从成员列表移除
    const updatedMembers = room.members.filter(m => m.openid !== openid);

    // 更新房间：移除成员，如果房主离开则重置状态为 IDLE
    const updateData = {
        members: updatedMembers,
        updated_at: db.serverDate()
    };

    // 非房主离开时，记录到 memberHistory 中（用于大厅显示历史房间）
    if (room.host_openid !== openid && leavingMember) {
        const historyEntry = {
            openid: openid,
            nickname: leavingMember.nickname || '饭搭子',
            avatarSeed: leavingMember.avatarSeed || '',
            leftAt: db.serverDate()
        };
        updateData.memberHistory = _.push(historyEntry);
    }

    // 如果房主离开，房间进入"暂停"状态，但不解散
    if (room.host_openid === openid) {
        updateData.status = 'IDLE';
    }

    // === 邀请奖励：计算在房时长并记录待结算奖励 ===
    // 仅非房主离开且未领过奖励时生效
    if (room.host_openid !== openid && leavingMember) {
        const rewardedMembers = room.rewardedMembers || [];
        if (!rewardedMembers.includes(openid)) {
            // 计算在房时长
            const joinedAt = leavingMember.joinedAt || 0;
            const stayMs = Date.now() - joinedAt;
            const stayMinutes = Math.floor(stayMs / 60000);
            const reward = calculateRewardByDuration(stayMinutes);

            console.log('[handleLeave] Invite reward calc:', { openid, stayMinutes, reward });

            if (reward > 0) {
                // 写入待结算奖励记录
                try {
                    await inviteRewardsCollection.add({
                        data: {
                            roomId: roomId,
                            hostOpenid: room.host_openid,
                            joinerOpenid: openid,
                            reward: reward,
                            stayMinutes: stayMinutes,
                            date: getTodayStr(),
                            settled: false,
                            settledAt: null,
                            createdAt: db.serverDate()
                        }
                    });
                    console.log('[handleLeave] Invite reward record created:', { reward, stayMinutes });
                } catch (err) {
                    console.error('[handleLeave] Failed to create invite reward:', err);
                }

                // 标记已记录奖励（防重复）
                updateData.rewardedMembers = _.push(openid);
            }
        }
    }

    await roomsCollection.doc(roomId).update({ data: updateData });

    console.log('[handleLeave] Updated members count:', updatedMembers.length);

    return {
        success: true,
        dismissed: false,
        message: room.host_openid === openid ? '你已退出房间，房间已保留' : '你已离开房间'
    };
}

/**
 * 获取用户创建的房间列表
 */
async function handleGetMyRooms(openid, data) {
    try {
        const res = await roomsCollection.where({
            host_openid: openid,
            status: _.neq('CLOSED')
        }).orderBy('created_at', 'desc').limit(10).get();

        return {
            success: true,
            rooms: res.data.map(room => ({
                roomId: room._id,
                code: room.code,
                status: room.status,
                roomName: room.roomName || '饭搭子房间', // 房间自定义名称
                menuTitle: room.menu?.title || room.menu?.name || '未命名',
                memberCount: room.members?.length || 0,
                createdAt: room.created_at
            }))
        };
    } catch (e) {
        console.error('[roomManager] getMyRooms error:', e);
        return { success: false, error: 'QUERY_ERROR', message: e.message };
    }
}

/**
 * 获取用户参与的房间列表 (非房主)
 * 包括当前在房间中的 + 曾经参与过但已离开的（memberHistory）
 */
async function handleGetJoinedRooms(openid, data) {
    try {
        // 查询包含该用户的房间（当前在 members 中 OR 曾经在 memberHistory 中）
        const res = await roomsCollection.where(_.and([
            _.or([
                { 'members.openid': openid },
                { 'memberHistory.openid': openid }
            ]),
            { host_openid: _.neq(openid) },
            { status: _.neq('CLOSED') }
        ])).orderBy('updated_at', 'desc').limit(20).get();

        return {
            success: true,
            rooms: res.data.map(room => {
                // 判断用户当前是否在房间中（活跃状态）
                const isActive = room.members?.some(m => m.openid === openid) || false;
                return {
                    roomId: room._id,
                    code: room.code,
                    status: room.status,
                    roomName: room.roomName || '饭搭子房间',
                    menuTitle: room.menu?.title || room.menu?.name || '未命名',
                    memberCount: room.members?.length || 0,
                    hostNickname: room.members?.find(m => m.isHost)?.nickname || '房主',
                    updatedAt: room.updated_at,
                    isActive: isActive  // true: 当前在房间中, false: 已离开但可重新加入
                };
            })
        };
    } catch (e) {
        console.error('[roomManager] getJoinedRooms error:', e);
        return { success: false, error: 'QUERY_ERROR', message: e.message };
    }
}

/**
 * 获取房间信息
 */
async function handleGetRoom(openid, data) {
    const { roomId } = data;

    try {
        const roomRes = await roomsCollection.doc(roomId).get();
        return {
            success: true,
            room: roomRes.data
        };
    } catch (e) {
        return { success: false, error: 'NOT_FOUND', message: '房间不存在' };
    }
}

/**
 * 删除房间 (仅房主)
 */
async function handleDeleteRoom(openid, data) {
    const { roomId } = data;

    try {
        const roomRes = await roomsCollection.doc(roomId).get();
        const room = roomRes.data;

        // 验证房主身份
        if (room.host_openid !== openid) {
            return { success: false, error: 'NOT_HOST', message: '只有房主可以删除房间' };
        }

        // 将房间状态设为 CLOSED
        await roomsCollection.doc(roomId).update({
            data: {
                status: 'CLOSED',
                updated_at: db.serverDate()
            }
        });

        return { success: true, message: '房间已删除' };
    } catch (e) {
        console.error('[roomManager] deleteRoom error:', e);
        return { success: false, error: 'DELETE_ERROR', message: e.message };
    }
}

/**
 * 修改房间名称 (仅房主)
 */
async function handleRenameRoom(openid, data) {
    const { roomId, newName } = data;

    if (!newName || newName.trim() === '') {
        return { success: false, error: 'INVALID_NAME', message: '房间名称不能为空' };
    }

    try {
        const roomRes = await roomsCollection.doc(roomId).get();
        const room = roomRes.data;

        // 验证房主身份
        if (room.host_openid !== openid) {
            return { success: false, error: 'NOT_HOST', message: '只有房主可以修改房间名称' };
        }

        // 更新房间名称
        await roomsCollection.doc(roomId).update({
            data: {
                roomName: newName.trim(),
                updated_at: db.serverDate()
            }
        });

        return { success: true, message: '房间名称已更新' };
    } catch (e) {
        console.error('[roomManager] renameRoom error:', e);
        return { success: false, error: 'RENAME_ERROR', message: e.message };
    }
}

/**
 * 重新进入房间（用于房主或成员重新加入）
 * 如果用户不在成员列表中，自动加入
 * 如果是房主重新进入，恢复房间状态
 * 如果用户曾离开过（在 memberHistory 中），会将其从历史记录移除
 */
async function handleRejoin(openid, data) {
    const { roomId, userInfo } = data;

    try {
        const roomRes = await roomsCollection.doc(roomId).get();
        const room = roomRes.data;

        if (!room) {
            return { success: false, error: 'NOT_FOUND', message: '房间不存在' };
        }

        // 检查房间是否已关闭
        if (room.status === 'CLOSED') {
            return { success: false, error: 'ROOM_CLOSED', message: '房间已结束' };
        }

        const isHost = room.host_openid === openid;
        const alreadyIn = room.members.some(m => m.openid === openid);

        // 如果已在房间中，直接返回成功
        if (alreadyIn) {
            return {
                success: true,
                isHost: isHost,
                room: room,
                message: '已在房间中'
            };
        }

        // 用户不在成员列表中，需要加入
        const newMember = {
            openid: openid,
            nickname: userInfo?.nickName || (isHost ? '房主' : '饭搭子'),
            avatarUrl: userInfo?.avatarUrl || '',
            avatarSeed: userInfo?.avatarSeed || '',
            isHost: isHost,
            joinedAt: Date.now()  // 使用时间戳，便于计算在房时长
        };

        const updateData = {
            members: _.push(newMember),
            updated_at: db.serverDate()
        };

        // 如果用户曾在 memberHistory 中，移除历史记录（避免膨胀）
        const memberHistory = room.memberHistory || [];
        const wasInHistory = memberHistory.some(m => m.openid === openid);
        if (wasInHistory) {
            // 过滤掉该用户的历史记录
            const newHistory = memberHistory.filter(m => m.openid !== openid);
            updateData.memberHistory = newHistory;
        }

        // 如果是房主重新进入且房间处于 IDLE 状态，恢复为之前的可用状态
        if (isHost && room.status === 'IDLE') {
            // 如果有菜单则恢复为 MENU_SYNCED，否则恢复为 WAITING
            updateData.status = (room.menu && room.menu.items && room.menu.items.length > 0)
                ? 'MENU_SYNCED'
                : 'WAITING';
        }

        await roomsCollection.doc(roomId).update({ data: updateData });

        return {
            success: true,
            isHost: isHost,
            message: '已重新加入房间'
        };
    } catch (e) {
        console.error('[roomManager] rejoin error:', e);
        return { success: false, error: 'REJOIN_ERROR', message: e.message };
    }
}

/**
 * 重置房间（用于开始下一轮，房间复用）
 * 保留菜单和成员，重置游戏状态
 */
async function handleResetRoom(openid, data) {
    const { roomId } = data;

    try {
        const roomRes = await roomsCollection.doc(roomId).get();
        const room = roomRes.data;

        // 验证房主身份
        if (room.host_openid !== openid) {
            return { success: false, error: 'NOT_HOST', message: '只有房主可以重置房间' };
        }

        // 重置房间状态，保留菜单和成员
        const newStatus = (room.menu?.items?.length > 0) ? 'MENU_SYNCED' : 'WAITING';

        await roomsCollection.doc(roomId).update({
            data: {
                status: newStatus,
                round: {},
                votes: _.set({}),    // 显式重置 votes 为空对象
                voteResult: null,
                confirmedAt: null,
                updated_at: db.serverDate()
            }
        });

        return { success: true, message: '房间已重置，可以开始下一轮' };
    } catch (e) {
        console.error('[roomManager] resetRoom error:', e);
        return { success: false, error: 'RESET_ERROR', message: e.message };
    }
}

// ==========================================
// 投票相关 Handlers
// ==========================================

/**
 * 开始投票 (仅房主)
 * @param {Object} voteConfig - 投票配置
 *   - maxVotes: 每人最多投票数 (默认3)
 *   - timeLimit: 投票时限秒数 (默认60，0表示无限制)
 */
async function handleStartVote(openid, data) {
    const { roomId, voteConfig = {} } = data;

    // 1. 验证房主身份
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    if (room.host_openid !== openid) {
        return { success: false, error: 'NOT_HOST', message: '只有房主可以开始投票' };
    }

    if (!room.menu || !room.menu.items || room.menu.items.length === 0) {
        return { success: false, error: 'NO_MENU', message: '请先同步菜单' };
    }

    // 2. 设置投票配置
    const config = {
        maxVotes: voteConfig.maxVotes || 3,
        timeLimit: voteConfig.timeLimit || 60,
        startTime: Date.now()
    };

    // 3. 更新房间状态
    await roomsCollection.doc(roomId).update({
        data: {
            status: 'VOTING',
            voteConfig: config,
            votes: _.set({}),  // 显式重置 votes 为空对象
            voteResult: null,
            updated_at: db.serverDate()
        }
    });

    return { success: true, voteConfig: config };
}

/**
 * 提交投票
 * @param {Array} itemIds - 用户投票的菜单项 ID 列表
 */
async function handleSubmitVote(openid, data) {
    const { roomId, itemIds = [] } = data;

    // 1. 获取房间信息
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 2. 验证房间状态
    if (room.status !== 'VOTING') {
        return { success: false, error: 'NOT_VOTING', message: '当前不在投票阶段' };
    }

    // 3. 验证用户是否在房间中
    const isMember = room.members.some(m => m.openid === openid);
    if (!isMember) {
        return { success: false, error: 'NOT_MEMBER', message: '你不是房间成员' };
    }

    // 4. 验证投票数量
    const maxVotes = room.voteConfig?.maxVotes || 3;
    if (itemIds.length > maxVotes) {
        return { success: false, error: 'TOO_MANY_VOTES', message: `最多只能投 ${maxVotes} 票` };
    }

    // 5. 验证投票项有效性
    const validIds = room.menu.items.map(item => item.id);
    const invalidIds = itemIds.filter(id => !validIds.includes(id));
    if (invalidIds.length > 0) {
        return { success: false, error: 'INVALID_ITEMS', message: '包含无效的投票项' };
    }

    // 6. 保存投票
    const updateData = {};
    updateData[`votes.${openid}`] = itemIds;
    updateData.updated_at = db.serverDate();

    await roomsCollection.doc(roomId).update({ data: updateData });

    return { success: true, votedItems: itemIds };
}

/**
 * 结束投票并统计结果 (仅房主)
 */
async function handleEndVote(openid, data) {
    const { roomId } = data;

    // 1. 获取房间信息
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 2. 验证房主身份
    if (room.host_openid !== openid) {
        return { success: false, error: 'NOT_HOST', message: '只有房主可以结束投票' };
    }

    if (room.status !== 'VOTING') {
        return { success: false, error: 'NOT_VOTING', message: '当前不在投票阶段' };
    }

    // 3. 统计投票结果
    const votes = room.votes || {};
    const voteCount = {};

    // 初始化所有菜单项的票数为 0
    room.menu.items.forEach(item => {
        voteCount[item.id] = { id: item.id, name: item.name, count: 0 };
    });

    // 统计每个选项的票数
    Object.values(votes).forEach(userVotes => {
        userVotes.forEach(itemId => {
            if (voteCount[itemId]) {
                voteCount[itemId].count++;
            }
        });
    });

    // 4. 按票数排序
    const voteResult = Object.values(voteCount)
        .sort((a, b) => b.count - a.count);

    // 5. 更新房间状态
    await roomsCollection.doc(roomId).update({
        data: {
            status: 'VOTE_RESULT',
            voteResult: voteResult,
            updated_at: db.serverDate()
        }
    });

    return { success: true, voteResult };
}

/**
 * 从投票结果中随机摇奖 (仅房主)
 * 根据投票结果的 Top-N 进行加权随机
 */
async function handleRollFromVote(openid, data) {
    const { roomId, topN = 3 } = data;

    // 1. 获取房间信息
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 2. 验证房主身份
    if (room.host_openid !== openid) {
        return { success: false, error: 'NOT_HOST', message: '只有房主可以开始摇奖' };
    }

    // 允许在 VOTE_RESULT 或 RESULT 状态下调用（支持"换一个"功能）
    if (room.status !== 'VOTE_RESULT' && room.status !== 'RESULT') {
        return { success: false, error: 'NO_VOTE_RESULT', message: '请先完成投票' };
    }

    // 3. 从 Top-N 中随机选择
    const voteResult = room.voteResult || [];
    const topItems = voteResult.slice(0, topN).filter(item => item.count > 0);

    if (topItems.length === 0) {
        // 如果没有人投票，从全部菜单中随机
        const randomItem = room.menu.items[Math.floor(Math.random() * room.menu.items.length)];
        topItems.push({ id: randomItem.id, name: randomItem.name, count: 0 });
    }

    // 加权随机：票数越多，被选中概率越大
    const totalWeight = topItems.reduce((sum, item) => sum + (item.count + 1), 0);
    let random = Math.random() * totalWeight;
    let selectedItem = topItems[0];

    for (const item of topItems) {
        random -= (item.count + 1);
        if (random <= 0) {
            selectedItem = item;
            break;
        }
    }

    // 4. 更新房间状态
    // 注意：round 可能是 null，需要先删除再设置
    const newRound = {
        target_id: selectedItem.id,
        target_name: selectedItem.name,
        start_ts: Date.now(),
        fromVote: true
    };

    // 先删除 round 字段（如果是 null 的话）
    try {
        await roomsCollection.doc(roomId).update({
            data: {
                round: _.remove()
            }
        });
    } catch (e) {
        // 忽略删除失败的情况
        console.log('[handleRollFromVote] Remove round failed, continuing:', e.message);
    }

    // 再设置新值
    await roomsCollection.doc(roomId).update({
        data: {
            status: 'ROLLING',
            round: newRound,
            updated_at: db.serverDate()
        }
    });

    return {
        success: true,
        targetId: selectedItem.id,
        targetName: selectedItem.name
    };
}

/**
 * 确认投票第一名为最终结果 (仅房主，无平局时使用)
 */
async function handleConfirmTopOne(openid, data) {
    const { roomId } = data;

    // 1. 获取房间信息
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 2. 验证房主身份
    if (room.host_openid !== openid) {
        return { success: false, error: 'NOT_HOST', message: '只有房主可以确认结果' };
    }

    if (room.status !== 'VOTE_RESULT') {
        return { success: false, error: 'NO_VOTE_RESULT', message: '请先完成投票' };
    }

    // 3. 获取第一名
    const voteResult = room.voteResult || [];
    if (voteResult.length === 0) {
        return { success: false, error: 'NO_RESULT', message: '没有投票结果' };
    }

    const topOne = voteResult[0];

    // 4. 更新房间状态，直接进入 RESULT
    const newRound = {
        target_id: topOne.id,
        target_name: topOne.name,
        start_ts: Date.now(),
        fromVote: true,
        confirmedTopOne: true  // 标记为直接确认第一名
    };

    // 先清理可能的旧 round
    try {
        await roomsCollection.doc(roomId).update({
            data: { round: _.remove() }
        });
    } catch (e) {
        console.log('[handleConfirmTopOne] Remove round failed, continuing:', e.message);
    }

    // 直接进入 RESULT 状态（跳过 ROLLING 动画）
    await roomsCollection.doc(roomId).update({
        data: {
            status: 'RESULT',
            round: newRound,
            updated_at: db.serverDate()
        }
    });

    return {
        success: true,
        targetId: topOne.id,
        targetName: topOne.name,
        message: `已确认：${topOne.name}`
    };
}

// ==========================================
// 一起摇奖相关 Handlers
// ==========================================

/**
 * 发起摇奖（房主）- 进入 READY_TO_ROLL 状态
 * 预先生成结果，等待所有人准备
 */
async function handleInitiateRoll(openid, data) {
    const { roomId, excludeIds = [] } = data;

    // 1. 验证房主身份
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    if (room.host_openid !== openid) {
        return { success: false, error: 'NOT_HOST', message: '只有房主可以发起摇奖' };
    }

    // 检查人数：至少需要2人才能发起摇奖
    if (room.members.length < 2) {
        return { success: false, error: 'NOT_ENOUGH_MEMBERS', message: '至少需要2人才能发起摇奖，请等待其他人加入' };
    }

    if (!room.menu || !room.menu.items || room.menu.items.length === 0) {
        return { success: false, error: 'NO_MENU', message: '请先同步菜单' };
    }

    // 2. 过滤可选项
    const availableItems = room.menu.items.filter(item =>
        item.enabled !== false && !excludeIds.includes(item.id)
    );

    if (availableItems.length === 0) {
        return { success: false, error: 'NO_ITEMS', message: '没有可选项了' };
    }

    // 3. 加权随机选择（与首页 base-engine + decision 等效）
    const recentResultIds = room.recentResultIds || [];
    const targetItem = pickWithAntiRepeat(availableItems, excludeIds, recentResultIds);
    if (!targetItem) {
        return { success: false, error: 'NO_ITEMS', message: '没有可选项了' };
    }

    // 4. 初始化准备状态
    const rollReady = {};
    room.members.forEach(m => {
        rollReady[m.openid] = false;
    });

    const rollConfig = {
        startTime: Date.now(),
        timeLimit: 10 // 10 秒准备时间
    };

    // 5. 更新房间状态
    const newRound = {
        target_id: targetItem.id,
        target_name: targetItem.name,
        start_ts: Date.now()
    };

    // 先清理可能的旧 round
    try {
        await roomsCollection.doc(roomId).update({
            data: { round: _.remove() }
        });
    } catch (e) {
        console.log('[handleInitiateRoll] Remove round failed, continuing:', e.message);
    }

    // 更新状态（同步更新 recentResultIds，跨轮历史去重）
    const updatedRecentIds = pushRecentResult(room.recentResultIds || [], targetItem.id);
    await roomsCollection.doc(roomId).update({
        data: {
            status: 'READY_TO_ROLL',
            round: newRound,
            rollReady: rollReady,
            rollConfig: rollConfig,
            recentResultIds: updatedRecentIds,
            updated_at: db.serverDate()
        }
    });

    return {
        success: true,
        message: '等待所有人准备'
    };
}

/**
 * 确认准备（所有成员）
 */
async function handleConfirmReady(openid, data) {
    const { roomId } = data;

    // 1. 获取房间信息
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 2. 验证房间状态
    if (room.status !== 'READY_TO_ROLL') {
        return { success: false, error: 'NOT_READY_TO_ROLL', message: '当前不在准备阶段' };
    }

    // 3. 验证用户是否在房间中
    const isMember = room.members.some(m => m.openid === openid);
    if (!isMember) {
        return { success: false, error: 'NOT_MEMBER', message: '你不是房间成员' };
    }

    // 4. 更新准备状态
    const updateData = {};
    updateData[`rollReady.${openid}`] = true;
    updateData.updated_at = db.serverDate();

    await roomsCollection.doc(roomId).update({ data: updateData });

    // 5. 检查是否全员已准备
    const updatedRollReady = { ...room.rollReady, [openid]: true };
    const allReady = room.members.every(m => updatedRollReady[m.openid] === true);

    if (allReady) {
        // 全员准备完成，触发摇奖
        await roomsCollection.doc(roomId).update({
            data: {
                status: 'ROLLING',
                updated_at: db.serverDate()
            }
        });
        return { success: true, allReady: true, message: '全员准备完成，开始摇奖！' };
    }

    return { success: true, allReady: false, message: '已准备' };
}

/**
 * 检查并触发摇奖（客户端轮询调用）
 * 用于检测超时自动触发
 */
async function handleCheckAndTriggerRoll(openid, data) {
    const { roomId } = data;

    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    if (room.status !== 'READY_TO_ROLL') {
        return { success: true, triggered: false, message: '不在准备阶段' };
    }

    const rollConfig = room.rollConfig || {};
    const startTime = rollConfig.startTime || 0;
    const timeLimit = (rollConfig.timeLimit || 10) * 1000;

    // 检查是否超时
    if (Date.now() - startTime > timeLimit) {
        // 超时，直接触发摇奖
        await roomsCollection.doc(roomId).update({
            data: {
                status: 'ROLLING',
                updated_at: db.serverDate()
            }
        });
        return { success: true, triggered: true, message: '超时，自动开始摇奖' };
    }

    // 检查是否全员已准备
    const rollReady = room.rollReady || {};
    const allReady = room.members.every(m => rollReady[m.openid] === true);

    if (allReady) {
        await roomsCollection.doc(roomId).update({
            data: {
                status: 'ROLLING',
                updated_at: db.serverDate()
            }
        });
        return { success: true, triggered: true, message: '全员准备完成' };
    }

    return { success: true, triggered: false };
}


// ==========================================
// 红包相关 Handlers
// ==========================================

/**
 * 发红包
 * @param {string} openid - 发送者
 * @param {Object} data - { roomId, totalAmount, count, type('lucky'|'equal'), message }
 */
async function handleSendRedPacket(openid, data) {
    const { roomId, totalAmount, count, type = 'lucky', message = '' } = data;

    // 1. 参数校验
    if (!totalAmount || totalAmount < RED_PACKET_MIN_AMOUNT) {
        return { success: false, error: 'INVALID_AMOUNT', message: `红包金额不能少于 ${RED_PACKET_MIN_AMOUNT} O币` };
    }
    if (totalAmount > RED_PACKET_MAX_AMOUNT) {
        return { success: false, error: 'AMOUNT_TOO_LARGE', message: `红包金额不能超过 ${RED_PACKET_MAX_AMOUNT} O币` };
    }
    if (!count || count < 1) {
        return { success: false, error: 'INVALID_COUNT', message: '红包份数至少为 1' };
    }
    if (totalAmount < count * RED_PACKET_MIN_PER_PERSON) {
        return { success: false, error: 'AMOUNT_TOO_LOW', message: `每人至少 ${RED_PACKET_MIN_PER_PERSON} O币，请增加总金额` };
    }
    if (!['lucky', 'equal'].includes(type)) {
        return { success: false, error: 'INVALID_TYPE', message: '红包类型无效' };
    }

    // 2. 获取房间信息
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 3. 检查房间状态
    if (!RED_PACKET_ALLOWED_STATUSES.includes(room.status)) {
        return { success: false, error: 'INVALID_STATUS', message: '当前房间状态不能发红包' };
    }

    // 4. 检查用户是否在房间中
    const sender = room.members.find(m => m.openid === openid);
    if (!sender) {
        return { success: false, error: 'NOT_IN_ROOM', message: '你不在房间中' };
    }

    // 5. 检查今日发送次数
    const today = getTodayStr();
    const existingRedPackets = room.redPackets || [];
    const todaySentCount = existingRedPackets.filter(
        rp => rp.senderOpenid === openid && rp.date === today
    ).length;
    if (todaySentCount >= RED_PACKET_DAILY_LIMIT) {
        return { success: false, error: 'DAILY_LIMIT', message: `今日已发 ${RED_PACKET_DAILY_LIMIT} 个红包，明天再来吧` };
    }

    // 6. 检查是否有未完成的活跃红包
    const now = Date.now();
    const hasActiveRedPacket = existingRedPackets.some(
        rp => rp.status === 'active' && now < rp.expiresAt
    );
    if (hasActiveRedPacket) {
        return { success: false, error: 'ACTIVE_EXISTS', message: '上一个红包还没抢完呢' };
    }

    // 7. 扣除 O 币
    const pointsRes = await pointsCollection
        .where({ _openid: openid })
        .limit(1)
        .get();
    const userPoints = pointsRes.data.length > 0 ? pointsRes.data[0] : null;
    const currentBalance = userPoints ? (userPoints.balance || 0) : 0;

    if (currentBalance < totalAmount) {
        return {
            success: false,
            error: 'INSUFFICIENT_POINTS',
            message: `O币不足，需要 ${totalAmount} O币，当前余额 ${currentBalance}`,
            balance: currentBalance
        };
    }

    const newBalance = currentBalance - totalAmount;
    await pointsCollection.doc(userPoints._id).update({
        data: {
            balance: newBalance,
            totalSpent: (userPoints.totalSpent || 0) + totalAmount,
            updatedAt: db.serverDate()
        }
    });
    await recordTransaction(openid, 'spend', 'red_packet_send', totalAmount, newBalance, `发红包 -${totalAmount} O币`);

    // 8. 生成红包数据
    const rpId = 'rp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const redPacket = {
        id: rpId,
        senderOpenid: openid,
        senderNickname: sender.nickname || '饭搭子',
        senderAvatar: sender.avatarUrl || '',
        senderAvatarSeed: sender.avatarSeed || '',
        type: type,
        totalAmount: totalAmount,
        count: count,
        remaining: count,
        remainingAmount: totalAmount,
        message: message,
        grabbed: [],
        createdAt: now,
        expiresAt: now + RED_PACKET_EXPIRE_MS,
        date: today,
        status: 'active'
    };

    // 9. 写入房间数据 + 暂停倒计时
    const updateData = {
        redPackets: _.push(redPacket),
        updated_at: db.serverDate()
    };

    // 暂停当前倒计时（如果在投票/准备摇奖状态）
    if (room.status === 'VOTING' && !room.voteConfig?.pausedAt) {
        updateData['voteConfig.pausedAt'] = now;
    } else if (room.status === 'READY_TO_ROLL' && !room.rollConfig?.pausedAt) {
        updateData['rollConfig.pausedAt'] = now;
    }

    await roomsCollection.doc(roomId).update({ data: updateData });

    return {
        success: true,
        redPacketId: rpId,
        balance: newBalance,
        message: '红包发送成功！'
    };
}

/**
 * 抢红包
 * @param {string} openid - 抢红包的用户
 * @param {Object} data - { roomId, redPacketId }
 */
async function handleGrabRedPacket(openid, data) {
    const { roomId, redPacketId } = data;

    // 1. 获取房间
    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    // 2. 检查用户是否在房间中
    const grabber = room.members.find(m => m.openid === openid);
    if (!grabber) {
        return { success: false, error: 'NOT_IN_ROOM', message: '你不在房间中' };
    }

    // 3. 找到红包
    const redPackets = room.redPackets || [];
    const rpIndex = redPackets.findIndex(rp => rp.id === redPacketId);
    if (rpIndex === -1) {
        return { success: false, error: 'NOT_FOUND', message: '红包不存在' };
    }

    const rp = { ...redPackets[rpIndex] };

    // 4. 检查红包状态
    const now = Date.now();
    if (rp.status !== 'active') {
        return { success: false, error: 'FINISHED', message: '红包已抢完' };
    }

    // 5. 检查是否过期
    if (now >= rp.expiresAt) {
        // 触发过期处理
        await handleRedPacketExpire(roomId, room, rpIndex, rp);
        return { success: false, error: 'EXPIRED', message: '红包已过期' };
    }

    // 6. 检查是否已经抢过
    if (rp.grabbed.some(g => g.openid === openid)) {
        return { success: false, error: 'ALREADY_GRABBED', message: '你已经抢过了' };
    }

    // 7. 检查是否还有剩余
    if (rp.remaining <= 0) {
        return { success: false, error: 'EMPTY', message: '红包已抢完' };
    }

    // 8. 计算分配金额
    let amount = 0;
    if (rp.remaining === 1) {
        // 最后一份，拿走所有剩余
        amount = rp.remainingAmount;
    } else if (rp.type === 'equal') {
        // 平均分：整除，最后一份取余
        amount = Math.floor(rp.totalAmount / rp.count);
        // 确保至少 1
        amount = Math.max(amount, RED_PACKET_MIN_PER_PERSON);
    } else {
        // 拼手气：二倍均值法
        const avg = rp.remainingAmount / rp.remaining;
        const maxRand = Math.floor(avg * 2);
        amount = Math.max(RED_PACKET_MIN_PER_PERSON, Math.floor(Math.random() * maxRand));
        // 确保剩余份额每人至少 1
        const afterRemaining = rp.remainingAmount - amount;
        const afterCount = rp.remaining - 1;
        if (afterCount > 0 && afterRemaining < afterCount * RED_PACKET_MIN_PER_PERSON) {
            amount = rp.remainingAmount - afterCount * RED_PACKET_MIN_PER_PERSON;
        }
        amount = Math.max(RED_PACKET_MIN_PER_PERSON, amount);
    }

    // 9. 给用户加 O 币
    const pointsRes = await pointsCollection
        .where({ _openid: openid })
        .limit(1)
        .get();

    let newBalance = amount;
    if (pointsRes.data.length > 0) {
        const up = pointsRes.data[0];
        newBalance = (up.balance || 0) + amount;
        await pointsCollection.doc(up._id).update({
            data: {
                balance: newBalance,
                totalEarned: (up.totalEarned || 0) + amount,
                updatedAt: db.serverDate()
            }
        });
    } else {
        // 用户还没有 user_points 记录，创建一个
        await pointsCollection.add({
            data: {
                _openid: openid,
                balance: amount,
                totalEarned: amount,
                totalSpent: 0,
                checkInStreak: 0,
                lastCheckIn: '',
                createdAt: db.serverDate(),
                updatedAt: db.serverDate()
            }
        });
    }
    await recordTransaction(openid, 'earn', 'red_packet_grab', amount, newBalance,
        `抢到${rp.senderNickname}的红包 +${amount} O币`);

    // 10. 更新红包数据
    const grabRecord = {
        openid: openid,
        nickname: grabber.nickname || '饭搭子',
        avatar: grabber.avatarUrl || '',
        avatarSeed: grabber.avatarSeed || '',
        amount: amount,
        grabbedAt: now
    };

    const newRemaining = rp.remaining - 1;
    const newRemainingAmount = rp.remainingAmount - amount;
    const isFinished = newRemaining <= 0;

    // 构建更新
    const updateData = {
        updated_at: db.serverDate()
    };
    updateData[`redPackets.${rpIndex}.remaining`] = newRemaining;
    updateData[`redPackets.${rpIndex}.remainingAmount`] = newRemainingAmount;
    updateData[`redPackets.${rpIndex}.grabbed`] = _.push(grabRecord);

    if (isFinished) {
        updateData[`redPackets.${rpIndex}.status`] = 'finished';

        // 恢复倒计时
        if (room.status === 'VOTING' && room.voteConfig?.pausedAt) {
            const pausedDuration = now - room.voteConfig.pausedAt;
            const newStartTime = (room.voteConfig.startTime || 0) + pausedDuration;
            updateData['voteConfig.startTime'] = newStartTime;
            updateData['voteConfig.pausedAt'] = _.remove;
        } else if (room.status === 'READY_TO_ROLL' && room.rollConfig?.pausedAt) {
            const pausedDuration = now - room.rollConfig.pausedAt;
            const newStartTime = (room.rollConfig.startTime || 0) + pausedDuration;
            updateData['rollConfig.startTime'] = newStartTime;
            updateData['rollConfig.pausedAt'] = _.remove;
        }
    }

    await roomsCollection.doc(roomId).update({ data: updateData });

    return {
        success: true,
        amount: amount,
        isFinished: isFinished,
        balance: newBalance,
        message: `抢到 ${amount} O币！`
    };
}

/**
 * 处理红包过期（内部函数）
 */
async function handleRedPacketExpire(roomId, room, rpIndex, rp) {
    try {
        const refundAmount = rp.remainingAmount;
        const now = Date.now();

        // 退回剩余金额给发送者
        if (refundAmount > 0) {
            const pointsRes = await pointsCollection
                .where({ _openid: rp.senderOpenid })
                .limit(1)
                .get();

            if (pointsRes.data.length > 0) {
                const up = pointsRes.data[0];
                const newBalance = (up.balance || 0) + refundAmount;
                await pointsCollection.doc(up._id).update({
                    data: {
                        balance: newBalance,
                        totalEarned: (up.totalEarned || 0) + refundAmount,
                        updatedAt: db.serverDate()
                    }
                });
                await recordTransaction(rp.senderOpenid, 'earn', 'red_packet_refund', refundAmount, newBalance,
                    `红包过期退回 +${refundAmount} O币`);
            }
        }

        // 更新红包状态
        const updateData = {
            updated_at: db.serverDate()
        };
        updateData[`redPackets.${rpIndex}.status`] = 'expired';
        updateData[`redPackets.${rpIndex}.remaining`] = 0;
        updateData[`redPackets.${rpIndex}.remainingAmount`] = 0;

        // 恢复倒计时
        if (room.status === 'VOTING' && room.voteConfig?.pausedAt) {
            const pausedDuration = now - room.voteConfig.pausedAt;
            const newStartTime = (room.voteConfig.startTime || 0) + pausedDuration;
            updateData['voteConfig.startTime'] = newStartTime;
            updateData['voteConfig.pausedAt'] = _.remove;
        } else if (room.status === 'READY_TO_ROLL' && room.rollConfig?.pausedAt) {
            const pausedDuration = now - room.rollConfig.pausedAt;
            const newStartTime = (room.rollConfig.startTime || 0) + pausedDuration;
            updateData['rollConfig.startTime'] = newStartTime;
            updateData['rollConfig.pausedAt'] = _.remove;
        }

        await roomsCollection.doc(roomId).update({ data: updateData });
        console.log('[roomManager] Red packet expired, refunded:', { rpId: rp.id, refundAmount });
    } catch (err) {
        console.error('[roomManager] handleRedPacketExpire error:', err);
    }
}

/**
 * 获取红包详情
 * @param {string} openid
 * @param {Object} data - { roomId, redPacketId }
 */
async function handleGetRedPacketDetail(openid, data) {
    const { roomId, redPacketId } = data;

    const roomRes = await roomsCollection.doc(roomId).get();
    const room = roomRes.data;

    const redPackets = room.redPackets || [];
    const rp = redPackets.find(r => r.id === redPacketId);
    if (!rp) {
        return { success: false, error: 'NOT_FOUND', message: '红包不存在' };
    }

    // 找出手气最佳
    let bestLuck = null;
    if (rp.grabbed && rp.grabbed.length > 0) {
        bestLuck = rp.grabbed.reduce((best, g) => g.amount > best.amount ? g : best, rp.grabbed[0]);
    }

    return {
        success: true,
        redPacket: {
            id: rp.id,
            senderNickname: rp.senderNickname,
            senderAvatar: rp.senderAvatar,
            senderAvatarSeed: rp.senderAvatarSeed,
            type: rp.type,
            totalAmount: rp.totalAmount,
            count: rp.count,
            remaining: rp.remaining,
            message: rp.message,
            grabbed: rp.grabbed,
            status: rp.status,
            bestLuck: bestLuck
        }
    };
}

// ==========================================
// 主入口
// ==========================================
exports.main = async (event, context) => {
    const { action, data } = event;
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    console.log(`[roomManager] Action: ${action}, OpenID: ${openid}`);

    try {
        switch (action) {
            case 'create':
                return await handleCreate(openid, data || {});
            case 'join':
                return await handleJoin(openid, data || {});
            case 'syncMenu':
                return await handleSyncMenu(openid, data || {});
            case 'startRoll':
                return await handleStartRoll(openid, data || {});
            case 'showResult':
                return await handleShowResult(openid, data || {});
            case 'confirmResult':
                return await handleConfirmResult(openid, data || {});
            case 'leave':
                return handleLeave(openid, data);
            case 'getMyRooms':
                return handleGetMyRooms(openid, data);
            case 'getJoinedRooms':
                return handleGetJoinedRooms(openid, data);
            case 'getRoom':
                return handleGetRoom(openid, data || {});
            case 'deleteRoom':
                return await handleDeleteRoom(openid, data || {});
            case 'renameRoom':
                return await handleRenameRoom(openid, data || {});
            case 'rejoin':
                return await handleRejoin(openid, data || {});
            case 'resetRoom':
                return await handleResetRoom(openid, data || {});
            // 投票相关 actions
            case 'startVote':
                return await handleStartVote(openid, data || {});
            case 'submitVote':
                return await handleSubmitVote(openid, data || {});
            case 'endVote':
                return await handleEndVote(openid, data || {});
            case 'rollFromVote':
                return await handleRollFromVote(openid, data || {});
            case 'confirmTopOne':
                return await handleConfirmTopOne(openid, data || {});
            // 一起摇奖相关 actions
            case 'initiateRoll':
                return await handleInitiateRoll(openid, data || {});
            case 'confirmReady':
                return await handleConfirmReady(openid, data || {});
            case 'checkAndTriggerRoll':
                return await handleCheckAndTriggerRoll(openid, data || {});
            // 红包相关 actions
            case 'sendRedPacket':
                return await handleSendRedPacket(openid, data || {});
            case 'grabRedPacket':
                return await handleGrabRedPacket(openid, data || {});
            case 'getRedPacketDetail':
                return await handleGetRedPacketDetail(openid, data || {});
            default:
                return { success: false, error: 'UNKNOWN_ACTION', message: `未知操作: ${action}` };
        }
    } catch (err) {
        console.error('[roomManager] Error:', err);
        return { success: false, error: 'SERVER_ERROR', message: err.message };
    }
};
