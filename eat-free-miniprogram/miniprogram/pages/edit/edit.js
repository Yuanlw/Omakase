// pages/edit/edit.js
const listManager = require('../../utils/list-manager')
const { FOOD_ICONS } = require('../../data/food-icon-lib')
const contentSecurity = require('../../utils/content-security')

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
        newItemIcon: '', // 新增：当前选中的图标
        showIconPicker: false, // 新增：控制图标选择器显示
        foodIcons: FOOD_ICONS, // 新增：图标库数据
        quickItems: ['火锅', '烧烤', '日料', '川菜', '奶茶', '咖啡', '沙拉', '披萨'],
        hasChanges: false
    },

    /**
     * 原始数据（用于检测变化）
     */
    originalData: null,

    /**
     * 生命周期函数--监听页面加载
     */
    onLoad: function (options) {
        const listId = options.id

        if (listId) {
            const list = listManager.getListById(listId)
            if (list) {
                this.originalData = JSON.stringify(list)
                this.setData({
                    listId: listId,
                    list: list
                })

                // 设置导航栏标题
                wx.setNavigationBarTitle({
                    title: list.type === 'preset' ? '编辑预设清单' : '编辑清单'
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
     * 输入清单名称
     */
    onInputName: function (e) {
        this.setData({
            'list.name': e.detail.value,
            hasChanges: true
        })
    },

    /**
     * 输入新选项
     */
    onInputItem: function (e) {
        this.setData({
            newItemName: e.detail.value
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
     * 添加选项
     */
    onAddItem: async function () {
        const name = this.data.newItemName.trim()

        if (!name) {
            wx.showToast({
                title: '请输入名称',
                icon: 'none'
            })
            return
        }

        if (name.length > 12) {
            wx.showToast({
                title: '名称最多12个字',
                icon: 'none'
            })
            return
        }

        // 检查是否已存在
        const exists = this.data.list.items.some(item => item.name === name)
        if (exists) {
            wx.showToast({
                title: '该选项已存在',
                icon: 'none'
            })
            return
        }

        // 内容安全检测
        wx.showLoading({ title: '检测中...', mask: true })
        const secResult = await contentSecurity.checkText(name)
        wx.hideLoading()

        if (!secResult.safe) {
            wx.showModal({
                title: '内容违规',
                content: '您输入的内容包含违规信息，请修改后重试',
                showCancel: false
            })
            return
        }

        // 添加新选项
        const newItem = {
            id: listManager.generateId('item'),
            name: name,
            icon: this.data.newItemIcon, // 使用选中的图标
            enabled: true,
            weight: 1
        }

        const items = [...this.data.list.items, newItem]

        this.setData({
            'list.items': items,
            newItemName: '',
            newItemIcon: '', // 重置图标
            hasChanges: true
        })

        wx.showToast({
            title: '已添加',
            icon: 'success'
        })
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

        const newItem = {
            id: listManager.generateId('item'),
            name: name,
            icon: '', // 快捷添加暂不指定图标，走自动匹配
            enabled: true,
            weight: 1
        }

        const items = [...this.data.list.items, newItem]

        this.setData({
            'list.items': items,
            hasChanges: true
        })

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
            'list.items': items,
            hasChanges: true
        })
    },

    /**
     * 删除选项
     */
    onDeleteItem: function (e) {
        const itemId = e.currentTarget.dataset.id
        const item = this.data.list.items.find(i => i.id === itemId)

        wx.showModal({
            title: '确认删除',
            content: `确定要删除「${item.name}」吗？`,
            confirmColor: '#FF4D4F',
            success: (res) => {
                if (res.confirm) {
                    const items = this.data.list.items.filter(i => i.id !== itemId)
                    this.setData({
                        'list.items': items,
                        hasChanges: true
                    })
                }
            }
        })
    },

    /**
     * 保存清单
     */
    onSave: async function () {
        const { list, listId } = this.data

        if (!list.name.trim()) {
            wx.showToast({
                title: '请输入清单名称',
                icon: 'none'
            })
            return
        }

        if (list.items.length === 0) {
            wx.showToast({
                title: '请至少添加一个选项',
                icon: 'none'
            })
            return
        }

        // 内容安全检测 - 检测清单名称
        wx.showLoading({ title: '保存中...', mask: true })
        const secResult = await contentSecurity.checkText(list.name.trim())
        wx.hideLoading()

        if (!secResult.safe) {
            wx.showModal({
                title: '内容违规',
                content: '清单名称包含违规信息，请修改后重试',
                showCancel: false
            })
            return
        }

        // 更新清单
        listManager.updateList(listId, {
            name: list.name.trim(),
            items: list.items
        })

        wx.showToast({
            title: '保存成功',
            icon: 'success'
        })

        setTimeout(() => {
            wx.navigateBack()
        }, 1500)
    },

    /**
     * 返回前检查
     */
    onUnload: function () {
        if (this.data.hasChanges) {
            // 可以在这里添加保存提示
            // 当前直接放弃更改
        }
    }
})
