// pages/settings/settings.js
const storage = require('../../utils/storage')
const share = require('../../utils/share')
const listManager = require('../../utils/list-manager')

Page({
    /**
     * 页面的初始数据
     */
    data: {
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
        ]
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
    },

    /**
     * 加载设置
     */
    loadSettings: function () {
        const settings = storage.getSettings()
        this.setData({ settings: settings })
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

    /**
     * 阻止事件冒泡
     */
    stopPropagation: function () {
        // 空函数
    },

    /**
     * 投食/赞赏
     */
    onFeedDev: function () {
        const options = this.data.feedOptions;
        const randomIndex = Math.floor(Math.random() * options.length);
        const result = options[randomIndex];

        // 生成唯一暗号：YYMMDD（6位日期）+ 4位随机字母
        const now = new Date();
        const yy = String(now.getFullYear()).slice(-2);
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const datePart = yy + mm + dd;

        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // 去掉易混淆的 I O
        let randomPart = '';
        for (let i = 0; i < 4; i++) {
            randomPart += chars[Math.floor(Math.random() * chars.length)];
        }
        const feedCode = datePart + randomPart;

        wx.showLoading({ title: '正在决定...' });

        setTimeout(() => {
            wx.hideLoading();
            this.setData({
                feedResult: result,
                feedCode: feedCode,
                feedCodeCopied: false,
                showFeedModal: true
            });
            wx.vibrateShort({ type: 'light' });
        }, 600);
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
        return {
            title: '今天吃什么？点一下，Omakase 3秒帮你决定！',
            path: '/pages/index/index',
            imageUrl: '/images/share-card.png'
        }
    }
})
