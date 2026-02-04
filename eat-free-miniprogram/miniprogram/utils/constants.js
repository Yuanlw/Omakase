/**
 * 常量定义
 * 用于存放全系统通用的常量、配置、枚举值
 */

// 标签显示名称映射
const TAG_DISPLAY_NAMES = {
    // 时段
    'lunch': '午餐', 'dinner': '晚餐', 'snack': '小食', 'breakfast': '早餐',
    // 类型
    'quick': '快餐', 'feast': '聚餐', 'social': '社交', 'healthy': '健康',
    'noodle': '面食', 'rice': '米饭', 'soup': '汤类',
    // 口味
    'spicy': '辣味', 'light': '清淡', 'sweet': '甜食', 'sour': '酸味',
    'bitter': '微苦', 'hot': '热辣', 'cold': '冰爽',
    // 食材
    'meat': '肉类', 'seafood': '海鲜', 'protein': '蛋白质', 'carb': '碳水',
    'vitamin': '维生素', 'fried': '油炸',
    // 风格
    'fast_food': '快餐店', 'japanese': '日式', 'korean': '韩式', 'western': '西式',
    'chinese': '中式', 'hearty': '大份量', 'share': '可分享',
    // 其他
    'drink': '饮品', 'dry': '干拌'
};

// 默认设置
const DEFAULT_SETTINGS = {
    vibrationEnabled: true,
    shakeEnabled: true,
    useAI: false,
    aiConfig: {
        mode: 'official',
        provider: 'deepseek',
        customModel: '',
        customKey: '',
        customUrl: ''
    },
    animationSpeed: 'normal',
    defaultPlatform: 'meituan'
};

module.exports = {
    TAG_DISPLAY_NAMES,
    DEFAULT_SETTINGS
};
