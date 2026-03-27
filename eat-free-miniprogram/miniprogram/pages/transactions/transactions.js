/**
 * O 币交易记录页面
 * 展示用户的 O 币收支流水，按日期分组
 */
const pointsManager = require('../../utils/points-manager')

// source 枚举 → 友好名称
const SOURCE_NAMES = {
    daily_checkin: '每日签到',
    tip_reward: '打赏充值',
    ai_weights: 'AI 智能推荐',
    local_menu: '城市菜单探索',
    room_create: '创建房间',
    room_invite: '邀请奖励',
    room_join: '入房奖励',
    achievement_unlock: '成就奖励',
    invite_referral: '邀请好友奖励',
    invite_welcome: '新用户欢迎',
    manual: '管理员调整'
}

// source 枚举 → 图标
const SOURCE_ICONS = {
    daily_checkin: '📅',
    tip_reward: '💰',
    ai_weights: '🤖',
    local_menu: '🏮',
    room_create: '🏠',
    room_invite: '👑',
    room_join: '🚪',
    achievement_unlock: '🏆',
    invite_referral: '👫',
    invite_welcome: '🎉',
    manual: '🔧'
}

Page({
    data: {
        // 余额摘要
        balance: 0,
        totalEarned: 0,
        totalSpent: 0,

        // 交易列表
        groupedTransactions: [],
        isEmpty: true,
        isLoading: true,

        // 导航栏
        statusBarHeight: 20,
        navBarHeight: 44,
    },

    onLoad: function () {
        // 适配自定义导航栏
        const systemInfo = wx.getSystemInfoSync()
        const menuButtonInfo = wx.getMenuButtonBoundingClientRect()
        this.setData({
            statusBarHeight: systemInfo.statusBarHeight,
            navBarHeight: (menuButtonInfo.top - systemInfo.statusBarHeight) * 2 + menuButtonInfo.height,
        })

        this.loadData()
    },

    onBack: function () {
        wx.navigateBack()
    },

    /**
     * 并行加载余额和交易记录
     */
    loadData: async function () {
        this.setData({ isLoading: true })
        try {
            const [balanceData, transactions] = await Promise.all([
                pointsManager.getBalance(),
                pointsManager.getTransactions(50)
            ])

            this.setData({
                balance: balanceData.balance || 0,
                totalEarned: balanceData.totalEarned || 0,
                totalSpent: balanceData.totalSpent || 0,
            })

            if (!transactions || transactions.length === 0) {
                this.setData({ groupedTransactions: [], isEmpty: true, isLoading: false })
                return
            }

            const grouped = this.groupByDate(transactions)
            this.setData({
                groupedTransactions: grouped,
                isEmpty: false,
                isLoading: false
            })
        } catch (err) {
            console.error('[Transactions] loadData error:', err)
            this.setData({ isLoading: false })
        }
    },

    /**
     * 按日期分组交易记录
     */
    groupByDate: function (transactions) {
        const groups = {}
        const now = new Date()
        const offset = 8 * 60
        const localNow = new Date(now.getTime() + (offset - now.getTimezoneOffset()) * 60000)
        const today = localNow.toISOString().split('T')[0]

        const yesterdayDate = new Date(localNow)
        yesterdayDate.setDate(yesterdayDate.getDate() - 1)
        const yesterday = yesterdayDate.toISOString().split('T')[0]

        transactions.forEach(tx => {
            // 解析日期：createdAt 可能是 Date 对象或字符串
            let txDate
            if (tx.createdAt) {
                const d = new Date(tx.createdAt)
                const localD = new Date(d.getTime() + (offset - d.getTimezoneOffset()) * 60000)
                txDate = localD.toISOString().split('T')[0]
            } else {
                txDate = today
            }

            let displayDate = txDate
            if (txDate === today) displayDate = '今天'
            else if (txDate === yesterday) displayDate = '昨天'

            if (!groups[txDate]) {
                groups[txDate] = {
                    date: txDate,
                    displayDate: displayDate,
                    items: []
                }
            }

            // 格式化时间
            let displayTime = ''
            if (tx.createdAt) {
                const d = new Date(tx.createdAt)
                const localD = new Date(d.getTime() + (offset - d.getTimezoneOffset()) * 60000)
                const hh = String(localD.getHours()).padStart(2, '0')
                const mm = String(localD.getMinutes()).padStart(2, '0')
                displayTime = `${hh}:${mm}`
            }

            groups[txDate].items.push({
                ...tx,
                displayTime: displayTime,
                icon: SOURCE_ICONS[tx.source] || '💎',
                sourceName: SOURCE_NAMES[tx.source] || tx.desc || tx.source || '其他',
                amountText: tx.type === 'earn' ? `+${tx.amount}` : `-${tx.amount}`,
                isEarn: tx.type === 'earn',
            })
        })

        // 按日期倒序
        return Object.values(groups).sort((a, b) => {
            return b.date.localeCompare(a.date)
        })
    },
})
