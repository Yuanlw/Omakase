// cloudfunctions/pointsManager/index.js
/**
 * O币点数管理云函数
 * 
 * 功能：
 * 1. 查询点数余额
 * 2. 每日签到（含连续签到加成）
 * 3. 增加/扣除点数
 * 4. 查询交易记录
 */
const cloud = require('wx-server-sdk');

cloud.init({
    env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;
const pointsCollection = db.collection('user_points');
const transCollection = db.collection('point_transactions');
const inviteRewardsCollection = db.collection('invite_rewards');
const referralsCollection = db.collection('user_referrals');

// ==========================================
// 签到奖励配置
// ==========================================
const CHECK_IN_BASE = 5;          // 基础签到奖励
const STREAK_BONUS = {
    3: 2,    // 连续3天额外 +2
    5: 5,    // 连续5天额外 +5
    7: 10    // 连续7天额外 +10
};
const STREAK_CYCLE = 7;            // 7天一个周期

// 邀请奖励结算配置
const DAILY_INVITE_REWARD_CAP = 30; // 每日邀请奖励上限
const NEW_USER_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 新用户冷却 24h

// 邀请裂变增长配置
const INVITEE_WELCOME_REWARD = 15; // 新用户欢迎奖励
const INVITE_MILESTONES = [
    { count: 1, totalReward: 15 },
    { count: 3, totalReward: 65 },
    { count: 5, totalReward: 100 },
    { count: 10, totalReward: 200 }
];

// ==========================================
// 工具函数
// ==========================================
function getTodayStr() {
    // 使用东八区时间
    const now = new Date();
    const offset = 8 * 60; // UTC+8
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    return local.toISOString().split('T')[0];
}

function getYesterdayStr() {
    const now = new Date();
    const offset = 8 * 60;
    const local = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000);
    local.setDate(local.getDate() - 1);
    return local.toISOString().split('T')[0];
}

// ==========================================
// 获取或初始化用户点数记录
// ==========================================
async function getOrCreateUserPoints(openid) {
    const result = await pointsCollection
        .where({ _openid: openid })
        .limit(1)
        .get();

    if (result.data.length > 0) {
        return result.data[0];
    }

    // 初始化新用户
    const newRecord = {
        _openid: openid,
        balance: 0,
        totalEarned: 0,
        totalSpent: 0,
        checkInStreak: 0,
        lastCheckIn: '',
        createdAt: db.serverDate(),  // 账号创建时间（用于新用户冷却期）
        updatedAt: db.serverDate()
    };

    const addResult = await pointsCollection.add({ data: newRecord });
    return { _id: addResult._id, ...newRecord };
}

// ==========================================
// 记录交易流水
// ==========================================
async function recordTransaction(openid, type, source, amount, balanceAfter, desc) {
    try {
        await transCollection.add({
            data: {
                _openid: openid,
                type,        // "earn" | "spend"
                source,      // "daily_checkin" | "tip_reward" | "ai_weights" | "local_menu" | ...
                amount,      // 正数
                balanceAfter,
                desc,
                createdAt: db.serverDate()
            }
        });
    } catch (err) {
        console.error('[pointsManager] recordTransaction error:', err);
        // 流水记录失败不阻塞主流程
    }
}

// ==========================================
// Action: 查询余额
// ==========================================
async function handleGetBalance(openid) {
    try {
        const userPoints = await getOrCreateUserPoints(openid);
        return {
            success: true,
            data: {
                balance: userPoints.balance || 0,
                totalEarned: userPoints.totalEarned || 0,
                totalSpent: userPoints.totalSpent || 0,
                checkInStreak: userPoints.checkInStreak || 0,
                lastCheckIn: userPoints.lastCheckIn || ''
            }
        };
    } catch (err) {
        console.error('[pointsManager] getBalance error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 每日签到
// ==========================================
async function handleCheckIn(openid) {
    try {
        const userPoints = await getOrCreateUserPoints(openid);
        const today = getTodayStr();
        const yesterday = getYesterdayStr();

        // 检查今日是否已签到
        if (userPoints.lastCheckIn === today) {
            return {
                success: false,
                error: 'ALREADY_CHECKED_IN',
                message: '今天已经签到啦！'
            };
        }

        // 计算连续签到天数
        let newStreak = 1;
        if (userPoints.lastCheckIn === yesterday) {
            // 连续签到
            newStreak = ((userPoints.checkInStreak || 0) % STREAK_CYCLE) + 1;
        }
        // 否则断签，重新从1开始

        // 计算奖励
        let reward = CHECK_IN_BASE;
        let bonusDesc = '';
        const bonus = STREAK_BONUS[newStreak];
        if (bonus) {
            reward += bonus;
            bonusDesc = `（连续${newStreak}天加成 +${bonus}）`;
        }

        // 更新用户点数
        const newBalance = (userPoints.balance || 0) + reward;
        const newTotalEarned = (userPoints.totalEarned || 0) + reward;

        await pointsCollection.doc(userPoints._id).update({
            data: {
                balance: newBalance,
                totalEarned: newTotalEarned,
                checkInStreak: newStreak,
                lastCheckIn: today,
                updatedAt: db.serverDate()
            }
        });

        // 记录交易流水
        await recordTransaction(
            openid, 'earn', 'daily_checkin', reward, newBalance,
            `每日签到 +${CHECK_IN_BASE}${bonusDesc}`
        );

        // 签到成功后触发邀请奖励结算
        let inviteSettleResult = null;
        try {
            inviteSettleResult = await settleInviteRewards(openid);
        } catch (e) {
            console.error('[pointsManager] settleInviteRewards in checkIn error:', e);
        }

        // 如果结算了邀请奖励，使用结算后的最终余额
        const finalBalance = inviteSettleResult?.balance || newBalance;

        return {
            success: true,
            data: {
                reward,
                streak: newStreak,
                bonus: bonus || 0,
                balance: finalBalance,
                message: `签到成功！+${reward} O币${bonusDesc}`,
                inviteRewardSettled: inviteSettleResult
            }
        };
    } catch (err) {
        console.error('[pointsManager] checkIn error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// 邀请奖励结算（签到时触发）
// ==========================================
async function settleInviteRewards(openid) {
    try {
        const today = getTodayStr();
        const userPoints = await getOrCreateUserPoints(openid);

        // 新用户冷却期检查：账号创建不足 24 小时不结算
        if (userPoints.createdAt) {
            const createdTime = userPoints.createdAt instanceof Date
                ? userPoints.createdAt.getTime()
                : new Date(userPoints.createdAt).getTime();
            if (Date.now() - createdTime < NEW_USER_COOLDOWN_MS) {
                console.log('[settleInviteRewards] New user cooldown, skip:', openid);
                return { settled: 0, totalReward: 0, reason: 'NEW_USER_COOLDOWN' };
            }
        }

        // 查询该用户相关的未结算邀请奖励（作为房主或加入者）
        // 房主查询增加 hostSettled: false 条件，防止重复结算
        const [hostRewardsRes, joinerRewardsRes] = await Promise.all([
            inviteRewardsCollection.where({
                hostOpenid: openid,
                hostSettled: _.neq(true)
            }).limit(50).get(),
            inviteRewardsCollection.where({
                joinerOpenid: openid,
                settled: false
            }).limit(50).get()
        ]);

        const hostRewards = hostRewardsRes.data || [];
        const joinerRewards = joinerRewardsRes.data || [];

        if (hostRewards.length === 0 && joinerRewards.length === 0) {
            return { settled: 0, totalReward: 0 };
        }

        // 查询今日已结算的邀请奖励总额
        const todaySettledRes = await transCollection.where({
            _openid: openid,
            source: _.in(['room_invite', 'room_join']),
        }).orderBy('createdAt', 'desc').limit(50).get();

        // 简化：统计今天的奖励总额
        let todayEarned = 0;
        const todayStart = new Date(today + 'T00:00:00+08:00').getTime();
        for (const tx of (todaySettledRes.data || [])) {
            const txTime = tx.createdAt instanceof Date ? tx.createdAt.getTime() :
                (typeof tx.createdAt === 'object' && tx.createdAt.$date ? tx.createdAt.$date : 0);
            if (txTime >= todayStart) {
                todayEarned += tx.amount || 0;
            }
        }

        let totalReward = 0;
        let settledCount = 0;
        let currentBalance = userPoints.balance || 0;

        // 收集待结算记录，先汇总再一次性更新余额
        const settledJoinerIds = [];
        const settledHostIds = [];
        const transactionLogs = [];

        // 计算作为加入者的奖励
        for (const record of joinerRewards) {
            if (todayEarned + totalReward >= DAILY_INVITE_REWARD_CAP) {
                console.log('[settleInviteRewards] Daily cap reached for joiner:', openid);
                break;
            }
            const effectiveReward = Math.min(record.reward, DAILY_INVITE_REWARD_CAP - todayEarned - totalReward);
            if (effectiveReward <= 0) break;

            currentBalance += effectiveReward;
            totalReward += effectiveReward;
            settledJoinerIds.push(record._id);
            transactionLogs.push({
                source: 'room_join',
                amount: effectiveReward,
                balance: currentBalance,
                desc: `入房奖励 +${effectiveReward} O币（在房${record.stayMinutes}分钟）`
            });
            settledCount++;
        }

        // 计算作为房主的奖励
        for (const record of hostRewards) {
            if (todayEarned + totalReward >= DAILY_INVITE_REWARD_CAP) {
                console.log('[settleInviteRewards] Daily cap reached for host:', openid);
                break;
            }
            const effectiveReward = Math.min(record.reward, DAILY_INVITE_REWARD_CAP - todayEarned - totalReward);
            if (effectiveReward <= 0) break;

            currentBalance += effectiveReward;
            totalReward += effectiveReward;
            settledHostIds.push(record._id);
            transactionLogs.push({
                source: 'room_invite',
                amount: effectiveReward,
                balance: currentBalance,
                desc: `邀请奖励 +${effectiveReward} O币（客人在房${record.stayMinutes}分钟）`
            });
            settledCount++;
        }

        // 一次性更新余额（减少数据库写入）
        if (totalReward > 0) {
            await pointsCollection.doc(userPoints._id).update({
                data: {
                    balance: currentBalance,
                    totalEarned: _.inc(totalReward),
                    updatedAt: db.serverDate()
                }
            });

            // 记录交易流水（并行写入）
            await Promise.all(transactionLogs.map(log =>
                recordTransaction(openid, 'earn', log.source, log.amount, log.balance, log.desc)
            ));

            // 标记已结算（并行写入）
            await Promise.all([
                ...settledJoinerIds.map(id =>
                    inviteRewardsCollection.doc(id).update({
                        data: { settled: true, settledAt: db.serverDate() }
                    })
                ),
                ...settledHostIds.map(id =>
                    inviteRewardsCollection.doc(id).update({
                        data: { hostSettled: true, hostSettledAt: db.serverDate() }
                    })
                )
            ]);
        }

        console.log('[settleInviteRewards] Done:', { openid, settledCount, totalReward });
        return { settled: settledCount, totalReward, balance: currentBalance };

    } catch (err) {
        console.error('[settleInviteRewards] Error:', err);
        return { settled: 0, totalReward: 0, error: err.message };
    }
}

// ==========================================
// Action: 增加点数
// ==========================================
async function handleAddPoints(openid, data) {
    const { amount, source, desc } = data;
    if (!amount || amount <= 0) {
        return { success: false, error: '无效的点数数量' };
    }

    try {
        const userPoints = await getOrCreateUserPoints(openid);
        const newBalance = (userPoints.balance || 0) + amount;
        const newTotalEarned = (userPoints.totalEarned || 0) + amount;

        await pointsCollection.doc(userPoints._id).update({
            data: {
                balance: newBalance,
                totalEarned: newTotalEarned,
                updatedAt: db.serverDate()
            }
        });

        await recordTransaction(openid, 'earn', source || 'manual', amount, newBalance, desc || `获得 ${amount} O币`);

        return {
            success: true,
            data: { balance: newBalance, added: amount }
        };
    } catch (err) {
        console.error('[pointsManager] addPoints error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 扣除点数
// ==========================================
async function handleDeductPoints(openid, data) {
    const { amount, source, desc } = data;
    if (!amount || amount <= 0) {
        return { success: false, error: '无效的点数数量' };
    }

    try {
        const userPoints = await getOrCreateUserPoints(openid);
        const currentBalance = userPoints.balance || 0;

        // 余额不足
        if (currentBalance < amount) {
            return {
                success: false,
                error: 'INSUFFICIENT_POINTS',
                message: `O币不足，需要 ${amount} 点，当前余额 ${currentBalance} 点`,
                balance: currentBalance,
                required: amount
            };
        }

        const newBalance = currentBalance - amount;
        const newTotalSpent = (userPoints.totalSpent || 0) + amount;

        await pointsCollection.doc(userPoints._id).update({
            data: {
                balance: newBalance,
                totalSpent: newTotalSpent,
                updatedAt: db.serverDate()
            }
        });

        await recordTransaction(openid, 'spend', source || 'manual', amount, newBalance, desc || `消费 ${amount} O币`);

        return {
            success: true,
            data: { balance: newBalance, deducted: amount }
        };
    } catch (err) {
        console.error('[pointsManager] deductPoints error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 查询交易记录
// ==========================================
async function handleGetTransactions(openid, data) {
    const limit = (data && data.limit) || 20;
    try {
        const result = await transCollection
            .where({ _openid: openid })
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .get();

        return {
            success: true,
            data: result.data
        };
    } catch (err) {
        console.error('[pointsManager] getTransactions error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// Action: 成就解锁奖励领取
// ==========================================
async function handleClaimAchievementReward(openid, data) {
    const { achievementId, reward, achievementName } = data;
    if (!achievementId || !reward || reward <= 0) {
        return { success: false, error: '无效的成就奖励参数' };
    }

    try {
        // 防重复领取：查询是否已有该成就的奖励流水
        const existingRes = await transCollection.where({
            _openid: openid,
            source: 'achievement_unlock',
            achievementId: achievementId
        }).limit(1).get();

        if (existingRes.data && existingRes.data.length > 0) {
            return {
                success: false,
                error: 'ALREADY_CLAIMED',
                message: '该成就奖励已领取过'
            };
        }

        // 发放奖励
        const userPoints = await getOrCreateUserPoints(openid);
        const newBalance = (userPoints.balance || 0) + reward;
        const newTotalEarned = (userPoints.totalEarned || 0) + reward;

        await pointsCollection.doc(userPoints._id).update({
            data: {
                balance: newBalance,
                totalEarned: newTotalEarned,
                updatedAt: db.serverDate()
            }
        });

        // 记录交易流水（含 achievementId 用于去重）
        await transCollection.add({
            data: {
                _openid: openid,
                type: 'earn',
                source: 'achievement_unlock',
                achievementId: achievementId,
                amount: reward,
                balanceAfter: newBalance,
                desc: `成就解锁：${achievementName || achievementId} +${reward} O币`,
                createdAt: db.serverDate()
            }
        });

        console.log(`[pointsManager] Achievement reward claimed: ${achievementId} +${reward} for ${openid}`);
        return {
            success: true,
            data: { balance: newBalance, added: reward }
        };
    } catch (err) {
        console.error('[pointsManager] claimAchievementReward error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// 邀请裂变增长 —— 绑定邀请关系 + 双向奖励
// ==========================================
function calculateMilestoneReward(totalInvited) {
    // 根据累计邀请数计算本次应发放的里程碑增量
    // 先算出到达当前人数时，累计应得多少
    let currentTotal = 0;
    for (const m of INVITE_MILESTONES) {
        if (totalInvited >= m.count) {
            currentTotal = m.totalReward;
        }
    }
    // 再算上一个人数时应得多少
    let prevTotal = 0;
    for (const m of INVITE_MILESTONES) {
        if ((totalInvited - 1) >= m.count) {
            prevTotal = m.totalReward;
        }
    }
    return currentTotal - prevTotal; // 里程碑增量（可能为 0）
}

async function handleBindReferral(inviteeOpenid, data) {
    try {
        const { inviterOpenid } = data;

        // 基本校验
        if (!inviterOpenid) {
            return { success: false, error: '缺少邀请人信息' };
        }
        if (inviterOpenid === inviteeOpenid) {
            return { success: false, error: '不能邀请自己' };
        }

        // 检查是否已被邀请过（一个用户只能被邀请一次）
        const existing = await referralsCollection
            .where({ inviteeOpenid: inviteeOpenid })
            .limit(1)
            .get();
        if (existing.data.length > 0) {
            console.log(`[pointsManager] User ${inviteeOpenid} already invited by ${existing.data[0].inviterOpenid}`);
            return { success: false, error: '该用户已被邀请过', alreadyInvited: true };
        }

        // 统计邀请人累计邀请数
        const inviterCount = await referralsCollection
            .where({ inviterOpenid: inviterOpenid })
            .count();
        const newTotal = (inviterCount.total || 0) + 1;

        // 计算里程碑增量奖励
        const milestoneBonus = calculateMilestoneReward(newTotal);
        const inviterReward = milestoneBonus; // 邀请人获得里程碑增量
        const inviteeReward = INVITEE_WELCOME_REWARD; // 新用户获得欢迎奖励

        // 写入邀请关系记录
        await referralsCollection.add({
            data: {
                inviterOpenid,
                inviteeOpenid,
                inviterReward,
                inviteeReward,
                milestoneBonus,
                totalInvitedAtTime: newTotal,
                createdAt: db.serverDate()
            }
        });

        // 给新用户发放欢迎奖励
        const inviteePoints = await getOrCreateUserPoints(inviteeOpenid);
        const inviteeNewBalance = (inviteePoints.balance || 0) + inviteeReward;
        await pointsCollection.doc(inviteePoints._id).update({
            data: {
                balance: inviteeNewBalance,
                totalEarned: _.inc(inviteeReward),
                updatedAt: db.serverDate()
            }
        });
        await recordTransaction(
            inviteeOpenid, 'earn', 'invite_welcome',
            inviteeReward, inviteeNewBalance,
            `🎉 受邀好友欢迎奖励 +${inviteeReward} O币`
        );

        // 给邀请人发放里程碑奖励（如果有增量）
        if (inviterReward > 0) {
            const inviterPoints = await getOrCreateUserPoints(inviterOpenid);
            const inviterNewBalance = (inviterPoints.balance || 0) + inviterReward;
            await pointsCollection.doc(inviterPoints._id).update({
                data: {
                    balance: inviterNewBalance,
                    totalEarned: _.inc(inviterReward),
                    updatedAt: db.serverDate()
                }
            });

            let desc = `👫 邀请好友奖励 +${inviterReward} O币（已邀${newTotal}人）`;
            // 如果触发了新里程碑，加上特殊提示
            const hitMilestone = INVITE_MILESTONES.find(m => m.count === newTotal);
            if (hitMilestone) {
                desc = `🎯 邀请里程碑达成！已邀${newTotal}人，+${inviterReward} O币`;
            }

            await recordTransaction(
                inviterOpenid, 'earn', 'invite_referral',
                inviterReward, inviterNewBalance,
                desc
            );
        }

        console.log(`[pointsManager] Referral bound: ${inviterOpenid} -> ${inviteeOpenid}, inviterReward=${inviterReward}, inviteeReward=${inviteeReward}, total=${newTotal}`);

        return {
            success: true,
            data: {
                inviterReward,
                inviteeReward,
                milestoneBonus,
                totalInvited: newTotal,
                inviteeBalance: inviteeNewBalance
            }
        };
    } catch (err) {
        console.error('[pointsManager] bindReferral error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// 邀请裂变增长 —— 查询邀请统计
// ==========================================
async function handleGetInviteStats(openid) {
    try {
        // 统计累计邀请人数
        const countResult = await referralsCollection
            .where({ inviterOpenid: openid })
            .count();
        const totalInvited = countResult.total || 0;

        // 计算累计已获得奖励（查找对应的里程碑值）
        let totalReward = 0;
        for (const m of INVITE_MILESTONES) {
            if (totalInvited >= m.count) {
                totalReward = m.totalReward;
            }
        }

        // 下一个里程碑信息
        let nextMilestone = null;
        for (const m of INVITE_MILESTONES) {
            if (totalInvited < m.count) {
                nextMilestone = {
                    count: m.count,
                    totalReward: m.totalReward,
                    remaining: m.count - totalInvited
                };
                break;
            }
        }

        return {
            success: true,
            data: {
                totalInvited,
                totalReward,
                nextMilestone
            }
        };
    } catch (err) {
        console.error('[pointsManager] getInviteStats error:', err);
        return { success: false, error: err.message };
    }
}

// ==========================================
// 主入口
// ==========================================
exports.main = async (event, context) => {
    const wxContext = cloud.getWXContext();
    const openid = wxContext.OPENID;

    if (!openid) {
        return { success: false, error: '无法获取用户身份' };
    }

    const { action, ...data } = event;

    switch (action) {
        case 'getBalance':
            return await handleGetBalance(openid);

        case 'checkIn':
            return await handleCheckIn(openid);

        case 'addPoints':
            return await handleAddPoints(openid, data);

        case 'deductPoints':
            return await handleDeductPoints(openid, data);

        case 'getTransactions':
            return await handleGetTransactions(openid, data);

        case 'settleInviteRewards':
            return { success: true, data: await settleInviteRewards(openid) };

        case 'claimAchievementReward':
            return await handleClaimAchievementReward(openid, data);

        case 'bindReferral':
            return await handleBindReferral(openid, data);

        case 'getInviteStats':
            return await handleGetInviteStats(openid);

        default:
            return { success: false, error: `未知 action: ${action}` };
    }
};
