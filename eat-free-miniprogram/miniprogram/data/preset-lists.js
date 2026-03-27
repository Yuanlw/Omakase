/**
 * 预设清单数据 v2.0
 * 场景化菜单设计
 * 
 * 场景类型:
 * - survive: 续命餐（工作日快餐）
 * - heal: 回血餐（周末犒劳）
 * - newTaste: 换口味（异国料理）
 * - family: 家宴（平时）/ 年夜饭（春节）
 */

const { matchIconByName } = require('./food-icon-lib');

/**
 * 判断是否为春节期间
 * 腊月廿三 ~ 正月十五
 * 
 * 2025年春节日期参考：
 * - 腊月廿三（小年）: 2025-01-22
 * - 除夕: 2025-01-28
 * - 正月十五（元宵）: 2025-02-12
 * 
 * 2026年春节日期参考：
 * - 腊月廿三（小年）: 2026-02-11
 * - 除夕: 2026-02-16
 * - 正月十五（元宵）: 2026-03-03
 */
function isSpringFestivalPeriod() {
  const now = new Date();
  const year = now.getFullYear();

  // 硬编码几年的春节日期范围（可后续改为农历库）
  const springFestivalRanges = {
    2025: { start: new Date('2025-01-22'), end: new Date('2025-02-12') },
    2026: { start: new Date('2026-02-08'), end: new Date('2026-03-03') }, // 提前到2月8日开始
    2027: { start: new Date('2027-01-31'), end: new Date('2027-02-19') }
  };

  const range = springFestivalRanges[year];
  if (range) {
    return now >= range.start && now <= range.end;
  }

  return false;
}

/**
 * 创建菜品项
 * @param {string} name 菜品名称
 * @param {string[]} tags 标签
 * @returns {Object} 菜品项对象
 */
function createItem(name, tags = []) {
  return {
    id: `item_${name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_')}_${Date.now().toString(36)}`,
    name: name,
    icon: matchIconByName(name),
    enabled: true,
    weight: 1,
    tags: tags
  };
}

// ========== 续命餐 (Survive) - 工作日快餐 ==========
const SURVIVE_ITEMS = [
  createItem('猪脚饭', ['rice', 'meat', 'cantonese', 'lunch']),
  createItem('烧腊饭', ['rice', 'meat', 'cantonese', 'lunch']),
  createItem('麻辣烫', ['soup', 'spicy', 'lunch']),
  createItem('黄焖鸡米饭', ['rice', 'chicken', 'lunch']),
  createItem('螺蛳粉', ['noodle', 'spicy', 'lunch']),
  createItem('米粉', ['noodle', 'soup', 'lunch']),
  createItem('盖浇饭', ['rice', 'quick', 'lunch']),
  createItem('炒饭', ['rice', 'fried', 'lunch']),
  createItem('兰州拉面', ['noodle', 'soup', 'halal', 'lunch']),
  createItem('轻食沙拉', ['healthy', 'light', 'lunch']),
  createItem('日式肥牛饭', ['rice', 'japanese', 'lunch']),
  createItem('照烧鸡饭', ['rice', 'japanese', 'lunch']),
  createItem('饺子', ['dumpling', 'lunch']),
  createItem('馄饨', ['dumpling', 'soup', 'lunch']),
  createItem('杂粮煎饼', ['breakfast', 'street_food']),
  createItem('肉夹馍', ['street_food', 'lunch'])
];

// ========== 回血餐 (Heal) - 周末犒劳 ==========
const HEAL_ITEMS = [
  createItem('火锅', ['hotpot', 'social', 'dinner']),
  createItem('韩式烤肉', ['bbq', 'korean', 'dinner']),
  createItem('日式烧肉', ['bbq', 'japanese', 'dinner']),
  createItem('烧烤', ['bbq', 'street_food', 'dinner']),
  createItem('炸串', ['fried', 'street_food', 'snack']),
  createItem('小龙虾', ['seafood', 'spicy', 'dinner']),
  createItem('烤鱼', ['fish', 'spicy', 'dinner']),
  createItem('牛蛙锅', ['spicy', 'dinner']),
  createItem('椰子鸡', ['hotpot', 'cantonese', 'dinner']),
  createItem('猪肚鸡', ['hotpot', 'cantonese', 'dinner']),
  createItem('潮汕牛肉火锅', ['hotpot', 'cantonese', 'dinner']),
  createItem('新疆大盘鸡', ['chicken', 'xinjiang', 'dinner']),
  createItem('自助餐', ['buffet', 'dinner']),
  createItem('酸菜鱼', ['fish', 'sichuan', 'dinner'])
];

// ========== 换口味 (New Taste) - 异国料理 ==========
const NEW_TASTE_ITEMS = [
  createItem('麦当劳', ['fast_food', 'western', 'lunch']),
  createItem('肯德基', ['fast_food', 'western', 'lunch']),
  createItem('意面', ['pasta', 'italian', 'dinner']),
  createItem('披萨', ['pizza', 'italian', 'dinner']),
  createItem('炸鸡啤酒', ['korean', 'fried_chicken', 'dinner']),
  createItem('日式拉面', ['noodle', 'japanese', 'lunch']),
  createItem('寿喜锅', ['hotpot', 'japanese', 'dinner']),
  createItem('回转寿司', ['sushi', 'japanese', 'lunch']),
  createItem('刺身', ['sashimi', 'japanese', 'dinner']),
  createItem('美式汉堡', ['burger', 'american', 'lunch']),
  createItem('泰式咖喱', ['curry', 'thai', 'dinner']),
  createItem('冬阴功', ['soup', 'thai', 'dinner']),
  createItem('越南河粉', ['noodle', 'vietnamese', 'lunch']),
  createItem('韩式拌饭', ['rice', 'korean', 'lunch']),
  createItem('泡菜汤', ['soup', 'korean', 'dinner']),
  createItem('咖啡贝果', ['cafe', 'breakfast'])
];

// ========== 家宴 (Family) - 常规版 ==========
const FAMILY_NORMAL_ITEMS = [
  createItem('饺子', ['dumpling', 'classic', 'dinner']),
  createItem('红烧肉', ['braised', 'pork', 'dinner']),
  createItem('糖醋排骨', ['pork', 'sweet_sour', 'dinner']),
  createItem('清蒸鱼', ['fish', 'steamed', 'dinner']),
  createItem('白切鸡', ['chicken', 'cantonese', 'dinner']),
  createItem('炖汤', ['soup', 'slow_cooked', 'dinner']),
  createItem('青菜', ['vegetable', 'light', 'dinner']),
  createItem('凉拌菜', ['cold', 'appetizer', 'dinner']),
  createItem('炒时蔬', ['vegetable', 'stir_fry', 'dinner']),
  createItem('水果拼盘', ['fruit', 'dessert'])
];

// ========== 家宴 (Family) - 春节版 ==========
const FAMILY_SPRING_ITEMS = [
  createItem('饺子', ['dumpling', 'festival', 'dinner']),
  createItem('白切鸡', ['chicken', 'festival', 'dinner']),
  createItem('鸡汤', ['soup', 'chicken', 'festival', 'dinner']),
  createItem('红烧鱼', ['fish', 'festival', 'dinner']),
  createItem('清蒸鱼', ['fish', 'festival', 'dinner']),
  createItem('四喜丸子', ['meatball', 'festival', 'dinner']),
  createItem('腊味拼盘', ['cured_meat', 'festival', 'dinner']),
  createItem('盆菜', ['cantonese', 'festival', 'dinner']),
  createItem('佛跳墙', ['fujian', 'premium', 'dinner']),
  createItem('春卷', ['fried', 'festival', 'dinner']),
  createItem('炸年糕', ['fried', 'sweet', 'festival']),
  createItem('八宝饭', ['sweet', 'dessert', 'festival']),
  createItem('红烧肉', ['pork', 'braised', 'dinner']),
  createItem('东坡肉', ['pork', 'hangzhou', 'dinner']),
  createItem('砂糖橘', ['fruit', 'festival'])
];

/**
 * 获取家宴菜单（自动判断春节）
 */
function getFamilyMenu() {
  const isSpringFestival = isSpringFestivalPeriod();
  return {
    id: 'preset_family',
    name: isSpringFestival ? '🧧 年夜饭' : '🏠 家宴',
    type: 'preset',
    description: isSpringFestival ? '阖家团圆，年年有余' : '家庭聚餐的经典选择',
    items: isSpringFestival ? [...FAMILY_SPRING_ITEMS] : [...FAMILY_NORMAL_ITEMS]
  };
}

/**
 * 预设清单列表
 */
const PRESET_LISTS = [
  {
    id: 'preset_survive',
    name: '⚡ 续命餐',
    type: 'preset',
    description: '工作日快速解决一顿',
    items: [...SURVIVE_ITEMS]
  },
  {
    id: 'preset_heal',
    name: '🎉 回血餐',
    type: 'preset',
    description: '周末犒劳自己',
    items: [...HEAL_ITEMS]
  },
  {
    id: 'preset_new_taste',
    name: '🌍 换口味',
    type: 'preset',
    description: '尝点异国风味',
    items: [...NEW_TASTE_ITEMS]
  },
  // 家宴菜单动态生成
  getFamilyMenu()
];

/**
 * 获取所有预设清单
 */
function getPresetLists() {
  // 每次调用时重新生成家宴菜单（确保春节判断实时）
  const lists = [
    PRESET_LISTS[0],
    PRESET_LISTS[1],
    PRESET_LISTS[2],
    getFamilyMenu()
  ];
  return JSON.parse(JSON.stringify(lists)); // 深拷贝
}

/**
 * 根据ID获取预设清单
 */
function getPresetListById(id) {
  if (id === 'preset_family') {
    return JSON.parse(JSON.stringify(getFamilyMenu()));
  }
  const list = PRESET_LISTS.find(list => list.id === id);
  return list ? JSON.parse(JSON.stringify(list)) : null;
}

/**
 * 检查是否为预设清单
 */
function isPresetList(id) {
  return ['preset_survive', 'preset_heal', 'preset_new_taste', 'preset_family'].includes(id);
}

/**
 * 旧版预设ID列表（用于迁移识别）
 */
const LEGACY_PRESET_IDS = [
  'preset_workday',
  'preset_dinner',
  'preset_snack',
  'preset_noodle',
  'preset_healthy'
];

/**
 * 检查是否为旧版预设清单
 */
function isLegacyPresetList(id) {
  return LEGACY_PRESET_IDS.includes(id);
}

// ========== 春节特别版菜单 ==========

/**
 * 春节特别版菜单的默认菜品（当没有选择城市时使用）
 */
const SPRING_FESTIVAL_DEFAULT_ITEMS = [
  createItem('饺子', ['festival', 'dumpling', 'dinner']),
  createItem('年糕', ['festival', 'sweet', 'dinner']),
  createItem('春卷', ['festival', 'fried', 'dinner']),
  createItem('汤圆', ['festival', 'dessert', 'dinner']),
  createItem('红烧肉', ['festival', 'meat', 'dinner']),
  createItem('清蒸鱼', ['festival', 'fish', 'dinner']),
  createItem('白切鸡', ['festival', 'chicken', 'dinner']),
  createItem('腊味拼盘', ['festival', 'cured_meat', 'dinner']),
  createItem('四喜丸子', ['festival', 'meatball', 'dinner']),
  createItem('八宝饭', ['festival', 'sweet', 'dessert'])
];

/**
 * 获取春节特别版菜单
 * 如果不在春节期间返回 null
 */
function getSpringFestivalSpecialMenu() {
  if (!isSpringFestivalPeriod()) {
    return null;
  }

  // 尝试从本地缓存读取用户的地方菜单
  let localMenuData = null;
  try {
    // 优先读取用户当前选择的城市
    const currentCity = wx.getStorageSync('currentLocalMenuCity');
    if (currentCity) {
      const cache = wx.getStorageSync(`localMenu_${currentCity}`);
      if (cache && cache.expireAt > Date.now() && cache.data) {
        localMenuData = cache.data;
      }
    }

    // 如果当前城市缓存失效，则查找任意有效缓存
    if (!localMenuData) {
      const cacheKeys = wx.getStorageInfoSync().keys.filter(k => k.startsWith('localMenu_'));
      for (const key of cacheKeys) {
        const cache = wx.getStorageSync(key);
        if (cache && cache.expireAt > Date.now() && cache.data) {
          localMenuData = cache.data;
          // 更新当前城市标记
          wx.setStorageSync('currentLocalMenuCity', localMenuData.cityName);
          break;
        }
      }
    }
  } catch (e) {
    console.log('[preset-lists] No local menu cache found');
  }

  if (localMenuData) {
    // 分别创建年夜饭和地方特色菜品列表
    const newYearDinnerItems = [];
    const localSpecialtiesItems = [];

    if (localMenuData.newYearDinner) {
      localMenuData.newYearDinner.forEach(name => {
        newYearDinnerItems.push(createItem(name, ['festival', 'new_year', 'dinner']));
      });
    }
    if (localMenuData.localSpecialties) {
      localMenuData.localSpecialties.forEach(name => {
        localSpecialtiesItems.push(createItem(name, ['festival', 'local', 'specialty']));
      });
    }

    // 合并为扁平数组（用于摇奖逻辑）
    const allItems = [...newYearDinnerItems, ...localSpecialtiesItems];

    return {
      id: 'preset_spring_festival',
      name: '🧧 家乡年味',
      type: 'preset',
      subType: 'spring_festival', // 特殊标记
      description: `${localMenuData.cityName}的年味记忆`,
      cityName: localMenuData.cityName,
      // 分组结构（用于 UI 分组展示）
      groups: [
        { name: '🍽️ 年夜饭大餐', items: newYearDinnerItems },
        { name: '🥟 地方特色小吃', items: localSpecialtiesItems }
      ],
      // 扁平数组（用于摇奖和投票逻辑）
      items: allItems.length > 0 ? allItems : [...SPRING_FESTIVAL_DEFAULT_ITEMS]
    };
  }

  // 没有本地缓存，返回引导用户选择城市的占位菜单
  return {
    id: 'preset_spring_festival',
    name: '🧧 家乡年味',
    type: 'preset',
    subType: 'spring_festival',
    description: '选择你的家乡，获取专属年味',
    needsCity: true, // 标记需要选择城市
    items: [...SPRING_FESTIVAL_DEFAULT_ITEMS]
  };
}

/**
 * 检查是否为春节特别版菜单
 */
function isSpringFestivalMenu(id) {
  return id === 'preset_spring_festival';
}

module.exports = {
  PRESET_LISTS,
  getPresetLists,
  getPresetListById,
  isPresetList,
  isSpringFestivalPeriod,
  isLegacyPresetList,
  LEGACY_PRESET_IDS,
  getSpringFestivalSpecialMenu,
  isSpringFestivalMenu
};

