/**
 * 本地存储封装模块
 * 统一管理LocalStorage的读写操作
 */

const STORAGE_PREFIX = 'eat-free:'

// 存储键名
const KEYS = {
    LISTS: `${STORAGE_PREFIX}lists`,
    SETTINGS: `${STORAGE_PREFIX}settings`,
    CURRENT_LIST_ID: `${STORAGE_PREFIX}currentListId`,
    EXCLUDE_ITEMS: `${STORAGE_PREFIX}excludeItems`,
    USER_INFO: `${STORAGE_PREFIX}userInfo`
}

/**
 * 保存数据到本地存储
 * @param {string} key - 存储键
 * @param {*} data - 要存储的数据
 * @returns {boolean} 是否成功
 */
function setStorage(key, data) {
    try {
        wx.setStorageSync(key, data)
        return true
    } catch (e) {
        console.error('存储失败:', e)
        return false
    }
}

/**
 * 从本地存储读取数据
 * @param {string} key - 存储键
 * @param {*} defaultValue - 默认值
 * @returns {*} 存储的数据或默认值
 */
function getStorage(key, defaultValue = null) {
    try {
        const value = wx.getStorageSync(key)
        return value !== '' ? value : defaultValue
    } catch (e) {
        console.error('读取失败:', e)
        return defaultValue
    }
}

/**
 * 删除本地存储的数据
 * @param {string} key - 存储键
 * @returns {boolean} 是否成功
 */
function removeStorage(key) {
    try {
        wx.removeStorageSync(key)
        return true
    } catch (e) {
        console.error('删除失败:', e)
        return false
    }
}

/**
 * 清空所有应用数据
 * @returns {boolean} 是否成功
 */
function clearAllStorage() {
    try {
        wx.clearStorageSync()
        return true
    } catch (e) {
        console.error('清空失败:', e)
        return false
    }
}

/**
 * 保存清单列表
 * @param {Array} lists - 清单列表
 * @returns {boolean} 是否成功
 */
function saveLists(lists) {
    return setStorage(KEYS.LISTS, lists)
}

/**
 * 获取清单列表
 * @returns {Array} 清单列表
 */
function getLists() {
    return getStorage(KEYS.LISTS, [])
}

/**
 * 保存当前选中的清单ID
 * @param {string} listId - 清单ID
 * @returns {boolean} 是否成功
 */
function saveCurrentListId(listId) {
    return setStorage(KEYS.CURRENT_LIST_ID, listId)
}

/**
 * 获取当前选中的清单ID
 * @returns {string|null} 清单ID
 */
function getCurrentListId() {
    return getStorage(KEYS.CURRENT_LIST_ID)
}

/**
 * 保存排除的选项ID列表
 * @param {Array} excludeIds - 排除的选项ID列表
 * @returns {boolean} 是否成功
 */
function saveExcludeItems(excludeIds) {
    return setStorage(KEYS.EXCLUDE_ITEMS, excludeIds)
}

/**
 * 获取排除的选项ID列表
 * @returns {Array} 排除的选项ID列表
 */
function getExcludeItems() {
    return getStorage(KEYS.EXCLUDE_ITEMS, [])
}

/**
 * 清空排除的选项ID列表
 * @returns {boolean} 是否成功
 */
function clearExcludeItems() {
    return saveExcludeItems([])
}

/**
 * 保存用户设置
 * @param {Object} settings - 设置对象
 * @returns {boolean} 是否成功
 */
function saveSettings(settings) {
    return setStorage(KEYS.SETTINGS, settings)
}

/**
 * 获取用户设置
 * @returns {Object} 设置对象
 */
function getSettings() {
    const defaultSettings = {
        vibrationEnabled: true,
        shakeEnabled: true,
        useAI: false, // AI 开关
        aiConfig: {
            mode: 'official', // 'official' | 'custom'
            provider: 'deepseek', // 'deepseek' | 'qwen' | 'glm' | 'other' (用于快速填充)
            customModel: '',
            customKey: '',
            customUrl: ''
        },
        animationSpeed: 'normal',
        defaultPlatform: 'meituan'
    }
    return getStorage(KEYS.SETTINGS, defaultSettings)
}

/**
 * 更新单个设置项
 * @param {string} key - 设置项键名
 * @param {*} value - 设置值
 * @returns {boolean} 是否成功
 */
function updateSetting(key, value) {
    const settings = getSettings()
    settings[key] = value
    return saveSettings(settings)
}

/**
 * 获取用户信息
 * @returns {Object} 用户信息对象
 */
function getUserInfo() {
    const defaultUserInfo = {
        nickName: '',
        avatarUrl: '',
        openId: '',
        source: 'manual', // 'manual' | 'wechat' (为未来微信自动获取预留)
        updatedAt: null
    }
    return getStorage(KEYS.USER_INFO, defaultUserInfo)
}

/**
 * 保存用户信息
 * @param {Object} userInfo - 用户信息对象
 * @returns {boolean} 是否成功
 */
function saveUserInfo(userInfo) {
    const info = {
        ...userInfo,
        updatedAt: Date.now()
    }
    return setStorage(KEYS.USER_INFO, info)
}

/**
 * 获取存储信息
 * @returns {Object} 存储信息
 */
function getStorageInfo() {
    try {
        const info = wx.getStorageInfoSync()
        return {
            keys: info.keys,
            currentSize: info.currentSize,
            limitSize: info.limitSize
        }
    } catch (e) {
        console.error('获取存储信息失败:', e)
        return null
    }
}

/**
 * 从云端加载用户信息
 * @returns {Promise<Object|null>} 云端用户信息或 null
 */
async function loadUserInfoFromCloud() {
    try {
        const res = await wx.cloud.callFunction({
            name: 'getOpenId',
            data: { action: 'getUserInfo' }
        })

        if (res.result && res.result.success && res.result.data) {
            console.log('[Storage] Loaded user info from cloud:', res.result.data)
            return res.result.data
        }
        return null
    } catch (err) {
        console.error('[Storage] loadUserInfoFromCloud error:', err)
        return null
    }
}

/**
 * 同步用户信息到云端
 * @param {Object} userInfo - 用户信息对象
 * @returns {Promise<boolean>} 是否成功
 */
async function syncUserInfoToCloud(userInfo) {
    if (!userInfo) return false

    try {
        const res = await wx.cloud.callFunction({
            name: 'getOpenId',
            data: {
                action: 'saveUserInfo',
                userInfo: {
                    nickName: userInfo.nickName || '',
                    avatarUrl: userInfo.avatarUrl || '',
                    avatarSeed: userInfo.avatarSeed || '',
                    source: userInfo.source || 'manual'
                }
            }
        })

        if (res.result && res.result.success) {
            console.log('[Storage] Synced user info to cloud')
            return true
        }
        console.warn('[Storage] Sync to cloud failed:', res.result)
        return false
    } catch (err) {
        console.error('[Storage] syncUserInfoToCloud error:', err)
        return false
    }
}

module.exports = {
    KEYS,
    setStorage,
    getStorage,
    removeStorage,
    clearAllStorage,
    saveLists,
    getLists,
    saveCurrentListId,
    getCurrentListId,
    saveExcludeItems,
    getExcludeItems,
    clearExcludeItems,
    saveSettings,
    getSettings,
    updateSetting,
    getUserInfo,
    saveUserInfo,
    getStorageInfo,
    loadUserInfoFromCloud,
    syncUserInfoToCloud
}

