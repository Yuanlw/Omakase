/**
 * 历史记录管理器 (HistoryManager)
 * 负责记录用户的决策结果，用于 L1 (抗疲劳) 和 L3 (偏好分析)
 */
class HistoryManager {
    constructor() {
        this.STORAGE_KEY = 'omakase_decision_history';
        this.MAX_HISTORY = 100; // 最多保留100条记录
        this.DEDUP_WINDOW_MS = 5 * 60 * 1000; // 5分钟时间窗口去重
    }

    /**
     * 记录一次选择
     * @param {Object} item - 被选中的食物对象 {id, name, tags...}
     * @param {boolean} accepted - 用户是否接受了推荐 (null=待定, true=接受, false=拒绝)
     */
    add(item, accepted = null) {
        try {
            const history = this.getAll();
            const now = Date.now();

            // 时间窗口去重：5分钟内的选择视为"同一顿饭"，覆盖之前的记录，只保留最终选择
            const lastRecord = history[0];
            if (lastRecord && (now - lastRecord.timestamp) < this.DEDUP_WINDOW_MS) {
                // 覆盖已有记录（同一顿饭只保留最终选择）
                lastRecord.itemId = item.id;
                lastRecord.name = item.name;
                lastRecord.tags = item.tags || [];
                lastRecord.timestamp = now;
                lastRecord.accepted = accepted;
                wx.setStorageSync(this.STORAGE_KEY, history);
                console.log('History: replaced with final choice (same meal)', item.name);
                return lastRecord;
            }

            // 正常新增
            const record = {
                itemId: item.id,
                name: item.name,
                timestamp: now,
                tags: item.tags || [],
                accepted: accepted,
                synced: false  // 预留：用于未来云同步
            };

            // 插入头部
            history.unshift(record);

            // 截断
            if (history.length > this.MAX_HISTORY) {
                history.length = this.MAX_HISTORY;
            }

            wx.setStorageSync(this.STORAGE_KEY, history);
            return record;
        } catch (e) {
            console.error('Failed to save history:', e);
            return null;
        }
    }

    /**
     * 更新最后一条记录的接受状态
     * @param {boolean} accepted 
     */
    updateLastAccepted(accepted) {
        try {
            const history = this.getAll();
            if (history.length > 0) {
                history[0].accepted = accepted;
                wx.setStorageSync(this.STORAGE_KEY, history);
            }
        } catch (e) {
            console.error('Failed to update history:', e);
        }
    }

    /**
     * 获取所有历史记录
     * @returns {Array}
     */
    getAll() {
        return wx.getStorageSync(this.STORAGE_KEY) || [];
    }

    /**
     * 获取最近的 N 条记录
     * @param {number} limit 
     */
    getRecent(limit = 10) {
        return this.getAll().slice(0, limit);
    }

    /**
     * 获取最近 N 天内吃过的具体 Item ID 集合
     * 用于 L1 规则：三天内不吃重复的
     * @param {number} days 
     */
    getRecentItemIds(days = 3) {
        const history = this.getAll();
        const now = Date.now();
        const cutoff = now - (days * 24 * 60 * 60 * 1000);

        const recentItems = new Set();

        for (const record of history) {
            if (record.timestamp >= cutoff) {
                recentItems.add(record.itemId);
            } else {
                break; // 历史记录是按时间倒序的，一旦超过时间就可以停止
            }
        }

        return Array.from(recentItems);
    }

    /**
     * 清除历史
     */
    clear() {
        wx.removeStorageSync(this.STORAGE_KEY);
    }
}

module.exports = new HistoryManager();
