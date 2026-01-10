// pages/import/import.js
const share = require('../../utils/share')
const listManager = require('../../utils/list-manager')

Page({
    /**
     * 页面的初始数据
     */
    data: {
        shareId: '',
        listData: null,
        loading: true,
        error: ''
    },

    /**
     * 生命周期函数--监听页面加载
     */
    onLoad: function (options) {
        const shareId = options.shareId || ''

        this.setData({ shareId: shareId })

        if (shareId) {
            this.loadShareData(shareId)
        } else {
            this.setData({
                loading: false,
                error: '无效的分享链接'
            })
        }
    },

    /**
     * 加载分享数据
     */
    loadShareData: function (shareId) {
        this.setData({
            loading: true,
            error: ''
        })

        share.getShare(shareId)
            .then((data) => {
                this.setData({
                    loading: false,
                    listData: data.listData
                })
            })
            .catch((err) => {
                console.error('加载分享失败:', err)
                this.setData({
                    loading: false,
                    error: '分享链接无效或已过期'
                })
            })
    },

    /**
     * 重试
     */
    onRetry: function () {
        if (this.data.shareId) {
            this.loadShareData(this.data.shareId)
        }
    },

    /**
     * 保存到我的清单
     */
    onSaveList: function () {
        const { listData, shareId } = this.data

        // 创建新清单
        const newList = listManager.createList(
            listData.name,
            listData.items,
            listData.description
        )

        // 记录保存
        share.saveShare(shareId).catch(() => { })

        wx.showToast({
            title: '已保存',
            icon: 'success'
        })

        // 设置为当前清单
        listManager.setCurrentList(newList.id)

        // 跳转到首页
        setTimeout(() => {
            wx.switchTab({
                url: '/pages/index/index'
            })
        }, 1500)
    },

    /**
     * 立即开始随机
     */
    onTryNow: function () {
        const { listData, shareId } = this.data

        // 先保存清单
        const newList = listManager.createList(
            listData.name,
            listData.items,
            listData.description
        )

        // 记录保存
        share.saveShare(shareId).catch(() => { })

        // 设置为当前清单
        listManager.setCurrentList(newList.id)

        // 跳转到首页
        wx.switchTab({
            url: '/pages/index/index'
        })
    }
})
