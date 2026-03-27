/**
 * 决策逻辑模块
 * 实现随机选择算法
 */

/**
 * Fisher-Yates 洗牌算法
 * @param {Array} array - 需要打乱的数组
 * @returns {Array} 打乱后的新数组
 */
function shuffleArray(array) {
    const newArray = [...array]
    for (let i = newArray.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newArray[i], newArray[j]] = [newArray[j], newArray[i]]
    }
    return newArray
}

/**
 * 从列表中随机选择一个选项
 * @param {Array} items - 选项列表
 * @param {Array} excludeIds - 需要排除的选项ID列表
 * @returns {Object|null} 选中的选项，如果没有可选项则返回null
 */
function randomPick(items, excludeIds = []) {
    // 过滤出已启用且未被排除的选项
    const availableItems = items.filter(item =>
        item.enabled && !excludeIds.includes(item.id)
    )

    if (availableItems.length === 0) {
        return null
    }

    // 如果只有一个选项，直接返回
    if (availableItems.length === 1) {
        return availableItems[0]
    }

    // 使用洗牌算法确保公平性
    const shuffled = shuffleArray(availableItems)

    // 返回第一个元素
    return shuffled[0]
}

/**
 * 加权随机选择
 * @param {Array} items - 选项列表（已经过 baseEngine 计算权重）
 * @param {Array} excludeIds - 需要额外排除的选项ID列表
 * @returns {Object|null} 选中的选项
 */
function weightedRandomPick(items, excludeIds = []) {
    // 过滤条件：
    // 1. 必须启用
    // 2. 不在排除列表中
    // 3. 权重必须 > 0（weight = 0 表示被 baseEngine 排除，如"最近吃过"）
    const availableItems = items.filter(item => {
        const weight = typeof item.weight === 'number' ? item.weight : 1;
        return item.enabled && !excludeIds.includes(item.id) && weight > 0;
    });

    if (availableItems.length === 0) {
        return null
    }

    // 计算总权重（此时所有 item.weight 都 > 0）
    const totalWeight = availableItems.reduce((sum, item) => {
        const weight = typeof item.weight === 'number' ? item.weight : 1;
        return sum + weight;
    }, 0)

    // 生成随机数
    let random = Math.random() * totalWeight

    // 找到对应的选项
    for (const item of availableItems) {
        const weight = typeof item.weight === 'number' ? item.weight : 1;
        random -= weight
        if (random <= 0) {
            return item
        }
    }

    // 保底返回最后一个
    return availableItems[availableItems.length - 1]
}

/**
 * 重新选择（换一个功能）
 * @param {Array} items - 选项列表
 * @param {string} currentResultId - 当前结果的ID
 * @param {Array} excludeIds - 已排除的选项ID列表
 * @returns {Object} 包含新结果和新的排除列表
 */
function reroll(items, currentResultId, excludeIds = []) {
    // 将当前结果加入排除列表
    const newExcludeIds = [...excludeIds, currentResultId]

    // 检查是否还有可选项
    const availableCount = items.filter(item =>
        item.enabled && !newExcludeIds.includes(item.id)
    ).length

    // 如果没有可选项了，清空排除列表重新开始
    if (availableCount === 0) {
        return {
            result: randomPick(items, [currentResultId]),
            excludeIds: [currentResultId]
        }
    }

    // 选择新的结果
    return {
        result: randomPick(items, newExcludeIds),
        excludeIds: newExcludeIds
    }
}

/**
 * 生成老虎机滚动序列
 * @param {Array} items - 选项列表
 * @param {Object} finalResult - 最终结果
 * @param {number} duration - 动画时长（毫秒）
 * @returns {Array} 滚动序列
 */
function generateSlotSequence(items, finalResult, duration = 3000) {
    const sequence = []
    const frameCount = Math.floor(duration / 100) // 每100ms一帧

    // 前80%的时间快速滚动
    const fastFrames = Math.floor(frameCount * 0.8)
    for (let i = 0; i < fastFrames; i++) {
        const randomIndex = Math.floor(Math.random() * items.length)
        sequence.push(items[randomIndex])
    }

    // 后20%的时间减速
    const slowFrames = frameCount - fastFrames
    for (let i = 0; i < slowFrames - 1; i++) {
        const randomIndex = Math.floor(Math.random() * items.length)
        sequence.push(items[randomIndex])
    }

    // 最后一帧是结果
    sequence.push(finalResult)

    return sequence
}

module.exports = {
    shuffleArray,
    randomPick,
    weightedRandomPick,
    reroll,
    generateSlotSequence
}
