/**
 * 成就系统管理器 (AchievementManager)
 * v2.0 中优先级功能：增加趣味性和使用粘性
 */

// 成就定义
const ACHIEVEMENTS = {
    // === 基础成就 ===
    first_decision: {
        id: 'first_decision',
        name: '初次决定',
        description: '完成第一次美食选择',
        icon: '🎰',
        reward: 10,
        condition: (stats) => stats.totalDecisions >= 1
    },

    // === 探索成就 ===
    explorer_10: {
        id: 'explorer_10',
        name: '美食探索者',
        description: '累计尝试 10 种不同选项',
        icon: '🧭',
        reward: 15,
        condition: (stats) => stats.uniqueItems >= 10
    },
    explorer_30: {
        id: 'explorer_30',
        name: '美食冒险家',
        description: '累计尝试 30 种不同选项',
        icon: '🌍',
        reward: 30,
        condition: (stats) => stats.uniqueItems >= 30
    },
    explorer_50: {
        id: 'explorer_50',
        name: '美食博主',
        description: '累计尝试 50 种不同选项',
        icon: '⭐',
        reward: 50,
        condition: (stats) => stats.uniqueItems >= 50
    },

    // === 使用频率成就 ===
    regular_7: {
        id: 'regular_7',
        name: '规律饮食',
        description: '连续 7 天使用',
        icon: '📅',
        reward: 20,
        condition: (stats) => stats.consecutiveDays >= 7
    },
    regular_30: {
        id: 'regular_30',
        name: '饮食达人',
        description: '连续 30 天使用',
        icon: '🏆',
        reward: 80,
        condition: (stats) => stats.consecutiveDays >= 30
    },

    // === 趣味成就 ===
    indecisive_5: {
        id: 'indecisive_5',
        name: '选择困难症',
        description: '单次连续换一个 5 次',
        icon: '🤔',
        reward: 5,
        condition: (stats) => stats.maxRerollsInSession >= 5
    },
    indecisive_10: {
        id: 'indecisive_10',
        name: '选择困难症晚期',
        description: '单次连续换一个 10 次',
        icon: '😵',
        reward: 10,
        condition: (stats) => stats.maxRerollsInSession >= 10
    },

    // === 社交成就 ===
    sharer_3: {
        id: 'sharer_3',
        name: '分享达人',
        description: '分享 3 次',
        icon: '📤',
        reward: 10,
        condition: (stats) => stats.shareCount >= 3
    },
    sharer_10: {
        id: 'sharer_10',
        name: '安利专家',
        description: '分享 10 次',
        icon: '📸',
        reward: 25,
        condition: (stats) => stats.shareCount >= 10
    },

    // === 时段成就 ===
    night_owl: {
        id: 'night_owl',
        name: '夜猫子',
        description: '凌晨 2-5 点使用',
        icon: '🦉',
        reward: 8,
        condition: (stats) => stats.lateNightUse
    },
    early_bird: {
        id: 'early_bird',
        name: '早起鸟',
        description: '早晨 5-7 点使用',
        icon: '🐦',
        reward: 8,
        condition: (stats) => stats.earlyMorningUse
    }
};

class AchievementManager {
    constructor() {
        this.STORAGE_KEY = 'omakase_achievements';
        this.STATS_KEY = 'omakase_achievement_stats';
    }

    /**
     * 获取用户已解锁的成就列表
     * @returns {Array} 已解锁成就ID数组
     */
    getUnlockedAchievements() {
        return wx.getStorageSync(this.STORAGE_KEY) || [];
    }

    /**
     * 获取用户统计数据
     * @returns {Object}
     */
    getStats() {
        const defaultStats = {
            totalDecisions: 0,          // 总决策次数
            uniqueItems: 0,             // 尝试过的不同选项数
            uniqueItemIds: [],          // 尝试过的选项ID列表
            consecutiveDays: 0,         // 连续使用天数
            lastUseDate: null,          // 上次使用日期 (YYYY-MM-DD)
            maxRerollsInSession: 0,     // 单次最大换一个次数
            currentSessionRerolls: 0,   // 当前会话换一个次数
            shareCount: 0,              // 分享次数
            lateNightUse: false,        // 是否凌晨使用过
            earlyMorningUse: false      // 是否早起使用过
        };
        return { ...defaultStats, ...wx.getStorageSync(this.STATS_KEY) };
    }

    /**
     * 保存统计数据
     */
    _saveStats(stats) {
        wx.setStorageSync(this.STATS_KEY, stats);
    }

    /**
     * 解锁成就
     * @param {string} achievementId 
     * @returns {Object|null} 解锁的成就对象，如果已解锁过则返回 null
     */
    _unlockAchievement(achievementId) {
        const unlocked = this.getUnlockedAchievements();
        if (unlocked.includes(achievementId)) {
            return null; // 已解锁
        }

        unlocked.push(achievementId);
        wx.setStorageSync(this.STORAGE_KEY, unlocked);

        const achievement = ACHIEVEMENTS[achievementId];
        console.log(`[Achievement] Unlocked: ${achievementId}, reward: ${achievement.reward}`);

        // 异步发放 O 币奖励（不阻塞主流程）
        if (achievement.reward > 0) {
            this._claimReward(achievementId, achievement.reward, achievement.name);
        }

        return achievement;
    }

    /**
     * 异步调用云函数发放成就奖励 O 币
     * @param {string} achievementId
     * @param {number} reward
     * @param {string} name
     */
    async _claimReward(achievementId, reward, name) {
        try {
            const res = await wx.cloud.callFunction({
                name: 'pointsManager',
                data: {
                    action: 'claimAchievementReward',
                    achievementId,
                    reward,
                    achievementName: name
                }
            });
            if (res.result && res.result.success) {
                console.log(`[Achievement] Reward claimed: ${achievementId} +${reward} O币`);
            } else {
                console.warn(`[Achievement] Reward claim failed:`, res.result);
            }
        } catch (err) {
            console.error(`[Achievement] Reward claim error:`, err);
        }
    }

    /**
     * 检查并解锁符合条件的成就
     * @returns {Array} 新解锁的成就列表
     */
    checkAchievements() {
        const stats = this.getStats();
        const unlocked = this.getUnlockedAchievements();
        const newlyUnlocked = [];

        for (const [id, achievement] of Object.entries(ACHIEVEMENTS)) {
            if (!unlocked.includes(id) && achievement.condition(stats)) {
                const result = this._unlockAchievement(id);
                if (result) {
                    newlyUnlocked.push(result);
                }
            }
        }

        return newlyUnlocked;
    }

    /**
     * 记录一次决策（接受推荐）
     * @param {Object} item - 被选中的食物
     * @returns {Array} 新解锁的成就
     */
    recordDecision(item) {
        const stats = this.getStats();

        // 更新总决策数
        stats.totalDecisions++;

        // 更新独特选项数
        if (item && item.id && !stats.uniqueItemIds.includes(item.id)) {
            stats.uniqueItemIds.push(item.id);
            stats.uniqueItems = stats.uniqueItemIds.length;
        }

        // 更新连续天数
        const today = this._getDateString();
        if (stats.lastUseDate !== today) {
            const yesterday = this._getDateString(-1);
            if (stats.lastUseDate === yesterday) {
                stats.consecutiveDays++;
            } else {
                stats.consecutiveDays = 1;
            }
            stats.lastUseDate = today;
        }

        // 检查时段
        const hour = new Date().getHours();
        if (hour >= 2 && hour < 5) {
            stats.lateNightUse = true;
        }
        if (hour >= 5 && hour < 7) {
            stats.earlyMorningUse = true;
        }

        // 重置当前会话换一个次数
        stats.currentSessionRerolls = 0;

        this._saveStats(stats);
        return this.checkAchievements();
    }

    /**
     * 记录一次换一个
     * @returns {Array} 新解锁的成就
     */
    recordReroll() {
        const stats = this.getStats();
        stats.currentSessionRerolls++;

        if (stats.currentSessionRerolls > stats.maxRerollsInSession) {
            stats.maxRerollsInSession = stats.currentSessionRerolls;
        }

        this._saveStats(stats);
        return this.checkAchievements();
    }

    /**
     * 记录一次分享
     * @returns {Array} 新解锁的成就
     */
    recordShare() {
        const stats = this.getStats();
        stats.shareCount++;
        this._saveStats(stats);
        return this.checkAchievements();
    }

    /**
     * 获取所有成就（带解锁状态）
     * @returns {Array}
     */
    getAllAchievements() {
        const unlocked = this.getUnlockedAchievements();
        return Object.values(ACHIEVEMENTS).map(achievement => ({
            ...achievement,
            unlocked: unlocked.includes(achievement.id)
        }));
    }

    /**
     * 获取成就统计摘要
     * @returns {Object}
     */
    getSummary() {
        const all = Object.keys(ACHIEVEMENTS).length;
        const unlocked = this.getUnlockedAchievements().length;
        return {
            total: all,
            unlocked: unlocked,
            percentage: Math.round((unlocked / all) * 100)
        };
    }

    /**
     * 显示成就解锁提示
     * @param {Object} achievement 
     */
    showUnlockToast(achievement) {
        const rewardText = achievement.reward ? ` +${achievement.reward} O币` : '';
        wx.showToast({
            title: `🎉 ${achievement.icon} ${achievement.name}${rewardText}`,
            icon: 'none',
            duration: 2500
        });

        // 震动反馈
        wx.vibrateShort({ type: 'heavy' });
    }

    /**
     * 获取日期字符串
     * @param {number} offsetDays 
     * @returns {string} YYYY-MM-DD
     */
    _getDateString(offsetDays = 0) {
        const date = new Date();
        date.setDate(date.getDate() + offsetDays);
        return date.toISOString().split('T')[0];
    }
}

module.exports = new AchievementManager();
