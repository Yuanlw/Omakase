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

            // 时间窗口去重：5分钟内的选择视为"同一顿饭"
            // 但只有当上一条记录还"未决定"(accepted === null)时才覆盖
            // 如果上一条已经"接受"了(accepted === true)，说明那是最终选择，应该新增记录
            const lastRecord = history[0];
            const isWithinWindow = lastRecord && (now - lastRecord.timestamp) < this.DEDUP_WINDOW_MS;
            const lastNotDecided = lastRecord && lastRecord.accepted === null;

            if (isWithinWindow && lastNotDecided) {
                // 覆盖未决定的记录（用户还在纠结中）
                lastRecord.itemId = item.id;
                lastRecord.name = item.name;
                lastRecord.tags = item.tags || [];
                lastRecord.timestamp = now;
                lastRecord.accepted = accepted;
                wx.setStorageSync(this.STORAGE_KEY, history);
                console.log('History: replaced undecided choice (same meal)', item.name);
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

            // 异步同步到云端（不阻塞主流程）
            this._syncToCloud(record);

            return record;
        } catch (e) {
            console.error('Failed to save history:', e);
            return null;
        }
    }

    /**
     * 异步同步单条记录到云端
     * @param {Object} record
     */
    _syncToCloud(record) {
        try {
            wx.cloud.callFunction({
                name: 'subscriptionManager',
                data: {
                    action: 'syncHistory',
                    records: [record]
                }
            }).then(() => {
                console.log('[History] Synced to cloud:', record.name);
            }).catch(err => {
                console.warn('[History] Cloud sync failed:', err);
            });
        } catch (e) {
            // 静默失败，不影响主流程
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
     * 获取最近 N 天内"真正吃过"的 Item ID 集合
     * 只返回 accepted = true 的记录（用户确认吃了的）
     * 用于 L1 规则：短期内不吃重复的
     * @param {number} days 
     */
    getRecentItemIds(days = 1) {
        const history = this.getAll();
        const now = Date.now();
        const cutoff = now - (days * 24 * 60 * 60 * 1000);

        const recentItems = new Set();

        for (const record of history) {
            if (record.timestamp >= cutoff) {
                // 只统计被"接受"的选项（真正吃了的）
                if (record.accepted === true) {
                    recentItems.add(record.itemId);
                }
            } else {
                break; // 历史记录是按时间倒序的，一旦超过时间就可以停止
            }
        }

        return Array.from(recentItems);
    }

    /**
     * 根据时间戳删除单条记录
     * @param {number} timestamp 
     * @returns {boolean} 是否删除成功
     */
    deleteByTimestamp(timestamp) {
        try {
            const history = this.getAll();
            const index = history.findIndex(r => r.timestamp === timestamp);
            if (index !== -1) {
                history.splice(index, 1);
                wx.setStorageSync(this.STORAGE_KEY, history);
                return true;
            }
            return false;
        } catch (e) {
            console.error('Failed to delete history record:', e);
            return false;
        }
    }

    /**
     * 清除历史
     */
    clear() {
        wx.removeStorageSync(this.STORAGE_KEY);
    }
}

module.exports = new HistoryManager();
