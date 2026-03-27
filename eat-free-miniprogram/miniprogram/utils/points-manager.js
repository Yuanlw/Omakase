/**
 * O币点数管理器 - 前端封装
 * 统一封装点数相关的云函数调用
 */

/**
 * 获取点数余额
 * @returns {Promise<Object>} { balance, totalEarned, totalSpent, checkInStreak, lastCheckIn }
 */
async function getBalance() {
    try {
        const res = await wx.cloud.callFunction({
            name: 'pointsManager',
            data: { action: 'getBalance' }
        });
        if (res.result && res.result.success) {
            return res.result.data;
        }
        console.warn('[PointsManager] getBalance failed:', res.result);
        return { balance: 0, totalEarned: 0, totalSpent: 0, checkInStreak: 0, lastCheckIn: '' };
    } catch (err) {
        console.error('[PointsManager] getBalance error:', err);
        return { balance: 0, totalEarned: 0, totalSpent: 0, checkInStreak: 0, lastCheckIn: '' };
    }
}

/**
 * 每日签到
 * @returns {Promise<Object>} { success, reward, streak, bonus, balance, message }
 */
async function checkIn() {
    try {
        const res = await wx.cloud.callFunction({
            name: 'pointsManager',
            data: { action: 'checkIn' }
        });
        return res.result || { success: false, error: '签到失败' };
    } catch (err) {
        console.error('[PointsManager] checkIn error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 获取交易记录
 * @param {number} limit - 记录条数，默认 20
 * @returns {Promise<Array>}
 */
async function getTransactions(limit = 20) {
    try {
        const res = await wx.cloud.callFunction({
            name: 'pointsManager',
            data: { action: 'getTransactions', limit }
        });
        if (res.result && res.result.success) {
            return res.result.data;
        }
        return [];
    } catch (err) {
        console.error('[PointsManager] getTransactions error:', err);
        return [];
    }
}

/**
 * 生成打赏暗号
 * @param {string} nickName - 用户昵称
 * @param {string} avatarUrl - 用户头像
 * @returns {Promise<Object>} { success, code, reused, message }
 */
async function generateTipCode(nickName, avatarUrl) {
    try {
        const res = await wx.cloud.callFunction({
            name: 'tipCodeManager',
            data: {
                action: 'generate',
                nickName: nickName || '',
                avatarUrl: avatarUrl || ''
            }
        });
        return res.result || { success: false, error: '暗号生成失败' };
    } catch (err) {
        console.error('[PointsManager] generateTipCode error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 检查今日是否已签到
 * @returns {Promise<boolean>}
 */
async function hasCheckedInToday() {
    const data = await getBalance();
    if (!data.lastCheckIn) return false;

    // 使用 UTC+8 时区计算日期，与后端 getTodayStr() 保持一致
    const now = new Date();
    const offset = 8 * 60; // UTC+8
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    const today = local.toISOString().split('T')[0];
    return data.lastCheckIn === today;
}

/**
 * 领取成就解锁奖励
 * @param {string} achievementId - 成就ID
 * @param {number} reward - 奖励点数
 * @param {string} achievementName - 成就名称
 * @returns {Promise<Object>} { success, data: { balance, added }, error }
 */
async function claimAchievementReward(achievementId, reward, achievementName) {
    try {
        const res = await wx.cloud.callFunction({
            name: 'pointsManager',
            data: {
                action: 'claimAchievementReward',
                achievementId,
                reward,
                achievementName
            }
        });
        return res.result || { success: false, error: '领取失败' };
    } catch (err) {
        console.error('[PointsManager] claimAchievementReward error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 绑定邀请关系（新用户被邀请时调用）
 * @param {string} inviterOpenid - 邀请人的 openid
 * @returns {Promise<Object>} { success, data: { inviterReward, inviteeReward, ... } }
 */
async function bindReferral(inviterOpenid) {
    try {
        const res = await wx.cloud.callFunction({
            name: 'pointsManager',
            data: {
                action: 'bindReferral',
                inviterOpenid
            }
        });
        return res.result || { success: false, error: '绑定邀请关系失败' };
    } catch (err) {
        console.error('[PointsManager] bindReferral error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 获取邀请统计
 * @returns {Promise<Object>} { success, data: { totalInvited, totalReward, nextMilestone } }
 */
async function getInviteStats() {
    try {
        const res = await wx.cloud.callFunction({
            name: 'pointsManager',
            data: { action: 'getInviteStats' }
        });
        if (res.result && res.result.success) {
            return res.result.data;
        }
        return { totalInvited: 0, totalReward: 0, nextMilestone: null };
    } catch (err) {
        console.error('[PointsManager] getInviteStats error:', err);
        return { totalInvited: 0, totalReward: 0, nextMilestone: null };
    }
}

module.exports = {
    getBalance,
    checkIn,
    getTransactions,
    generateTipCode,
    hasCheckedInToday,
    claimAchievementReward,
    bindReferral,
    getInviteStats
};
