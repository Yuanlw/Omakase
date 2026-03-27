const subscriptionManager = require('../../utils/subscription-manager');

Page({
    data: {
        // 导航栏
        statusBarHeight: 20,
        navBarHeight: 44,
        menuButtonHeight: 32,
        menuButtonTop: 26,

        // 数据
        reports: [],
        currentIndex: 0,
        currentReport: null,
        loading: true,
        subscribed: false,
        subscriptionStatus: null
    },

    onLoad() {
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

    onShow() {
        this.loadData();
    },

    async loadData() {
        this.setData({ loading: true });

        const [status, reports] = await Promise.all([
            subscriptionManager.getStatus(),
            subscriptionManager.getReports(20)
        ]);

        const subscribed = status.status === 'active' || status.status === 'paused';

        this.setData({
            subscribed,
            subscriptionStatus: status,
            reports: reports || [],
            currentIndex: 0,
            currentReport: (reports && reports.length > 0) ? reports[0] : null,
            loading: false
        });

        // 标记当前周报已读
        if (reports && reports.length > 0 && !reports[0].read) {
            subscriptionManager.markRead(reports[0]._id);
        }
    },

    onBack() {
        wx.navigateBack();
    },

    // 切换周报（左右滑动）
    onSwiperChange(e) {
        const index = e.detail.current;
        const report = this.data.reports[index];
        this.setData({
            currentIndex: index,
            currentReport: report
        });

        // 标记已读
        if (report && !report.read) {
            subscriptionManager.markRead(report._id);
        }
    },

    // 订阅入口
    async onSubscribe() {
        const res = await subscriptionManager.subscribe();
        if (res.success) {
            wx.showToast({ title: '订阅成功！', icon: 'success' });
            this.loadData();
        } else if (res.error === 'INSUFFICIENT_POINTS') {
            wx.showModal({
                title: 'O币不足',
                content: res.message || '余额不足，需要 50 O币',
                confirmText: '去签到',
                success(modalRes) {
                    if (modalRes.confirm) {
                        wx.navigateTo({ url: '/pages/settings/settings' });
                    }
                }
            });
        } else {
            wx.showToast({ title: res.message || '订阅失败', icon: 'none' });
        }
    },

    // 格式化日期
    formatWeek(report) {
        if (!report) return '';
        return `${report.weekStart} ~ ${report.weekEnd}`;
    },

    onShareAppMessage() {
        const report = this.data.currentReport;
        const highlight = report?.summary?.weeklyHighlight || '查看我的饮食周报';
        const myOpenid = getApp().globalData.myOpenid;
        const path = myOpenid
            ? `/pages/index/index?referrer=${myOpenid}`
            : '/pages/index/index';
        return {
            title: `📊 ${highlight}`,
            path
        };
    }
});
