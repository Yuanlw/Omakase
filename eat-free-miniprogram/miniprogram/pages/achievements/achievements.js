const achievementManager = require('../../utils/achievement-manager');

Page({
    data: {
        achievements: [],
        summary: {
            total: 0,
            unlocked: 0,
            percentage: 0
        },
        stats: {},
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

        this.loadData();
    },

    onBack: function () {
        wx.navigateBack();
    },

    onShow: function () {
        // 每次显示时刷新数据
        this.loadData();
    },

    loadData: function () {
        const achievements = achievementManager.getAllAchievements();
        const summary = achievementManager.getSummary();
        const stats = achievementManager.getStats();

        // 按解锁状态排序：已解锁的在前
        achievements.sort((a, b) => {
            if (a.unlocked && !b.unlocked) return -1;
            if (!a.unlocked && b.unlocked) return 1;
            return 0;
        });

        this.setData({
            achievements,
            summary,
            stats
        });
    },

    onShareAppMessage: function () {
        const summary = this.data.summary;
        const myOpenid = getApp().globalData.myOpenid
        const path = myOpenid
            ? `/pages/index/index?referrer=${myOpenid}`
            : '/pages/index/index'
        return {
            title: `我已解锁 ${summary.unlocked}/${summary.total} 个成就，来挑战我吧！`,
            path: path
        };
    }
});
