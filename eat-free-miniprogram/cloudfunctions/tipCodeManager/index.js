// cloudfunctions/tipCodeManager/index.js
/**
 * 打赏暗号管理云函数
 * 
 * 功能：
 * 1. 生成唯一暗号，关联用户 openid + 昵称
 * 2. 根据暗号查询用户（管理员用）
 * 3. 根据暗号给用户充值点数（管理员用）
 */
const cloud = require('wx-server-sdk');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;
const tipCodesCollection = db.collection('tip_codes');
const pointsCollection = db.collection('user_points');
const transCollection = db.collection('point_transactions');

// ==========================================
// 暗号生成
// ==========================================
function generateCode() {
    // 格式：OMK-XXXX（4位随机字母数字，去除易混淆字符）
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'OMK-';
    for (let i = 0; i < 4; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
}

async function generateUniqueCode() {
    // 最多尝试 5 次生成唯一暗号
    for (let i = 0; i < 5; i++) {
        const code = generateCode();
        const existing = await tipCodesCollection
            .where({ code })
            .limit(1)
            .get();
        if (existing.data.length === 0) {
            return code;
        }
    }
    // 极小概率回退：加时间戳后缀
    return generateCode() + '-' + Date.now().toString(36).slice(-3).toUpperCase();
}

// ==========================================
// Action: 生成暗号
// ==========================================
async function handleGenerate(openid, data) {
    const { nickName, avatarUrl } = data || {};

    try {
        // 检查是否有未使用的暗号（避免重复生成）
        const existing = await tipCodesCollection
            .where({
                _openid: openid,
                status: 'pending'
            })
            .orderBy('createdAt', 'desc')
            .limit(1)
            .get();

        // 如果有未使用的暗号且在24小时内生成的，直接返回
        if (existing.data.length > 0) {
            const lastCode = existing.data[0];
            const createdTime = lastCode.createdAt instanceof Date
                ? lastCode.createdAt.getTime()
                : new Date(lastCode.createdAt).getTime();
            const hoursSince = (Date.now() - createdTime) / (1000 * 60 * 60);

            if (hoursSince < 24) {
                return {
                    success: true,
                    data: {
                        code: lastCode.code,
                        reused: true,
                        message: '复用之前的暗号'
                    }
                };
            }
        }

        // 生成新暗号
        const code = await generateUniqueCode();

        await tipCodesCollection.add({
            data: {
                _openid: openid,
                code,
                nickName: nickName || '',
                avatarUrl: avatarUrl || '',
                amount: null,
                pointsAwarded: 0,
                status: 'pending',
                createdAt: db.serverDate(),
                rewardedAt: null,
                note: ''
            }
        });

        console.log(`[tipCodeManager] Generated code: ${code} for user: ${openid}`);

        return {
            success: true,
            data: {
                code,
                reused: false,
                message: '暗号生成成功'
            }
        };
    } catch (err) {
        console.error('[tipCodeManager] generate error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 查询暗号（管理员操作，通过云数据库控制台即可）
// 这里提供云函数版本作为备用
// ==========================================
async function handleQuery(openid, data) {
    const { code } = data || {};
    if (!code) {
        return { success: false, error: '请提供暗号' };
    }

    try {
        const result = await tipCodesCollection
            .where({ code: code.toUpperCase() })
            .limit(1)
            .get();

        if (result.data.length === 0) {
            return { success: false, error: '暗号不存在' };
        }

        return {
            success: true,
            data: result.data[0]
        };
    } catch (err) {
        console.error('[tipCodeManager] query error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 根据暗号充值点数（管理员操作）
// 通过云数据库控制台 或 云函数调试面板使用
// ==========================================
async function handleReward(openid, data) {
    const { code, points, amount, note } = data || {};
    if (!code || !points || points <= 0) {
        return { success: false, error: '请提供暗号和有效的点数' };
    }

    try {
        // 查找暗号记录
        const result = await tipCodesCollection
            .where({ code: code.toUpperCase() })
            .limit(1)
            .get();

        if (result.data.length === 0) {
            return { success: false, error: '暗号不存在' };
        }

        const tipRecord = result.data[0];

        if (tipRecord.status === 'rewarded') {
            return { success: false, error: '该暗号已充值过', data: tipRecord };
        }

        const targetOpenid = tipRecord._openid;

        // 给用户增加点数
        const userPointsResult = await pointsCollection
            .where({ _openid: targetOpenid })
            .limit(1)
            .get();

        let newBalance = points;
        let newTotalEarned = points;

        if (userPointsResult.data.length > 0) {
            const existing = userPointsResult.data[0];
            newBalance = (existing.balance || 0) + points;
            newTotalEarned = (existing.totalEarned || 0) + points;

            await pointsCollection.doc(existing._id).update({
                data: {
                    balance: newBalance,
                    totalEarned: newTotalEarned,
                    updatedAt: db.serverDate()
                }
            });
        } else {
            // 用户还没有点数记录，创建一个
            await pointsCollection.add({
                data: {
                    _openid: targetOpenid,
                    balance: points,
                    totalEarned: points,
                    totalSpent: 0,
                    checkInStreak: 0,
                    lastCheckIn: '',
                    createdAt: db.serverDate(),
                    updatedAt: db.serverDate()
                }
            });
        }

        // 更新暗号状态
        await tipCodesCollection.doc(tipRecord._id).update({
            data: {
                status: 'rewarded',
                pointsAwarded: points,
                amount: amount || null,
                note: note || '',
                rewardedAt: db.serverDate()
            }
        });

        // 记录交易流水
        await transCollection.add({
            data: {
                _openid: targetOpenid,
                type: 'earn',
                source: 'tip_reward',
                amount: points,
                balanceAfter: newBalance,
                desc: `打赏充值 +${points} O币（暗号: ${code}）`,
                createdAt: db.serverDate()
            }
        });

        console.log(`[tipCodeManager] Rewarded ${points} points to ${targetOpenid} via code ${code}`);

        return {
            success: true,
            data: {
                targetUser: tipRecord.nickName || targetOpenid,
                points,
                newBalance,
                code
            }
        };
    } catch (err) {
        console.error('[tipCodeManager] reward error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 获取用户自己的暗号列表
// ==========================================
async function handleMyTipCodes(openid) {
    try {
        const result = await tipCodesCollection
            .where({ _openid: openid })
            .orderBy('createdAt', 'desc')
            .limit(10)
            .get();

        return {
            success: true,
            data: result.data
        };
    } catch (err) {
        console.error('[tipCodeManager] myTipCodes error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// 主入口
// ==========================================
exports.main = async (event, context) => {
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    if (!openid) {
        return { success: false, error: '无法获取用户身份' };
    }

    const { action, ...data } = event;

    switch (action) {
        case 'generate':
            return await handleGenerate(openid, data);

        case 'query':
            return await handleQuery(openid, data);

        case 'reward':
            return await handleReward(openid, data);

        case 'myTipCodes':
            return await handleMyTipCodes(openid);

        default:
            return { success: false, error: `未知 action: ${action}` };
    }
};
