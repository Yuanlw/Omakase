console.log('Index JS: start loading')
let listManager = null;
let storage = null;
let baseEngine = null;
let historyManager = null;
let decision = null;
let aiEngine = null;
let achievementManager = null;
let pointsManager = null;

try {
    listManager = require('../../utils/list-manager')
    console.log('Index JS: required listManager')
    storage = require('../../utils/storage')
    console.log('Index JS: required storage')
    baseEngine = require('../../utils/base-engine')
    console.log('Index JS: required baseEngine')
    historyManager = require('../../utils/history-manager')
    console.log('Index JS: required historyManager')
    decision = require('../../utils/decision')
    console.log('Index JS: required decision')
    aiEngine = require('../../utils/ai-engine')
    console.log('Index JS: required aiEngine')
    achievementManager = require('../../utils/achievement-manager')
    console.log('Index JS: required achievementManager')
    pointsManager = require('../../utils/points-manager')
    console.log('Index JS: required pointsManager')
} catch (e) {
    console.error('Index JS: require failed', e)
}

Page({
    data: {
        currentList: null,
        allLists: [],
        displayText: '',
        animationText: '',
        textClass: 'text-short', // Default class
        isAnimating: false,
        hasItems: false,
        shakeEnabled: true,
        vibrationEnabled: true,
        showListPicker: false,

        // 动画相关
        timer: null,
        showResultModal: false, // 新增结果弹窗控制
        displayIcon: '', // 新增展示图标
        impactClass: '', // 容器震动类
        flashClass: '',  // 闪光类

        // 短期记忆：本轮被拒绝的选项ID列表
        sessionExcludeIds: [],

        // v2.0 标签筛选
        showTagFilter: false,      // 标签筛选面板显示状态
        availableTags: [],         // 当前清单中可用的标签
        selectedTags: [],          // 用户选中的标签
        tagDisplayNames: {},       // 标签显示名称映射

        // 导航栏相关
        statusBarHeight: 20,
        navBarHeight: 44,
        menuButtonHeight: 32,
        menuButtonTop: 26,
        showDropdown: false, // 三点菜单下拉状态
        showActions: false, // 底部功能按钮展开状态

        // v2.0 场景模式
        scenarioMode: null, // 'home' | 'office' | 'economy' | null

        // v2.0 菜单分组
        customLists: [],
        presetLists: [],
        dragIndex: -1, // 拖拽中的项索引

        // v2.0 春节特别版
        springFestivalMenu: null, // 春节特别菜单
        showCityPicker: false, // 城市选择弹窗
        selectedCity: '' // 已选择的城市
    },

    onLoad: function (options) {
        console.log('== Index Page onLoad ==', options)

        // 获取系统信息，适配自定义导航栏
        const systemInfo = wx.getSystemInfoSync()
        const menuButtonInfo = wx.getMenuButtonBoundingClientRect()

        this.setData({
            statusBarHeight: systemInfo.statusBarHeight,
            navBarHeight: (menuButtonInfo.top - systemInfo.statusBarHeight) * 2 + menuButtonInfo.height,
            menuButtonHeight: menuButtonInfo.height,
            menuButtonTop: menuButtonInfo.top
        })

        if (!listManager || !storage) {
            console.error('CRITICAL: listManager or storage is null!')
            wx.showToast({
                title: '初始化失败,请重启',
                icon: 'none'
            })
            return
        }
        this.initData()

        // 裂变增长：处理邀请人参数
        const referrer = options.referrer || getApp().globalData.referrerOpenid
        if (referrer && pointsManager) {
            this._handleReferral(referrer)
        }
    },

    /**
     * 裂变增长：处理邀请关系绑定
     */
    async _handleReferral(referrerOpenid) {
        try {
            console.log('[Index] Binding referral:', referrerOpenid)
            const result = await pointsManager.bindReferral(referrerOpenid)
            if (result.success) {
                const reward = result.data.inviteeReward || 0
                wx.showToast({
                    title: `🎉 受邀奖励 +${reward} O币`,
                    icon: 'none',
                    duration: 2500
                })
                console.log('[Index] Referral bound successfully:', result.data)
            } else if (result.alreadyInvited) {
                console.log('[Index] User already invited, skipping')
            } else {
                console.log('[Index] Referral binding failed:', result.error)
            }
            // 清除 referrer 标记，避免重复绑定
            getApp().globalData.referrerOpenid = null
        } catch (err) {
            console.error('[Index] _handleReferral error:', err)
        }
    },

    onShow: function () {
        console.log('== Index Page onShow ==')
        // 每次显示页面时刷新数据，确保数据同步
        this.refreshData()

        if (!storage) {
            console.error('storage is null in onShow')
            return
        }

        // 读取设置
        const settings = storage.getSettings()
        this.setData({
            shakeEnabled: settings.shakeEnabled,
            vibrationEnabled: settings.vibrationEnabled
        })

        // 监听摇一摇
        if (this.data.shakeEnabled) {
            this.startAccelListen()
        }
    },

    onHide: function () {
        this.stopAccelListen()
    },

    onUnload: function () {
        this.stopAccelListen()
        if (this.data.timer) {
            clearInterval(this.data.timer)
        }
    },

    /**
     * 初始化数据
     */
    initData: function () {
        const lists = listManager.getAllLists()
        console.log('All lists:', lists)
        const currentList = listManager.getCurrentList()
        console.log('Current list:', currentList)

        // v2.0: 提取当前清单中的所有标签
        const tagSet = new Set()
        if (currentList && currentList.items) {
            currentList.items.forEach(item => {
                if (item.tags && Array.isArray(item.tags)) {
                    item.tags.forEach(tag => tagSet.add(tag))
                }
            })
        }
        const availableTags = Array.from(tagSet).sort()

        // 引入公共 Tag 映射
        const { TAG_DISPLAY_NAMES } = require('../../utils/constants');
        const { isPresetList, getSpringFestivalSpecialMenu, isSpringFestivalMenu } = require('../../data/preset-lists');

        // 分离自定义菜单和预设菜单
        const customLists = lists.filter(l => !isPresetList(l.id) && !isSpringFestivalMenu(l.id));
        const presetLists = lists.filter(l => isPresetList(l.id) && !isSpringFestivalMenu(l.id));

        // 获取春节特别版菜单（仅在春节期间显示）
        const springFestivalMenu = getSpringFestivalSpecialMenu();

        // 春节期间：如果春节菜单已配置城市，且当前不是春节菜单，自动切换
        let finalCurrentList = currentList;
        if (springFestivalMenu && springFestivalMenu.cityName && !springFestivalMenu.needsCity) {
            // 检查当前是否已经选择了春节菜单
            const isCurrentSpringFestival = currentList && currentList.id === springFestivalMenu.id;
            if (!isCurrentSpringFestival) {
                // 自动切换到春节菜单
                console.log('[Index] Spring Festival period, auto-selecting festival menu');
                storage.saveCurrentListId(springFestivalMenu.id);
                finalCurrentList = springFestivalMenu;
            }
        } else if (!springFestivalMenu && currentList && currentList.id === 'preset_spring_festival') {
            // 春节已结束，但当前菜单仍是春节特别版，自动切换到第一个可用菜单
            console.log('[Index] Spring Festival ended, resetting from festival menu');
            const normalLists = [...customLists, ...presetLists];
            if (normalLists.length > 0) {
                storage.saveCurrentListId(normalLists[0].id);
                finalCurrentList = normalLists[0];
            }
        }

        // 兜底：如果 finalCurrentList 仍为 null，重新初始化并强制选择第一个菜单
        if (!finalCurrentList) {
            console.log('[Index] No current list found, forcing re-init');
            listManager.initLists();
            const recoveredLists = listManager.getAllLists();
            if (recoveredLists.length > 0) {
                finalCurrentList = recoveredLists[0];
                storage.saveCurrentListId(recoveredLists[0].id);
            }
        }

        this.setData({
            allLists: lists,
            customLists: customLists,
            presetLists: presetLists,
            springFestivalMenu: springFestivalMenu, // 春节特别版菜单
            currentList: finalCurrentList,
            hasItems: finalCurrentList && finalCurrentList.items && finalCurrentList.items.filter(i => i.enabled).length > 0,
            availableTags: availableTags,
            tagDisplayNames: TAG_DISPLAY_NAMES,
            selectedTags: [],  // 切换清单时重置筛选
            scenarioMode: storage.getSettings().scenarioMode || null // v2.0: 加载场景模式
        })

        // Trigger AI Prefetch if enabled
        const settings = storage.getSettings()
        if (settings.useAI && currentList && currentList.items) {
            aiEngine.prefetchWeights(currentList.items);
        }
    },

    /**
     * 刷新数据
     */
    refreshData: function () {
        this.initData()
    },

    /**
     * 开始随机选择
     */
    onStartRandom: function (isRetry = false) {
        if (this.data.isAnimating) return

        // 如果不是重试，清空本轮排除列表（新的一轮开始）
        if (!isRetry) {
            this.setData({ sessionExcludeIds: [] })
        }

        const list = this.data.currentList
        if (!list || !list.items || list.items.length === 0) {
            wx.showToast({
                title: '请先添加选项',
                icon: 'none'
            })
            return
        }

        // v2.0: 先按启用状态过滤，再按标签过滤
        let validItems = list.items.filter(item => item.enabled)

        // 如果用户选择了标签，只保留包含任意选中标签的选项
        const selectedTags = this.data.selectedTags
        if (selectedTags && selectedTags.length > 0) {
            validItems = validItems.filter(item => {
                if (!item.tags || !Array.isArray(item.tags)) return false
                // 选项的标签与用户选择的标签有交集即可
                return item.tags.some(tag => selectedTags.includes(tag))
            })
        }

        if (validItems.length === 0) {
            wx.showToast({
                title: selectedTags.length > 0 ? '没有匹配的选项，请调整筛选' : '没有启用的选项',
                icon: 'none'
            })
            return
        }

        // Haptic Feedback on Start
        if (this.data.vibrationEnabled) {
            wx.vibrateShort({ type: 'heavy' })
        }

        this.setData({
            isAnimating: true,
            textClass: 'blur', // 运动模糊
            impactClass: '', // 重置震动
            flashClass: ''   // 重置闪光
        })

        // Animation Configuration
        let count = 0
        const initialInterval = 50
        const totalSteps = 50 // 再增加一点步数，拉长张力
        let currentInterval = initialInterval

        const runAnimationStep = () => {
            const index = Math.floor(Math.random() * validItems.length)
            const item = validItems[index]

            // 分阶段显示策略：
            // 前 70% 高速转动 -> 显示 Emoji (看不清，只有色彩晃动感)
            // 后 30% 减速 -> 显示文字 (让用户看清"要停在谁身上")
            const isSlowingDown = count > totalSteps * 0.7

            let displayContent
            if (isSlowingDown) {
                displayContent = item.name
            } else {
                displayContent = this.getIconForFood(item)
            }

            // 动态模糊逻辑：高速模糊，减速清晰
            let animClass = isSlowingDown ? '' : 'blur'
            animClass += ' ' + this.getTextLengthClass(isSlowingDown ? item.name : displayContent)

            this.setData({
                animationText: displayContent,
                textClass: animClass
            })


            // 齿轮感：每一步都轻微震动 (Tic)
            if (this.data.vibrationEnabled && count % 2 === 0) {
                wx.vibrateShort({ type: 'light' })
            }

            count++
            if (count >= totalSteps) {
                this.stopRandom(validItems)
            } else {
                // 指数型减速 w/ tail
                if (count > totalSteps * 0.6) {
                    currentInterval *= 1.15 // 减速更明显一点
                }
                setTimeout(runAnimationStep, currentInterval)
            }
        }

        runAnimationStep()
    },

    /**
     * 停止随机，展示结果
     */
    stopRandom: function (items) {
        const settings = storage.getSettings()
        let result = null;

        // v2.0: 优先从 AI 队列消费
        if (settings.useAI) {
            result = aiEngine.consumeNext(items, this.data.sessionExcludeIds);
            if (result) {
                console.log('[Index] Using AI recommendation:', result.name);
            } else {
                console.log('[Index] AI queue empty or not ready, fallback to Base');
            }
        }

        // 降级策略：BaseEngine + 加权随机
        if (!result) {
            const weightedItems = baseEngine.calculateWeights(items);
            result = decision.weightedRandomPick(weightedItems, this.data.sessionExcludeIds);
        }

        // 如果所有选项都被排除了，清空排除列表重新开始
        if (!result) {
            console.log('[Index] All items excluded, resetting session...');
            this.setData({ sessionExcludeIds: [] });
            const weightedItems = baseEngine.calculateWeights(items);
            result = decision.weightedRandomPick(weightedItems, []);
        }

        // 兜底：如果还是没有结果，随机选一个
        if (!result) {
            const finalIndex = Math.floor(Math.random() * items.length);
            result = items[finalIndex];
        }

        // 3. 记录历史
        historyManager.add(result);

        // 准备显示数据
        const icon = this.getIconForFood(result)
        const name = result.name

        this._pendingResult = {
            name: name,
            icon: icon,
            textClass: this.getTextLengthClass(name)
        }

        // === 核心修改：分阶段展示 ===

        // 阶段一：落地 (The Reveal)
        // 停止动画，在老虎机上直接显示文字结果，并播放回弹动画
        // 增加 'winner' 类来实现高亮/发光效果
        this.setData({
            isAnimating: false,
            // 此时 showResultModal 仍为 false，UI会显示 displayText
            displayText: name,
            displayIcon: icon,
            textClass: this.getTextLengthClass(name) + ' winner', // 触发 slotSlam 动画
            impactClass: 'impact-shake', // 触发容器剧烈震动
            flashClass: 'impact-flash'   // 触发白光闪烁
        })

        // 注入灵魂：重震动反馈 (Thud!)
        if (this.data.vibrationEnabled) {
            wx.vibrateShort({ type: 'heavy' })
            // iPhone Taptic Engine "success" 也是不错的选择
            // wx.vibrateShort({ type: 'success' }) 
        }

        // 阶段二：停顿 (The Pause)
        // 给用户 800ms 时间看清并确认"它停在这儿了"
        if (this.resultTimer) clearTimeout(this.resultTimer)

        this.resultTimer = setTimeout(() => {
            // 阶段三：出票 (The Receipt)
            // 弹出结果详情页
            this.setData({
                showResultModal: true
            })
            // 弹窗出来的轻微反馈
            if (this.data.vibrationEnabled) {
                wx.vibrateShort({ type: 'light' })
            }
        }, 800)
    },

    /**
     * 接受推荐结果（点击"好的"）
     */
    onAcceptResult: function () {
        // 更新历史记录为"接受"
        historyManager.updateLastAccepted(true)

        // 关闭弹窗，老虎机显示结果，清空本轮排除列表
        const pending = this._pendingResult
        this.setData({
            showResultModal: false,
            displayText: pending ? pending.name : this.data.displayText,
            displayIcon: pending ? pending.icon : this.data.displayIcon,
            sessionExcludeIds: []  // 接受结果后，下一轮重新开始
        })

        // v2.0: 触发成就检测
        if (achievementManager && pending) {
            const recentHistory = historyManager.getRecent(1);
            if (recentHistory && recentHistory.length > 0) {
                const newAchievements = achievementManager.recordDecision({
                    id: recentHistory[0].itemId,
                    name: pending.name
                });
                // 显示解锁提示
                if (newAchievements && newAchievements.length > 0) {
                    setTimeout(() => {
                        achievementManager.showUnlockToast(newAchievements[0]);
                    }, 500);
                }
            }
        }

        this._pendingResult = null
    },

    /**
     * 换一个（点击"换一个"）
     */
    onRetryRandom: function () {
        // 更新当前历史记录为"拒绝"
        historyManager.updateLastAccepted(false)

        // 将当前结果加入本轮排除列表
        const pending = this._pendingResult
        if (pending) {
            // 从历史记录中获取刚才的结果ID
            const recentHistory = historyManager.getRecent(1);
            if (recentHistory && recentHistory.length > 0) {
                const rejectedId = recentHistory[0].itemId;
                const newExcludeIds = [...this.data.sessionExcludeIds, rejectedId];
                this.setData({ sessionExcludeIds: newExcludeIds });
                console.log('[Index] Added to session exclude:', rejectedId, 'Total excluded:', newExcludeIds.length);
            }
        }

        // v2.0: 记录换一个次数，触发成就检测（选择困难症）
        if (achievementManager) {
            const newAchievements = achievementManager.recordReroll();
            if (newAchievements && newAchievements.length > 0) {
                setTimeout(() => {
                    achievementManager.showUnlockToast(newAchievements[0]);
                }, 300);
            }
        }

        // 关闭当前弹窗
        this.setData({ showResultModal: false })

        // 轻微震动反馈
        wx.vibrateShort({ type: 'light' })

        // 重新开始随机（标记为重试，不清空排除列表）
        setTimeout(() => {
            this.onStartRandom(true)  // isRetry = true
        }, 100)
    },

    /**
     * 关闭结果弹窗（点击遮罩层）
     */
    onCloseResultModal: function () {
        // 点击遮罩关闭时，视为接受
        this.onAcceptResult()
    },

    /**
     * 切换摇一摇功能
     */
    onToggleShake: function () {
        const newState = !this.data.shakeEnabled
        this.setData({ shakeEnabled: newState })
        storage.updateSetting('shakeEnabled', newState)

        if (newState) {
            this.startAccelListen()
            wx.showToast({ title: '摇一摇手机即可开始', icon: 'none' })
        } else {
            this.stopAccelListen()
            wx.showToast({ title: '摇一摇已关闭', icon: 'none' })
        }
    },

    /**
     * v2.0: 切换场景模式
     */
    onToggleScenarioMode: function (e) {
        const mode = e.currentTarget.dataset.mode || null;

        // 如果点击已选中的模式，则取消选择（切回随机）
        const newMode = (mode === this.data.scenarioMode) ? null : mode;

        this.setData({ scenarioMode: newMode });
        storage.updateSetting('scenarioMode', newMode);
    },

    /**
     * 开始监听加速度计（摇一摇）
     */
    startAccelListen: function () {
        wx.onAccelerometerChange((res) => {
            // 三种情况不响应摇一摇：
            // 1. 摇一摇功能已关闭
            // 2. 老虎机正在转动
            // 3. 结果弹窗正在显示（关键！防止弹窗下老虎机继续转动）
            if (!this.data.shakeEnabled || this.data.isAnimating || this.data.showResultModal) return

            if (Math.abs(res.x) > 1 || Math.abs(res.y) > 1) {
                // 简单的防抖动
                const now = Date.now()
                if (now - (this.lastShakeTime || 0) > 2000) {
                    this.lastShakeTime = now
                    this.onStartRandom()
                    wx.vibrateShort()
                }
            }
        })
    },

    stopAccelListen: function () {
        wx.offAccelerometerChange()
    },

    /**
     * 显示清单选择器
     */
    onSwitchList: function () {
        this.setData({ showListPicker: true })
    },

    /**
     * 关闭清单选择器
     */
    onCloseListPicker: function () {
        this.setData({ showListPicker: false })
    },

    /**
     * 选择清单
     */
    onSelectList: function (e) {
        const id = e.currentTarget.dataset.id
        if (!this.data.currentList || id !== this.data.currentList.id) {
            listManager.setCurrentList(id)
            this.initData()
        }
        this.onCloseListPicker()
    },

    /**
     * 创建新菜单
     */
    onCreateList: function () {
        wx.showModal({
            title: '新建菜单',
            editable: true,
            placeholderText: '请输入菜单名称',
            success: (res) => {
                if (res.confirm && res.content && res.content.trim()) {
                    const name = res.content.trim()
                    if (name.length > 20) {
                        wx.showToast({ title: '名称最多20个字', icon: 'none' })
                        return
                    }
                    // 创建新清单
                    const newList = listManager.createList(name)
                    // 设置为当前清单
                    listManager.setCurrentList(newList.id)
                    // 刷新数据
                    this.initData()
                    // 关闭选择器
                    this.onCloseListPicker()
                    // 跳转到编辑页
                    wx.navigateTo({
                        url: `/pages/edit/edit?id=${newList.id}`
                    })
                }
            }
        })
    },

    /**
     * 编辑当前清单
     */
    onEditList: function () {
        if (this.data.currentList) {
            wx.navigateTo({
                url: `/pages/edit/edit?id=${this.data.currentList.id}`
            })
        }
    },

    /**
     * 切换三点菜单
     */
    onToggleMenu: function () {
        this.setData({
            showDropdown: !this.data.showDropdown
        })
    },

    /**
     * 切换底部功能按钮展开/收起
     */
    onToggleActions: function () {
        const newState = !this.data.showActions
        this.setData({
            showActions: newState
        })

        // 展开后3秒自动收回
        if (newState) {
            if (this.autoCollapseTimer) {
                clearTimeout(this.autoCollapseTimer)
            }
            this.autoCollapseTimer = setTimeout(() => {
                this.setData({ showActions: false })
            }, 3000)
        }
    },

    /**
     * 关闭下拉菜单
     */
    onCloseDropdown: function () {
        this.setData({
            showDropdown: false
        })
    },

    /**
     * 打开设置页
     */
    onOpenSettings: function () {
        this.setData({ showDropdown: false })
        wx.navigateTo({
            url: '/pages/settings/settings'
        })
    },

    /**
     * 进入饭搭子模式
     */
    onEnterMultiMode: function () {
        wx.navigateTo({
            url: '/pages/multi-lobby/multi-lobby'
        })
    },

    // ========== v2.0 菜单拖拽排序 ==========

    /**
     * 开始拖拽
     */
    onStartDrag: function (e) {
        const index = e.currentTarget.dataset.index;
        this.setData({ dragIndex: index });
        wx.vibrateShort({ type: 'light' }); // 触感反馈
    },

    /**
     * 拖拽移动（简化版：基于上下方向判断）
     */
    onDragMove: function (e) {
        // 简化实现：在 touchend 时处理位置交换
    },

    /**
     * 结束拖拽 - 弹出操作菜单
     */
    onDragEnd: function (e) {
        const dragIndex = this.data.dragIndex;
        if (dragIndex < 0) return;

        const customLists = this.data.customLists;
        if (customLists.length <= 1) {
            this.setData({ dragIndex: -1 });
            return;
        }

        // 弹出操作菜单让用户选择移动方向
        const itemName = customLists[dragIndex].name;
        const actions = [];
        if (dragIndex > 0) actions.push('上移');
        if (dragIndex < customLists.length - 1) actions.push('下移');
        actions.push('置顶');

        wx.showActionSheet({
            itemList: actions,
            success: (res) => {
                const action = actions[res.tapIndex];
                this._reorderList(dragIndex, action);
            },
            complete: () => {
                this.setData({ dragIndex: -1 });
            }
        });
    },

    /**
     * 执行列表重排序
     */
    _reorderList: function (fromIndex, action) {
        const { isPresetList } = require('../../data/preset-lists');
        let lists = [...this.data.allLists];

        // 找到自定义列表在 allLists 中的实际索引
        const customLists = lists.filter(l => !isPresetList(l.id));
        const presetLists = lists.filter(l => isPresetList(l.id));

        const item = customLists[fromIndex];
        customLists.splice(fromIndex, 1);

        let toIndex = fromIndex;
        if (action === '上移') {
            toIndex = fromIndex - 1;
        } else if (action === '下移') {
            toIndex = fromIndex + 1;
        } else if (action === '置顶') {
            toIndex = 0;
        }

        customLists.splice(toIndex, 0, item);

        // 重新合并：自定义在前，预设在后
        const newLists = [...customLists, ...presetLists];

        // 保存并更新
        storage.saveLists(newLists);
        this.setData({
            allLists: newLists,
            customLists: customLists,
            presetLists: presetLists
        });
    },

    stopPropagation: function () {
        // 阻止冒泡
    },

    // ========== 春节特别版菜单 ==========

    /**
     * 选择春节特别版菜单
     */
    onSelectSpringFestivalMenu: function () {
        const menu = this.data.springFestivalMenu;
        if (!menu) return;

        // 如果需要选择城市，打开城市选择弹窗
        if (menu.needsCity) {
            this.setData({
                showCityPicker: true,
                showListPicker: false
            });
            return;
        }

        // 已有城市数据，直接使用菜单
        this.useSpringFestivalMenu(menu);
    },

    /**
     * 使用春节特别版菜单
     */
    useSpringFestivalMenu: function (menu) {
        // 设置为当前菜单
        this.setData({
            currentList: menu,
            hasItems: menu.items && menu.items.filter(i => i.enabled !== false).length > 0,
            showListPicker: false
        });

        // 保存选择
        try {
            wx.setStorageSync('currentListId', menu.id);
        } catch (e) {
            console.error('[Index] Save current list failed:', e);
        }

        wx.showToast({
            title: menu.cityName ? `已切换到${menu.cityName}年味` : '已切换到家乡年味',
            icon: 'none'
        });
    },

    /**
     * 点击城市标签，修改城市
     */
    onChangeCityTap: function () {
        this.setData({
            showCityPicker: true,
            showListPicker: false
        });
    },

    /**
     * 关闭城市选择弹窗
     */
    onCloseCityPicker: function () {
        this.setData({ showCityPicker: false });
    },

    /**
     * 城市选择成功回调
     */
    onCityInputSuccess: function (e) {
        const { data, fromCache } = e.detail;
        console.log('[Index] City input success:', data);

        // 刷新春节菜单数据
        this.initData();

        // 获取更新后的春节菜单
        const { getSpringFestivalSpecialMenu } = require('../../data/preset-lists');
        const updatedMenu = getSpringFestivalSpecialMenu();

        if (updatedMenu) {
            this.useSpringFestivalMenu(updatedMenu);
        }

        // 关闭弹窗
        this.setData({
            showCityPicker: false,
            selectedCity: data.cityName
        });

        if (!fromCache) {
            wx.showToast({
                title: `已获取${data.cityName}美食`,
                icon: 'success'
            });
        }
    },

    /**
     * 城市选择失败回调
     */
    onCityInputError: function (e) {
        console.error('[Index] City input error:', e.detail);
        wx.showToast({
            title: e.detail.error || '获取失败，请重试',
            icon: 'none'
        });
    },

    /**
     * 用户点击右上角分享
     */
    onShareAppMessage: function () {
        // v2.0: 记录分享，触发成就检测
        if (achievementManager) {
            const newAchievements = achievementManager.recordShare();
            if (newAchievements && newAchievements.length > 0) {
                setTimeout(() => {
                    achievementManager.showUnlockToast(newAchievements[0]);
                }, 500);
            }
        }

        // 裂变增长：分享链接携带邀请人标识
        const myOpenid = getApp().globalData.myOpenid
        const path = myOpenid
            ? `/pages/index/index?referrer=${myOpenid}`
            : '/pages/index/index'

        return {
            title: '今天吃什么？点一下，Omakase 3秒帮你决定！',
            path: path,
            imageUrl: '/images/share-card.png'
        }
    },

    /**
     * 根据食物选项获取图标
     * @param {Object|string} itemOrName - 选项对象或名称 string
     */
    getIconForFood: function (itemOrName) {
        // 如果有自定义图标，直接使用
        if (typeof itemOrName === 'object' && itemOrName.icon) {
            return itemOrName.icon
        }

        const name = typeof itemOrName === 'string' ? itemOrName : itemOrName.name

        const iconMap = {
            // 面食类
            '面': '🍜', '粉': '🍜', '拉面': '🍜', '乌冬': '🍜', '小面': '🍜',
            '刀削面': '🍜', '热干面': '🍜', '炸酱面': '🍜', '意面': '🍝', '烩面': '🍜', '米粉': '🍜', '螺蛳粉': '🍜',
            // 米饭类
            '饭': '🍚', '米': '🍚', '便当': '🍱', '盖浇': '🍛', '炒饭': '🍛',
            '煲仔饭': '🍲', '黄焖鸡': '🍲', '自助': '🍽️', '称重': '⚖️',
            // 火锅/烫类
            '火锅': '🍲', '锅': '🍲', '冒菜': '🍲', '麻辣烫': '🍲', '串串': '🍢',
            // 烧烤类
            '烧烤': '🍢', '串': '🍢', '烤肉': '🥩', '手抓肉': '🍖', '羊肉': '🍖',
            // 中式菜肴
            '炒菜': '🥘', '家常菜': '🥘', '川菜': '🌶️', '湘菜': '🌶️', '粤菜': '🥘',
            // 汤/粥
            '汤': '🥣', '粥': '🥣', '炖': '🍲',
            // 快餐类
            '汉堡': '🍔', '麦当劳': '🍔', '肯德基': '🍗', '炸鸡': '🍗',
            '沙县': '🥟', '披萨': '🍕',
            // 日韩料理
            '寿司': '🍣', '日料': '🍱', '刺身': '🐟', '韩餐': '🍲', '韩式': '🍲',
            // 西餐
            '西餐': '🥩', '牛排': '🥩',
            // 轻食沙拉
            '沙拉': '🥗', '轻食': '🥗', '凉菜': '🥗', '鸡胸肉': '🍗',
            '三明治': '🥪', '全麦': '🍞', '蔬菜汤': '🥣',
            // 甜品饮料
            '面包': '🍞', '蛋糕': '🍰', '甜点': '🧁', '甜品': '🧁', '下午茶': '☕',
            '奶茶': '🧋', '咖啡': '☕', '果汁': '🍹', '可乐': '🥤', '酸奶': '🥛',
            // 肉类海鲜
            '肉': '🥩', '鱼': '🐟', '海鲜': '🦞', '虾': '🦐', '蟹': '🦀',
            // 中式点心
            '饺子': '🥟', '混沌': '🥟', '包子': '🥯',
            // 口味菜系
            '麻辣': '🌶️', '川菜': '🌶️', '湘菜': '🌶️', '粤菜': '🍲',
            // 水果甜品
            '水果': '🍎', '冰淇淋': '🍦', '雪糕': '🍦',
            // 小食
            '薯条': '🍟'
        }

        // 1. 完全匹配
        // if (iconMap[name]) return iconMap[name]

        // 2. 关键词匹配 (遍历Map的key)
        for (let key in iconMap) {
            if (name.includes(key)) {
                return iconMap[key]
            }
        }

        // 3. 默认图标
        return '😋'
    },

    /**
     * 根据文本长度获取CSS类名
     */
    getTextLengthClass: function (text) {
        if (!text) return 'text-len-3' // Default
        const len = text.length
        // Return class based on exact length, e.g., 'text-len-4'
        // Max limit is 12 mostly, but safeguard for older data
        if (len <= 12) {
            return `text-len-${len}`
        }
        return 'text-len-12' // Fallback for >12
    },

    // ========== v2.0 标签筛选 ==========

    /**
     * 打开标签筛选面板
     */
    onOpenTagFilter: function () {
        this.setData({ showTagFilter: true })
    },

    /**
     * 关闭标签筛选面板
     */
    onCloseTagFilter: function () {
        this.setData({ showTagFilter: false })
    },

    /**
     * 切换标签选中状态
     */
    onToggleTag: function (e) {
        const tag = e.currentTarget.dataset.tag
        const selectedTags = [...this.data.selectedTags]
        const index = selectedTags.indexOf(tag)

        if (index > -1) {
            selectedTags.splice(index, 1)  // 取消选中
        } else {
            selectedTags.push(tag)  // 选中
        }

        this.setData({ selectedTags })
        console.log('[TagFilter] Selected tags:', selectedTags)
    },

    /**
     * 清空所有标签筛选
     */
    onClearTags: function () {
        this.setData({ selectedTags: [] })
    },

    /**
     * 确认标签筛选并关闭面板
     */
    onConfirmTagFilter: function () {
        this.setData({ showTagFilter: false })
        // 如果 AI 开启，触发重新预加载（带标签过滤的列表）
        const settings = storage.getSettings()
        if (settings.useAI) {
            const filteredItems = this._getFilteredItems()
            if (filteredItems.length > 0) {
                aiEngine.clearCache()
                aiEngine.prefetchWeights(filteredItems)
            }
        }
    },

    /**
     * 获取筛选后的有效选项列表
     */
    _getFilteredItems: function () {
        const list = this.data.currentList
        if (!list || !list.items) return []

        let items = list.items.filter(item => item.enabled)
        const selectedTags = this.data.selectedTags

        if (selectedTags && selectedTags.length > 0) {
            items = items.filter(item => {
                if (!item.tags || !Array.isArray(item.tags)) return false
                return item.tags.some(tag => selectedTags.includes(tag))
            })
        }

        return items
    }
})
