// cloud-functions/msgSecCheck/index.js
const cloud = require('wx-server-sdk')

cloud.init()

exports.main = async (event, context) => {
    const { content } = event

    try {
        const res = await cloud.openapi.security.msgSecCheck({
            content: content
        })
        return res
    } catch (err) {
        // 错误处理，如果err.errCode为87014，表示内容含有违法违规内容
        return err
    }
}
