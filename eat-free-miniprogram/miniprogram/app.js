/**
 * 小程序入口文件
 * 处理小程序的生命周期和全局数据
 */

const listManager = require('./utils/list-manager')
const storage = require('./utils/storage')
const AvatarLib = require('./utils/avatar-lib')

App({
    /**
     * 小程序初始化
     */
    onLaunch: function (options) {
        console.log('== APP LAUNCHING ==', options)

        // 初始化云开发（可选，如果不需要云开发可以注释掉）
        // 注意：使用云开发前需要在微信开发者工具中开通云开发
        if (wx.cloud) {
            try {
                wx.cloud.init({
                    traceUser: true,
                    // env: 'eating-free-env' // 请替换为实际环境ID或保持默认
                })
                console.log('Cloud initialized successfully')
            } catch (e) {
                console.error('Cloud init failed:', e)
            }
        } else {
            console.error('wx.cloud not available')
        }

        // 初始化清单数据
        listManager.initLists()

        // 检查更新
        this.checkUpdate()

        // 记录启动场景
        this.recordLaunchScene(options.scene)

        // 初始化默认头像种子
        this.initAvatarSeed()
    },

    /**
     * 初始化默认头像种子
     */
    initAvatarSeed: function () {
        const userInfo = storage.getUserInfo() || {}
        if (!userInfo.avatarSeed) {
            const seed = AvatarLib.generateSeed()
            console.log('Generating new avatar seed:', seed)
            userInfo.avatarSeed = seed

            // 如果没有昵称，也生成一个默认昵称
            if (!userInfo.nickName) {
                const nickname = AvatarLib.getNickname(seed)
                console.log('Generating default nickname:', nickname)
                userInfo.nickName = nickname
            }

            storage.saveUserInfo(userInfo)
        } else {
            console.log('Loaded existing avatar seed:', userInfo.avatarSeed)
        }
    },

    /**
     * 小程序显示
     */
    onShow: function (options) {
        console.log('小程序显示', options)
    },

    /**
     * 小程序隐藏
     */
    onHide: function () {
        console.log('小程序隐藏')
    },

    /**
     * 错误监听
     */
    onError: function (msg) {
        console.error('小程序错误:', msg)
    },

    /**
     * 页面不存在监听
     */
    onPageNotFound: function (res) {
        console.error('页面不存在:', res)
    },

    /**
     * 检查小程序更新
     */
    checkUpdate: function () {
        if (wx.canIUse('getUpdateManager')) {
            const updateManager = wx.getUpdateManager()

            updateManager.onCheckForUpdate((res) => {
                if (res.hasUpdate) {
                    updateManager.onUpdateReady(() => {
                        wx.showModal({
                            title: '更新提示',
                            content: '新版本已经准备好，是否重启应用？',
                            success: (res) => {
                                if (res.confirm) {
                                    updateManager.applyUpdate()
                                }
                            }
                        })
                    })

                    updateManager.onUpdateFailed(() => {
                        wx.showModal({
                            title: '更新失败',
                            content: '新版本下载失败，请删除小程序重新搜索打开',
                            showCancel: false
                        })
                    })
                }
            })
        }
    },

    /**
     * 记录启动场景
     * @param {number} scene - 场景值
     */
    recordLaunchScene: function (scene) {
        // 可以在这里记录不同的启动场景，用于数据分析
        console.log('启动场景:', scene)

        // 常见场景值：
        // 1001: 发现栏小程序主入口，「最近使用」列表
        // 1007: 单人聊天会话中的小程序消息卡片
        // 1008: 群聊会话中的小程序消息卡片
        // 1011: 扫描二维码
        // 1012: 长按图片识别小程序码
        // 1013: 手机相册选取小程序码
        // 1020: 公众号 profile 页相关小程序列表
        // 1043: 公众号模板消息
    },

    /**
     * 全局数据
     */
    globalData: {
        userInfo: null,
        systemInfo: null,
        hasUserLocation: false
    },

    /**
     * 获取系统信息
     */
    getSystemInfo: function () {
        if (!this.globalData.systemInfo) {
            this.globalData.systemInfo = wx.getSystemInfoSync()
        }
        return this.globalData.systemInfo
    },

    /**
     * 获取用户信息
     */
    getUserInfo: function () {
        return new Promise((resolve, reject) => {
            if (this.globalData.userInfo) {
                resolve(this.globalData.userInfo)
                return
            }

            wx.getUserProfile({
                desc: '用于完善用户资料',
                success: (res) => {
                    this.globalData.userInfo = res.userInfo
                    resolve(res.userInfo)
                },
                fail: reject
            })
        })
    },

    /**
     * 显示加载提示
     */
    showLoading: function (title = '加载中...') {
        wx.showLoading({
            title: title,
            mask: true
        })
    },

    /**
     * 隐藏加载提示
     */
    hideLoading: function () {
        wx.hideLoading()
    },

    /**
     * 显示成功提示
     */
    showSuccess: function (title = '操作成功') {
        wx.showToast({
            title: title,
            icon: 'success',
            duration: 2000
        })
    },

    /**
     * 显示错误提示
     */
    showError: function (title = '操作失败') {
        wx.showToast({
            title: title,
            icon: 'none',
            duration: 2000
        })
    }
})
