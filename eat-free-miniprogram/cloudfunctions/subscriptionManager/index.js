// cloudfunctions/subscriptionManager/index.js
/**
 * 订阅管理云函数
 * 
 * 功能：
 * 1. 订阅（扣 O 币 + 创建订阅记录）
 * 2. 取消订阅
 * 3. 查询订阅状态（含未读周报数）
 * 4. 到期检查 & 自动续费（定时触发器每日调用）
 * 5. 同步历史记录到云端
 */
const cloud = require('wx-server-sdk');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;
const subscriptionsCollection = db.collection('subscriptions');
const reportsCollection = db.collection('weekly_reports');
const pointsCollection = db.collection('user_points');
const transCollection = db.collection('point_transactions');
const historyCollection = db.collection('decision_history');

// ==========================================
// 配置
// ==========================================
const SUBSCRIPTION_COST = 50;       // 每月 50 O 币
const SUBSCRIPTION_DAYS = 30;       // 30 天一个周期
const EXPIRY_WARNING_DAYS = 3;      // 到期前 3 天提醒

// ==========================================
// 工具函数
// ==========================================
function getTodayStr() {
    const now = new Date();
    const offset = 8 * 60;
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    return local.toISOString().split('T')[0];
}

function addDays(dateStr, days) {
    const d = new Date(dateStr + 'T00:00:00+08:00');
    d.setDate(d.getDate() + days);
    return d.toISOString().split('T')[0];
}

function daysBetween(dateStr1, dateStr2) {
    const d1 = new Date(dateStr1 + 'T00:00:00+08:00');
    const d2 = new Date(dateStr2 + 'T00:00:00+08:00');
    return Math.floor((d2 - d1) / (24 * 60 * 60 * 1000));
}

// ==========================================
// 扣除 O 币（内部复用 pointsManager 逻辑）
// ==========================================
async function deductPoints(openid, amount, source, desc) {
    const result = await pointsCollection
        .where({ _openid: openid })
        .limit(1)
        .get();

    if (result.data.length === 0) {
        return { success: false, error: 'NO_POINTS_RECORD', balance: 0 };
    }

    const userPoints = result.data[0];
    const currentBalance = userPoints.balance || 0;

    if (currentBalance < amount) {
        return {
            success: false,
            error: 'INSUFFICIENT_POINTS',
            balance: currentBalance,
            required: amount
        };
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
                desc: desc,
                createdAt: db.serverDate()
            }
        });
    } catch (e) {
        console.warn('[subscriptionManager] Transaction log failed:', e);
    }

    return { success: true, balance: newBalance };
}

// ==========================================
// Action: 订阅
// ==========================================
async function handleSubscribe(openid) {
    try {
        // 检查是否已有活跃订阅
        const existing = await subscriptionsCollection
            .where({
                _openid: openid,
                type: 'weekly_report',
                status: _.in(['active', 'paused'])
            })
            .limit(1)
            .get();

        if (existing.data.length > 0) {
            const sub = existing.data[0];
            if (sub.status === 'active') {
                return {
                    success: false,
                    error: 'ALREADY_SUBSCRIBED',
                    message: '你已经订阅了饮食周报'
                };
            }
            // 如果是暂停状态，尝试恢复
            if (sub.status === 'paused') {
                const deductResult = await deductPoints(
                    openid, SUBSCRIPTION_COST,
                    'weekly_report_renew', `饮食周报续费 -${SUBSCRIPTION_COST} O币`
                );
                if (!deductResult.success) {
                    return {
                        success: false,
                        error: 'INSUFFICIENT_POINTS',
                        message: `O币不足，需要 ${SUBSCRIPTION_COST} O币，当前余额 ${deductResult.balance}`,
                        balance: deductResult.balance,
                        required: SUBSCRIPTION_COST
                    };
                }

                const today = getTodayStr();
                const expiresAt = addDays(today, SUBSCRIPTION_DAYS);
                await subscriptionsCollection.doc(sub._id).update({
                    data: {
                        status: 'active',
                        expiresAt: expiresAt,
                        autoRenew: true,
                        totalPaid: _.inc(SUBSCRIPTION_COST),
                        updatedAt: db.serverDate()
                    }
                });

                return {
                    success: true,
                    data: {
                        status: 'active',
                        expiresAt: expiresAt,
                        balance: deductResult.balance,
                        message: '订阅已恢复！'
                    }
                };
            }
        }

        // 新订阅：扣除 O 币
        const deductResult = await deductPoints(
            openid, SUBSCRIPTION_COST,
            'weekly_report_sub', `饮食周报订阅 -${SUBSCRIPTION_COST} O币`
        );
        if (!deductResult.success) {
            return {
                success: false,
                error: 'INSUFFICIENT_POINTS',
                message: `O币不足，需要 ${SUBSCRIPTION_COST} O币，当前余额 ${deductResult.balance}`,
                balance: deductResult.balance,
                required: SUBSCRIPTION_COST
            };
        }

        // 创建订阅记录
        const today = getTodayStr();
        const expiresAt = addDays(today, SUBSCRIPTION_DAYS);

        await subscriptionsCollection.add({
            data: {
                _openid: openid,
                type: 'weekly_report',
                status: 'active',
                startDate: today,
                expiresAt: expiresAt,
                autoRenew: true,
                totalPaid: SUBSCRIPTION_COST,
                createdAt: db.serverDate(),
                updatedAt: db.serverDate()
            }
        });

        console.log(`[subscriptionManager] New subscription: ${openid}, expires: ${expiresAt}`);
        return {
            success: true,
            data: {
                status: 'active',
                startDate: today,
                expiresAt: expiresAt,
                balance: deductResult.balance,
                message: '订阅成功！每周一将为你生成饮食分析报告'
            }
        };
    } catch (err) {
        console.error('[subscriptionManager] subscribe error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 取消订阅
// ==========================================
async function handleUnsubscribe(openid) {
    try {
        const existing = await subscriptionsCollection
            .where({
                _openid: openid,
                type: 'weekly_report',
                status: _.in(['active', 'paused'])
            })
            .limit(1)
            .get();

        if (existing.data.length === 0) {
            return { success: false, error: 'NOT_SUBSCRIBED', message: '你还没有订阅' };
        }

        const sub = existing.data[0];
        await subscriptionsCollection.doc(sub._id).update({
            data: {
                status: 'cancelled',
                autoRenew: false,
                updatedAt: db.serverDate()
            }
        });

        console.log(`[subscriptionManager] Unsubscribed: ${openid}`);
        return {
            success: true,
            data: {
                status: 'cancelled',
                expiresAt: sub.expiresAt,
                message: `已取消自动续费，当前订阅仍有效至 ${sub.expiresAt}`
            }
        };
    } catch (err) {
        console.error('[subscriptionManager] unsubscribe error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 查询订阅状态
// ==========================================
async function handleGetStatus(openid) {
    try {
        // 查询订阅
        const subResult = await subscriptionsCollection
            .where({
                _openid: openid,
                type: 'weekly_report'
            })
            .orderBy('createdAt', 'desc')
            .limit(1)
            .get();

        if (subResult.data.length === 0) {
            return {
                success: true,
                data: {
                    subscribed: false,
                    status: 'none',
                    unreadCount: 0
                }
            };
        }

        const sub = subResult.data[0];
        const today = getTodayStr();

        // 检查是否即将到期
        let expiryWarning = false;
        if (sub.status === 'active' && sub.expiresAt) {
            const daysLeft = daysBetween(today, sub.expiresAt);
            expiryWarning = daysLeft >= 0 && daysLeft <= EXPIRY_WARNING_DAYS;
        }

        // 查询未读周报数
        const unreadResult = await reportsCollection
            .where({
                _openid: openid,
                read: false,
                status: 'generated'
            })
            .count();

        return {
            success: true,
            data: {
                subscribed: sub.status === 'active' || sub.status === 'paused',
                status: sub.status,
                startDate: sub.startDate,
                expiresAt: sub.expiresAt,
                autoRenew: sub.autoRenew,
                expiryWarning: expiryWarning,
                daysLeft: sub.expiresAt ? daysBetween(today, sub.expiresAt) : 0,
                unreadCount: unreadResult.total || 0,
                totalPaid: sub.totalPaid || 0
            }
        };
    } catch (err) {
        console.error('[subscriptionManager] getStatus error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 到期检查 & 自动续费（定时触发器调用）
// ==========================================
async function handleCheckExpiry() {
    try {
        const today = getTodayStr();

        // 查询今天到期或已过期的 active 订阅
        const expiredResult = await subscriptionsCollection
            .where({
                type: 'weekly_report',
                status: 'active',
                expiresAt: _.lte(today)
            })
            .limit(100)
            .get();

        let renewed = 0;
        let paused = 0;

        for (const sub of expiredResult.data) {
            if (sub.autoRenew) {
                // 尝试自动续费
                const deductResult = await deductPoints(
                    sub._openid, SUBSCRIPTION_COST,
                    'weekly_report_renew', `饮食周报自动续费 -${SUBSCRIPTION_COST} O币`
                );

                if (deductResult.success) {
                    const newExpiry = addDays(today, SUBSCRIPTION_DAYS);
                    await subscriptionsCollection.doc(sub._id).update({
                        data: {
                            expiresAt: newExpiry,
                            totalPaid: _.inc(SUBSCRIPTION_COST),
                            updatedAt: db.serverDate()
                        }
                    });
                    renewed++;
                    console.log(`[subscriptionManager] Auto-renewed: ${sub._openid}, new expiry: ${newExpiry}`);
                } else {
                    // 余额不足，暂停订阅
                    await subscriptionsCollection.doc(sub._id).update({
                        data: {
                            status: 'paused',
                            updatedAt: db.serverDate()
                        }
                    });
                    paused++;
                    console.log(`[subscriptionManager] Paused (insufficient): ${sub._openid}`);
                }
            } else {
                // 不自动续费（已取消），标记过期
                await subscriptionsCollection.doc(sub._id).update({
                    data: {
                        status: 'cancelled',
                        updatedAt: db.serverDate()
                    }
                });
                paused++;
            }
        }

        return {
            success: true,
            data: { checked: expiredResult.data.length, renewed, paused }
        };
    } catch (err) {
        console.error('[subscriptionManager] checkExpiry error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 同步历史记录到云端
// ==========================================
async function handleSyncHistory(openid, data) {
    try {
        const { records } = data;
        if (!Array.isArray(records) || records.length === 0) {
            return { success: true, data: { synced: 0 } };
        }

        // 批量去重写入（按 timestamp 去重）
        let synced = 0;
        for (const record of records) {
            // 检查是否已存在
            const existing = await historyCollection
                .where({
                    _openid: openid,
                    timestamp: record.timestamp
                })
                .limit(1)
                .get();

            if (existing.data.length === 0) {
                await historyCollection.add({
                    data: {
                        _openid: openid,
                        itemId: record.itemId || '',
                        name: record.name || '',
                        tags: record.tags || [],
                        accepted: record.accepted,
                        timestamp: record.timestamp,
                        syncedAt: db.serverDate()
                    }
                });
                synced++;
            }
        }

        console.log(`[subscriptionManager] Synced ${synced} records for ${openid}`);
        return { success: true, data: { synced } };
    } catch (err) {
        console.error('[subscriptionManager] syncHistory error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 标记周报已读
// ==========================================
async function handleMarkRead(openid, data) {
    try {
        const { reportId } = data;
        if (reportId) {
            // 标记指定周报已读
            await reportsCollection.doc(reportId).update({
                data: { read: true }
            });
        } else {
            // 标记所有未读周报已读
            const unread = await reportsCollection
                .where({ _openid: openid, read: false })
                .limit(50)
                .get();
            for (const r of unread.data) {
                await reportsCollection.doc(r._id).update({
                    data: { read: true }
                });
            }
        }
        return { success: true };
    } catch (err) {
        console.error('[subscriptionManager] markRead error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 获取周报列表
// ==========================================
async function handleGetReports(openid, data) {
    try {
        const limit = (data && data.limit) || 10;
        const result = await reportsCollection
            .where({
                _openid: openid,
                status: 'generated'
            })
            .orderBy('weekEnd', 'desc')
            .limit(limit)
            .get();

        return { success: true, data: result.data };
    } catch (err) {
        console.error('[subscriptionManager] getReports error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// 主入口
// ==========================================
exports.main = async (event, context) => {
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    // 定时触发器调用（无 openid）
    if (event.action === 'checkExpiry') {
        return await handleCheckExpiry();
    }

    if (!openid) {
        return { success: false, error: '无法获取用户身份' };
    }

    const { action, ...data } = event;

    switch (action) {
        case 'subscribe':
            return await handleSubscribe(openid);

        case 'unsubscribe':
            return await handleUnsubscribe(openid);

        case 'getStatus':
            return await handleGetStatus(openid);

        case 'syncHistory':
            return await handleSyncHistory(openid, data);

        case 'markRead':
            return await handleMarkRead(openid, data);

        case 'getReports':
            return await handleGetReports(openid, data);

        default:
            return { success: false, error: `未知 action: ${action}` };
    }
};
