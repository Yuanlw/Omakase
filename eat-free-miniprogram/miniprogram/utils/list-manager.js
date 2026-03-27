/**
 * 清单管理模块
 * 负责清单和选项的CRUD操作
 */

const storage = require('./storage')
const { getPresetLists, getPresetListById, isLegacyPresetList, isPresetList } = require('../data/preset-lists')
const { DATA_VERSION } = require('./constants')

/**
 * 生成唯一ID
 * @param {string} prefix - ID前缀
 * @returns {string} 唯一ID
 */
function generateId(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * 检查并执行数据迁移
 * 将旧版预设菜单替换为新版场景菜单，保留用户自定义菜单
 * @returns {boolean} 是否执行了迁移
 */
function checkAndMigrate() {
    const settings = storage.getSettings()

    // 检查版本号，如果已是最新版则不需要迁移
    if (settings.dataVersion === DATA_VERSION) {
        return false
    }

    console.log('[ListManager] Data migration needed: v1 -> v2')

    let lists = storage.getLists()
    if (!lists || lists.length === 0) {
        // 没有数据，不需要迁移
        storage.updateSetting('dataVersion', DATA_VERSION)
        return false
    }

    // 分离：旧版预设 vs 用户自定义
    const customLists = lists.filter(list => {
        // 用户自定义：type !== 'preset' 或 非旧版/新版预设ID
        if (list.type !== 'preset') return true
        if (isLegacyPresetList(list.id)) return false // 旧版预设，需要移除
        if (isPresetList(list.id)) return false // 新版预设（理论上不应该存在），也移除
        return true // 其他情况保留
    })

    console.log(`[ListManager] Found ${customLists.length} custom lists to preserve`)

    // 获取新版预设菜单
    const newPresets = getPresetLists().map(list => ({
        ...list,
        createdAt: Date.now(),
        updatedAt: Date.now()
    }))

    // 合并：用户自定义 + 新预设（自定义在前，更易找到）
    const migratedLists = [...customLists, ...newPresets]

    // 保存迁移后的数据
    storage.saveLists(migratedLists)

    // 检查当前选中的清单是否还存在
    const currentListId = storage.getCurrentListId()
    const currentListStillExists = migratedLists.some(l => l.id === currentListId)
    if (!currentListStillExists && migratedLists.length > 0) {
        storage.saveCurrentListId(migratedLists[0].id)
        console.log('[ListManager] Reset current list to:', migratedLists[0].name)
    }

    // 更新版本号
    storage.updateSetting('dataVersion', DATA_VERSION)

    console.log('[ListManager] Migration complete! Total lists:', migratedLists.length)
    return true
}

/**
 * 初始化清单数据
 * 如果本地没有数据，则加载预设清单
 * 如果有旧版数据，则执行迁移
 * @returns {Array} 清单列表
 */
function initLists() {
    // 先检查是否需要迁移
    checkAndMigrate()

    let lists = storage.getLists()

    // 如果本地没有数据，加载预设清单
    if (!lists || lists.length === 0) {
        lists = getPresetLists().map(list => ({
            ...list,
            createdAt: Date.now(),
            updatedAt: Date.now()
        }))
        storage.saveLists(lists)

        // 设置第一个清单为当前清单
        if (lists.length > 0) {
            storage.saveCurrentListId(lists[0].id)
        }

        // 标记为最新版本
        storage.updateSetting('dataVersion', DATA_VERSION)
    }

    return lists
}

/**
 * 获取所有清单
 * @returns {Array} 清单列表
 */
function getAllLists() {
    const lists = storage.getLists()
    // 动态刷新家宴/年夜饭菜单名称（随时令自动切换）
    return lists.map(list => {
        if (list.id === 'preset_family') {
            return getPresetListById('preset_family') || list
        }
        return list
    })
}

/**
 * 根据ID获取清单
 * @param {string} listId - 清单ID
 * @returns {Object|null} 清单对象
 */
function getListById(listId) {
    const lists = storage.getLists()
    return lists.find(list => list.id === listId) || null
}

/**
 * 获取当前清单
 * @returns {Object|null} 当前清单对象
 */
function getCurrentList() {
    const currentListId = storage.getCurrentListId()
    if (!currentListId) {
        const lists = getAllLists()
        if (lists.length > 0) {
            storage.saveCurrentListId(lists[0].id)
        }
        return lists.length > 0 ? lists[0] : null
    }
    const found = getListById(currentListId)
    if (!found) {
        // Stored ID is stale (e.g., spring festival menu no longer active)
        console.log('[ListManager] Stale currentListId detected, resetting:', currentListId)
        const lists = getAllLists()
        if (lists.length > 0) {
            // 清除过时的 ID，重置为第一个有效菜单
            storage.saveCurrentListId(lists[0].id)
            return lists[0]
        }
        return null
    }
    return found
}

/**
 * 创建新清单
 * @param {string} name - 清单名称
 * @param {Array} items - 选项列表（可选）
 * @param {string} description - 清单描述（可选）
 * @returns {Object} 新创建的清单
 */
function createList(name, items = [], description = '') {
    const lists = storage.getLists()

    const newList = {
        id: generateId('list'),
        name,
        type: 'custom',
        description,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        items: items.map(item => ({
            id: typeof item === 'string' ? generateId('item') : item.id,
            name: typeof item === 'string' ? item : item.name,
            icon: typeof item === 'string' ? '' : (item.icon || ''), // 支持图标
            enabled: true,
            weight: 1
        }))
    }

    lists.push(newList)
    storage.saveLists(lists)

    return newList
}

/**
 * 更新清单
 * @param {string} listId - 清单ID
 * @param {Object} updateData - 要更新的数据
 * @returns {boolean} 是否成功
 */
function updateList(listId, updateData) {
    const lists = storage.getLists()
    const index = lists.findIndex(list => list.id === listId)

    if (index === -1) {
        return false
    }

    lists[index] = {
        ...lists[index],
        ...updateData,
        updatedAt: Date.now()
    }

    return storage.saveLists(lists)
}

/**
 * 删除清单
 * @param {string} listId - 清单ID
 * @returns {boolean} 是否成功
 */
function deleteList(listId) {
    const lists = storage.getLists()
    const newLists = lists.filter(list => list.id !== listId)

    // 如果删除的是当前清单，需要重新设置当前清单
    const currentListId = storage.getCurrentListId()
    if (currentListId === listId) {
        const newCurrentId = newLists.length > 0 ? newLists[0].id : null
        storage.saveCurrentListId(newCurrentId)
    }

    return storage.saveLists(newLists)
}

/**
 * 添加选项到清单
 * @param {string} listId - 清单ID
 * @param {string} itemName - 选项名称
 * @returns {boolean} 是否成功
 */
function addItemToList(listId, itemName) {
    const list = getListById(listId)
    if (!list) {
        return false
    }

    const newItem = {
        id: generateId('item'),
        name: itemName,
        icon: '', // 默认为空，使用自动匹配
        enabled: true,
        weight: 1
    }

    list.items.push(newItem)
    return updateList(listId, { items: list.items })
}

/**
 * 批量添加选项到清单
 * @param {string} listId - 清单ID
 * @param {Array} itemNames - 选项名称数组
 * @returns {boolean} 是否成功
 */
function addItemsToList(listId, itemNames) {
    const list = getListById(listId)
    if (!list) {
        return false
    }

    const newItems = itemNames.map(name => ({
        id: generateId('item'),
        name,
        icon: '',
        enabled: true,
        weight: 1
    }))

    list.items.push(...newItems)
    return updateList(listId, { items: list.items })
}

/**
 * 删除清单中的选项
 * @param {string} listId - 清单ID
 * @param {string} itemId - 选项ID
 * @returns {boolean} 是否成功
 */
function removeItemFromList(listId, itemId) {
    const list = getListById(listId)
    if (!list) {
        return false
    }

    const newItems = list.items.filter(item => item.id !== itemId)
    return updateList(listId, { items: newItems })
}

/**
 * 更新清单中的选项
 * @param {string} listId - 清单ID
 * @param {string} itemId - 选项ID
 * @param {Object} itemData - 选项数据
 * @returns {boolean} 是否成功
 */
function updateItemInList(listId, itemId, itemData) {
    const list = getListById(listId)
    if (!list) {
        return false
    }

    const itemIndex = list.items.findIndex(item => item.id === itemId)
    if (itemIndex === -1) {
        return false
    }

    list.items[itemIndex] = {
        ...list.items[itemIndex],
        ...itemData
    }

    return updateList(listId, { items: list.items })
}

/**
 * 切换选项的启用状态
 * @param {string} listId - 清单ID
 * @param {string} itemId - 选项ID
 * @returns {boolean} 是否成功
 */
function toggleItemStatus(listId, itemId) {
    const list = getListById(listId)
    if (!list) {
        return false
    }

    const item = list.items.find(item => item.id === itemId)
    if (!item) {
        return false
    }

    return updateItemInList(listId, itemId, { enabled: !item.enabled })
}

/**
 * 设置当前清单
 * @param {string} listId - 清单ID
 * @returns {boolean} 是否成功
 */
function setCurrentList(listId) {
    const list = getListById(listId)
    if (!list) {
        return false
    }

    return storage.saveCurrentListId(listId)
}

/**
 * 复制清单
 * @param {string} listId - 要复制的清单ID
 * @param {string} newName - 新清单名称（可选）
 * @returns {Object|null} 新清单对象
 */
function duplicateList(listId, newName = null) {
    const list = getListById(listId)
    if (!list) {
        return null
    }

    const name = newName || `${list.name}（副本）`
    const items = list.items.map(item => ({
        ...item,
        id: generateId('item')
    }))

    return createList(name, items, list.description)
}

module.exports = {
    generateId,
    initLists,
    getAllLists,
    getListById,
    getCurrentList,
    createList,
    updateList,
    deleteList,
    addItemToList,
    addItemsToList,
    removeItemFromList,
    updateItemInList,
    toggleItemStatus,
    setCurrentList,
    duplicateList
}
