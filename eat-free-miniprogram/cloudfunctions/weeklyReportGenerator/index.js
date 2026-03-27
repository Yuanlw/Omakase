// cloudfunctions/weeklyReportGenerator/index.js
/**
 * 饮食周报生成云函数
 * 
 * 定时触发器每周一调用：
 * 1. 查询所有 active 订阅用户
 * 2. 收集用户最近 7 天的历史记录
 * 3. 调用 DeepSeek AI 生成分析报告
 * 4. 存储到 weekly_reports 集合
 */
const cloud = require('wx-server-sdk');
const axios = require('axios');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;
const subscriptionsCollection = db.collection('subscriptions');
const reportsCollection = db.collection('weekly_reports');
const historyCollection = db.collection('decision_history');

// ==========================================
// 工具函数
// ==========================================
function getTodayStr() {
    const now = new Date();
    const offset = 8 * 60;
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    return local.toISOString().split('T')[0];
}

function getLastMonday() {
    const now = new Date();
    const offset = 8 * 60;
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    const day = local.getDay();
    // 上周一
    const lastMonday = new Date(local);
    lastMonday.setDate(local.getDate() - day - 6);
    return lastMonday.toISOString().split('T')[0];
}

function getLastSunday() {
    const now = new Date();
    const offset = 8 * 60;
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    const day = local.getDay();
    const lastSunday = new Date(local);
    lastSunday.setDate(local.getDate() - day);
    return lastSunday.toISOString().split('T')[0];
}

// ==========================================
// AI 分析 Prompt
// ==========================================
function buildAnalysisPrompt(records, weekStart, weekEnd) {
    return `你是一位专业的饮食分析师。请根据以下用户一周的饮食记录，生成一份风趣且有洞察力的饮食周报。

## 数据
周期：${weekStart} 至 ${weekEnd}
饮食记录（JSON）：
${JSON.stringify(records, null, 2)}

每条记录包含：
- name: 食物名称
- tags: 食物标签（如 spicy, noodle, quick 等）
- accepted: true 表示用户接受了推荐（真正吃了），false/null 表示拒绝/未决定
- timestamp: 时间戳

## 输出要求
请输出严格的 JSON 格式，不要有任何 Markdown 代码块包裹：

{
  "totalMeals": 数字,
  "acceptedMeals": 数字,
  "rejectedCount": 数字,
  "topFoods": ["最常吃的食物1", "食物2", "食物3"],
  "newTries": ["本周新尝试的食物（之前未出现过的）"],
  "tagTrend": { "标签1": 占比百分比数字, "标签2": 占比百分比数字 },
  "regularityScore": 0-100的用餐规律性评分,
  "indecisionIndex": 选择困难症指数(拒绝次数/总次数*10，保留1位小数),
  "mealTimeDistribution": {
    "breakfast": 数字,
    "lunch": 数字,
    "dinner": 数字,
    "lateNight": 数字
  },
  "aiAdvice": "一段50-100字的个性化饮食建议，语气轻松幽默",
  "weeklyHighlight": "一句话周报亮点标题，要有趣",
  "funFact": "一个关于用户饮食习惯的有趣发现"
}

## 分析规则
1. totalMeals = 所有 accepted=true 的记录数
2. topFoods 取出现次数最多的前3个
3. tagTrend 统计所有标签的占比（只取前5个）
4. regularityScore 根据用餐时间的规律性打分（每天按时吃饭得分高）
5. 如果数据较少（<3条），仍然生成报告但 aiAdvice 中提醒多使用
6. newTries：在本周首次出现的食物
7. funFact 要有创意，让用户会心一笑`;
}

// ==========================================
// 为单个用户生成周报
// ==========================================
async function generateReportForUser(openid, weekStart, weekEnd) {
    try {
        // 检查是否已生成过该周周报
        const existing = await reportsCollection
            .where({
                _openid: openid,
                weekStart: weekStart,
                weekEnd: weekEnd
            })
            .limit(1)
            .get();

        if (existing.data.length > 0) {
            console.log(`[weeklyReport] Already generated for ${openid}, week ${weekStart}`);
            return { skipped: true };
        }

        // 获取该周的时间范围
        const startTs = new Date(weekStart + 'T00:00:00+08:00').getTime();
        const endTs = new Date(weekEnd + 'T23:59:59+08:00').getTime();

        // 查询用户该周的历史记录
        const historyResult = await historyCollection
            .where({
                _openid: openid,
                timestamp: _.gte(startTs).and(_.lte(endTs))
            })
            .orderBy('timestamp', 'asc')
            .limit(200)
            .get();

        const records = historyResult.data || [];

        // 即使记录很少也生成报告（AI 会处理）
        if (records.length === 0) {
            // 无记录，生成空报告
            await reportsCollection.add({
                data: {
                    _openid: openid,
                    weekStart,
                    weekEnd,
                    summary: {
                        totalMeals: 0,
                        acceptedMeals: 0,
                        rejectedCount: 0,
                        topFoods: [],
                        newTries: [],
                        tagTrend: {},
                        regularityScore: 0,
                        indecisionIndex: 0,
                        mealTimeDistribution: { breakfast: 0, lunch: 0, dinner: 0, lateNight: 0 },
                        aiAdvice: '本周还没有使用 Omakase 做决策呢！多用几次，下周就能看到精彩的分析了 🍽️',
                        weeklyHighlight: '空空如也的一周',
                        funFact: '据说打开小程序就是迈出美食决策的第一步'
                    },
                    read: false,
                    generatedAt: db.serverDate(),
                    status: 'generated'
                }
            });
            return { generated: true, empty: true };
        }

        // 调用 AI 生成分析
        const apiKey = process.env.DEEPSEEK_KEY;
        if (!apiKey) {
            console.error('[weeklyReport] DEEPSEEK_KEY not configured');
            throw new Error('AI 服务配置错误');
        }

        const prompt = buildAnalysisPrompt(records, weekStart, weekEnd);
        const aiResp = await axios.post('https://api.deepseek.com/chat/completions', {
            model: 'deepseek-chat',
            messages: [
                { role: 'system', content: '你是一位饮食分析助手，输出纯 JSON。' },
                { role: 'user', content: prompt }
            ],
            temperature: 0.7,
            response_format: { type: "json_object" }
        }, {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            timeout: 30000
        });

        // 解析 AI 响应
        const content = aiResp.data.choices[0].message.content;
        let summary;
        try {
            const cleanContent = content.replace(/```json/g, '').replace(/```/g, '').trim();
            summary = JSON.parse(cleanContent);
        } catch (e) {
            console.error('[weeklyReport] AI response parse failed:', content);
            // 降级：使用本地统计
            summary = generateLocalSummary(records);
        }

        // 存储周报
        await reportsCollection.add({
            data: {
                _openid: openid,
                weekStart,
                weekEnd,
                summary,
                read: false,
                generatedAt: db.serverDate(),
                status: 'generated'
            }
        });

        console.log(`[weeklyReport] Generated for ${openid}: ${weekStart} ~ ${weekEnd}`);
        return { generated: true };

    } catch (err) {
        console.error(`[weeklyReport] Error for ${openid}:`, err);

        // 记录失败的周报
        try {
            await reportsCollection.add({
                data: {
                    _openid: openid,
                    weekStart,
                    weekEnd,
                    summary: generateLocalSummary([]),
                    read: false,
                    generatedAt: db.serverDate(),
                    status: 'failed',
                    error: err.message
                }
            });
        } catch (e) {
            console.error('[weeklyReport] Failed to save error report:', e);
        }

        return { generated: false, error: err.message };
    }
}

// ==========================================
// 本地降级统计（AI 不可用时）
// ==========================================
function generateLocalSummary(records) {
    const accepted = records.filter(r => r.accepted === true);
    const rejected = records.filter(r => r.accepted === false);

    // 食物频率
    const foodCount = {};
    accepted.forEach(r => {
        foodCount[r.name] = (foodCount[r.name] || 0) + 1;
    });
    const topFoods = Object.entries(foodCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name]) => name);

    // 标签统计
    const tagCount = {};
    const ignoredTags = ['lunch', 'dinner', 'snack', 'breakfast'];
    accepted.forEach(r => {
        (r.tags || []).forEach(tag => {
            if (!ignoredTags.includes(tag)) {
                tagCount[tag] = (tagCount[tag] || 0) + 1;
            }
        });
    });
    const totalTags = Object.values(tagCount).reduce((a, b) => a + b, 0) || 1;
    const tagTrend = {};
    Object.entries(tagCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .forEach(([tag, count]) => {
            tagTrend[tag] = Math.round((count / totalTags) * 100);
        });

    // 用餐时段分布
    const mealTime = { breakfast: 0, lunch: 0, dinner: 0, lateNight: 0 };
    accepted.forEach(r => {
        const hour = new Date(r.timestamp).getHours();
        if (hour >= 5 && hour < 10) mealTime.breakfast++;
        else if (hour >= 10 && hour < 14) mealTime.lunch++;
        else if (hour >= 14 && hour < 21) mealTime.dinner++;
        else mealTime.lateNight++;
    });

    const total = records.length || 1;
    const indecisionIndex = Math.round((rejected.length / total) * 100) / 10;

    return {
        totalMeals: accepted.length,
        acceptedMeals: accepted.length,
        rejectedCount: rejected.length,
        topFoods,
        newTries: [],
        tagTrend,
        regularityScore: Math.min(100, Math.round(accepted.length * 10)),
        indecisionIndex,
        mealTimeDistribution: mealTime,
        aiAdvice: accepted.length > 0
            ? `本周共做了 ${accepted.length} 次美食决策，继续保持！`
            : '多使用 Omakase 记录你的饮食，下周报告会更精彩！',
        weeklyHighlight: accepted.length > 0
            ? `最爱的是 ${topFoods[0] || '美食'}`
            : '开启你的美食之旅',
        funFact: indecisionIndex > 3
            ? '你的选择困难症指数有点高，下次试试直接接受推荐？'
            : '你是个果断的美食家！'
    };
}

// ==========================================
// 主入口
// ==========================================
exports.main = async (event, context) => {
    console.log('[weeklyReport] Triggered:', event);

    const weekStart = event.weekStart || getLastMonday();
    const weekEnd = event.weekEnd || getLastSunday();

    // 如果是手动触发（指定了用户），只为该用户生成
    if (event.openid) {
        const result = await generateReportForUser(event.openid, weekStart, weekEnd);
        return { success: true, data: result };
    }

    // 定时触发：为所有 active 订阅用户生成
    try {
        const subsResult = await subscriptionsCollection
            .where({
                type: 'weekly_report',
                status: 'active'
            })
            .limit(500)
            .get();

        const results = {
            total: subsResult.data.length,
            generated: 0,
            skipped: 0,
            failed: 0,
            errors: []
        };

        for (const sub of subsResult.data) {
            try {
                const result = await generateReportForUser(sub._openid, weekStart, weekEnd);
                if (result.skipped) results.skipped++;
                else if (result.generated) results.generated++;
                else results.failed++;
            } catch (err) {
                results.failed++;
                results.errors.push({ openid: sub._openid, error: err.message });
            }
        }

        console.log('[weeklyReport] Batch result:', results);
        return { success: true, data: results };
    } catch (err) {
        console.error('[weeklyReport] Main error:', err);
        return { success: false, error: err.message };
    }
};
