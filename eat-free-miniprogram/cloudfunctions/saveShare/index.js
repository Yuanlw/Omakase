// 云函数入口文件
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/**
 * 云函数入口函数 - 记录分享保存
 */
exports.main = async (event, context) => {
    const { shareId } = event

    if (!shareId) {
        return {
            success: false,
            error: '缺少分享码'
        }
    }

    try {
        // 查询分享数据
        const result = await db.collection('shared_lists')
            .where({ shareId: shareId })
            .get()

        if (result.data.length === 0) {
            return {
                success: false,
                error: '分享码不存在'
            }
        }

        const shareData = result.data[0]

        // 增加保存次数
        await db.collection('shared_lists')
            .doc(shareData._id)
            .update({
                data: {
                    saveCount: _.inc(1)
                }
            })

        return {
            success: true
        }
    } catch (err) {
        console.error('记录保存失败:', err)
        return {
            success: false,
            error: '记录保存失败'
        }
    }
}
