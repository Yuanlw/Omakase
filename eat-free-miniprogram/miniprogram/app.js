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

        // 检测邀请人参数（裂变增长）
        if (options.query && options.query.referrer) {
            this.globalData.referrerOpenid = options.query.referrer
            console.log('[App] Detected referrer:', options.query.referrer)
        }

        // 初始化默认头像种子
        this.initAvatarSeed()

        // 获取当前用户 openid（裂变增长分享用）
        this.fetchMyOpenid()
    },

    /**
     * 初始化默认头像种子（云端优先）
     * 1. 尝试从云端加载用户信息
     * 2. 若云端有数据，合并到本地
     * 3. 若云端无数据，使用本地或生成新数据，然后同步到云端
     */
    initAvatarSeed: async function () {
        const localUserInfo = storage.getUserInfo() || {}

        // 尝试从云端加载
        try {
            const cloudUserInfo = await storage.loadUserInfoFromCloud()

            if (cloudUserInfo && (cloudUserInfo.avatarSeed || cloudUserInfo.nickName)) {
                // 云端有数据，合并到本地（云端优先）
                const mergedInfo = {
                    ...localUserInfo,
                    ...cloudUserInfo,  // 云端数据覆盖本地
                    openId: localUserInfo.openId || ''
                }
                storage.saveUserInfo(mergedInfo)
                console.log('[App] Loaded user info from cloud:', mergedInfo.nickName)
                return
            }
        } catch (err) {
            console.warn('[App] Cloud load failed, using local:', err.message)
        }

        // 云端无数据或加载失败，检查本地
        if (!localUserInfo.avatarSeed) {
            // 本地也没有，生成新的
            const seed = AvatarLib.generateSeed()
            console.log('[App] Generating new avatar seed:', seed)
            localUserInfo.avatarSeed = seed

            if (!localUserInfo.nickName) {
                const nickname = AvatarLib.getNickname(seed)
                console.log('[App] Generating default nickname:', nickname)
                localUserInfo.nickName = nickname
            }

            storage.saveUserInfo(localUserInfo)

            // 同步到云端（异步，不阻塞）
            storage.syncUserInfoToCloud(localUserInfo).catch(err => {
                console.warn('[App] Failed to sync new user info to cloud:', err)
            })
        } else {
            console.log('[App] Loaded existing avatar seed:', localUserInfo.avatarSeed)

            // 本地有数据但云端没有，同步到云端
            storage.syncUserInfoToCloud(localUserInfo).catch(err => {
                console.warn('[App] Failed to sync existing user info to cloud:', err)
            })
        }
    },

    /**
     * 小程序显示
     */
    onShow: function (options) {
        console.log('小程序显示', options)
        // 热启动时也检测邀请人参数
        if (options && options.query && options.query.referrer && !this.globalData.referrerOpenid) {
            this.globalData.referrerOpenid = options.query.referrer
            console.log('[App] Detected referrer on show:', options.query.referrer)
        }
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
        hasUserLocation: false,
        referrerOpenid: null,  // 邀请人 openid（裂变增长）
        myOpenid: null         // 当前用户 openid（分享追踪用）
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
    },

    /**
     * 获取当前用户 openid（裂变增长分享用）
     */
    fetchMyOpenid: async function () {
        // 先从本地缓存检查
        try {
            const storage = require('./utils/storage')
            const userInfo = storage.getUserInfo()
            if (userInfo && userInfo.openId) {
                this.globalData.myOpenid = userInfo.openId
                console.log('[App] Got openid from local:', userInfo.openId)
                return
            }
        } catch (e) {
            // ignore
        }

        // 从云函数获取
        try {
            const res = await wx.cloud.callFunction({ name: 'getOpenId' })
            if (res.result && res.result.openid) {
                this.globalData.myOpenid = res.result.openid
                console.log('[App] Got openid from cloud:', res.result.openid)
                // 存到本地
                try {
                    const storage = require('./utils/storage')
                    const userInfo = storage.getUserInfo()
                    if (userInfo) {
                        userInfo.openId = res.result.openid
                        storage.saveUserInfo(userInfo)
                    }
                } catch (e) {
                    // ignore
                }
            }
        } catch (err) {
            console.warn('[App] fetchMyOpenid failed:', err.message)
        }
    }
})
