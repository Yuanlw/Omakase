/**
 * 预设清单数据
 * 用于首次使用时提供默认选项
 */

const PRESET_LISTS = [
  {
    id: 'preset_workday',
    name: '🍔 工作日午餐',
    type: 'preset',
    description: '快速解决工作日的午餐选择',
    items: [
      { id: 'item_001', name: '麦当劳', enabled: true, weight: 1, tags: ['lunch', 'quick', 'fast_food'] },
      { id: 'item_002', name: '肯德基', enabled: true, weight: 1, tags: ['lunch', 'quick', 'fast_food'] },
      { id: 'item_003', name: '沙县小吃', enabled: true, weight: 1, tags: ['lunch', 'quick'] },
      { id: 'item_004', name: '兰州拉面', enabled: true, weight: 1, tags: ['lunch', 'noodle'] },
      { id: 'item_005', name: '黄焖鸡米饭', enabled: true, weight: 1, tags: ['lunch', 'rice'] },
      { id: 'item_006', name: '便利店便当', enabled: true, weight: 1, tags: ['lunch', 'quick'] },
      { id: 'item_007', name: '轻食沙拉', enabled: true, weight: 1, tags: ['lunch', 'healthy', 'light'] },
      { id: 'item_008', name: '盖浇饭', enabled: true, weight: 1, tags: ['lunch', 'rice'] },
      { id: 'item_009', name: '米线米粉', enabled: true, weight: 1, tags: ['lunch', 'noodle'] },
      { id: 'item_010', name: '煲仔饭', enabled: true, weight: 1, tags: ['lunch', 'rice'] }
    ]
  },
  {
    id: 'preset_dinner',
    name: '🍖 周末大餐',
    type: 'preset',
    description: '周末犒劳自己的美食选择',
    items: [
      { id: 'item_011', name: '火锅', enabled: true, weight: 1, tags: ['dinner', 'feast', 'social', 'hot'] },
      { id: 'item_012', name: '烧烤', enabled: true, weight: 1, tags: ['dinner', 'feast', 'social', 'meat'] },
      { id: 'item_013', name: '日料', enabled: true, weight: 1, tags: ['dinner', 'feast', 'japanese'] },
      { id: 'item_014', name: '川菜', enabled: true, weight: 1, tags: ['dinner', 'spicy'] },
      { id: 'item_015', name: '粤菜', enabled: true, weight: 1, tags: ['dinner', 'light'] },
      { id: 'item_016', name: '西餐牛排', enabled: true, weight: 1, tags: ['dinner', 'western', 'meat'] },
      { id: 'item_017', name: '韩式料理', enabled: true, weight: 1, tags: ['dinner', 'korean', 'spicy'] },
      { id: 'item_018', name: '海鲜', enabled: true, weight: 1, tags: ['dinner', 'seafood'] },
      { id: 'item_019', name: '湘菜', enabled: true, weight: 1, tags: ['dinner', 'spicy'] },
      { id: 'item_020', name: '东北菜', enabled: true, weight: 1, tags: ['dinner', 'hearty'] }
    ]
  },
  {
    id: 'preset_snack',
    name: '🍰 下午茶点心',
    type: 'preset',
    description: '下午茶时光的甜蜜选择',
    items: [
      { id: 'item_021', name: '奶茶', enabled: true, weight: 1, tags: ['snack', 'drink', 'sweet'] },
      { id: 'item_022', name: '咖啡', enabled: true, weight: 1, tags: ['snack', 'drink', 'bitter'] },
      { id: 'item_023', name: '蛋糕', enabled: true, weight: 1, tags: ['snack', 'sweet'] },
      { id: 'item_024', name: '面包', enabled: true, weight: 1, tags: ['snack', 'carb'] },
      { id: 'item_025', name: '冰淇淋', enabled: true, weight: 1, tags: ['snack', 'cold', 'sweet'] },
      { id: 'item_026', name: '炸鸡', enabled: true, weight: 1, tags: ['snack', 'fried', 'meat'] },
      { id: 'item_027', name: '薯条', enabled: true, weight: 1, tags: ['snack', 'fried'] },
      { id: 'item_028', name: '披萨', enabled: true, weight: 1, tags: ['snack', 'carb', 'share'] },
      { id: 'item_029', name: '汉堡', enabled: true, weight: 1, tags: ['snack', 'fast_food'] },
      { id: 'item_030', name: '鸡蛋仔', enabled: true, weight: 1, tags: ['snack', 'sweet'] }
    ]
  },
  {
    id: 'preset_noodle',
    name: '🍜 面食爱好者',
    type: 'preset',
    description: '各种面食的集合',
    items: [
      { id: 'item_031', name: '兰州拉面', enabled: true, weight: 1, tags: ['noodle', 'soup'] },
      { id: 'item_032', name: '重庆小面', enabled: true, weight: 1, tags: ['noodle', 'spicy'] },
      { id: 'item_033', name: '刀削面', enabled: true, weight: 1, tags: ['noodle', 'carb'] },
      { id: 'item_034', name: '臊子面', enabled: true, weight: 1, tags: ['noodle', 'sour'] },
      { id: 'item_035', name: '热干面', enabled: true, weight: 1, tags: ['noodle', 'dry'] },
      { id: 'item_036', name: '炸酱面', enabled: true, weight: 1, tags: ['noodle', 'dry'] },
      { id: 'item_037', name: '意大利面', enabled: true, weight: 1, tags: ['noodle', 'western'] },
      { id: 'item_038', name: '乌冬面', enabled: true, weight: 1, tags: ['noodle', 'japanese'] },
      { id: 'item_039', name: '拉面', enabled: true, weight: 1, tags: ['noodle', 'japanese'] },
      { id: 'item_040', name: '米线', enabled: true, weight: 1, tags: ['noodle', 'soup'] }
    ]
  },
  {
    id: 'preset_healthy',
    name: '🥗 健康轻食',
    type: 'preset',
    description: '减脂健身的健康选择',
    items: [
      { id: 'item_041', name: '沙拉', enabled: true, weight: 1, tags: ['healthy', 'light', 'cold'] },
      { id: 'item_042', name: '三明治', enabled: true, weight: 1, tags: ['healthy', 'quick'] },
      { id: 'item_043', name: '鸡胸肉', enabled: true, weight: 1, tags: ['healthy', 'protein'] },
      { id: 'item_044', name: '水煮菜', enabled: true, weight: 1, tags: ['healthy', 'light'] },
      { id: 'item_045', name: '全麦面包', enabled: true, weight: 1, tags: ['healthy', 'carb'] },
      { id: 'item_046', name: '酸奶', enabled: true, weight: 1, tags: ['healthy', 'snack'] },
      { id: 'item_047', name: '水果', enabled: true, weight: 1, tags: ['healthy', 'vitamin'] },
      { id: 'item_048', name: '粗粮', enabled: true, weight: 1, tags: ['healthy', 'carb'] },
      { id: 'item_049', name: '轻食便当', enabled: true, weight: 1, tags: ['healthy', 'lunch'] },
      { id: 'item_050', name: '蔬菜汤', enabled: true, weight: 1, tags: ['healthy', 'soup'] }
    ]
  }
]

/**
 * 获取所有预设清单
 */
function getPresetLists() {
  return JSON.parse(JSON.stringify(PRESET_LISTS)) // 深拷贝
}

/**
 * 根据ID获取预设清单
 */
function getPresetListById(id) {
  const list = PRESET_LISTS.find(list => list.id === id)
  return list ? JSON.parse(JSON.stringify(list)) : null
}

/**
 * 检查是否为预设清单
 */
function isPresetList(id) {
  return PRESET_LISTS.some(list => list.id === id)
}

module.exports = {
  PRESET_LISTS,
  getPresetLists,
  getPresetListById,
  isPresetList
}
