/**
 * 内容安全检测模块
 * 用于检测用户输入是否包含违规内容
 */

/**
 * 检测文本内容是否安全
 * @param {string} content - 要检测的文本内容
 * @returns {Promise<{safe: boolean, message: string}>}
 */
function checkText(content) {
    return new Promise((resolve, reject) => {
        if (!content || content.trim().length === 0) {
            resolve({ safe: true, message: '' })
            return
        }

        wx.cloud.callFunction({
            name: 'msgSecCheck',
            data: { content: content.trim() },
            success: (res) => {
                // 检查云函数返回的 errCode
                if (res.result.errCode === 0) {
                    resolve({
                        safe: true,
                        message: ''
                    })
                } else if (res.result.errCode === 87014) {
                    resolve({
                        safe: false,
                        message: '内容包含违规信息'
                    })
                } else {
                    // 其他错误（如调用凭证失效等），默认放行但记录日志
                    console.warn('内容安全检测异常:', res.result)
                    resolve({ safe: true, message: '' })
                }
            },
            fail: (err) => {
                console.error('调用内容安全云函数失败:', err)
                // 云函数调用失败时，默认放行，避免影响正常使用
                resolve({ safe: true, message: '' })
            }
        })
    })
}

/**
 * 批量检测多个文本
 * @param {string[]} contents - 要检测的文本数组
 * @returns {Promise<{safe: boolean, message: string, failedIndex: number}>}
 */
async function checkTexts(contents) {
    for (let i = 0; i < contents.length; i++) {
        const content = contents[i]
        if (content && content.trim().length > 0) {
            const result = await checkText(content)
            if (!result.safe) {
                return {
                    safe: false,
                    message: result.message,
                    failedIndex: i
                }
            }
        }
    }
    return { safe: true, message: '', failedIndex: -1 }
}

module.exports = {
    checkText,
    checkTexts
}
