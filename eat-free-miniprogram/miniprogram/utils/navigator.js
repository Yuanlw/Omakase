/**
 * 导航跳转模块
 * 处理跳转到第三方小程序的逻辑
 */

/**
 * 第三方平台配置
 */
const PLATFORMS = {
    meituan: {
        name: '美团',
        appId: 'wxde8ac0a21135c07d',
        // 注意：具体path需要根据实际情况调整或通过抓包获取
        // MVP阶段如果path不对，可以先跳转到首页
        path: 'index/pages/h5/h5?weburl=https://i.meituan.com/s/',
        fallbackPath: 'index/pages/h5/h5'
    },
    dianping: {
        name: '大众点评',
        appId: 'wx2c348cf579062e56',
        path: 'pages/search/search?keyword=',
        fallbackPath: 'pages/index/index'
    }
}

/**
 * 跳转到第三方小程序
 * @param {string} keyword - 搜索关键词
 * @param {string} platform - 平台名称 ('meituan' 或 'dianping')
 * @returns {Promise} 跳转Promise
 */
function jumpToExternalApp(keyword, platform = 'meituan') {
    return new Promise((resolve, reject) => {
        const config = PLATFORMS[platform]

        if (!config) {
            reject(new Error('不支持的平台'))
            return
        }

        // 构建完整路径
        const fullPath = `${config.path}${encodeURIComponent(keyword)}`

        wx.navigateToMiniProgram({
            appId: config.appId,
            path: fullPath,
            success: (res) => {
                console.log(`跳转${config.name}成功:`, keyword)
                resolve(res)
            },
            fail: (err) => {
                console.error(`跳转${config.name}失败:`, err)

                // 降级处理：复制关键词到剪贴板
                handleJumpFail(keyword, config.name)
                reject(err)
            }
        })
    })
}

/**
 * 跳转失败的降级处理
 * @param {string} keyword - 搜索关键词
 * @param {string} platformName - 平台名称
 */
function handleJumpFail(keyword, platformName) {
    // 复制关键词到剪贴板
    wx.setClipboardData({
        data: keyword,
        success: () => {
            wx.showToast({
                title: `已复制"${keyword}"到剪贴板`,
                icon: 'success',
                duration: 2000
            })

            // 提示用户手动打开app
            setTimeout(() => {
                wx.showModal({
                    title: '跳转失败',
                    content: `无法自动跳转到${platformName}，关键词已复制，请手动打开${platformName}搜索`,
                    showCancel: false
                })
            }, 2000)
        },
        fail: () => {
            wx.showModal({
                title: '跳转失败',
                content: `无法跳转到${platformName}，请手动搜索：${keyword}`,
                showCancel: false
            })
        }
    })
}

/**
 * 跳转到美团
 * @param {string} keyword - 搜索关键词
 * @returns {Promise} 跳转Promise
 */
function jumpToMeituan(keyword) {
    return jumpToExternalApp(keyword, 'meituan')
}

/**
 * 跳转到大众点评
 * @param {string} keyword - 搜索关键词
 * @returns {Promise} 跳转Promise
 */
function jumpToDianping(keyword) {
    return jumpToExternalApp(keyword, 'dianping')
}

/**
 * 根据用户设置跳转
 * @param {string} keyword - 搜索关键词
 * @returns {Promise} 跳转Promise
 */
function jumpWithUserPreference(keyword) {
    const storage = require('./storage')
    const settings = storage.getSettings()
    return jumpToExternalApp(keyword, settings.defaultPlatform)
}

/**
 * 显示平台选择弹窗
 * @param {string} keyword - 搜索关键词
 */
function showPlatformSelector(keyword) {
    wx.showActionSheet({
        itemList: ['美团', '大众点评'],
        success: (res) => {
            const platform = res.tapIndex === 0 ? 'meituan' : 'dianping'
            jumpToExternalApp(keyword, platform)
        }
    })
}

/**
 * 复制关键词到剪贴板
 * @param {string} keyword - 搜索关键词
 */
function copyKeyword(keyword) {
    wx.setClipboardData({
        data: keyword,
        success: () => {
            wx.showToast({
                title: '已复制到剪贴板',
                icon: 'success'
            })
        }
    })
}

module.exports = {
    PLATFORMS,
    jumpToExternalApp,
    jumpToMeituan,
    jumpToDianping,
    jumpWithUserPreference,
    showPlatformSelector,
    copyKeyword
}
