/**
 * 趣味文案库
 * 用于结果页展示随机骚话，增加趣味性
 */

// 通用文案
const GENERAL_TEXTS = [
    '今天就吃这个了！🎉',
    '命运的安排，不接受反驳！✨',
    '闭眼冲，不会错！💪',
    '人生已经如此艰难，就别纠结吃什么了！😌',
    '相信玄学的力量！🔮',
    '这就是你今天的幸运餐！🍀',
    '缘分使然，不许反悔！💫',
    '我觉得不错，就这个吧！😋',
    '让随机来拯救选择困难症！🎲',
    '跟着感觉走，不后悔！🌟'
]

// 特定食物的文案映射
const FOOD_SPECIFIC_TEXTS = {
    '火锅': [
        '没有什么是一顿火锅解决不了的，如果有，就两顿！🍲',
        '人间烟火气，最抚凡人心！🔥',
        '冬天就要吃火锅！（夏天也要）🌶️'
    ],
    '烧烤': [
        '人生得意须尽欢，烧烤啤酒小龙虾！🍖',
        '没有烧烤治愈不了的坏心情！🔥',
        '烟火气十足的幸福！✨'
    ],
    '麦当劳': [
        '金拱门永远的神！🍔',
        'I\'m lovin\' it! ❤️',
        '快乐就是这么简单！🍟'
    ],
    '肯德基': [
        '开封菜，爷的青春！🍗',
        '疯狂星期四，V我50！😂',
        '吮指原味鸡，永远滴神！🐔'
    ],
    '日料': [
        '一期一会，珍惜当下！🍱',
        '精致生活从一顿日料开始！🍣',
        '今天也要元气满满！🌸'
    ],
    '川菜': [
        '不辣不欢，就是这么任性！🌶️',
        '麻辣当道，舌尖上的刺激！🔥',
        '川菜才是王道！💪'
    ],
    '奶茶': [
        '秋天的第一杯奶茶？每天都是秋天！🍵',
        '快乐肥宅水，干了！🥤',
        '续命神器get！✨'
    ],
    '咖啡': [
        '工作人的精神食粮！☕',
        '咖啡因启动中...⚡',
        '优雅一下！💼'
    ],
    '沙拉': [
        '今天也要健康生活！🥗',
        '轻食主义者的胜利！💪',
        '减肥的路上不孤单！🌿'
    ],
    '披萨': [
        '芝士就是力量！🧀',
        '快乐源于碳水！🍕',
        '意式浪漫，一口沦陷！🇮🇹'
    ]
}

// 时段相关文案
const TIME_BASED_TEXTS = {
    morning: [
        '早餐是一天的开始，要好好吃！🌅',
        '早安！美好的一天从美食开始！☀️',
        '早起的鸟儿有虫吃，早起的你有好吃的！🐦'
    ],
    noon: [
        '干饭人，干饭魂，干饭都是人上人！🍱',
        '中午不吃饱，下午没力气！💪',
        '打工人的快乐时光！😋'
    ],
    afternoon: [
        '下午茶治愈一切不开心！☕',
        '甜品使人快乐！🍰',
        '生活需要一点甜！🍩'
    ],
    evening: [
        '晚餐要吃好，犒劳辛苦的自己！🌙',
        '夜幕降临，开吃！🌃',
        '今晚就放纵一次吧！✨'
    ],
    night: [
        '夜宵是灵魂的慰藉！🌛',
        '深夜食堂，温暖人心！🍜',
        '宵夜使我快乐！😊'
    ]
}

/**
 * 获取随机通用文案
 */
function getRandomGeneralText() {
    const index = Math.floor(Math.random() * GENERAL_TEXTS.length)
    return GENERAL_TEXTS[index]
}

/**
 * 根据食物名称获取特定文案
 * @param {string} foodName - 食物名称
 * @returns {string} 文案
 */
function getFoodSpecificText(foodName) {
    // 遍历所有食物关键词，检查是否匹配
    for (const [keyword, texts] of Object.entries(FOOD_SPECIFIC_TEXTS)) {
        if (foodName.includes(keyword)) {
            const index = Math.floor(Math.random() * texts.length)
            return texts[index]
        }
    }
    // 如果没有特定文案，返回通用文案
    return getRandomGeneralText()
}

/**
 * 根据当前时间获取时段文案
 */
function getTimeBasedText() {
    const hour = new Date().getHours()

    let timeKey
    if (hour >= 6 && hour < 10) {
        timeKey = 'morning'
    } else if (hour >= 10 && hour < 14) {
        timeKey = 'noon'
    } else if (hour >= 14 && hour < 18) {
        timeKey = 'afternoon'
    } else if (hour >= 18 && hour < 22) {
        timeKey = 'evening'
    } else {
        timeKey = 'night'
    }

    const texts = TIME_BASED_TEXTS[timeKey]
    const index = Math.floor(Math.random() * texts.length)
    return texts[index]
}

/**
 * 智能获取文案
 * 优先返回食物特定文案，如果没有则返回时段文案或通用文案
 * @param {string} foodName - 食物名称
 * @returns {string} 文案
 */
function getSmartText(foodName) {
    // 检查是否有食物特定文案
    for (const keyword of Object.keys(FOOD_SPECIFIC_TEXTS)) {
        if (foodName.includes(keyword)) {
            return getFoodSpecificText(foodName)
        }
    }

    // 50%概率返回时段文案，50%返回通用文案
    return Math.random() > 0.5 ? getTimeBasedText() : getRandomGeneralText()
}

module.exports = {
    GENERAL_TEXTS,
    FOOD_SPECIFIC_TEXTS,
    TIME_BASED_TEXTS,
    getRandomGeneralText,
    getFoodSpecificText,
    getTimeBasedText,
    getSmartText
}
