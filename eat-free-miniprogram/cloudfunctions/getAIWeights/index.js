// cloudfunctions/getAIWeights/index.js
const cloud = require('wx-server-sdk');
const axios = require('axios');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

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
Your goal is to analyze the user's context (time, day of week, history) and the available menu tags, then output "recommended weights" for food categories.

Output Schema:
{
  "reasoning": "Brief explanation of why (max 50 words).",
  "recommended_tags": {
    "tag_name": 1.5, // >1.0 for boost
    "another_tag": 0.5 // <1.0 for penalty
  }
}

Rules:
1. ONLY return valid JSON. Do not return markdown code blocks.
2. Analyze the 'env' (time, day_of_week) and 'history' (anti-fatigue + preference).
3. If it's morning (6-10am), strictly boost 'breakfast' items.
4. If usage history shows a tag (e.g. 'spicy') in the last 2-3 days, penalize that tag.
5. **Weekly Reset Pattern**: Human eating habits often reset weekly. Something rejected on Monday may be desired again by Friday. Don't over-penalize items from earlier in the same week.
6. **Weekday vs Weekend**: Weekday lunches favor 'quick' and 'lunch' tags. Weekends favor 'feast', 'social', 'dinner' tags.
7. **Fatigue Decay**: The penalty for recently eaten food should decay over time:
   - Day 0-1: Heavy penalty (0.2-0.3)
   - Day 2-3: Moderate penalty (0.5-0.6)
   - Day 4+: Minimal or no penalty (0.8-1.0)
8. Look for patterns in history: if user consistently eats a certain type on specific days, boost that type.
`;
}

// ==========================================
// 4. Main Entry
// ==========================================
exports.main = async (event, context) => {
    const { payload, aiConfig } = event;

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
        } catch (e) {
            console.error('JSON Parse Failed:', content);
            // Fallback
            jsonResult = { error: 'parse_failed', recommended_tags: {} };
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
