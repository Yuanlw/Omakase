/**
 * 订阅管理器 - 前端封装
 * 统一封装 subscriptionManager 云函数调用
 */

/**
 * 订阅周报
 * @returns {Promise<Object>} { success, data: { status, expiresAt, balance, message } }
 */
async function subscribe() {
    try {
        const res = await wx.cloud.callFunction({
            name: 'subscriptionManager',
            data: { action: 'subscribe' }
        });
        return res.result || { success: false, error: '订阅失败' };
    } catch (err) {
        console.error('[SubscriptionManager] subscribe error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 取消订阅
 * @returns {Promise<Object>} { success, data: { status, expiresAt, message } }
 */
async function unsubscribe() {
    try {
        const res = await wx.cloud.callFunction({
            name: 'subscriptionManager',
            data: { action: 'unsubscribe' }
        });
        return res.result || { success: false, error: '取消订阅失败' };
    } catch (err) {
        console.error('[SubscriptionManager] unsubscribe error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 查询订阅状态
 * @returns {Promise<Object>} { subscribed, status, expiresAt, daysLeft, unreadCount, expiryWarning }
 */
async function getStatus() {
    try {
        const res = await wx.cloud.callFunction({
            name: 'subscriptionManager',
            data: { action: 'getStatus' }
        });
        if (res.result && res.result.success) {
            return res.result.data;
        }
        return { subscribed: false, status: 'none', unreadCount: 0 };
    } catch (err) {
        console.error('[SubscriptionManager] getStatus error:', err);
        return { subscribed: false, status: 'none', unreadCount: 0 };
    }
}

/**
 * 同步历史记录到云端
 * @param {Array} records - 历史记录数组
 * @returns {Promise<Object>} { success, data: { synced } }
 */
async function syncHistory(records) {
    try {
        const res = await wx.cloud.callFunction({
            name: 'subscriptionManager',
            data: { action: 'syncHistory', records }
        });
        return res.result || { success: false };
    } catch (err) {
        console.error('[SubscriptionManager] syncHistory error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 标记周报已读
 * @param {string} [reportId] - 指定周报ID，不传则标记全部
 */
async function markRead(reportId) {
    try {
        const res = await wx.cloud.callFunction({
            name: 'subscriptionManager',
            data: { action: 'markRead', reportId }
        });
        return res.result || { success: false };
    } catch (err) {
        console.error('[SubscriptionManager] markRead error:', err);
        return { success: false, error: err.message };
    }
}

/**
 * 获取周报列表
 * @param {number} [limit=10] - 返回条数
 * @returns {Promise<Array>}
 */
async function getReports(limit = 10) {
    try {
        const res = await wx.cloud.callFunction({
            name: 'subscriptionManager',
            data: { action: 'getReports', limit }
        });
        if (res.result && res.result.success) {
            return res.result.data;
        }
        return [];
    } catch (err) {
        console.error('[SubscriptionManager] getReports error:', err);
        return [];
    }
}

module.exports = {
    subscribe,
    unsubscribe,
    getStatus,
    syncHistory,
    markRead,
    getReports
};
