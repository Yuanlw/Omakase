/**
 * 清单管理模块
 * 负责清单和选项的CRUD操作
 */

const storage = require('./storage')
const { getPresetLists } = require('../data/preset-lists')

/**
 * 生成唯一ID
 * @param {string} prefix - ID前缀
 * @returns {string} 唯一ID
 */
function generateId(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * 初始化清单数据
 * 如果本地没有数据，则加载预设清单
 * @returns {Array} 清单列表
 */
function initLists() {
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
    }

    return lists
}

/**
 * 获取所有清单
 * @returns {Array} 清单列表
 */
function getAllLists() {
    return storage.getLists()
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
        return lists.length > 0 ? lists[0] : null
    }
    return getListById(currentListId)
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
