const contextManager = require('./context-manager');
const historyManager = require('./history-manager');
const storage = require('./storage');

/**
 * AI 智能决策引擎 (AI Engine)
 * 负责与云端 LLM 通信，获取智能权重
 * 采用"静默预加载"策略
 */
class AIEngine {
    constructor() {
        this.cachedWeights = null; // 缓存 AI 计算出的权重 Map { name: weight }
        this.isFetching = false;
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
        console.log('[AIEngine] Starting Prefetch...');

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
                const recommendedTags = aiData.recommended_tags || {};

                // 3. 将 Tag 权重映射到 Item 权重
                const newWeights = {};
                items.forEach(item => {
                    let weight = 1.0;
                    if (item.tags && Array.isArray(item.tags)) {
                        item.tags.forEach(tag => {
                            if (recommendedTags[tag]) {
                                weight *= recommendedTags[tag];
                            }
                        });
                    }
                    newWeights[item.name] = weight;
                });

                this.cachedWeights = newWeights;
                console.log(`[AIEngine] Weights updated! AI Reason: ${aiData.reasoning || 'N/A'}`);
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
        const sliceItems = items.slice(0, 20);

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
                sample_items: itemNames
            }
        };
    }

    /**
     * 获取权重 (同步)
     * 如果 AI 数据还没准备好，或者开关没开，返回 null，由 Controller 降级到 BaseEngine
     */
    calculateWeights(items) {
        // 1. 如果没有缓存数据，直接降级
        if (!this.cachedWeights) {
            console.warn('[AIEngine] Not ready, falling back to BaseEngine');
            return null;
        }

        console.log('[AIEngine] Using AI Weights!');

        // 2. 应用缓存的权重
        return items.map(item => {
            const aiWeight = this.cachedWeights[item.name];
            const newItem = { ...item };

            if (aiWeight !== undefined) {
                newItem.weight = aiWeight;
            } else {
                newItem.weight = 1.0; // 默认
            }
            return newItem;
        });
    }

    /**
     * 清除缓存 (例如切换了列表)
     */
    clearCache() {
        this.cachedWeights = null;
    }
}

module.exports = new AIEngine();
