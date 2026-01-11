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
        // 实际生产环境应该从 process.env 读取加密的 Key
        const DEFAULT_OFFICIAL_CONFIG = {
            baseUrl: 'https://api.deepseek.com',
            apiKey: process.env.DEEPSEEK_KEY || 'sk-edd05256e29749508542289669528659', // 这里为了演示方便先硬编码，用户请替换
            modelName: 'deepseek-chat'
        };

        if (aiConfig && aiConfig.mode === 'custom') {
            return new OpenAICompatibleAdapter({
                baseUrl: aiConfig.customUrl || DEFAULT_OFFICIAL_CONFIG.baseUrl,
                apiKey: aiConfig.customKey, // 用户必须提供 Key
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
Your goal is to analyze the user's context (time, history) and the available menu tags, then output "recommended weights" for food categories.

Output Schema:
{
  "reasoning": "Brief explanation of why (max 30 words).",
  "recommended_tags": {
    "tag_name": 1.5, // >1.0 for boost
    "another_tag": 0.5 // <1.0 for penalty
  }
}

Rules:
1. ONLY return valid JSON. Do not return markdown code blocks.
2. Analyze the 'env' (time) and 'history' (anti-fatigue).
3. If it's morning (6-9am), strictly boost 'breakfast' items.
4. If usage history shows 'spicy' recently, penalize 'spicy'.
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
