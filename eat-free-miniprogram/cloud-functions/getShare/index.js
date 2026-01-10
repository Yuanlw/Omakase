// 云函数入口文件
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

/**
 * 云函数入口函数 - 获取分享清单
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

        // 检查是否过期
        if (shareData.expiresAt && shareData.expiresAt < Date.now()) {
            return {
                success: false,
                error: '分享已过期'
            }
        }

        // 增加查看次数
        await db.collection('shared_lists')
            .doc(shareData._id)
            .update({
                data: {
                    viewCount: _.inc(1)
                }
            })

        return {
            success: true,
            data: {
                listData: shareData.listData,
                createdAt: shareData.createdAt
            }
        }
    } catch (err) {
        console.error('获取分享失败:', err)
        return {
            success: false,
            error: '获取分享失败'
        }
    }
}
