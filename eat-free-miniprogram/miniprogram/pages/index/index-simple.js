// pages/index/index.js
Page({
    data: {
        currentList: null,
        currentListId: null,
        allLists: [],
        displayText: '测试文字',
        isAnimating: false,
        hasItems: false,
        shakeEnabled: true,
        showListPicker: false,
        excludeIds: []
    },

    onLoad: function () {
        console.log('===== [SIMPLE] Page onLoad =====')

        // 简化版:直接设置测试数据
        this.setData({
            displayText: '🍽️ 测试成功!',
            hasItems: true,
            currentList: {
                id: 'test',
                name: '测试清单'
            }
        }, () => {
            console.log('===== [SIMPLE] setData完成 =====')
            console.log('[SIMPLE] this.data:', this.data)
        })
    },

    onShow: function () {
        console.log('===== [SIMPLE] Page onShow =====')
    },

    onStartRandom: function () {
        console.log('[SIMPLE] 点击了开始随机')
    },

    onToggleShake: function () {
        console.log('[SIMPLE] 点击了摇一摇')
    },

    onSwitchList: function () {
        console.log('[SIMPLE] 点击了切换清单')
    },

    onCloseListPicker: function () {
        this.setData({ showListPicker: false })
    },

    onSelectList: function (e) {
        console.log('[SIMPLE] 选择清单:', e.currentTarget.dataset.id)
    },

    onEditList: function () {
        console.log('[SIMPLE] 点击了编辑清单')
        wx.showToast({ title: '编辑功能', icon: 'none' })
    },

    stopPropagation: function () {
        // 阻止事件冒泡
    }
})
