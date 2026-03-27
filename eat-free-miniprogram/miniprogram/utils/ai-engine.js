const contextManager = require('./context-manager');
const historyManager = require('./history-manager');
const storage = require('./storage');

/**
 * AI 智能决策引擎 (AI Engine) - v2.0 Top-N 排序模式
 * 负责与云端 LLM 通信，获取智能推荐排序
 * 采用"预加载 + 队列消费"策略
 */
class AIEngine {
    constructor() {
        // v2.0: 从权重 Map 改为有序队列
        this.rankedQueue = [];      // AI 返回的有序推荐列表 (item names)
        this.consumedIndex = 0;     // 当前消费到第几个
        this.isFetching = false;
        this.lastReasoning = '';    // AI 的推荐理由
    }

    /**
     * 触发静默预加载
     * 在 App 启动或进入页面时调用
     * @param {Array} items - 当前候选项
     */
    async prefetchWeights(items) {
        if (this.isFetching) return;

        const settings = storage.getSettings();
        if (!settings.useAI) return; // double check

        this.isFetching = true;
        console.log('[AIEngine] Starting Prefetch (Top-N Mode)...');

        try {
            // 1. 构建真实的数据包 (Payload)
            const payload = this._buildPayload(items);
            console.log('[AIEngine] Payload:', JSON.stringify(payload));

            // 2. 调用云函数
            const res = await wx.cloud.callFunction({
                name: 'getAIWeights',
                data: {
                    payload: payload,
                    aiConfig: settings.aiConfig
                }
            });

            console.log('[AIEngine] Cloud Response:', res.result);

            if (res.result && res.result.success && res.result.data) {
                const aiData = res.result.data;

                // v2.0: 解析 ranked_items 数组
                if (aiData.ranked_items && Array.isArray(aiData.ranked_items)) {
                    this.rankedQueue = aiData.ranked_items;
                    this.consumedIndex = 0;
                    this.lastReasoning = aiData.reasoning || '';
                    console.log(`[AIEngine] Queue loaded! ${this.rankedQueue.length} items. Reason: ${this.lastReasoning}`);
                } else {
                    console.warn('[AIEngine] No ranked_items in response, falling back to empty queue');
                    this.rankedQueue = [];
                }
            } else if (res.result && res.result.silent) {
                // 静默降级：限额超限，不显示错误，静默使用基础引擎
                if (res.result.pointsInsufficient) {
                    console.log('[AIEngine] Quota exceeded & O币不足, silently falling back to BaseEngine');
                } else {
                    console.log('[AIEngine] Quota exceeded, silently falling back to BaseEngine');
                }
                this.rankedQueue = [];
            } else {
                console.warn('[AIEngine] Cloud returned error or invalid data:', res.result);
            }

        } catch (e) {
            console.error('[AIEngine] Cloud Call Failed:', e);
        } finally {
            this.isFetching = false;
        }
    }

    /**
     * 构建发送给 AI 的上下文数据包
     * @param {Array} items 
     * @returns {Object} payload
     */
    _buildPayload(items) {
        // 1. 环境 (Context)
        const context = contextManager.getContext();
        const env = {
            time_slot: context.timeSlot,
            day_of_week: context.dayOfWeek,
            local_hour: new Date().getHours()
        };

        // 2. 历史 (History - Recent 5 items)
        const rawHistory = historyManager.getRecent(5);
        const historySummary = rawHistory.map(r => {
            const tagsStr = r.tags ? r.tags.join(',') : '';
            // 格式: "Name (tag1,tag2)"
            return `${r.name} (${tagsStr})`;
        });

        // 3. 菜单摘要 (Menu Context)
        // 提取当前列表中出现过的所有 Tag，供 AI 参考
        const allTags = new Set();
        const itemNames = [];

        // 只取前 20 个 Item 避免包体过大
        const enabledItems = items.filter(i => i.enabled);
        const sliceItems = enabledItems.slice(0, 20);

        sliceItems.forEach(item => {
            itemNames.push(item.name);
            if (item.tags) {
                item.tags.forEach(t => allTags.add(t));
            }
        });

        return {
            env,
            user_profile: {
                history_summary: historySummary
            },
            menu_context: {
                available_tags: Array.from(allTags),
                sample_items: itemNames  // AI 将基于这个列表进行排序
            }
        };
    }

    /**
     * [v2.0 新增] 从队列中消费下一个推荐
     * @param {Array} items - 当前候选项列表
     * @param {Array} excludeIds - 需要排除的选项ID列表
     * @returns {Object|null} 下一个推荐的 Item 对象，如果队列耗尽返回 null
     */
    consumeNext(items, excludeIds = []) {
        if (!this.rankedQueue || this.rankedQueue.length === 0) {
            console.warn('[AIEngine] Queue is empty, cannot consume');
            return null;
        }

        // 构建 excludeIds 对应的 name 集合，用于快速查找
        const excludeNames = new Set();
        items.forEach(item => {
            if (excludeIds.includes(item.id)) {
                excludeNames.add(item.name);
            }
        });

        // 遍历队列，找到第一个有效的推荐
        while (this.consumedIndex < this.rankedQueue.length) {
            const recommendedName = this.rankedQueue[this.consumedIndex];
            this.consumedIndex++;

            // 检查是否在排除列表中
            if (excludeNames.has(recommendedName)) {
                console.log(`[AIEngine] Skipping excluded: ${recommendedName}`);
                continue;
            }

            // 在 items 中查找对应的 Item 对象
            const foundItem = items.find(item =>
                item.name === recommendedName && item.enabled
            );

            if (foundItem) {
                console.log(`[AIEngine] Consuming #${this.consumedIndex}: ${foundItem.name}`);
                return foundItem;
            } else {
                console.log(`[AIEngine] Item not found or disabled: ${recommendedName}`);
            }
        }

        // 队列耗尽
        console.log('[AIEngine] Queue exhausted!');
        this._triggerRefetch(items);
        return null;
    }

    /**
     * [v2.0 新增] 异步触发重新加载队列
     * @param {Array} items 
     */
    _triggerRefetch(items) {
        if (this.isFetching) return;

        console.log('[AIEngine] Triggering background refetch...');
        // 异步执行，不阻塞当前流程
        setTimeout(() => {
            this.prefetchWeights(items);
        }, 100);
    }

    /**
     * [v2.0 新增] 检查队列是否可用
     * @returns {boolean}
     */
    isQueueAvailable() {
        return this.rankedQueue &&
            this.rankedQueue.length > 0 &&
            this.consumedIndex < this.rankedQueue.length;
    }

    /**
     * [v2.0 新增] 获取队列剩余数量
     * @returns {number}
     */
    getRemainingCount() {
        if (!this.rankedQueue) return 0;
        return Math.max(0, this.rankedQueue.length - this.consumedIndex);
    }

    /**
     * [保留兼容] 获取权重 (同步)
     * 如果 AI 数据还没准备好，或者开关没开，返回 null，由 Controller 降级到 BaseEngine
     * @deprecated 建议使用 consumeNext() 方法
     */
    calculateWeights(items) {
        // v2.0: 这个方法仍然保留兼容性
        // 如果队列可用，将队列转换为权重（排名越靠前权重越高）
        if (!this.rankedQueue || this.rankedQueue.length === 0) {
            console.warn('[AIEngine] Not ready, falling back to BaseEngine');
            return null;
        }

        console.log('[AIEngine] Converting queue to weights (legacy mode)');

        // 根据排名分配权重
        const nameToRank = new Map();
        this.rankedQueue.forEach((name, index) => {
            // 排名越靠前，权重越高 (例如 1.0, 0.9, 0.8, ...)
            const weight = Math.max(0.1, 1.0 - (index * 0.1));
            nameToRank.set(name, weight);
        });

        return items.map(item => {
            const aiWeight = nameToRank.get(item.name);
            const newItem = { ...item };
            newItem.weight = aiWeight !== undefined ? aiWeight : 0.5; // 不在列表中的默认低权重
            return newItem;
        });
    }

    /**
     * 清除缓存 (例如切换了列表)
     */
    clearCache() {
        this.rankedQueue = [];
        this.consumedIndex = 0;
        this.lastReasoning = '';
    }
}

module.exports = new AIEngine();
