const historyManager = require('../../utils/history-manager');
const { TAG_DISPLAY_NAMES } = require('../../utils/constants');

Page({
    data: {
        hasData: false,
        totalDecisions: 0,
        favItems: [],       // Top 5 {name, count, percent}
        favTags: [],        // Top 5 {name, count, percent}
        periodStats: [],    // {name, count, percent, icon}

        // 标签名称映射
        tagDisplayNames: TAG_DISPLAY_NAMES,

        // 导航栏相关
        statusBarHeight: 20,
        navBarHeight: 44,
        menuButtonHeight: 32,
        menuButtonTop: 26
    },

    onLoad: function () {
        // 自定义导航栏适配
        const systemInfo = wx.getSystemInfoSync();
        const menuButtonInfo = wx.getMenuButtonBoundingClientRect();
        this.setData({
            statusBarHeight: systemInfo.statusBarHeight,
            navBarHeight: (menuButtonInfo.top - systemInfo.statusBarHeight) * 2 + menuButtonInfo.height,
            menuButtonHeight: menuButtonInfo.height,
            menuButtonTop: menuButtonInfo.top
        });

        this.calculateStats();
    },

    onBack: function () {
        wx.navigateBack();
    },

    onShow: function () {
        // 每次显示时刷新，确保数据最新
        this.calculateStats();
    },

    calculateStats: function () {
        const history = historyManager.getAll();
        // 只统计已接受的记录
        const validHistory = history.filter(h => h.accepted === true);
        const total = validHistory.length;

        if (total === 0) {
            this.setData({ hasData: false });
            return;
        }

        // 1. 最爱食物 Top 5
        const itemCounts = {};
        validHistory.forEach(h => {
            itemCounts[h.name] = (itemCounts[h.name] || 0) + 1;
        });
        const sortedItems = Object.entries(itemCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([name, count]) => ({
                name,
                count,
                percent: Math.round((count / total) * 100)
            }));

        // 2. 口味偏好 (Tag) Top 5
        const tagCounts = {};
        validHistory.forEach(h => {
            if (h.tags && Array.isArray(h.tags)) {
                h.tags.forEach(tag => {
                    tagCounts[tag] = (tagCounts[tag] || 0) + 1;
                });
            }
        });
        // 过滤掉一些无意义的 Tag (如 'lunch', 'dinner' 这种时段tag，单独在时段分析里看)
        const ignoredTags = ['lunch', 'dinner', 'snack', 'breakfast'];
        const sortedTags = Object.entries(tagCounts)
            .filter(([tag]) => !ignoredTags.includes(tag))
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([tag, count]) => ({
                name: this.data.tagDisplayNames[tag] || tag,
                count,
                percent: Math.round((count / total) * 100) // 这里的百分比分母用总记录数，表示"百分之多少的饭含这个标签"
            }));

        // 3. 时段分布
        const periods = {
            'breakfast': { name: '早餐', count: 0, icon: '🥪', start: 5, end: 10 },
            'lunch': { name: '午餐', count: 0, icon: '🍱', start: 10, end: 14 },
            'tea': { name: '下午茶', count: 0, icon: '☕', start: 14, end: 17 },
            'dinner': { name: '晚餐', count: 0, icon: '🥗', start: 17, end: 21 },
            'late': { name: '夜宵', count: 0, icon: '🍢', start: 21, end: 5 } // across midnight handled separately
        };

        validHistory.forEach(h => {
            const date = new Date(h.timestamp);
            const hour = date.getHours();

            if (hour >= 5 && hour < 10) periods.breakfast.count++;
            else if (hour >= 10 && hour < 14) periods.lunch.count++;
            else if (hour >= 14 && hour < 17) periods.tea.count++;
            else if (hour >= 17 && hour < 21) periods.dinner.count++;
            else periods.late.count++;
        });

        const periodStats = Object.values(periods).map(p => ({
            ...p,
            percent: total > 0 ? Math.round((p.count / total) * 100) : 0
        }));

        this.setData({
            hasData: true,
            totalDecisions: total,
            favItems: sortedItems,
            favTags: sortedTags,
            periodStats: periodStats
        });
    },

    onShareAppMessage: function () {
        const topFood = this.data.favItems.length > 0 ? this.data.favItems[0].name : '美食';
        const myOpenid = getApp().globalData.myOpenid
        const path = myOpenid
            ? `/pages/index/index?referrer=${myOpenid}`
            : '/pages/index/index'
        return {
            title: `通过数据分析，原来我的真爱是${topFood}！`,
            path: path
        };
    }
});
