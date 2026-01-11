const historyManager = require('./history-manager');
const contextManager = require('./context-manager');

/**
 * 基础决策引擎 (Base Engine)
 * 基于规则计算候选项的动态权重
 */
class BaseEngine {
    constructor() {
        this.DEFAULT_WEIGHT = 1.0;
    }

    /**
     * 计算动态权重
     * @param {Array} items - 原始候选项列表
     * @returns {Array} 带有动态 weight 的新列表
     */
    /**
     * 时段标签别名映射 (解决预设菜单标签与时段系统不一致问题)
     */
    static TIME_SLOT_ALIASES = {
        'afternoon_tea': ['afternoon_tea', 'snack'],  // 下午茶时段也匹配 snack 标签
        'midnight_snack': ['midnight_snack', 'late_night'],
        'breakfast': ['breakfast', 'morning'],
        'lunch': ['lunch', 'midday'],
        'dinner': ['dinner', 'evening']
    };

    calculateWeights(items) {
        if (!items || !Array.isArray(items) || items.length === 0) return [];

        // 1. 获取上下文数据
        let timeSlot = 'unknown';
        let recentIds = [];
        let recentRejectedIds = [];

        try {
            timeSlot = contextManager.getCurrentTimeSlot(); // e.g. 'lunch'
            recentIds = historyManager.getRecentItemIds(3); // 最近3天吃过的
            recentRejectedIds = this._getRecentRejectedIds(7); // 最近7天被拒绝的
        } catch (e) {
            console.error('BaseEngine: failed to get context', e);
        }

        // 2. 遍历计算
        return items.map(item => {
            // 深拷贝，避免修改原数据
            const newItem = { ...item };

            // 初始化权重 (如果原数据没有weight，默认为1)
            let weight = (typeof newItem.weight === 'number' && newItem.weight > 0) ? newItem.weight : this.DEFAULT_WEIGHT;

            // ===========================
            // Rule 1: 抗疲劳 (L1)
            // ===========================
            if (recentIds.includes(newItem.id)) {
                weight = 0; // 最近吃过的，直接排除
                // console.log(`[BaseEngine] Filtered out ${newItem.name} (Recent History)`);
            }

            // ===========================
            // Rule 2: 时段匹配 (L2)
            // ===========================
            // 只有当 item 有标签，且基础权重不为0时才启用此规则
            if (weight > 0 && newItem.tags && Array.isArray(newItem.tags) && newItem.tags.length > 0) {
                const itemTags = newItem.tags;

                // 获取当前时段及其别名标签
                const timeSlotAliases = BaseEngine.TIME_SLOT_ALIASES[timeSlot] || [timeSlot];

                // 检查是否包含当前时段或其别名标签
                const isMatchTime = itemTags.some(tag => timeSlotAliases.includes(tag));

                if (!isMatchTime) {
                    // 策略：如果这是一道"早餐专属"的菜，但在"晚餐"时段，应该大幅降权
                    // 但如果这是一道"通用"菜（没有 breakfast/lunch/dinner 标签），则不降权
                    const allTimeSlotTags = Object.values(BaseEngine.TIME_SLOT_ALIASES).flat();
                    const hasTimeConstraint = itemTags.some(t => allTimeSlotTags.includes(t));

                    if (hasTimeConstraint) {
                        weight = weight * 0.1; // 严重降权，但保留一丝可能性 (惊喜感)
                    }
                } else {
                    weight = weight * 1.5; // 命中当前时段，适当加权
                }
            }

            // ===========================
            // Rule 3: 用户偏好 (Preference)
            // ===========================
            // 最近被拒绝的选项降权，但不完全排除
            if (weight > 0 && recentRejectedIds.includes(newItem.id)) {
                weight = weight * 0.5; // 被拒绝过的降权50%
                // console.log(`[BaseEngine] Penalized ${newItem.name} (Recently Rejected)`);
            }

            newItem.weight = weight;
            return newItem;
        });
    }
    /**
     * 获取最近被用户拒绝的选项ID（私有辅助方法）
     * @param {number} days - 天数范围
     * @returns {Array} 被拒绝的item ID列表
     */
    _getRecentRejectedIds(days = 7) {
        try {
            const history = historyManager.getAll();
            const now = Date.now();
            const cutoff = now - (days * 24 * 60 * 60 * 1000);

            const rejectedIds = new Set();
            for (const record of history) {
                if (record.timestamp >= cutoff && record.accepted === false) {
                    rejectedIds.add(record.itemId);
                } else if (record.timestamp < cutoff) {
                    break; // 历史记录按时间倒序，超过时间可停止
                }
            }
            return Array.from(rejectedIds);
        } catch (e) {
            console.error('BaseEngine: failed to get rejected ids', e);
            return [];
        }
    }
}

module.exports = new BaseEngine();
