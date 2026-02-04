// components/countdown-ring/countdown-ring.js
Component({
    /**
     * 组件的属性列表
     */
    properties: {
        // 倒计时总时长（秒）
        total: {
            type: Number,
            value: 60
        },
        // 剩余时间（秒）
        remaining: {
            type: Number,
            value: 60,
            observer: function (newVal) {
                this.updateProgress(newVal);
            }
        },
        // 圆环尺寸（rpx）
        size: {
            type: Number,
            value: 120
        }
    },

    /**
     * 组件的初始数据
     */
    data: {
        circumference: 2 * Math.PI * 45, // 圆周长 = 2πr，r=45
        dashOffset: 0
    },

    /**
     * 组件生命周期
     */
    lifetimes: {
        attached() {
            this.updateProgress(this.data.remaining);
        }
    },

    /**
     * 组件的方法列表
     */
    methods: {
        updateProgress(remaining) {
            const { total, circumference } = this.data;
            const progress = remaining / total;
            const dashOffset = circumference * (1 - progress);

            this.setData({
                dashOffset,
                isUrgent: remaining <= 10
            });
        }
    }
});
