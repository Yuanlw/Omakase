// pages/result/result.js
const navigator = require('../../utils/navigator')
const storage = require('../../utils/storage')
const { getSmartText } = require('../../data/funny-texts')
const decision = require('../../utils/decision')
const listManager = require('../../utils/list-manager')

Page({
    /**
     * 页面的初始数据
     */
    data: {
        result: '',          // 随机结果
        resultId: '',        // 结果ID
        listId: '',          // 清单ID
        funnyText: '',       // 趣味文案
        showPlatformPicker: false  // 是否显示平台选择器
    },

    /**
     * 生命周期函数--监听页面加载
     */
    onLoad: function (options) {
        const result = decodeURIComponent(options.result || '')
        const resultId = options.resultId || ''
        const listId = options.listId || ''

        // 获取趣味文案
        const funnyText = getSmartText(result)

        this.setData({
            result: result,
            resultId: resultId,
            listId: listId,
            funnyText: funnyText
        })
    },

    /**
     * 去这里吃
     */
    onGoToEat: function () {
        // 显示平台选择器
        this.setData({ showPlatformPicker: true })
    },

    /**
     * 选择平台
     */
    onSelectPlatform: function (e) {
        const platform = e.currentTarget.dataset.platform
        this.setData({ showPlatformPicker: false })

        // 跳转到对应平台
        navigator.jumpToExternalApp(this.data.result, platform)
            .then(() => {
                console.log('跳转成功')
            })
            .catch((err) => {
                console.error('跳转失败', err)
            })
    },

    /**
     * 关闭平台选择器
     */
    onClosePlatformPicker: function () {
        this.setData({ showPlatformPicker: false })
    },

    /**
     * 换一个
     */
    onReroll: function () {
        const { resultId, listId } = this.data

        // 获取当前清单
        const list = listManager.getListById(listId)
        if (!list) {
            wx.showToast({
                title: '清单不存在',
                icon: 'none'
            })
            return
        }

        // 获取当前排除列表
        const excludeIds = storage.getExcludeItems()

        // 重新选择
        const { result: newResult, excludeIds: newExcludeIds } = decision.reroll(
            list.items.filter(item => item.enabled),
            resultId,
            excludeIds
        )

        if (!newResult) {
            wx.showToast({
                title: '没有其他选项了',
                icon: 'none'
            })
            return
        }

        // 保存排除列表
        storage.saveExcludeItems(newExcludeIds)

        // 触发震动
        const settings = storage.getSettings()
        if (settings.vibrationEnabled) {
            wx.vibrateShort({ type: 'light' })
        }

        // 更新页面数据
        const funnyText = getSmartText(newResult.name)
        this.setData({
            result: newResult.name,
            resultId: newResult.id,
            funnyText: funnyText
        })

        // 显示提示
        const remaining = list.items.filter(item =>
            item.enabled && !newExcludeIds.includes(item.id)
        ).length

        if (remaining <= 2) {
            wx.showToast({
                title: `还剩${remaining}个选项`,
                icon: 'none'
            })
        }
    },

    /**
     * 返回首页
     */
    onBackHome: function () {
        // 清空排除列表
        storage.clearExcludeItems()

        wx.navigateBack({
            fail: () => {
                wx.switchTab({
                    url: '/pages/index/index'
                })
            }
        })
    },

    /**
     * 阻止事件冒泡
     */
    stopPropagation: function () {
        // 空函数
    },

    /**
     * 用户点击右上角分享
     */
    onShareAppMessage: function () {
        const { result, funnyText } = this.data

        return {
            title: `我抽到了「${result}」！${funnyText} \n你也来试试？`,
            path: '/pages/index/index',
            imageUrl: '/images/share-cover.png'
        }
    },

    /**
     * 生命周期函数--监听页面卸载
     */
    onUnload: function () {
        // 清空排除列表
        storage.clearExcludeItems()
    }
})
