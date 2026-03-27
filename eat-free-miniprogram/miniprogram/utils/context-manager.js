/**
 * 上下文感知管理器 (ContextManager)
 * 负责获取当前的时间、天气等环境信息，用于 L2 (环境感知)
 */
class ContextManager {
    constructor() {
        this.TIME_SLOTS = {
            BREAKFAST: { name: 'breakfast', start: 5, end: 10 },
            LUNCH: { name: 'lunch', start: 10, end: 14 },
            AFTERNOON: { name: 'afternoon_tea', start: 14, end: 17 },
            DINNER: { name: 'dinner', start: 17, end: 22 },
            MIDNIGHT: { name: 'midnight_snack', start: 22, end: 5 }
        };
    }

    /**
     * 获取当前时段
     * @returns {string} 时段代码 (breakfast, lunch, etc.)
     */
    getCurrentTimeSlot() {
        const hour = new Date().getHours();

        // 特殊处理跨午夜的时段
        if (hour >= 22 || hour < 5) {
            return this.TIME_SLOTS.MIDNIGHT.name;
        }

        if (hour >= 5 && hour < 10) return this.TIME_SLOTS.BREAKFAST.name;
        if (hour >= 10 && hour < 14) return this.TIME_SLOTS.LUNCH.name;
        if (hour >= 14 && hour < 17) return this.TIME_SLOTS.AFTERNOON.name;
        if (hour >= 17 && hour < 22) return this.TIME_SLOTS.DINNER.name;

        return 'unknown';
    }

    /**
     * 获取完整上下文对象
     * @returns {Object}
     */
    getContext() {
        return {
            timeSlot: this.getCurrentTimeSlot(),
            dayOfWeek: new Date().getDay(), // 0-6
            // Future: weather, location
        };
    }
}

module.exports = new ContextManager();
