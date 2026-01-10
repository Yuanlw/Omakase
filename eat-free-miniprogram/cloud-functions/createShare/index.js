// 云函数入口文件
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

/**
 * 生成6位分享码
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
 * 云函数入口函数 - 创建分享清单
 */
exports.main = async (event, context) => {
    const { listData } = event

    if (!listData || !listData.name || !listData.items) {
        return {
            success: false,
            error: '无效的清单数据'
        }
    }

    try {
        // 生成唯一分享码
        let shareId = generateShareId()
        let isUnique = false
        let attempts = 0

        // 确保分享码唯一
        while (!isUnique && attempts < 10) {
            const existing = await db.collection('shared_lists')
                .where({ shareId: shareId })
                .count()

            if (existing.total === 0) {
                isUnique = true
            } else {
                shareId = generateShareId()
                attempts++
            }
        }

        if (!isUnique) {
            return {
                success: false,
                error: '生成分享码失败，请重试'
            }
        }

        // 保存到数据库
        const result = await db.collection('shared_lists').add({
            data: {
                shareId: shareId,
                listData: {
                    name: listData.name,
                    description: listData.description || '',
                    items: listData.items
                },
                createdAt: Date.now(),
                expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7天后过期
                viewCount: 0,
                saveCount: 0
            }
        })

        return {
            success: true,
            data: {
                shareId: shareId,
                shareUrl: `pages/import/import?shareId=${shareId}`
            }
        }
    } catch (err) {
        console.error('创建分享失败:', err)
        return {
            success: false,
            error: '创建分享失败'
        }
    }
}
