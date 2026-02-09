// 云函数入口文件
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const userInfoCollection = db.collection('user_info')

// 云函数入口函数
exports.main = async (event, context) => {
    const wxContext = cloud.getWXContext()
    const openid = wxContext.OPENID

    const { action } = event

    // ========== Action 路由 ==========

    // 获取用户信息
    if (action === 'getUserInfo') {
        return await getUserInfo(openid)
    }

    // 保存用户信息
    if (action === 'saveUserInfo') {
        return await saveUserInfo(openid, event.userInfo)
    }

    // 默认：返回 openid（原有功能）
    return {
        openid: openid,
        unionid: wxContext.UNIONID || null,
        appid: wxContext.APPID
    }
}

// ==========================================
// 获取云端用户信息
// ==========================================
async function getUserInfo(openid) {
    try {
        const result = await userInfoCollection
            .where({ openid: openid })
            .limit(1)
            .get()

        if (result.data.length > 0) {
            const info = result.data[0]
            return {
                success: true,
                data: {
                    nickName: info.nickName || '',
                    avatarUrl: info.avatarUrl || '',
                    avatarSeed: info.avatarSeed || '',
                    source: info.source || 'manual'
                }
            }
        }

        // 用户不存在
        return {
            success: true,
            data: null
        }
    } catch (err) {
        console.error('[getOpenId] getUserInfo error:', err)
        return {
            success: false,
            error: err.message
        }
    }
}

// ==========================================
// 保存用户信息到云端
// ==========================================
async function saveUserInfo(openid, userInfo) {
    if (!userInfo) {
        return { success: false, error: '缺少用户信息' }
    }

    try {
        // 检查是否已存在
        const existing = await userInfoCollection
            .where({ openid: openid })
            .limit(1)
            .get()

        const data = {
            nickName: userInfo.nickName || '',
            avatarUrl: userInfo.avatarUrl || '',
            avatarSeed: userInfo.avatarSeed || '',
            source: userInfo.source || 'manual',
            updatedAt: db.serverDate()
        }

        if (existing.data.length > 0) {
            // 更新
            await userInfoCollection.doc(existing.data[0]._id).update({
                data: data
            })
            console.log('[getOpenId] Updated user info for:', openid)
        } else {
            // 新建
            await userInfoCollection.add({
                data: {
                    openid: openid,
                    ...data,
                    createdAt: db.serverDate()
                }
            })
            console.log('[getOpenId] Created user info for:', openid)
        }

        return { success: true }
    } catch (err) {
        console.error('[getOpenId] saveUserInfo error:', err)
        return {
            success: false,
            error: err.message
        }
    }
}
