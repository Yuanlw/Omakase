// cloudfunctions/getAIWeights/index.js
const cloud = require('wx-server-sdk');
const axios = require('axios');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;

// 获取东八区当天日期字符串 (YYYY-MM-DD)
function getTodayStr() {
    const now = new Date();
    const offset = 8 * 60; // UTC+8
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    return local.toISOString().split('T')[0];
}

// ==========================================
// 限额配置（智能引擎：静默降级，不提示用户）
// ==========================================
const AI_DAILY_LIMIT = 10;

// ==========================================
// 限额检查函数（静默模式）
// ==========================================
async function checkAndUpdateQuota(openid) {
    const today = getTodayStr();
    const quotaCollection = db.collection('ai_quota');

    try {
        // 查询今日记录
        const record = await quotaCollection
            .where({
                openid: openid,
                type: 'aiWeights',
                date: today
            })
            .get();

        let currentCount = 0;

        if (record.data.length > 0) {
            currentCount = record.data[0].count || 0;

            // 检查是否超限（静默返回，不记录日志避免暴露）
            if (currentCount >= AI_DAILY_LIMIT) {
                return { allowed: false, count: currentCount };
            }

            // 更新计数
            await quotaCollection.doc(record.data[0]._id).update({
                data: {
                    count: _.inc(1),
                    updated_at: db.serverDate()
                }
            });
        } else {
            // 创建新记录
            await quotaCollection.add({
                data: {
                    openid: openid,
                    type: 'aiWeights',
                    date: today,
                    count: 1,
                    created_at: db.serverDate(),
                    updated_at: db.serverDate()
                }
            });
        }

        return { allowed: true, count: currentCount + 1 };
    } catch (err) {
        console.error('[getAIWeights] Quota check error:', err);
        // 出错时允许调用
        return { allowed: true, count: 0 };
    }
}

// ==========================================
// O币点数扣除（超出免费额度时使用）
// ==========================================
const AI_WEIGHTS_POINT_COST = 5; // 超额后每次消耗 5 O币

async function tryDeductPoints(openid, amount, source) {
    try {
        const pointsCollection = db.collection('user_points');
        const transCollection = db.collection('point_transactions');

        const result = await pointsCollection
            .where({ _openid: openid })
            .limit(1)
            .get();

        if (result.data.length === 0) {
            return { success: false, reason: 'NO_POINTS_RECORD' };
        }

        const userPoints = result.data[0];
        const currentBalance = userPoints.balance || 0;

        if (currentBalance < amount) {
            return { success: false, reason: 'INSUFFICIENT_POINTS', balance: currentBalance };
        }

        const newBalance = currentBalance - amount;
        await pointsCollection.doc(userPoints._id).update({
            data: {
                balance: newBalance,
                totalSpent: _.inc(amount),
                updatedAt: db.serverDate()
            }
        });

        // 记录交易流水
        try {
            await transCollection.add({
                data: {
                    _openid: openid,
                    type: 'spend',
                    source: source,
                    amount: amount,
                    balanceAfter: newBalance,
                    desc: `AI智能推荐（超额）-${amount} O币`,
                    createdAt: db.serverDate()
                }
            });
        } catch (e) {
            console.warn('[getAIWeights] Transaction log failed:', e);
        }

        return { success: true, balance: newBalance };
    } catch (err) {
        console.error('[getAIWeights] tryDeductPoints error:', err);
        return { success: false, reason: 'ERROR' };
    }
}

// ==========================================
// 1. LLM Adapters
// ==========================================

class LLMAdapter {
    constructor(config) {
        this.config = config;
    }
    async chat(messages) { throw new Error('Not Implemented'); }
}

class OpenAICompatibleAdapter extends LLMAdapter {
    async chat(messages) {
        const { baseUrl, apiKey, modelName } = this.config;

        // 修正 BaseURL: 移除末尾斜杠，确保路径拼接正确
        const cleanUrl = baseUrl.replace(/\/+$/, '');
        const url = `${cleanUrl}/chat/completions`;

        console.log(`[Adapter] Calling ${url} with model ${modelName}`);

        try {
            const resp = await axios.post(url, {
                model: modelName,
                messages: messages,
                temperature: 0.7,
                response_format: { type: "json_object" } // 强制 JSON 输出 (如果模型支持)
            }, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: 10000 // 10s 超时
            });

            return resp.data;
        } catch (err) {
            console.error('[Adapter] Error:', err.response ? err.response.data : err.message);
            throw err;
        }
    }
}

// ==========================================
// 2. Factory
// ==========================================
class AdapterFactory {
    static create(aiConfig) {
        // 默认配置 (Official / DeepSeek)
        // 必须从环境变量读取 API Key，不允许硬编码
        const apiKeyFromEnv = process.env.DEEPSEEK_KEY;

        if (!apiKeyFromEnv && (!aiConfig || aiConfig.mode !== 'custom')) {
            console.error('[AdapterFactory] DEEPSEEK_KEY 环境变量未配置！');
            throw new Error('AI服务配置错误：请在云函数环境变量中配置 DEEPSEEK_KEY');
        }

        const DEFAULT_OFFICIAL_CONFIG = {
            baseUrl: 'https://api.deepseek.com',
            apiKey: apiKeyFromEnv,
            modelName: 'deepseek-chat'
        };

        if (aiConfig && aiConfig.mode === 'custom') {
            if (!aiConfig.customKey) {
                throw new Error('自定义AI配置错误：必须提供 API Key');
            }
            return new OpenAICompatibleAdapter({
                baseUrl: aiConfig.customUrl || DEFAULT_OFFICIAL_CONFIG.baseUrl,
                apiKey: aiConfig.customKey,
                modelName: aiConfig.customModel || 'deepseek-chat'
            });
        } else {
            // Official Mode
            return new OpenAICompatibleAdapter(DEFAULT_OFFICIAL_CONFIG);
        }
    }
}

// ==========================================
// 3. Prompt Engineering
// ==========================================
function buildSystemPrompt() {
    return `You are a strict JSON-only API for a food recommendation engine.
Your goal is to analyze the user's context (time, day of week, history) and the available menu items, then output a **ranked recommendation list** of the top 10 items.

Output Schema:
{
  "reasoning": "Brief explanation of your ranking logic (max 50 words).",
  "ranked_items": ["item_name_1", "item_name_2", "item_name_3", ..., "item_name_10"]
}

Rules:
1. ONLY return valid JSON. Do not return markdown code blocks.
2. "ranked_items" must be an array of item names from the provided "sample_items", ordered from MOST recommended to LEAST.
3. Return up to 10 items. If fewer than 10 items are available, return all of them in order.
4. Analyze the 'env' (time, day_of_week) and 'history' (anti-fatigue + preference).
5. If it's morning (6-10am), rank 'breakfast' items higher.
6. If an item appears in recent history (last 2-3 days), rank it LOWER to avoid repetition.
7. **Weekly Reset Pattern**: Human eating habits reset weekly. Something eaten on Monday may be desired again by Friday.
8. **Weekday vs Weekend**: Weekday lunches favor 'quick' and 'lunch' style items. Weekends favor 'feast', 'social', 'dinner' style items.
9. **Fatigue Decay**: Recent items should be penalized but decay over time:
   - Day 0-1: Rank much lower
   - Day 2-3: Rank somewhat lower
   - Day 4+: Minimal penalty
10. Look for patterns in history: if user consistently eats a certain type on specific days, rank that type higher.
11. IMPORTANT: Only include items from the "sample_items" list. Do not invent new item names.
`;
}

// ==========================================
// 4. Main Entry
// ==========================================
exports.main = async (event, context) => {
    const { payload, aiConfig } = event;

    // 获取用户 openid
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    // 检查限额（静默模式，不提示用户）
    let usedPoints = false;
    if (openid) {
        const quotaResult = await checkAndUpdateQuota(openid);
        if (!quotaResult.allowed) {
            // 免费额度用完，尝试使用 O 币
            const pointsResult = await tryDeductPoints(openid, AI_WEIGHTS_POINT_COST, 'ai_weights');
            if (!pointsResult.success) {
                // O 币也不足，静默降级
                return {
                    success: false,
                    error: 'QUOTA_EXCEEDED',
                    silent: true,
                    pointsInsufficient: true,
                    pointsBalance: pointsResult.balance || 0
                };
            }
            // O 币扣除成功，继续执行
            usedPoints = true;
        }
    }

    // payload: { env, user_profile, menu_context }
    // aiConfig: { mode, customUrl... }

    try {
        const adapter = AdapterFactory.create(aiConfig);

        // 构建 Prompt
        const userMessage = JSON.stringify(payload);

        // 调用 LLM
        const llmResp = await adapter.chat([
            { role: 'system', content: buildSystemPrompt() },
            { role: 'user', content: userMessage }
        ]);

        // 解析结果
        const content = llmResp.choices[0].message.content;

        // 尝试解析 JSON (防止模型返回 Markdown)
        let jsonResult;
        try {
            // 移除可能存在的 ```json 包裹
            const cleanContent = content.replace(/```json/g, '').replace(/```/g, '').trim();
            jsonResult = JSON.parse(cleanContent);

            // 响应验证与修正：处理 LLM 可能返回的不同字段名
            if (!jsonResult.ranked_items) {
                console.warn('[AIWeights] No ranked_items found, attempting to fix...');

                // 尝试从其他可能的字段名中恢复
                const possibleFields = ['recommended_items', 'items', 'recommendations', 'ranked_list', 'top_items'];
                for (const field of possibleFields) {
                    if (Array.isArray(jsonResult[field])) {
                        console.log(`[AIWeights] Found items in field: ${field}`);
                        jsonResult.ranked_items = jsonResult[field];
                        break;
                    }
                }

                // 如果 recommended_tags 是数组，也尝试使用
                if (!jsonResult.ranked_items && Array.isArray(jsonResult.recommended_tags)) {
                    console.log('[AIWeights] Using recommended_tags as ranked_items');
                    jsonResult.ranked_items = jsonResult.recommended_tags;
                }

                // 如果仍然没有找到，从 payload 的 sample_items 生成默认顺序
                if (!jsonResult.ranked_items && payload.menu_context && payload.menu_context.sample_items) {
                    console.warn('[AIWeights] Falling back to sample_items order');
                    jsonResult.ranked_items = payload.menu_context.sample_items;
                    jsonResult.reasoning = (jsonResult.reasoning || '') + ' (AI response format error, using default order)';
                }
            }

            // 最终检查：确保 ranked_items 是数组
            if (!Array.isArray(jsonResult.ranked_items)) {
                jsonResult.ranked_items = [];
            }

        } catch (e) {
            console.error('JSON Parse Failed:', content);
            // Fallback: 使用 sample_items 作为默认顺序
            const defaultItems = (payload.menu_context && payload.menu_context.sample_items) || [];
            jsonResult = {
                error: 'parse_failed',
                ranked_items: defaultItems,
                reasoning: 'AI response parsing failed, using default menu order.'
            };
        }

        return {
            success: true,
            data: jsonResult,
            meta: {
                model: llmResp.model,
                usage: llmResp.usage
            }
        };

    } catch (err) {
        return {
            success: false,
            error: err.message
        };
    }
};
