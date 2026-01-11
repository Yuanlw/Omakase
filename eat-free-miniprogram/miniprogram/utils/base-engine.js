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
    calculateWeights(items) {
        if (!items || !Array.isArray(items) || items.length === 0) return [];

        // 1. 获取上下文数据
        let timeSlot = 'unknown';
        let recentIds = [];

        try {
            timeSlot = contextManager.getCurrentTimeSlot(); // e.g. 'lunch'
            recentIds = historyManager.getRecentItemIds(3); // 最近3天吃过的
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

                // 检查是否包含当前时段的标签 (如 'lunch')
                const isMatchTime = itemTags.includes(timeSlot);

                if (!isMatchTime) {
                    // 策略：如果这是一道"早餐专属"的菜，但在"晚餐"时段，应该大幅降权
                    // 但如果这是一道"通用"菜（没有 breakfast/lunch/dinner 标签），则不降权
                    const hasTimeConstraint = ['breakfast', 'lunch', 'dinner', 'afternoon_tea', 'midnight_snack'].some(t => itemTags.includes(t));

                    if (hasTimeConstraint) {
                        weight = weight * 0.1; // 严重降权，但保留一丝可能性 (惊喜感)
                    }
                } else {
                    weight = weight * 1.5; // 命中当前时段，适当加权
                }
            }

            newItem.weight = weight;
            return newItem;
        });
    }
}

module.exports = new BaseEngine();
