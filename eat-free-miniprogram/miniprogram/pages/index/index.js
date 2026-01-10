console.log('Index JS: start loading')
let listManager = null;
let storage = null;
try {
    listManager = require('../../utils/list-manager')
    console.log('Index JS: required listManager')
    storage = require('../../utils/storage')
    console.log('Index JS: required storage')
} catch (e) {
    console.error('Index JS: require failed', e)
}

Page({
    data: {
        currentList: null,
        allLists: [],
        displayText: '',
        animationText: '',
        isAnimating: false,
        hasItems: false,
        shakeEnabled: true,
        showListPicker: false,

        // 动画相关
        timer: null,
        showResultModal: false, // 新增结果弹窗控制
        displayIcon: '', // 新增展示图标

        // 导航栏相关
        statusBarHeight: 20,
        navBarHeight: 44,
        menuButtonHeight: 32,
        menuButtonTop: 26
    },

    onLoad: function () {
        console.log('== Index Page onLoad ==')

        // 获取系统信息，适配自定义导航栏
        const systemInfo = wx.getSystemInfoSync()
        const menuButtonInfo = wx.getMenuButtonBoundingClientRect()

        this.setData({
            statusBarHeight: systemInfo.statusBarHeight,
            navBarHeight: (menuButtonInfo.top - systemInfo.statusBarHeight) * 2 + menuButtonInfo.height,
            menuButtonHeight: menuButtonInfo.height,
            menuButtonTop: menuButtonInfo.top
        })

        if (!listManager || !storage) {
            console.error('CRITICAL: listManager or storage is null!')
            wx.showToast({
                title: '初始化失败,请重启',
                icon: 'none'
            })
            return
        }
        this.initData()
    },

    onShow: function () {
        console.log('== Index Page onShow ==')
        // 每次显示页面时刷新数据，确保数据同步
        this.refreshData()

        if (!storage) {
            console.error('storage is null in onShow')
            return
        }

        // 读取摇一摇设置
        const settings = storage.getSettings()
        this.setData({
            shakeEnabled: settings.shakeEnabled
        })

        // 监听摇一摇
        if (this.data.shakeEnabled) {
            this.startAccelListen()
        }
    },

    onHide: function () {
        this.stopAccelListen()
    },

    onUnload: function () {
        this.stopAccelListen()
        if (this.data.timer) {
            clearInterval(this.data.timer)
        }
    },

    /**
     * 初始化数据
     */
    initData: function () {
        const lists = listManager.getAllLists()
        console.log('All lists:', lists)
        const currentList = listManager.getCurrentList()
        console.log('Current list:', currentList)

        this.setData({
            allLists: lists,
            currentList: currentList,
            hasItems: currentList && currentList.items && currentList.items.filter(i => i.enabled).length > 0
        })
    },

    /**
     * 刷新数据
     */
    refreshData: function () {
        this.initData()
    },

    /**
     * 开始随机选择
     */
    onStartRandom: function () {
        if (this.data.isAnimating) return

        const list = this.data.currentList
        if (!list || !list.items || list.items.length === 0) {
            wx.showToast({
                title: '请先添加选项',
                icon: 'none'
            })
            return
        }

        const validItems = list.items.filter(item => item.enabled)
        if (validItems.length === 0) {
            wx.showToast({
                title: '没有启用的选项',
                icon: 'none'
            })
            return
        }

        this.setData({ isAnimating: true })

        // 动画逻辑
        let count = 0
        const totalTimes = 20 + Math.floor(Math.random() * 10) // 随机转动次数 20-30次
        const interval = 100 // 间隔时间ms

        this.data.timer = setInterval(() => {
            const index = Math.floor(Math.random() * validItems.length)
            this.setData({
                animationText: this.getIconForFood(validItems[index])
            })

            count++
            if (count >= totalTimes) {
                this.stopRandom(validItems)
            }
        }, interval)
    },

    /**
     * 停止随机，展示结果
     */
    stopRandom: function (items) {
        clearInterval(this.data.timer)

        // 最终结果
        const finalIndex = Math.floor(Math.random() * items.length)
        const result = items[finalIndex]
        const icon = this.getIconForFood(result)

        this.setData({
            isAnimating: false,
            displayText: result.name, // 恢复显示文字
            displayIcon: icon,
            animationText: icon
        })

        // 显示自定义日式弹窗
        setTimeout(() => {
            this.setData({
                showResultModal: true
            })
        }, 500)
    },

    /**
     * 关闭结果弹窗
     */
    onCloseResultModal: function () {
        this.setData({
            showResultModal: false
        })
    },

    /**
     * 切换摇一摇功能
     */
    onToggleShake: function () {
        const newState = !this.data.shakeEnabled
        this.setData({ shakeEnabled: newState })
        storage.updateSetting('shakeEnabled', newState)

        if (newState) {
            this.startAccelListen()
            wx.showToast({ title: '摇一摇手机即可开始', icon: 'none' })
        } else {
            this.stopAccelListen()
            wx.showToast({ title: '摇一摇已关闭', icon: 'none' })
        }
    },

    /**
     * 开始监听加速度计（摇一摇）
     */
    startAccelListen: function () {
        wx.onAccelerometerChange((res) => {
            if (!this.data.shakeEnabled || this.data.isAnimating) return

            if (Math.abs(res.x) > 1 || Math.abs(res.y) > 1) {
                // 简单的防抖动
                const now = Date.now()
                if (now - (this.lastShakeTime || 0) > 2000) {
                    this.lastShakeTime = now
                    this.onStartRandom()
                    wx.vibrateShort()
                }
            }
        })
    },

    stopAccelListen: function () {
        wx.offAccelerometerChange()
    },

    /**
     * 显示清单选择器
     */
    onSwitchList: function () {
        this.setData({ showListPicker: true })
    },

    /**
     * 关闭清单选择器
     */
    onCloseListPicker: function () {
        this.setData({ showListPicker: false })
    },

    /**
     * 选择清单
     */
    onSelectList: function (e) {
        const id = e.currentTarget.dataset.id
        if (id !== this.data.currentList.id) {
            listManager.setCurrentList(id)
            this.initData()
        }
        this.onCloseListPicker()
    },

    /**
     * 编辑当前清单
     */
    onEditList: function () {
        if (this.data.currentList) {
            wx.navigateTo({
                url: `/pages/edit/edit?id=${this.data.currentList.id}`
            })
        }
    },

    stopPropagation: function () {
        // 阻止冒泡
    },

    /**
     * 用户点击右上角分享
     */
    onShareAppMessage: function () {
        return {
            title: '今天吃什么？点一下，Omakase 3秒帮你决定！',
            path: '/pages/index/index',
            imageUrl: '/images/share-cover.png' // 建议后续让设计师提供专用分享图，尺寸 5:4
        }
    },

    /**
     * 根据食物选项获取图标
     * @param {Object|string} itemOrName - 选项对象或名称 string
     */
    getIconForFood: function (itemOrName) {
        // 如果有自定义图标，直接使用
        if (typeof itemOrName === 'object' && itemOrName.icon) {
            return itemOrName.icon
        }

        const name = typeof itemOrName === 'string' ? itemOrName : itemOrName.name

        const iconMap = {
            '面': '🍜', '粉': '🍜', '拉面': '🍜', '乌冬': '🍜',
            '饭': '🍚', '米': '🍚', '便当': '🍱', '盖浇': '🍛', '炒饭': '🍛',
            '火锅': '🥘', '锅': '🥘', '冒菜': '🥘', '麻辣烫': '🥣',
            '烧烤': '🍢', '串': '🍢', '烤肉': '🥩',
            '汉堡': '🍔', '麦当劳': '🍔', '肯德基': '🍗', '炸鸡': '🍗',
            '披萨': '🍕',
            '寿司': '🍣', '日料': '🍱', '刺身': '🐟',
            '沙拉': '🥗', '轻食': '🥗', '凉菜': '🥗',
            '面包': '🍞', '蛋糕': '🍰', '甜点': '🧁', '下午茶': '☕',
            '奶茶': '🧋', '咖啡': '☕', '果汁': '🍹', '可乐': '🥤',
            '牛排': '🥩', '肉': '🥩',
            '鱼': '🐟', '海鲜': '🦞', '虾': '🦐', '蟹': '🦀',
            '饺子': '🥟', '混沌': '🥟', '包子': '🥯',
            '麻辣': '🌶️', '川菜': '🌶️', '湘菜': '🌶️',
            '水果': '🍎',
            '冰淇淋': '🍦', '雪糕': '🍦',
            '薯条': '🍟',
            '三明治': '🥪'
        }

        // 1. 完全匹配
        // if (iconMap[name]) return iconMap[name]

        // 2. 关键词匹配 (遍历Map的key)
        for (let key in iconMap) {
            if (name.includes(key)) {
                return iconMap[key]
            }
        }

        // 3. 默认图标
        return '😋'
    }
})
