/**
 * 美食图标库 v2.0
 * 支持关键词匹配，自动为自定义菜品选择图标
 */

const FOOD_ICONS = [
    {
        category: '主食/米饭',
        icons: ['🍚', '🍛', '🍱', '🍙'],
        keywords: ['饭', '米', '便当', '盖浇', '炒饭', '煲仔饭', '黄焖鸡', '咖喱饭', '拌饭', '牛肉饭', '鸡肉饭']
    },
    {
        category: '中式面食',
        icons: ['🍜'],
        keywords: ['面', '板面', '拉面', '刀削面', '热干面', '烩面', '担担面', '小面', '冷面', '片儿川', '云吞面', '臊子面', '凉面', '炒面', '乌冬面', '饸饹面', '阳春面', '锅盖面', '葱油拌面', '焖面', '煨面', '油泼面', '牛肉面', '羊肉面', '炸酱面', '重庆小面']
    },
    {
        category: '粉类/米线',
        icons: ['🍜', '🍲'],
        keywords: ['粉', '米粉', '螺蛳粉', '河粉', '肠粉', '米线', '酸辣粉', '土豆粉', '桂林米粉', '过桥米线', '砂锅粉']
    },
    {
        category: '地方特色/汤食',
        icons: ['🍲', '🥘', '🥣'],
        keywords: ['羊肉泡馍', '牛肉丸子面', '面疙瘩', '疙瘩汤', '麻什', '拉条子', '拨鱼儿', '凉皮', '面皮', '面筋', '猫耳朵', '胡辣汤', '豆腐脑']
    },
    {
        category: '火锅/锅类',
        icons: ['🍲', '🫕'],
        keywords: ['火锅', '锅', '冒菜', '麻辣烫', '串串', '干锅', '焖锅', '烤鱼锅', '牛蛙锅', '椰子鸡', '猪肚鸡', '潮汕牛肉', '寿喜锅', '部队锅']
    },
    {
        category: '烧烤/烤肉',
        icons: ['🍢', '🥩', '🍖'],
        keywords: ['烧烤', '串', '烤肉', '手抓肉', '羊肉串', '烤翅', '烤鱼', '铁板烧', '韩式烤肉', '日式烧肉', '炸串']
    },
    {
        category: '肉类',
        icons: ['🍖', '🍗', '🥩'],
        keywords: ['肉', '排骨', '红烧肉', '东坡肉', '猪蹄', '猪脚', '鸡', '鸭', '牛', '羊', '卤肉', '扣肉']
    },
    {
        category: '海鲜',
        icons: ['🍣', '🍤', '🐟', '🦞', '🦀', '🦑', '🦐'],
        keywords: ['鱼', '虾', '蟹', '海鲜', '贝', '蛤', '生蚝', '刺身', '寿司', '三文鱼', '龙虾', '小龙虾', '鲍鱼', '扇贝']
    },
    {
        category: '快餐/小吃',
        icons: ['🍔', '🍟', '🍕', '🌭', '🥪'],
        keywords: ['汉堡', '麦当劳', '肯德基', '炸鸡', '薯条', '披萨', '三明治', '热狗', '鸡块', '鸡翅', '快餐']
    },
    {
        category: '饺子/包点',
        icons: ['🥟', '🥯', '🧆'],
        keywords: ['饺子', '馄饨', '包子', '馒头', '花卷', '烧麦', '小笼包', '生煎', '锅贴', '煎饺', '春卷', '云吞']
    },
    {
        category: '街边小吃',
        icons: ['🥞', '🌯', '🌮'],
        keywords: ['煎饼', '肉夹馍', '卷饼', '手抓饼', '鸡蛋灌饼', '烤冷面', '臭豆腐', '豆腐', '关东煮']
    },
    {
        category: '蔬菜/健康',
        icons: ['🥗', '🥦', '🥬', '🥒'],
        keywords: ['沙拉', '轻食', '凉菜', '青菜', '蔬菜', '素', '减脂', '健身餐', '鸡胸肉']
    },
    {
        category: '甜点',
        icons: ['🍰', '🧁', '🍦', '🍧', '🍩', '🍪'],
        keywords: ['蛋糕', '甜点', '甜品', '冰淇淋', '布丁', '慕斯', '马卡龙', '泡芙', '雪糕', '冰激凌']
    },
    {
        category: '饮品',
        icons: ['🧋', '☕', '🥤', '🍵'],
        keywords: ['奶茶', '咖啡', '茶', '果汁', '可乐', '饮料', '酸奶', '豆浆', '贝果', '烘焙']
    },
    {
        category: '面包/西点',
        icons: ['🍞', '🥐', '🥖'],
        keywords: ['面包', '吐司', '全麦', '法棍', '可颂', '欧包', '贝果']
    },
    {
        category: '水果',
        icons: ['🍎', '🍓', '🍒', '🍑', '🥭', '🍍', '🍇', '🍉', '🍌', '🍊'],
        keywords: ['水果', '苹果', '草莓', '葡萄', '西瓜', '芒果', '橙子', '香蕉', '梨', '桃', '砂糖橘']
    }
];

/**
 * 根据菜名匹配最合适的图标
 * @param {string} dishName 菜品名称
 * @returns {string} 匹配的图标，默认 😋
 */
function matchIconByName(dishName) {
    if (!dishName) return '😋';

    for (const category of FOOD_ICONS) {
        for (const keyword of category.keywords || []) {
            if (dishName.includes(keyword)) {
                // 返回该分类的第一个图标
                return category.icons[0];
            }
        }
    }

    return '😋'; // 默认图标
}

/**
 * 生成文字图标（当无法匹配时的兜底方案）
 * @param {string} dishName 菜品名称
 * @returns {Object} { text: 显示文字, color: 背景色 }
 */
function generateTextIcon(dishName) {
    if (!dishName) return { text: '?', color: '#888888' };

    // 取前两个字符
    const text = dishName.length >= 2 ? dishName.substring(0, 2) : dishName;

    // 基于文字生成固定颜色（简单哈希）
    let hash = 0;
    for (let i = 0; i < dishName.length; i++) {
        hash = dishName.charCodeAt(i) + ((hash << 5) - hash);
    }

    // 预设的和谐色板
    const colors = [
        '#E57373', '#BA68C8', '#7986CB', '#4FC3F7',
        '#4DB6AC', '#81C784', '#FFD54F', '#FF8A65',
        '#A1887F', '#90A4AE'
    ];

    const color = colors[Math.abs(hash) % colors.length];

    return { text, color };
}

module.exports = {
    FOOD_ICONS,
    matchIconByName,
    generateTextIcon
};

