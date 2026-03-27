/**
 * 常量定义
 * 用于存放全系统通用的常量、配置、枚举值
 */

// 数据版本（用于迁移检测）
const DATA_VERSION = '2.0';

// 标签显示名称映射（完整国际化）
const TAG_DISPLAY_NAMES = {
    // 时段
    'lunch': '午餐', 'dinner': '晚餐', 'snack': '小食', 'breakfast': '早餐',
    // 类型
    'quick': '快餐', 'feast': '聚餐', 'social': '社交', 'healthy': '健康',
    'noodle': '面食', 'rice': '米饭', 'soup': '汤类', 'dumpling': '饺子/包点',
    // 口味
    'spicy': '辣味', 'light': '清淡', 'sweet': '甜食', 'sour': '酸味',
    'bitter': '微苦', 'hot': '热辣', 'cold': '冰爽', 'sweet_sour': '糖醋',
    // 食材
    'meat': '肉类', 'seafood': '海鲜', 'protein': '蛋白质', 'carb': '碳水',
    'vitamin': '维生素', 'fried': '油炸', 'chicken': '鸡肉', 'pork': '猪肉',
    'beef': '牛肉', 'fish': '鱼类', 'vegetable': '蔬菜', 'fruit': '水果',
    'meatball': '丸子', 'cured_meat': '腊味',
    // 风格
    'fast_food': '快餐店', 'japanese': '日式', 'korean': '韩式', 'western': '西式',
    'chinese': '中式', 'hearty': '大份量', 'share': '可分享', 'cantonese': '粤式',
    'sichuan': '川式', 'thai': '泰式', 'vietnamese': '越南', 'italian': '意式',
    'american': '美式', 'xinjiang': '新疆', 'fujian': '福建', 'hangzhou': '杭帮',
    'jiangsu': '淮扬', 'shaanxi': '陕西', 'guangxi': '桂系',
    // 烹饪方式
    'braised': '红烧', 'steamed': '清蒸', 'stir_fry': '炒菜', 'slow_cooked': '炖煮',
    'raw': '生食', 'grilled': '烤制',
    // 场景
    'hotpot': '火锅', 'bbq': '烧烤', 'buffet': '自助', 'cafe': '咖啡馆',
    'street_food': '街边小吃', 'festival': '节日', 'classic': '经典',
    'premium': '高端', 'lucky': '吉祥',
    // 菜品类型
    'appetizer': '开胃菜', 'dessert': '甜点', 'mixed': '什锦',
    'pasta': '意面', 'pizza': '披萨', 'burger': '汉堡', 'sushi': '寿司',
    'sashimi': '刺身', 'curry': '咖喱', 'bibimbap': '拌饭', 'fried_chicken': '炸鸡',
    'customizable': '可定制',
    // 其他
    'drink': '饮品', 'dry': '干拌', 'halal': '清真', 'variety': '多样',
    'beer': '啤酒', 'summer': '夏季', 'winter': '冬季'
};

// 场景模式定义
const SCENARIO_MODES = {
    home: {
        id: 'home',
        name: '🛋️ 宅家',
        fullName: '🛋️ 宅家模式',
        description: '在家吃饭，想吃啥吃啥',
        // 权重调整规则
        boostTags: [], // 提权的风险标签
        penaltyTags: [] // 无惩罚
    },
    office: {
        id: 'office',
        name: '👔 办公室',
        fullName: '👔 办公室模式',
        description: '避免气味和汤汁',
        boostTags: [],
        penaltyTags: ['smell', 'messy'] // 降权有气味和容易脏的
    },
    economy: {
        id: 'economy',
        name: '💸 省钱',
        fullName: '💸 省钱模式',
        description: '钱包紧张，优先便宜的',
        boostPriceLevel: 1, // 提权价格档位1
        penaltyPriceLevel: 3 // 降权价格档位3
    }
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
    defaultPlatform: 'meituan',
    // v2.0 新增
    dataVersion: DATA_VERSION,
    scenarioMode: null // null 表示未启用任何场景模式
};

module.exports = {
    DATA_VERSION,
    TAG_DISPLAY_NAMES,
    SCENARIO_MODES,
    DEFAULT_SETTINGS
};

