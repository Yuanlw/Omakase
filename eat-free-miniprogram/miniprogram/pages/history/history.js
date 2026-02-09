/**
 * 历史记录页面
 * 展示用户的饮食历史，按日期分组
 */
const historyManager = require('../../utils/history-manager');
const { TAG_DISPLAY_NAMES } = require('../../utils/constants');

Page({
    data: {
        groupedHistory: [],  // 按日期分组的历史记录
        isEmpty: true,
        statusBarHeight: 20,
        navBarHeight: 44,
        menuButtonHeight: 32,
        menuButtonTop: 26,
    },

    onLoad: function () {
        // 自定义导航栏适配
        const systemInfo = wx.getSystemInfoSync()
        const menuButtonInfo = wx.getMenuButtonBoundingClientRect()
        this.setData({
            statusBarHeight: systemInfo.statusBarHeight,
            navBarHeight: (menuButtonInfo.top - systemInfo.statusBarHeight) * 2 + menuButtonInfo.height,
            menuButtonHeight: menuButtonInfo.height,
            menuButtonTop: menuButtonInfo.top
        })

        this.loadHistory();
    },

    onBack: function () {
        wx.navigateBack();
    },

    onShow: function () {
        // 每次显示时刷新数据
        this.loadHistory();
    },

    /**
     * 加载并分组历史记录
     */
    loadHistory: function () {
        console.log('[History] Loading history...');
        const allHistory = historyManager.getAll();
        console.log('[History] Raw data:', JSON.stringify(allHistory));
        console.log('[History] Count:', allHistory ? allHistory.length : 0);

        if (!allHistory || allHistory.length === 0) {
            console.log('[History] No data found, showing empty state');
            this.setData({
                groupedHistory: [],
                isEmpty: true
            });
            return;
        }

        // 按日期分组
        const grouped = this.groupByDate(allHistory);
        console.log('[History] Grouped result:', JSON.stringify(grouped));
        console.log('[History] Group count:', grouped ? grouped.length : 0);

        this.setData({
            groupedHistory: grouped,
            isEmpty: false
        });
        console.log('[History] setData done, isEmpty:', this.data.isEmpty, 'groupedHistory length:', this.data.groupedHistory.length);
    },

    /**
     * 按日期分组
     */
    groupByDate: function (history) {
        const groups = {};
        const today = this.formatDate(new Date());
        const yesterday = this.formatDate(new Date(Date.now() - 24 * 60 * 60 * 1000));

        history.forEach(record => {
            const date = this.formatDate(new Date(record.timestamp));
            let displayDate = date;

            // 友好化日期显示
            if (date === today) {
                displayDate = '今天';
            } else if (date === yesterday) {
                displayDate = '昨天';
            }

            if (!groups[date]) {
                groups[date] = {
                    date: date,
                    displayDate: displayDate,
                    items: []
                };
            }

            groups[date].items.push({
                ...record,
                displayTime: this.formatTime(new Date(record.timestamp)),
                icon: this.getIconForFood(record.name),
                statusClass: record.accepted === true ? 'status-accepted' : (record.accepted === false ? 'status-rejected' : 'status-pending'),
                tags: (record.tags || []).map(tag => ({
                    text: TAG_DISPLAY_NAMES[tag] || tag,
                    colorClass: this.getTagColorClass(tag)
                }))
            });
        });

        // 转为数组并按日期倒序
        return Object.values(groups).sort((a, b) => {
            return new Date(b.date) - new Date(a.date);
        });
    },

    /**
     * 格式化日期 YYYY-MM-DD
     */
    formatDate: function (date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    },

    /**
     * 格式化时间 HH:mm
     */
    formatTime: function (date) {
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        return `${hours}:${minutes}`;
    },

    /**
     * 获取食物图标
     */
    getIconForFood: function (name) {
        const iconMap = {
            '面': '🍜', '粉': '🍜', '拉面': '🍜', '乌冬': '🍜',
            '饭': '🍚', '米': '🍚', '便当': '🍱', '盖浇': '🍛',
            '火锅': '🥘', '锅': '🥘', '冒菜': '🥘', '麻辣烫': '🥣',
            '烧烤': '🍢', '串': '🍢', '烤肉': '🥩',
            '汉堡': '🍔', '麦当劳': '🍔', '肯德基': '🍗', '炸鸡': '🍗',
            '寿司': '🍣', '日料': '🍱', '披萨': '🍕',
            '沙拉': '🥗', '轻食': '🥗', '三明治': '🥪',
            '奶茶': '🧋', '咖啡': '☕', '甜点': '🧁'
        };

        for (let key in iconMap) {
            if (name && name.includes(key)) {
                return iconMap[key];
            }
        }
        return '😋';
    },

    /**
     * 根据标签获取颜色类
     */
    getTagColorClass: function (tag) {
        // 简单的 hash
        let hash = 0;
        for (let i = 0; i < tag.length; i++) {
            hash = tag.charCodeAt(i) + ((hash << 5) - hash);
        }
        const index = Math.abs(hash) % 4; // 4种预设颜色
        return `tag-color-${index}`;
    },

    /**
     * 长按删除记录
     */
    onLongPressItem: function (e) {
        const { itemid, timestamp } = e.currentTarget.dataset;

        wx.showActionSheet({
            itemList: ['删除此记录'],
            success: (res) => {
                if (res.tapIndex === 0) {
                    this.deleteRecord(timestamp);
                }
            }
        });
    },

    /**
     * 删除记录
     */
    deleteRecord: function (timestamp) {
        const success = historyManager.deleteByTimestamp(timestamp);
        if (success) {
            wx.showToast({ title: '已删除', icon: 'success' });
            this.loadHistory();
        } else {
            wx.showToast({ title: '删除失败', icon: 'none' });
        }
    },

    /**
     * 清空所有历史
     */
    onClearAll: function () {
        wx.showModal({
            title: '确认清空',
            content: '确定要清空所有历史记录吗？',
            success: (res) => {
                if (res.confirm) {
                    historyManager.clear();
                    this.loadHistory();
                    wx.showToast({ title: '已清空', icon: 'success' });
                }
            }
        });
    }
});
