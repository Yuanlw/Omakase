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
            defaultPlatform: 'meituan'
        },
        showImportModal: false,
        importCode: ''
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
        wx.showModal({
            title: '关于 Omakase',
            content: '版本：1.0.0\n\n一款帮助你解决"今天吃什么"难题的小工具。\n\n灵感来自日本料理中的"お任せ"（Omakase），意为"交给厨师决定"。',
            showCancel: false
        })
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
     * 用户点击右上角分享
     */
    onShareAppMessage: function () {
        return {
            title: '今天吃什么？点一下，Omakase 3秒帮你决定！',
            path: '/pages/index/index',
            imageUrl: '/images/share-cover.png'
        }
    }
})
