// pages/edit/edit.js
const listManager = require('../../utils/list-manager')
const { FOOD_ICONS, matchIconByName } = require('../../data/food-icon-lib')
const contentSecurity = require('../../utils/content-security')
const { isPresetList } = require('../../data/preset-lists')

// 智能快捷推荐配置
const QUICK_SUGGESTIONS = {
    // 工作日/午餐类
    workday: ['沙县小吃', '兰州拉面', '黄焖鸡', '便当', '盖浇饭', '煲仔饭', '米线', '麻辣烫'],
    // 周末/大餐类
    dinner: ['火锅', '烧烤', '日料', '川菜', '西餐', '海鲜', '韩餐', '粤菜'],
    // 下午茶/甜点类
    snack: ['奶茶', '咖啡', '蛋糕', '面包', '冰淇淋', '炸鸡', '薯条', '甜品'],
    // 面食类
    noodle: ['拉面', '小面', '刀削面', '热干面', '炸酱面', '意面', '乌冬', '米线'],
    // 健康类
    healthy: ['沙拉', '三明治', '鸡胸肉', '水果', '酸奶', '全麦面包', '轻食', '蔬菜汤'],
    // 默认
    default: ['火锅', '烧烤', '日料', '川菜', '奶茶', '咖啡', '沙拉', '披萨']
}

Page({
    /**
     * 页面的初始数据
     */
    data: {
        listId: '',
        list: {
            name: '',
            items: []
        },
        newItemName: '',
        newItemIcon: '',
        showIconPicker: false,
        foodIcons: FOOD_ICONS,
        quickItems: [],
        isPreset: false // v2.0: 标记是否为预设菜单
    },

    /**
     * 生命周期函数--监听页面加载
     */
    onLoad: function (options) {
        const listId = options.id

        if (listId) {
            const list = listManager.getListById(listId)
            if (list) {
                // v2.0: 检测是否为预设菜单
                if (isPresetList(listId)) {
                    wx.showModal({
                        title: '预设菜单不可修改',
                        content: '预设菜单是系统推荐的经典组合。是否要复制一份进行个性化编辑？',
                        confirmText: '复制编辑',
                        cancelText: '返回',
                        success: (res) => {
                            if (res.confirm) {
                                // 复制菜单并跳转到副本编辑
                                const duplicated = listManager.duplicateList(listId, `${list.name}（我的）`)
                                if (duplicated) {
                                    // 替换当前页面为新菜单编辑页
                                    wx.redirectTo({
                                        url: `/pages/edit/edit?id=${duplicated.id}`
                                    })
                                } else {
                                    wx.showToast({ title: '复制失败', icon: 'none' })
                                    wx.navigateBack()
                                }
                            } else {
                                wx.navigateBack()
                            }
                        }
                    })
                    return // 阻止继续加载预设菜单
                }

                // 智能匹配快捷推荐
                const quickItems = this._getSmartSuggestions(list.name, list.id)

                this.setData({
                    listId: listId,
                    list: list,
                    quickItems: quickItems,
                    isPreset: false
                })

                // 设置导航栏标题 (统一用"编辑菜单")
                wx.setNavigationBarTitle({
                    title: '编辑菜单'
                })
            } else {
                wx.showToast({
                    title: '清单不存在',
                    icon: 'none'
                })
                setTimeout(() => {
                    wx.navigateBack()
                }, 1500)
            }
        }
    },

    /**
     * 根据清单名称智能匹配快捷推荐
     */
    _getSmartSuggestions: function (name, id) {
        const lowerName = name.toLowerCase()

        // 根据清单名称关键词匹配
        if (lowerName.includes('午餐') || lowerName.includes('工作') || lowerName.includes('快餐')) {
            return QUICK_SUGGESTIONS.workday
        }
        if (lowerName.includes('大餐') || lowerName.includes('周末') || lowerName.includes('晚餐') || lowerName.includes('聚餐')) {
            return QUICK_SUGGESTIONS.dinner
        }
        if (lowerName.includes('下午茶') || lowerName.includes('点心') || lowerName.includes('甜') || lowerName.includes('零食')) {
            return QUICK_SUGGESTIONS.snack
        }
        if (lowerName.includes('面') || lowerName.includes('粉') || lowerName.includes('noodle')) {
            return QUICK_SUGGESTIONS.noodle
        }
        if (lowerName.includes('健康') || lowerName.includes('轻食') || lowerName.includes('减脂') || lowerName.includes('健身')) {
            return QUICK_SUGGESTIONS.healthy
        }

        // 根据预设清单 ID 匹配
        if (id.includes('workday')) return QUICK_SUGGESTIONS.workday
        if (id.includes('dinner')) return QUICK_SUGGESTIONS.dinner
        if (id.includes('snack')) return QUICK_SUGGESTIONS.snack
        if (id.includes('noodle')) return QUICK_SUGGESTIONS.noodle
        if (id.includes('healthy')) return QUICK_SUGGESTIONS.healthy

        return QUICK_SUGGESTIONS.default
    },

    /**
     * 自动保存（实时保存到 Storage）
     */
    _autoSave: function () {
        const { list, listId } = this.data
        if (listId && list.name.trim()) {
            listManager.updateList(listId, {
                name: list.name.trim(),
                items: list.items
            })
        }
    },

    /**
     * 输入清单名称（防抖自动保存）
     */
    onInputName: function (e) {
        this.setData({
            'list.name': e.detail.value
        })

        // 防抖保存 - 500ms 后自动保存
        if (this._nameTimer) clearTimeout(this._nameTimer)
        this._nameTimer = setTimeout(() => {
            this._autoSave()
        }, 500)
    },

    /**
     * 获取输入框的值并清空
     */
    _getInputValueAndClear: function () {
        return new Promise((resolve) => {
            const query = wx.createSelectorQuery().in(this)
            query.select('#food-input').fields({ properties: ['value'] }).exec((res) => {
                const value = res[0]?.value || ''
                // 清空输入框
                this.setData({ _inputClear: Date.now() })
                resolve(value)
            })
        })
    },

    /**
     * 打开/关闭图标选择器
     */
    toggleIconPicker: function () {
        this.setData({
            showIconPicker: !this.data.showIconPicker
        })
    },

    /**
     * 选择图标
     */
    onSelectIcon: function (e) {
        const icon = e.currentTarget.dataset.icon
        this.setData({
            newItemIcon: icon,
            showIconPicker: false
        })
    },

    /**
     * 添加选项 (乐观添加 + 异步安全检测)
     */
    onAddItem: async function (e) {
        // 防抖处理：防止快速连续点击
        if (this._isAdding) return
        this._isAdding = true

        // 从事件或输入框获取值
        let name = ''
        if (e && e.detail && e.detail.value) {
            // 来自键盘确认
            name = e.detail.value.trim()
        } else {
            // 来自按钮点击，从 DOM 获取
            const query = wx.createSelectorQuery().in(this)
            const res = await new Promise(resolve => {
                query.select('#food-input').fields({ properties: ['value'] }).exec(resolve)
            })
            name = (res[0]?.value || '').trim()
        }

        if (!name) {
            wx.showToast({
                title: '请输入名称',
                icon: 'none'
            })
            this._isAdding = false
            return
        }

        if (name.length > 12) {
            wx.showToast({
                title: '名称最多12个字',
                icon: 'none'
            })
            this._isAdding = false
            return
        }

        // 检查是否已存在
        const exists = this.data.list.items.some(item => item.name === name)
        if (exists) {
            wx.showToast({
                title: '该选项已存在',
                icon: 'none'
            })
            this._isAdding = false
            return
        }

        // 🚀 乐观添加：先添加到列表，不等待安全检测
        const newItem = {
            id: listManager.generateId('item'),
            name: name,
            icon: this.data.newItemIcon,
            enabled: true,
            weight: 1
        }

        const items = [...this.data.list.items, newItem]

        this.setData({
            'list.items': items,
            newItemIcon: ''
        })

        // 清空输入框（通过重新设置 placeholder 触发）
        this._clearInput()

        // 自动保存
        this._autoSave()

        wx.showToast({
            title: '已添加',
            icon: 'success'
        })

        // 🔒 异步内容安全检测（后台静默执行）
        contentSecurity.checkText(name).then(secResult => {
            if (!secResult.safe) {
                // 检测到违规内容，回滚删除
                const rollbackItems = this.data.list.items.filter(i => i.id !== newItem.id)
                this.setData({ 'list.items': rollbackItems })
                this._autoSave()

                wx.showModal({
                    title: '内容违规',
                    content: '您输入的内容包含违规信息，已自动移除',
                    showCancel: false
                })
            }
        })

        // 防抖：延迟解锁
        setTimeout(() => {
            this._isAdding = false
        }, 200)
    },

    /**
     * 清空输入框
     */
    _clearInput: function () {
        // 微信小程序清空 input 的方式：设置一个空值然后触发更新
        this.setData({ _inputValue: '' })
    },

    /**
     * 快捷添加
     */
    onQuickAdd: function (e) {
        const name = e.currentTarget.dataset.name

        // 检查是否已存在
        const exists = this.data.list.items.some(item => item.name === name)
        if (exists) {
            wx.showToast({
                title: '该选项已存在',
                icon: 'none'
            })
            return
        }

        // 轻触震动反馈
        wx.vibrateShort({ type: 'light' })

        const newItem = {
            id: listManager.generateId('item'),
            name: name,
            icon: '',
            enabled: true,
            weight: 1
        }

        const items = [...this.data.list.items, newItem]

        this.setData({
            'list.items': items
        })

        // 自动保存
        this._autoSave()

        wx.showToast({
            title: '已添加',
            icon: 'success'
        })
    },

    /**
     * 切换选项启用状态
     */
    onToggleItem: function (e) {
        const itemId = e.currentTarget.dataset.id
        const enabled = e.detail.value

        const items = this.data.list.items.map(item => {
            if (item.id === itemId) {
                return { ...item, enabled: enabled }
            }
            return item
        })

        this.setData({
            'list.items': items
        })

        // 自动保存
        this._autoSave()
    },

    /**
     * 删除选项（直接删除）
     */
    onDeleteItem: function (e) {
        const itemId = e.currentTarget.dataset.id

        // 直接删除
        const items = this.data.list.items.filter(i => i.id !== itemId)
        this.setData({
            'list.items': items
        })

        // 自动保存
        this._autoSave()
    },

    /**
     * 阻止事件冒泡
     */
    stopPropagation: function () {
        // 空函数
    }
})
