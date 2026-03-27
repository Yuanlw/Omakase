// pages/settings/settings.js
const storage = require('../../utils/storage')
const share = require('../../utils/share')
const listManager = require('../../utils/list-manager')
const AvatarLib = require('../../utils/avatar-lib')
const pointsManager = require('../../utils/points-manager')
const subscriptionManager = require('../../utils/subscription-manager')

Page({
    /**
     * 页面的初始数据
     */
    data: {
        // 用户资料
        userInfo: {
            nickName: '',
            avatarUrl: '',
            openId: '',
            source: 'manual'
        },
        showNicknameModal: false,
        nicknameInput: '',

        // 个人资料引导弹窗
        showProfileGuide: false,
        guideAvatarUrl: '',
        guideNickname: '',

        settings: {
            vibrationEnabled: true,
            shakeEnabled: true,
            useAI: false,
            aiConfig: {
                mode: 'official',
                provider: 'deepseek',
                customModel: '',
                customKey: '',
                customUrl: ''
            },
            defaultPlatform: 'meituan'
        },
        showImportModal: false,
        importCode: '',
        showAboutModal: false,
        showFeedModal: false,
        feedCode: '',
        feedCodeCopied: false,
        feedResult: { emoji: '🍗', name: '一个大鸡腿', desc: '加餐加餐' },
        feedOptions: [
            { emoji: '☕️', name: '一杯冰美式', desc: '提神醒脑' },
            { emoji: '🍗', name: '一个大鸡腿', desc: '加餐加餐' },
            { emoji: '🍰', name: '一块小蛋糕', desc: '甜份补给' },
            { emoji: '🍜', name: '一碗热拉面', desc: '碳水快乐' },
            { emoji: '🔋', name: '一节五号电池', desc: '鼠标没电了' },
            { emoji: '⚡', name: '服务器电费', desc: '为了爱发电' }
        ],

        // O 币相关
        pointsBalance: 0,
        pointsStreak: 0,
        hasCheckedIn: false,
        isCheckingIn: false,
        isLoadingPoints: true,
        showOcoinGuide: false,

        // 邀请好友统计
        inviteStats: {
            totalInvited: 0,
            totalReward: 0,
            nextMilestone: null
        },

        // 饮食周报订阅
        weeklyReportStatus: 'none',
        weeklyReportDaysLeft: 0,
        weeklyReportUnread: 0
    },

    /**
     * 生命周期函数--监听页面加载
     */
    onLoad: function () {
        this.loadSettings()
    },

    /**
     * 生命周期函数--监听页面显示
     */
    onShow: function () {
        this.loadSettings()
        this.loadPointsData()
        this.loadInviteStats()
        this.loadSubscriptionStatus()
    },

    /**
     * 加载 O 币数据（异步，不阻塞 UI）
     */
    loadPointsData: async function () {
        this.setData({ isLoadingPoints: true })
        try {
            const data = await pointsManager.getBalance()
            // 判断今日是否已签到
            // 直接使用本地时间的年月日，避免时区偏移计算错误
            const now = new Date()
            const y = now.getFullYear()
            const m = String(now.getMonth() + 1).padStart(2, '0')
            const d = String(now.getDate()).padStart(2, '0')
            const today = `${y}-${m}-${d}`
            // 兼容 lastCheckIn 可能带时间戳的情况（如 "2026-02-10T..."）
            const lastCheckIn = (data.lastCheckIn || '').substring(0, 10)
            const hasCheckedIn = lastCheckIn === today

            console.log('[Settings] checkIn status:', { lastCheckIn: data.lastCheckIn, today, hasCheckedIn })

            this.setData({
                pointsBalance: data.balance || 0,
                pointsStreak: data.checkInStreak || 0,
                hasCheckedIn: hasCheckedIn,
                isLoadingPoints: false
            })
        } catch (err) {
            console.error('[Settings] loadPointsData error:', err)
            this.setData({ isLoadingPoints: false })
        }
    },

    /**
     * 加载邀请统计数据
     */
    loadInviteStats: async function () {
        try {
            const stats = await pointsManager.getInviteStats()
            this.setData({ inviteStats: stats })
            console.log('[Settings] Invite stats loaded:', stats)
        } catch (err) {
            console.error('[Settings] loadInviteStats error:', err)
        }
    },

    /**
     * 打开交易记录页
     */
    onOpenTransactions: function () {
        wx.navigateTo({
            url: '/pages/transactions/transactions'
        })
    },

    /**
     * 每日签到
     */
    onCheckIn: async function () {
        if (this.data.hasCheckedIn || this.data.isCheckingIn) return

        this.setData({ isCheckingIn: true })
        try {
            const result = await pointsManager.checkIn()
            if (result.success) {
                this.setData({
                    pointsBalance: result.data.balance,
                    pointsStreak: result.data.streak,
                    hasCheckedIn: true,
                    isCheckingIn: false
                })
                wx.showToast({
                    title: result.data.message,
                    icon: 'none',
                    duration: 2000
                })
                wx.vibrateShort({ type: 'medium' })
            } else {
                this.setData({ isCheckingIn: false })
                if (result.error === 'ALREADY_CHECKED_IN') {
                    this.setData({ hasCheckedIn: true })
                    wx.showToast({ title: '今天已签到啦！', icon: 'none' })
                } else {
                    wx.showToast({ title: result.message || '签到失败', icon: 'none' })
                }
            }
        } catch (err) {
            console.error('[Settings] checkIn error:', err)
            this.setData({ isCheckingIn: false })
            wx.showToast({ title: '签到失败，请稍后重试', icon: 'none' })
        }
    },

    /**
     * 展开/收起 O 币说明
     */
    onToggleOcoinGuide: function () {
        this.setData({ showOcoinGuide: !this.data.showOcoinGuide })
    },

    /**
     * 加载设置
     */
    loadSettings: function () {
        const settings = storage.getSettings()
        const userInfo = storage.getUserInfo()
        this.setData({
            settings: settings,
            userInfo: userInfo
        })
    },

    /**
     * 切换震动反馈
     */
    onToggleVibration: function (e) {
        const enabled = e.detail.value
        storage.updateSetting('vibrationEnabled', enabled)
        this.setData({
            'settings.vibrationEnabled': enabled
        })

        if (enabled) {
            wx.vibrateShort({ type: 'light' })
        }
    },

    /**
     * 切换摇一摇
     */
    onToggleShake: function (e) {
        const enabled = e.detail.value
        storage.updateSetting('shakeEnabled', enabled)
        this.setData({
            'settings.shakeEnabled': enabled
        })
    },

    /**
     * 切换 AI 模式
     */
    onToggleAI: function (e) {
        const enabled = e.detail.value
        storage.updateSetting('useAI', enabled)
        this.setData({
            'settings.useAI': enabled
        })

        if (enabled) {
            wx.showToast({
                title: 'AI 引擎已启动',
                icon: 'none'
            })
        }
    },

    /**
     * 切换 AI 模式来源 (官方/自定义)
     */
    onStrategyChange: function (e) {
        // 从 data-mode 属性获取值 (bindtap 事件)
        const mode = e.currentTarget.dataset.mode;
        if (!mode) return; // 防御性检查
        const newConfig = { ...this.data.settings.aiConfig, mode: mode };
        this._updateAIConfig(newConfig);
    },

    /**
     * 输入配置信息
     */
    onInputUrl: function (e) {
        const val = e.detail.value;
        const newConfig = { ...this.data.settings.aiConfig, customUrl: val };
        this._updateAIConfig(newConfig);
    },
    onInputKey: function (e) {
        const val = e.detail.value;
        const newConfig = { ...this.data.settings.aiConfig, customKey: val };
        this._updateAIConfig(newConfig);
    },
    onInputModel: function (e) {
        const val = e.detail.value;
        const newConfig = { ...this.data.settings.aiConfig, customModel: val };
        this._updateAIConfig(newConfig);
    },

    /**
     * 内部方法：统一更新 aiConfig 并保存
     */
    _updateAIConfig: function (newConfig) {
        this.setData({
            'settings.aiConfig': newConfig
        });
        storage.updateSetting('aiConfig', newConfig);
    },

    /**
     * 快速填充预设
     */
    onFillPreset: function (e) {
        const provider = e.currentTarget.dataset.provider;
        let preset = {};

        switch (provider) {
            case 'deepseek':
                preset = {
                    customUrl: 'https://api.deepseek.com',
                    customModel: 'deepseek-chat'
                };
                break;
            case 'aliyun': // Qwen
                preset = {
                    customUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
                    customModel: 'qwen-turbo'
                };
                break;
            case 'zhipu': // GLM
                preset = {
                    customUrl: 'https://open.bigmodel.cn/api/paas/v4/',
                    customModel: 'glm-4'
                };
                break;
        }

        if (preset.customUrl) {
            const newConfig = {
                ...this.data.settings.aiConfig,
                ...preset,
                mode: 'custom' // 强制切到自定义以显示填入的值
            };
            this._updateAIConfig(newConfig);
            wx.showToast({ title: '已填充预设', icon: 'none' });
        }
    },

    /**
     * 选择默认平台
     */
    onSelectPlatform: function (e) {
        const platform = e.currentTarget.dataset.platform
        storage.updateSetting('defaultPlatform', platform)
        this.setData({
            'settings.defaultPlatform': platform
        })

        wx.showToast({
            title: '已设置',
            icon: 'success'
        })
    },

    /**
     * 打开历史记录页面
     */
    onOpenHistory: function () {
        wx.navigateTo({
            url: '/pages/history/history'
        })
    },

    /**
     * v2.0: 打开成就页面
     */
    onOpenAchievements: function () {
        wx.navigateTo({
            url: '/pages/achievements/achievements'
        })
    },

    /**
     * v2.0: 打开数据洞察页面
     */
    onOpenStats: function () {
        wx.navigateTo({
            url: '/pages/stats/stats'
        })
    },

    /**
     * 打开饮食周报页面
     */
    onOpenWeeklyReport: function () {
        wx.navigateTo({
            url: '/pages/weekly-report/weekly-report'
        })
    },

    /**
     * 加载订阅状态
     */
    loadSubscriptionStatus: async function () {
        try {
            const status = await subscriptionManager.getStatus()
            this.setData({
                weeklyReportStatus: status.status || 'none',
                weeklyReportDaysLeft: status.daysLeft || 0,
                weeklyReportUnread: status.unreadCount || 0
            })
        } catch (err) {
            console.error('[Settings] loadSubscriptionStatus error:', err)
        }
    },

    /**
     * 显示导入弹窗
     */
    onImportByCode: function () {
        this.setData({
            showImportModal: true,
            importCode: ''
        })
    },

    /**
     * 关闭导入弹窗
     */
    onCloseImportModal: function () {
        this.setData({
            showImportModal: false,
            importCode: ''
        })
    },

    /**
     * 输入分享码
     */
    onInputImportCode: function (e) {
        this.setData({
            importCode: e.detail.value.toUpperCase()
        })
    },

    /**
     * 确认导入
     */
    onConfirmImport: function () {
        const code = this.data.importCode.trim()

        if (code.length !== 6) {
            wx.showToast({
                title: '请输入6位分享码',
                icon: 'none'
            })
            return
        }

        wx.showLoading({ title: '导入中...' })

        share.getShare(code)
            .then((data) => {
                wx.hideLoading()

                // 创建新清单
                const newList = listManager.createList(
                    data.listData.name,
                    data.listData.items,
                    data.listData.description
                )

                // 记录保存
                share.saveShare(code).catch(() => { })

                wx.showModal({
                    title: '导入成功',
                    content: `已导入清单「${data.listData.name}」`,
                    showCancel: false,
                    success: () => {
                        this.setData({ showImportModal: false })
                    }
                })
            })
            .catch((err) => {
                wx.hideLoading()
                wx.showToast({
                    title: '分享码无效或已过期',
                    icon: 'none'
                })
                console.error('导入失败:', err)
            })
    },

    /**
     * 清空数据
     */
    onClearData: function () {
        wx.showModal({
            title: '确认清空',
            content: '这将清空所有自定义清单和设置，预设清单会被保留。确定要继续吗？',
            confirmColor: '#FF4D4F',
            success: (res) => {
                if (res.confirm) {
                    // 清空存储
                    storage.clearAllStorage()

                    // 重新初始化
                    listManager.initLists()
                    this.loadSettings()

                    wx.showToast({
                        title: '已清空',
                        icon: 'success'
                    })
                }
            }
        })
    },

    /**
     * 关于页面
     */
    onAbout: function () {
        this.setData({ showAboutModal: true })
    },

    /**
     * 关闭关于弹窗
     */
    onCloseAboutModal: function () {
        this.setData({ showAboutModal: false })
    },

    /**
     * 打开隐私政策
     */
    onOpenPrivacyPolicy: function () {
        wx.openPrivacyContract({
            fail: (err) => {
                console.error('打开隐私协议失败:', err)
                wx.showToast({
                    title: '请在小程序后台配置隐私协议',
                    icon: 'none'
                })
            }
        })
    },

    /**
     * 打开用户协议
     * 注意：微信小程序没有单独的用户协议接口，可以跳转到隐私协议或自定义webview
     */
    onOpenUserAgreement: function () {
        // 使用隐私协议作为用户协议入口
        wx.openPrivacyContract({
            fail: (err) => {
                console.error('打开用户协议失败:', err)
                wx.showToast({
                    title: '请在小程序后台配置隐私协议',
                    icon: 'none'
                })
            }
        })
    },

    // ========== 个人资料相关 ==========

    /**
     * 点击个人资料卡片
     * 检查是否需要引导完善资料
     */
    onProfileCardTap: function () {
        const { userInfo } = this.data
        const hasAvatar = !!userInfo.avatarUrl
        const hasNickname = !!userInfo.nickName

        if (hasAvatar && hasNickname) {
            // 已完整，显示操作菜单
            wx.showActionSheet({
                itemList: ['更换头像 (随机)', '更换头像 (微信)', '修改昵称'],
                success: (res) => {
                    if (res.tapIndex === 0) {
                        this.onRandomizeAvatar()
                    } else if (res.tapIndex === 1) {
                        // 重新打开引导弹窗以使用微信头像
                        this.setData({
                            showProfileGuide: true,
                            guideAvatarUrl: userInfo.avatarUrl || '',
                            guideNickname: userInfo.nickName || ''
                        })
                    } else if (res.tapIndex === 2) {
                        this.setData({
                            showNicknameModal: true,
                            nicknameInput: userInfo.nickName
                        })
                    }
                }
            })
        } else {
            // 未完整，打开引导弹窗
            this.setData({
                showProfileGuide: true,
                guideAvatarUrl: userInfo.avatarUrl || '',
                guideNickname: userInfo.nickName || ''
            })
        }
    },

    /**
     * 随机生成头像
     */
    onRandomizeAvatar: function () {
        const seed = AvatarLib.generateSeed()
        const userInfo = { ...this.data.userInfo, avatarSeed: seed }
        // If user explicitly randomizes, we might want to clear avatarUrl to show the generated one?
        // Yes, if avatarUrl exists, it takes precedence in UserAvatar component.
        // So we should clear avatarUrl if the user wants to use the generated one.
        // But maybe we should ask? Or just clear it.
        // Let's clear avatarUrl so the generated, randomized avatar shows up.
        // But wait, if they have a real avatar, maybe they just want to change the seed for fallback?
        // Usually "Randomize" implies "I want to use a random generated avatar".
        userInfo.avatarUrl = ''

        // 同时更新昵称（增加趣味性）
        const newNickname = AvatarLib.getNickname(seed)
        userInfo.nickName = newNickname

        this.setData({ userInfo: userInfo })
        storage.saveUserInfo(userInfo)
        storage.syncUserInfoToCloud(userInfo) // 同步到云端
        wx.showToast({ title: '已更新头像', icon: 'none' })
    },

    /**
     * 引导弹窗 - 选择头像
     * 选择后需要上传到云存储获取永久 URL
     */
    onGuideChooseAvatar: async function (e) {
        const tempFilePath = e.detail.avatarUrl
        if (!tempFilePath) return

        // 先显示临时头像（即时反馈）
        this.setData({ guideAvatarUrl: tempFilePath })

        // 上传到云存储获取永久 URL
        wx.showLoading({ title: '上传头像...' })
        try {
            const cloudPath = `avatars/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
            const uploadRes = await wx.cloud.uploadFile({
                cloudPath: cloudPath,
                filePath: tempFilePath
            })

            if (uploadRes.fileID) {
                // 获取可访问的 HTTPS URL
                const urlRes = await wx.cloud.getTempFileURL({
                    fileList: [uploadRes.fileID]
                })
                const httpsUrl = urlRes.fileList[0]?.tempFileURL || uploadRes.fileID

                console.log('[Settings] Avatar uploaded:', httpsUrl)
                this.setData({ guideAvatarUrl: httpsUrl })
            }
            wx.hideLoading()
        } catch (err) {
            wx.hideLoading()
            console.error('[Settings] Avatar upload failed:', err)
            wx.showToast({ title: '头像上传失败', icon: 'none' })
            // 保持临时头像显示，但提示用户
        }
    },

    /**
     * 引导弹窗 - 昵称输入
     */
    onGuideNicknameInput: function (e) {
        this.setData({ guideNickname: e.detail.value })
    },

    /**
     * 引导弹窗 - 昵称失焦
     */
    onGuideNicknameBlur: function (e) {
        if (e.detail.value) {
            this.setData({ guideNickname: e.detail.value })
        }
    },

    /**
     * 引导弹窗 - 保存
     */
    onSaveProfileGuide: function () {
        const { guideAvatarUrl, guideNickname } = this.data
        const nickname = guideNickname.trim()

        if (!guideAvatarUrl && !nickname) {
            wx.showToast({ title: '请设置头像或昵称', icon: 'none' })
            return
        }

        // 更新用户信息
        const userInfo = {
            ...this.data.userInfo,
            avatarUrl: guideAvatarUrl || this.data.userInfo.avatarUrl,
            nickName: nickname || this.data.userInfo.nickName
        }

        this.setData({
            userInfo: userInfo,
            showProfileGuide: false
        })

        storage.saveUserInfo(userInfo)
        storage.syncUserInfoToCloud(userInfo) // 同步到云端
        wx.showToast({ title: '资料已保存', icon: 'success' })
    },

    /**
     * 关闭引导弹窗
     */
    onCloseProfileGuide: function () {
        this.setData({ showProfileGuide: false })
    },

    /**
     * 选择头像回调 (已废弃，用于向后兼容)
     * 同样需要上传到云存储
     */
    onChooseAvatar: async function (e) {
        const tempFilePath = e.detail.avatarUrl
        if (!tempFilePath) return

        // 先用临时路径显示（即时反馈）
        let userInfo = { ...this.data.userInfo, avatarUrl: tempFilePath }
        this.setData({ userInfo: userInfo })

        // 上传到云存储
        wx.showLoading({ title: '上传头像...' })
        try {
            const cloudPath = `avatars/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
            const uploadRes = await wx.cloud.uploadFile({
                cloudPath: cloudPath,
                filePath: tempFilePath
            })

            if (uploadRes.fileID) {
                const urlRes = await wx.cloud.getTempFileURL({
                    fileList: [uploadRes.fileID]
                })
                const httpsUrl = urlRes.fileList[0]?.tempFileURL || uploadRes.fileID

                userInfo = { ...this.data.userInfo, avatarUrl: httpsUrl }
                this.setData({ userInfo: userInfo })
                storage.saveUserInfo(userInfo)
                storage.syncUserInfoToCloud(userInfo) // 同步到云端
                wx.hideLoading()
                wx.showToast({ title: '头像已更新', icon: 'success' })
            }
        } catch (err) {
            wx.hideLoading()
            console.error('[Settings] Avatar upload failed:', err)
            wx.showToast({ title: '头像上传失败', icon: 'none' })
        }
    },

    /**
     * 打开昵称编辑弹窗 (已废弃，用于向后兼容)
     */
    onEditNickname: function () {
        this.setData({
            showNicknameModal: true,
            nicknameInput: this.data.userInfo.nickName || ''
        })
    },

    /**
     * 昵称输入
     */
    onNicknameInput: function (e) {
        this.setData({ nicknameInput: e.detail.value })
    },

    /**
     * 昵称输入框失焦
     */
    onNicknameBlur: function (e) {
        if (e.detail.value) {
            this.setData({ nicknameInput: e.detail.value })
        }
    },

    /**
     * 确认保存昵称
     */
    onConfirmNickname: function () {
        const nickname = this.data.nicknameInput.trim()
        if (!nickname) {
            wx.showToast({ title: '请输入昵称', icon: 'none' })
            return
        }

        const userInfo = { ...this.data.userInfo, nickName: nickname }
        this.setData({
            userInfo: userInfo,
            showNicknameModal: false
        })

        storage.saveUserInfo(userInfo)
        storage.syncUserInfoToCloud(userInfo) // 同步到云端
        wx.showToast({ title: '昵称已保存', icon: 'success' })
    },

    /**
     * 关闭昵称编辑弹窗
     */
    onCloseNicknameModal: function () {
        this.setData({ showNicknameModal: false })
    },

    /**
     * 阻止事件冒泡
     */
    stopPropagation: function () {
        // 空函数
    },

    /**
     * 投食/赞赏（改造为云端暗号）
     */
    onFeedDev: async function () {
        const options = this.data.feedOptions;
        const randomIndex = Math.floor(Math.random() * options.length);
        const result = options[randomIndex];

        wx.showLoading({ title: '正在决定...' });

        try {
            // 调用云端生成暗号
            const userInfo = this.data.userInfo;
            const tipResult = await pointsManager.generateTipCode(
                userInfo.nickName || '',
                userInfo.avatarUrl || ''
            );

            let feedCode = '';
            if (tipResult.success && tipResult.data) {
                feedCode = tipResult.data.code;
            } else {
                // 云端失败时降级为本地暗号
                console.warn('[Settings] Cloud tip code failed, using local fallback');
                const now = new Date();
                const yy = String(now.getFullYear()).slice(-2);
                const mm = String(now.getMonth() + 1).padStart(2, '0');
                const dd = String(now.getDate()).padStart(2, '0');
                const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
                let randomPart = '';
                for (let i = 0; i < 4; i++) {
                    randomPart += chars[Math.floor(Math.random() * chars.length)];
                }
                feedCode = yy + mm + dd + randomPart;
            }

            wx.hideLoading();
            this.setData({
                feedResult: result,
                feedCode: feedCode,
                feedCodeCopied: false,
                showFeedModal: true
            });
            wx.vibrateShort({ type: 'light' });
        } catch (err) {
            wx.hideLoading();
            console.error('[Settings] onFeedDev error:', err);
            // 完全失败时仍展示弹窗，使用本地暗号
            const now = new Date();
            const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
            let fallbackCode = 'OMK-';
            for (let i = 0; i < 4; i++) {
                fallbackCode += chars[Math.floor(Math.random() * chars.length)];
            }
            this.setData({
                feedResult: result,
                feedCode: fallbackCode,
                feedCodeCopied: false,
                showFeedModal: true
            });
        }
    },

    /**
     * 关闭投食弹窗
     */
    onCloseFeedModal: function () {
        this.setData({ showFeedModal: false });
    },

    /**
     * 预览赞赏码 - 全屏预览支持识别二维码
     */
    onPreviewRewardCode: function () {
        wx.previewImage({
            current: '/images/reward.jpg',
            urls: ['/images/reward.jpg']
        });
    },

    /**
     * 复制暗号
     */
    onCopyFeedCode: function () {
        const code = this.data.feedCode;

        // 防护：确保暗号存在
        if (!code) {
            wx.showToast({ title: '暗号生成失败', icon: 'none' });
            return;
        }

        wx.setClipboardData({
            data: code,
            success: () => {
                this.setData({ feedCodeCopied: true });
                // 微信会自动弹出"内容已复制"提示，无需额外 Toast
            },
            fail: (err) => {
                console.error('复制失败:', err);
                wx.showToast({ title: '复制失败，请手动复制', icon: 'none' });
            }
        });
    },

    /**
     * 用户点击右上角分享
     */
    onShareAppMessage: function () {
        const myOpenid = getApp().globalData.myOpenid
        const path = myOpenid
            ? `/pages/index/index?referrer=${myOpenid}`
            : '/pages/index/index'
        return {
            title: '今天吃什么？点一下，Omakase 3秒帮你决定！',
            path: path,
            imageUrl: '/images/share-card.png'
        }
    }
})
