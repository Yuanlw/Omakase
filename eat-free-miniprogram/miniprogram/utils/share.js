/**
 * 分享功能模块
 * 处理清单分享、生成分享图片等功能
 */

/**
 * 生成6位分享码（大写字母+数字）
 * @returns {string} 分享码
 */
function generateShareId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
    let shareId = ''
    for (let i = 0; i < 6; i++) {
        shareId += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    return shareId
}

/**
 * 创建分享清单
 * @param {Object} listData - 清单数据
 * @returns {Promise} 返回分享信息
 */
function createShare(listData) {
    return new Promise((resolve, reject) => {
        wx.cloud.callFunction({
            name: 'createShare',
            data: {
                listData: {
                    name: listData.name,
                    description: listData.description,
                    items: listData.items
                }
            },
            success: (res) => {
                if (res.result.success) {
                    resolve(res.result.data)
                } else {
                    reject(new Error('创建分享失败'))
                }
            },
            fail: (err) => {
                console.error('调用云函数失败:', err)
                reject(err)
            }
        })
    })
}

/**
 * 获取分享清单
 * @param {string} shareId - 分享码
 * @returns {Promise} 返回清单数据
 */
function getShare(shareId) {
    return new Promise((resolve, reject) => {
        wx.cloud.callFunction({
            name: 'getShare',
            data: { shareId },
            success: (res) => {
                if (res.result.success) {
                    resolve(res.result.data)
                } else {
                    reject(new Error('获取分享失败'))
                }
            },
            fail: (err) => {
                console.error('调用云函数失败:', err)
                reject(err)
            }
        })
    })
}

/**
 * 记录分享清单的保存
 * @param {string} shareId - 分享码
 * @returns {Promise}
 */
function saveShare(shareId) {
    return new Promise((resolve, reject) => {
        wx.cloud.callFunction({
            name: 'saveShare',
            data: { shareId },
            success: (res) => {
                resolve(res.result)
            },
            fail: (err) => {
                console.error('调用云函数失败:', err)
                reject(err)
            }
        })
    })
}

/**
 * 生成分享图片
 * @param {Object} data - 数据对象 { result: '结果名称', funnyText: '趣味文案' }
 * @returns {Promise} 返回图片临时路径
 */
function generateShareImage(data) {
    return new Promise((resolve, reject) => {
        const query = wx.createSelectorQuery()
        query.select('#shareCanvas')
            .fields({ node: true, size: true })
            .exec((res) => {
                if (!res || !res[0]) {
                    reject(new Error('找不到画布'))
                    return
                }

                const canvas = res[0].node
                const ctx = canvas.getContext('2d')

                // 设置画布尺寸
                const dpr = wx.getSystemInfoSync().pixelRatio
                canvas.width = 750 * dpr
                canvas.height = 1000 * dpr
                ctx.scale(dpr, dpr)

                // 绘制背景
                ctx.fillStyle = '#FF8C00'
                ctx.fillRect(0, 0, 750, 1000)

                // 绘制标题
                ctx.fillStyle = '#FFFFFF'
                ctx.font = 'bold 60px sans-serif'
                ctx.textAlign = 'center'
                ctx.fillText('吃饭自由', 375, 150)

                // 绘制结果
                ctx.font = 'bold 80px sans-serif'
                ctx.fillText(data.result, 375, 400)

                // 绘制趣味文案
                ctx.font = '32px sans-serif'
                ctx.fillText(data.funnyText, 375, 500)

                // 绘制提示文字
                ctx.font = '28px sans-serif'
                ctx.fillText('长按保存图片，分享给朋友', 375, 850)

                // 导出图片
                wx.canvasToTempFilePath({
                    canvas: canvas,
                    success: (res) => {
                        resolve(res.tempFilePath)
                    },
                    fail: (err) => {
                        reject(err)
                    }
                })
            })
    })
}

/**
 * 显示分享图片
 * @param {string} imagePath - 图片路径
 */
function showShareImage(imagePath) {
    wx.previewImage({
        urls: [imagePath],
        current: imagePath
    })
}

/**
 * 保存图片到相册
 * @param {string} imagePath - 图片路径
 * @returns {Promise}
 */
function saveImageToAlbum(imagePath) {
    return new Promise((resolve, reject) => {
        // 先获取授权
        wx.getSetting({
            success: (res) => {
                if (res.authSetting['scope.writePhotosAlbum']) {
                    // 已授权，直接保存
                    saveToAlbum(imagePath, resolve, reject)
                } else {
                    // 请求授权
                    wx.authorize({
                        scope: 'scope.writePhotosAlbum',
                        success: () => {
                            saveToAlbum(imagePath, resolve, reject)
                        },
                        fail: () => {
                            wx.showModal({
                                title: '提示',
                                content: '需要您授权保存图片到相册',
                                success: (res) => {
                                    if (res.confirm) {
                                        wx.openSetting()
                                    }
                                }
                            })
                            reject(new Error('用户拒绝授权'))
                        }
                    })
                }
            }
        })
    })
}

/**
 * 执行保存到相册
 * @param {string} imagePath - 图片路径
 * @param {Function} resolve - 成功回调
 * @param {Function} reject - 失败回调
 */
function saveToAlbum(imagePath, resolve, reject) {
    wx.saveImageToPhotosAlbum({
        filePath: imagePath,
        success: () => {
            wx.showToast({
                title: '已保存到相册',
                icon: 'success'
            })
            resolve()
        },
        fail: (err) => {
            wx.showToast({
                title: '保存失败',
                icon: 'none'
            })
            reject(err)
        }
    })
}

/**
 * 分享小程序卡片
 * 注意：这个方法需要在页面的onShareAppMessage中调用
 * @param {Object} data - 分享数据 { title, path, imageUrl }
 * @returns {Object} 分享配置对象
 */
function getShareConfig(data) {
    return {
        title: data.title || '吃饭自由 - 让选择困难症成为过去式',
        path: data.path || '/pages/index/index',
        imageUrl: data.imageUrl || ''
    }
}

module.exports = {
    generateShareId,
    createShare,
    getShare,
    saveShare,
    generateShareImage,
    showShareImage,
    saveImageToAlbum,
    getShareConfig
}
