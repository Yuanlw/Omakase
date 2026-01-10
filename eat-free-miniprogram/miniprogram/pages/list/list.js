// pages/list/list.js
const listManager = require('../../utils/list-manager')
const storage = require('../../utils/storage')

Page({
    /**
     * 页面的初始数据
     */
    data: {
        presetLists: [],
        customLists: [],
        currentListId: '',
        showCreateModal: false,
        newListName: ''
    },

    /**
     * 生命周期函数--监听页面加载
     */
    onLoad: function () {
        this.loadLists()
    },

    /**
     * 生命周期函数--监听页面显示
     */
    onShow: function () {
        this.loadLists()
    },

    /**
     * 加载清单数据
     */
    loadLists: function () {
        const allLists = listManager.getAllLists()
        const currentListId = storage.getCurrentListId()

        // 分类清单
        const presetLists = allLists.filter(list => list.type === 'preset')
        const customLists = allLists.filter(list => list.type !== 'preset')

        this.setData({
            presetLists: presetLists,
            customLists: customLists,
            currentListId: currentListId
        })
    },

    /**
     * 选择清单
     */
    onSelectList: function (e) {
        const listId = e.currentTarget.dataset.id
        listManager.setCurrentList(listId)

        this.setData({
            currentListId: listId
        })

        wx.showToast({
            title: '已切换',
            icon: 'success'
        })
    },

    /**
     * 编辑清单
     */
    onEditList: function (e) {
        const listId = e.currentTarget.dataset.id
        wx.navigateTo({
            url: `/pages/edit/edit?id=${listId}`
        })
    },

    /**
     * 删除清单
     */
    onDeleteList: function (e) {
        const listId = e.currentTarget.dataset.id
        const listName = e.currentTarget.dataset.name

        wx.showModal({
            title: '确认删除',
            content: `确定要删除「${listName}」吗？此操作不可恢复。`,
            confirmColor: '#FF4D4F',
            success: (res) => {
                if (res.confirm) {
                    listManager.deleteList(listId)
                    this.loadLists()

                    wx.showToast({
                        title: '已删除',
                        icon: 'success'
                    })
                }
            }
        })
    },

    /**
     * 显示新建弹窗
     */
    onCreateList: function () {
        this.setData({
            showCreateModal: true,
            newListName: ''
        })
    },

    /**
     * 关闭新建弹窗
     */
    onCloseCreateModal: function () {
        this.setData({
            showCreateModal: false,
            newListName: ''
        })
    },

    /**
     * 输入新清单名称
     */
    onInputNewName: function (e) {
        this.setData({
            newListName: e.detail.value
        })
    },

    /**
     * 确认创建
     */
    onConfirmCreate: function () {
        const name = this.data.newListName.trim()

        if (!name) {
            wx.showToast({
                title: '请输入清单名称',
                icon: 'none'
            })
            return
        }

        // 创建新清单
        const newList = listManager.createList(name)

        this.setData({
            showCreateModal: false,
            newListName: ''
        })

        wx.showToast({
            title: '创建成功',
            icon: 'success'
        })

        // 跳转到编辑页面
        setTimeout(() => {
            wx.navigateTo({
                url: `/pages/edit/edit?id=${newList.id}`
            })
        }, 500)
    },

    /**
     * 阻止事件冒泡
     */
    stopPropagation: function () {
        // 空函数
    }
})
