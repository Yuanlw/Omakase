// cloudfunctions/getLocalMenu/index.js
/**
 * 获取地方特色年夜饭和美食菜单
 * 
 * 功能：
 * 1. 城市名称纠错和标准化
 * 2. 生成当地年夜饭菜品推荐
 * 3. 生成当地特色美食推荐
 * 4. 每日调用次数限制（每用户5次/天，3次后提醒）
 */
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
// 限额配置
// ==========================================
const DAILY_LIMIT = 5;           // 每日最大调用次数
const WARNING_THRESHOLD = 3;     // 开始提醒的阈值

// ==========================================
// 限额检查函数
// ==========================================
async function checkAndUpdateQuota(openid) {
    const today = getTodayStr();
    const quotaCollection = db.collection('ai_quota');

    try {
        // 查询今日记录
        const record = await quotaCollection
            .where({
                openid: openid,
                type: 'localMenu',
                date: today
            })
            .get();

        let currentCount = 0;

        if (record.data.length > 0) {
            currentCount = record.data[0].count || 0;

            // 检查是否超限
            if (currentCount >= DAILY_LIMIT) {
                return {
                    allowed: false,
                    count: currentCount,
                    remaining: 0,
                    message: '今日搜索次数已用完，明天再试'
                };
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
                    type: 'localMenu',
                    date: today,
                    count: 1,
                    created_at: db.serverDate(),
                    updated_at: db.serverDate()
                }
            });
        }

        const newCount = currentCount + 1;
        const remaining = DAILY_LIMIT - newCount;

        return {
            allowed: true,
            count: newCount,
            remaining: remaining,
            showWarning: newCount >= WARNING_THRESHOLD && remaining > 0,
            message: newCount >= WARNING_THRESHOLD ? `今天还剩 ${remaining} 次搜索机会` : null
        };
    } catch (err) {
        console.error('[getLocalMenu] Quota check error:', err);
        // 出错时允许调用，避免影响正常功能
        return { allowed: true, count: 0, remaining: DAILY_LIMIT };
    }
}

// ==========================================
// O币点数扣除（超出免费额度时使用）
// ==========================================
const LOCAL_MENU_POINT_COST = 10; // 超额后每次消耗 10 O币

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
                    desc: `城市菜单探索（超额）-${amount} O币`,
                    createdAt: db.serverDate()
                }
            });
        } catch (e) {
            console.warn('[getLocalMenu] Transaction log failed:', e);
        }

        return { success: true, balance: newBalance };
    } catch (err) {
        console.error('[getLocalMenu] tryDeductPoints error:', err);
        return { success: false, reason: 'ERROR' };
    }
}

// ==========================================
// 1. LLM Adapter (复用 getAIWeights 的模式)
// ==========================================

class OpenAICompatibleAdapter {
    constructor(config) {
        this.config = config;
    }

    async chat(messages) {
        const { baseUrl, apiKey, modelName } = this.config;
        const cleanUrl = baseUrl.replace(/\/+$/, '');
        const url = `${cleanUrl}/chat/completions`;

        console.log(`[getLocalMenu] Calling ${url} with model ${modelName}`);

        try {
            const resp = await axios.post(url, {
                model: modelName,
                messages: messages,
                temperature: 0.7,
                response_format: { type: "json_object" }
            }, {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                timeout: 15000 // 15s 超时（生成菜单可能需要更长时间）
            });

            return resp.data;
        } catch (err) {
            console.error('[getLocalMenu] API Error:', err.response ? err.response.data : err.message);
            throw err;
        }
    }
}

// ==========================================
// 2. Prompt Engineering
// ==========================================

function buildSystemPrompt() {
    return `你是一个中国地方美食专家 AI。你的任务是根据用户输入的城市名称，返回该城市的：
1. 年夜饭推荐菜品（当地特色的年夜饭菜肴，包含硬菜、大菜、传统菜）
2. 地方特色美食（当地人常吃的小吃、主食、特色菜）

要求：
- 必须返回有效的 JSON 格式
- 菜品名称要接地气，使用当地人常用的叫法
- 年夜饭菜品要符合当地过年传统，包含鸡鸭鱼肉等硬菜
- 地方特色美食要包含当地知名的小吃、早点、夜宵、特色菜
- 每个分类返回 25 个菜品（共 50 个）
- 如果用户输入的城市名有误，请尝试纠正

输出格式：
{
  "success": true,
  "cityName": "标准化后的城市名称",
  "province": "所属省份",
  "correction": "如果用户输入有误，这里说明纠正了什么，否则为 null",
  "newYearDinner": ["菜品1", "菜品2", ...],
  "localSpecialties": ["特色美食1", "特色美食2", ...]
}

如果无法识别城市：
{
  "success": false,
  "error": "无法识别的城市名称",
  "suggestion": "您是否想输入：xxx"
}`
}

function buildUserPrompt(cityInput) {
    return `请为以下城市生成年夜饭和地方特色美食推荐：

城市输入：${cityInput}

请严格按照 JSON 格式返回结果。`;
}

// ==========================================
// 3. Main Entry
// ==========================================
exports.main = async (event, context) => {
    const { action, cityInput, aiConfig } = event;

    // 获取用户 openid
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    if (!openid) {
        return {
            success: false,
            error: '无法获取用户身份'
        };
    }

    // ========== Action 路由 ==========

    // action: 'getSavedMenus' - 获取用户保存的历史菜单列表
    if (action === 'getSavedMenus') {
        return await getUserSavedMenus(openid);
    }

    // action: 'switchToCity' - 切换到已保存的城市（不消耗AI次数）
    if (action === 'switchToCity') {
        if (!cityInput || typeof cityInput !== 'string') {
            return { success: false, error: '请指定城市名称' };
        }
        return await getSavedMenuByCity(openid, cityInput.trim());
    }

    // 默认 action: 获取新城市菜单（消耗AI次数）
    if (!cityInput || typeof cityInput !== 'string' || cityInput.trim().length === 0) {
        return {
            success: false,
            error: '请输入城市名称'
        };
    }

    // 检查限额
    let usedPoints = false;
    const quotaResult = await checkAndUpdateQuota(openid);
    if (!quotaResult.allowed) {
        // 免费额度用完，尝试使用 O 币
        const pointsResult = await tryDeductPoints(openid, LOCAL_MENU_POINT_COST, 'local_menu');
        if (!pointsResult.success) {
            // O 币也不足，返回错误
            return {
                success: false,
                error: quotaResult.message,
                quota: {
                    count: quotaResult.count,
                    remaining: quotaResult.remaining,
                    limit: DAILY_LIMIT
                },
                pointsInsufficient: true,
                pointsRequired: LOCAL_MENU_POINT_COST,
                pointsBalance: pointsResult.balance || 0
            };
        }
        // O 币扣除成功，继续调用 AI
        usedPoints = true;
    }

    const trimmedCity = cityInput.trim();
    console.log(`[getLocalMenu] Processing city: ${trimmedCity}, User: ${openid}, Count: ${quotaResult.count}/${DAILY_LIMIT}`);

    try {
        // 获取 API Key
        const apiKeyFromEnv = process.env.DEEPSEEK_KEY;

        if (!apiKeyFromEnv && (!aiConfig || aiConfig.mode !== 'custom')) {
            console.error('[getLocalMenu] DEEPSEEK_KEY 环境变量未配置！');
            throw new Error('AI服务配置错误：请在云函数环境变量中配置 DEEPSEEK_KEY');
        }

        const config = {
            baseUrl: aiConfig?.customUrl || 'https://api.deepseek.com',
            apiKey: aiConfig?.customKey || apiKeyFromEnv,
            modelName: aiConfig?.customModel || 'deepseek-chat'
        };

        const adapter = new OpenAICompatibleAdapter(config);

        // 调用 LLM
        const llmResp = await adapter.chat([
            { role: 'system', content: buildSystemPrompt() },
            { role: 'user', content: buildUserPrompt(trimmedCity) }
        ]);

        // 解析结果
        const content = llmResp.choices[0].message.content;
        console.log('[getLocalMenu] Raw response:', content);

        let jsonResult;
        try {
            // 移除可能存在的 Markdown 代码块标记
            const cleanContent = content.replace(/```json/g, '').replace(/```/g, '').trim();
            jsonResult = JSON.parse(cleanContent);
        } catch (e) {
            console.error('[getLocalMenu] JSON Parse Failed:', e.message);
            return {
                success: false,
                error: 'AI 返回格式错误，请重试',
                rawContent: content
            };
        }

        // 验证返回结构
        if (jsonResult.success === false) {
            return jsonResult;
        }

        // 确保必要字段存在
        if (!jsonResult.cityName || !Array.isArray(jsonResult.newYearDinner) || !Array.isArray(jsonResult.localSpecialties)) {
            console.warn('[getLocalMenu] Missing required fields, attempting to fix...');

            // 尝试修复常见的字段名变体
            jsonResult.newYearDinner = jsonResult.newYearDinner || jsonResult.new_year_dinner || jsonResult.年夜饭 || [];
            jsonResult.localSpecialties = jsonResult.localSpecialties || jsonResult.local_specialties || jsonResult.地方特色 || [];
            jsonResult.cityName = jsonResult.cityName || jsonResult.city_name || jsonResult.城市 || trimmedCity;
        }

        const menuData = {
            cityName: jsonResult.cityName,
            province: jsonResult.province || '',
            correction: jsonResult.correction || null,
            newYearDinner: jsonResult.newYearDinner,
            localSpecialties: jsonResult.localSpecialties
        };

        // ========== 存储到云数据库 ==========
        try {
            const userMenusCollection = db.collection('user_local_menus');

            // 检查是否已有该城市的菜单
            const existing = await userMenusCollection.where({
                openid: openid,
                cityName: jsonResult.cityName
            }).get();

            if (existing.data.length > 0) {
                // 更新现有记录
                await userMenusCollection.doc(existing.data[0]._id).update({
                    data: {
                        ...menuData,
                        updated_at: db.serverDate()
                    }
                });
                console.log('[getLocalMenu] Updated existing menu for:', jsonResult.cityName);
            } else {
                // 创建新记录
                await userMenusCollection.add({
                    data: {
                        openid: openid,
                        ...menuData,
                        created_at: db.serverDate(),
                        updated_at: db.serverDate()
                    }
                });
                console.log('[getLocalMenu] Saved new menu for:', jsonResult.cityName);
            }
        } catch (saveErr) {
            console.error('[getLocalMenu] Save to DB error:', saveErr);
            // 存储失败不影响返回结果
        }

        return {
            success: true,
            data: menuData,
            quota: {
                count: quotaResult.count,
                remaining: quotaResult.remaining,
                limit: DAILY_LIMIT,
                showWarning: quotaResult.showWarning,
                message: quotaResult.message
            },
            meta: {
                model: llmResp.model,
                usage: llmResp.usage
            }
        };

    } catch (err) {
        console.error('[getLocalMenu] Error:', err.message);
        return {
            success: false,
            error: err.message || '获取菜单失败，请重试'
        };
    }
};

// ==========================================
// 获取用户保存的历史城市菜单列表
// ==========================================
async function getUserSavedMenus(openid) {
    try {
        const userMenusCollection = db.collection('user_local_menus');
        const result = await userMenusCollection
            .where({ openid: openid })
            .orderBy('updated_at', 'desc')
            .get();

        return {
            success: true,
            data: result.data.map(item => ({
                cityName: item.cityName,
                province: item.province,
                itemCount: (item.newYearDinner?.length || 0) + (item.localSpecialties?.length || 0),
                updatedAt: item.updated_at
            }))
        };
    } catch (err) {
        console.error('[getLocalMenu] Get saved menus error:', err);
        return { success: false, data: [] };
    }
}

// ==========================================
// 获取指定城市的已保存菜单（不消耗AI次数）
// ==========================================
async function getSavedMenuByCity(openid, cityName) {
    try {
        const userMenusCollection = db.collection('user_local_menus');
        const result = await userMenusCollection
            .where({
                openid: openid,
                cityName: cityName
            })
            .get();

        if (result.data.length > 0) {
            const menu = result.data[0];
            return {
                success: true,
                data: {
                    cityName: menu.cityName,
                    province: menu.province,
                    newYearDinner: menu.newYearDinner,
                    localSpecialties: menu.localSpecialties
                },
                fromSaved: true  // 标记来自已保存
            };
        }

        return {
            success: false,
            error: '未找到该城市的保存菜单'
        };
    } catch (err) {
        console.error('[getLocalMenu] Get saved menu error:', err);
        return { success: false, error: '获取失败' };
    }
}
