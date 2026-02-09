/**
 * 菜品元数据 (Menu Metadata)
 * 定义所有菜品的属性：风险标签、价格档位、场景适用性等
 * 用于场景模式权重计算
 */

/**
 * 场景类型
 * - survive: 续命餐（工作日快餐）
 * - heal: 回血餐（周末犒劳）
 * - newTaste: 换口味（异国料理）
 * - family: 家宴
 */

/**
 * 风险标签
 * - smell: 有气味（办公室慎选）
 * - messy: 汤汁多/容易脏（办公室慎选）
 * - spicy: 辣（可能导致不适）
 */

/**
 * 价格档位
 * - 1: 经济实惠 (≤20元)
 * - 2: 中等消费 (20-50元)
 * - 3: 较高消费 (≥50元)
 */

const MENU_METADATA = {
    // ========== 续命餐 (Survive) ==========
    '猪脚饭': {
        icon: '🍖',
        scene: 'survive',
        tags: ['rice', 'meat', 'cantonese'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '烧腊饭': {
        icon: '🍗',
        scene: 'survive',
        tags: ['rice', 'meat', 'cantonese'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '麻辣烫': {
        icon: '🍲',
        scene: 'survive',
        tags: ['soup', 'spicy', 'customizable'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: true,
        priceLevel: 1
    },
    '麻辣拌': {
        icon: '🥗',
        scene: 'survive',
        tags: ['cold', 'spicy', 'customizable'],
        risk: { smell: true, messy: false, spicy: true },
        soloFriendly: true,
        priceLevel: 1
    },
    '黄焖鸡米饭': {
        icon: '🍲',
        scene: 'survive',
        tags: ['rice', 'chicken', 'braised'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '螺蛳粉': {
        icon: '🍜',
        scene: 'survive',
        tags: ['noodle', 'spicy', 'guangxi'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: true,
        priceLevel: 1
    },
    '米粉': {
        icon: '🍜',
        scene: 'survive',
        tags: ['noodle', 'soup'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '盖浇饭': {
        icon: '🍛',
        scene: 'survive',
        tags: ['rice', 'quick'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '炒饭': {
        icon: '🍛',
        scene: 'survive',
        tags: ['rice', 'fried', 'quick'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '兰州拉面': {
        icon: '🍜',
        scene: 'survive',
        tags: ['noodle', 'soup', 'beef', 'halal'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '牛肉面': {
        icon: '🍜',
        scene: 'survive',
        tags: ['noodle', 'soup', 'beef'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '轻食沙拉': {
        icon: '🥗',
        scene: 'survive',
        tags: ['healthy', 'cold', 'light'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '减脂餐': {
        icon: '🥗',
        scene: 'survive',
        tags: ['healthy', 'light', 'fitness'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '日式肥牛饭': {
        icon: '🍱',
        scene: 'survive',
        tags: ['rice', 'beef', 'japanese'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '照烧鸡饭': {
        icon: '🍱',
        scene: 'survive',
        tags: ['rice', 'chicken', 'japanese'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '饺子': {
        icon: '🥟',
        scene: 'survive',
        tags: ['dumpling', 'chinese'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '馄饨': {
        icon: '🥟',
        scene: 'survive',
        tags: ['dumpling', 'soup', 'chinese'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '杂粮煎饼': {
        icon: '🥞',
        scene: 'survive',
        tags: ['breakfast', 'street_food'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '肉夹馍': {
        icon: '🥪',
        scene: 'survive',
        tags: ['street_food', 'shaanxi', 'meat'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },

    // ========== 回血餐 (Heal) ==========
    '火锅': {
        icon: '🍲',
        scene: 'heal',
        tags: ['hotpot', 'social', 'spicy'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: false,
        priceLevel: 3
    },
    '韩式烤肉': {
        icon: '🥩',
        scene: 'heal',
        tags: ['bbq', 'korean', 'social', 'meat'],
        risk: { smell: true, messy: false, spicy: false },
        soloFriendly: false,
        priceLevel: 3
    },
    '日式烧肉': {
        icon: '🥩',
        scene: 'heal',
        tags: ['bbq', 'japanese', 'social', 'meat'],
        risk: { smell: true, messy: false, spicy: false },
        soloFriendly: false,
        priceLevel: 3
    },
    '烧烤': {
        icon: '🍢',
        scene: 'heal',
        tags: ['bbq', 'street_food', 'social'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: true,
        priceLevel: 2
    },
    '炸串': {
        icon: '🍢',
        scene: 'heal',
        tags: ['fried', 'street_food', 'snack'],
        risk: { smell: true, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '小龙虾': {
        icon: '🦞',
        scene: 'heal',
        tags: ['seafood', 'spicy', 'social', 'summer'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: false,
        priceLevel: 3
    },
    '烤鱼': {
        icon: '🐟',
        scene: 'heal',
        tags: ['fish', 'spicy', 'social'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: false,
        priceLevel: 2
    },
    '牛蛙锅': {
        icon: '🐸',
        scene: 'heal',
        tags: ['spicy', 'social'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: false,
        priceLevel: 2
    },
    '椰子鸡': {
        icon: '🥥',
        scene: 'heal',
        tags: ['hotpot', 'chicken', 'cantonese', 'light'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 3
    },
    '猪肚鸡': {
        icon: '🍲',
        scene: 'heal',
        tags: ['hotpot', 'chicken', 'cantonese'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 3
    },
    '潮汕牛肉火锅': {
        icon: '🥩',
        scene: 'heal',
        tags: ['hotpot', 'beef', 'cantonese'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 3
    },
    '新疆大盘鸡': {
        icon: '🍗',
        scene: 'heal',
        tags: ['chicken', 'xinjiang', 'noodle', 'spicy'],
        risk: { smell: false, messy: true, spicy: true },
        soloFriendly: false,
        priceLevel: 2
    },
    '自助餐': {
        icon: '🍽️',
        scene: 'heal',
        tags: ['buffet', 'social', 'variety'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 3
    },
    '酸菜鱼': {
        icon: '🐟',
        scene: 'heal',
        tags: ['fish', 'sour', 'sichuan'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: false,
        priceLevel: 2
    },

    // ========== 换口味 (New Taste / International) ==========
    '麦当劳': {
        icon: '🍔',
        scene: 'newTaste',
        tags: ['fast_food', 'western', 'burger'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '肯德基': {
        icon: '🍗',
        scene: 'newTaste',
        tags: ['fast_food', 'western', 'fried_chicken'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '意面': {
        icon: '🍝',
        scene: 'newTaste',
        tags: ['pasta', 'italian', 'western'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '披萨': {
        icon: '🍕',
        scene: 'newTaste',
        tags: ['pizza', 'italian', 'western', 'social'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '炸鸡啤酒': {
        icon: '🍗',
        scene: 'newTaste',
        tags: ['korean', 'fried_chicken', 'beer', 'social'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '日式拉面': {
        icon: '🍜',
        scene: 'newTaste',
        tags: ['noodle', 'japanese', 'soup'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '寿喜锅': {
        icon: '🍲',
        scene: 'newTaste',
        tags: ['hotpot', 'japanese', 'beef'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 3
    },
    '回转寿司': {
        icon: '🍣',
        scene: 'newTaste',
        tags: ['sushi', 'japanese', 'seafood'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '刺身': {
        icon: '🍣',
        scene: 'newTaste',
        tags: ['sashimi', 'japanese', 'seafood', 'raw'],
        risk: { smell: true, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 3
    },
    '美式汉堡': {
        icon: '🍔',
        scene: 'newTaste',
        tags: ['burger', 'american', 'western'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '泰式咖喱': {
        icon: '🍛',
        scene: 'newTaste',
        tags: ['curry', 'thai', 'spicy'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: true,
        priceLevel: 2
    },
    '冬阴功': {
        icon: '🍲',
        scene: 'newTaste',
        tags: ['soup', 'thai', 'spicy', 'sour'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: true,
        priceLevel: 2
    },
    '越南河粉': {
        icon: '🍜',
        scene: 'newTaste',
        tags: ['noodle', 'vietnamese', 'soup'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },
    '韩式拌饭': {
        icon: '🍚',
        scene: 'newTaste',
        tags: ['rice', 'korean', 'bibimbap'],
        risk: { smell: false, messy: false, spicy: true },
        soloFriendly: true,
        priceLevel: 2
    },
    '泡菜汤': {
        icon: '🍲',
        scene: 'newTaste',
        tags: ['soup', 'korean', 'spicy'],
        risk: { smell: true, messy: true, spicy: true },
        soloFriendly: true,
        priceLevel: 2
    },
    '咖啡贝果': {
        icon: '☕',
        scene: 'newTaste',
        tags: ['cafe', 'breakfast', 'western'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 2
    },

    // ========== 家宴 (Family) - 常规版 ==========
    '红烧肉': {
        icon: '🥩',
        scene: 'family',
        tags: ['braised', 'pork', 'classic'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2
    },
    '糖醋排骨': {
        icon: '🍖',
        scene: 'family',
        tags: ['pork', 'sweet_sour', 'classic'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2
    },
    '清蒸鱼': {
        icon: '🐟',
        scene: 'family',
        tags: ['fish', 'steamed', 'cantonese', 'classic'],
        risk: { smell: true, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2
    },
    '白切鸡': {
        icon: '🍗',
        scene: 'family',
        tags: ['chicken', 'cantonese', 'classic'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2
    },
    '炖汤': {
        icon: '🥣',
        scene: 'family',
        tags: ['soup', 'slow_cooked', 'healthy'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2
    },
    '青菜': {
        icon: '🥬',
        scene: 'family',
        tags: ['vegetable', 'light', 'healthy'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '凉拌菜': {
        icon: '🥗',
        scene: 'family',
        tags: ['cold', 'appetizer', 'light'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '炒时蔬': {
        icon: '🥦',
        scene: 'family',
        tags: ['vegetable', 'stir_fry', 'healthy'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },
    '水果拼盘': {
        icon: '🍎',
        scene: 'family',
        tags: ['fruit', 'dessert', 'healthy'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1
    },

    // ========== 家宴 (Family) - 春节版 ==========
    '鸡汤': {
        icon: '🍲',
        scene: 'family',
        tags: ['soup', 'chicken', 'festival'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2,
        springFestival: true
    },
    '红烧鱼': {
        icon: '🐟',
        scene: 'family',
        tags: ['fish', 'braised', 'festival'],
        risk: { smell: true, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2,
        springFestival: true
    },
    '四喜丸子': {
        icon: '🍖',
        scene: 'family',
        tags: ['meatball', 'braised', 'festival'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2,
        springFestival: true
    },
    '狮子头': {
        icon: '🍖',
        scene: 'family',
        tags: ['meatball', 'braised', 'jiangsu', 'festival'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 2,
        springFestival: true
    },
    '腊味拼盘': {
        icon: '🥓',
        scene: 'family',
        tags: ['cured_meat', 'cold', 'festival'],
        risk: { smell: true, messy: false, spicy: false },
        soloFriendly: false,
        priceLevel: 2,
        springFestival: true
    },
    '盆菜': {
        icon: '🍲',
        scene: 'family',
        tags: ['cantonese', 'festival', 'premium'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 3,
        springFestival: true
    },
    '全家福': {
        icon: '🍲',
        scene: 'family',
        tags: ['mixed', 'braised', 'festival'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 3,
        springFestival: true
    },
    '佛跳墙': {
        icon: '🏺',
        scene: 'family',
        tags: ['fujian', 'premium', 'festival'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: false,
        priceLevel: 3,
        springFestival: true
    },
    '春卷': {
        icon: '🥟',
        scene: 'family',
        tags: ['fried', 'snack', 'festival'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1,
        springFestival: true
    },
    '炸年糕': {
        icon: '🍡',
        scene: 'family',
        tags: ['fried', 'sweet', 'festival'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: true,
        priceLevel: 1,
        springFestival: true
    },
    '八宝饭': {
        icon: '🍚',
        scene: 'family',
        tags: ['sweet', 'dessert', 'festival'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 2,
        springFestival: true
    },
    '东坡肉': {
        icon: '🥩',
        scene: 'family',
        tags: ['pork', 'braised', 'hangzhou', 'festival'],
        risk: { smell: false, messy: true, spicy: false },
        soloFriendly: false,
        priceLevel: 3,
        springFestival: true
    },
    '砂糖橘': {
        icon: '🍊',
        scene: 'family',
        tags: ['fruit', 'festival', 'lucky'],
        risk: { smell: false, messy: false, spicy: false },
        soloFriendly: true,
        priceLevel: 1,
        springFestival: true
    }
};

/**
 * 场景模式定义
 */
const SCENARIO_MODES = {
    home: {
        id: 'home',
        name: '🛋️ 宅家模式',
        description: '在家吃饭，想吃啥吃啥',
        weightModifiers: {
            boost: ['smell', 'messy', 'spicy'], // 这些风险不在乎
            penalty: []
        }
    },
    office: {
        id: 'office',
        name: '👔 办公室模式',
        description: '办公室环境，避免气味和汤汁',
        weightModifiers: {
            boost: [],
            penalty: ['smell', 'messy'] // 降权有气味和容易脏的
        }
    },
    economy: {
        id: 'economy',
        name: '💸 省钱模式',
        description: '钱包紧张，优先便宜实惠的',
        weightModifiers: {
            boost: ['priceLevel_1'], // 提权价格档位1的
            penalty: ['priceLevel_3'] // 降权价格档位3的
        }
    }
};

/**
 * 根据名称获取菜品元数据
 * @param {string} name 菜品名称
 * @returns {Object|null} 元数据对象
 */
function getMetadataByName(name) {
    return MENU_METADATA[name] || null;
}

/**
 * 获取所有菜品名称
 * @returns {string[]} 菜品名称数组
 */
function getAllDishNames() {
    return Object.keys(MENU_METADATA);
}

/**
 * 根据场景获取菜品列表
 * @param {string} scene 场景类型
 * @returns {string[]} 菜品名称数组
 */
function getDishesByScene(scene) {
    return Object.entries(MENU_METADATA)
        .filter(([_, meta]) => meta.scene === scene)
        .map(([name, _]) => name);
}

/**
 * 获取春节版菜品
 * @returns {string[]} 菜品名称数组
 */
function getSpringFestivalDishes() {
    return Object.entries(MENU_METADATA)
        .filter(([_, meta]) => meta.springFestival === true)
        .map(([name, _]) => name);
}

module.exports = {
    MENU_METADATA,
    SCENARIO_MODES,
    getMetadataByName,
    getAllDishNames,
    getDishesByScene,
    getSpringFestivalDishes
};
