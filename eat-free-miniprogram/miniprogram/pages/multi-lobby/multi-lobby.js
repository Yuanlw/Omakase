// pages/multi-lobby/multi-lobby.js
const listManager = require('../../utils/list-manager');
const storage = require('../../utils/storage');

// 本地缓存 key
const MY_ROOMS_CACHE_KEY = 'eat-free:myRoomsCache';

Page({
    data: {
        roomCode: '',
        roomCodeInput: '', // 弹窗输入的房间码
        roomName: '', // 创建房间时的自定义名称
        showMenuPicker: false,
        showJoinModal: false, // 加入房间弹窗
        myLists: [],
        myRooms: [], // 我创建的房间列表
        selectedListId: null,
        pickerIndex: 0, // 滚轮选择器索引
        isLoading: false,
        loadingText: '',
        isLoadingRooms: false, // 房间列表加载状态
        // 重命名弹窗相关
        showRenameModal: false,
        editingRoom: null,
        newRoomName: ''
    },

    onLoad() {
        this.loadMyLists();
        // 首次进入：快速加载缓存 + 后台刷新
        this.loadMyRoomsWithCache();
    },

    onShow() {
        this.loadMyLists();
        // onShow 只做静默刷新，不阻塞 UI
        this.refreshMyRooms();
    },

    /**
     * 加载用户的菜单列表
     */
    loadMyLists() {
        const lists = listManager.getAllLists();
        this.setData({ myLists: lists });
    },

    /**
     * 快速加载：先读缓存，再异步刷新
     */
    loadMyRoomsWithCache() {
        // 1. 立即从缓存加载（同步，几乎 0 延迟）
        try {
            const cached = wx.getStorageSync(MY_ROOMS_CACHE_KEY);
            if (cached && cached.length > 0) {
                this.setData({ myRooms: cached });
                console.log('[Lobby] Rooms loaded from cache:', cached.length);
            }
        } catch (e) {
            console.warn('[Lobby] Read cache failed:', e);
        }

        // 2. 后台静默刷新最新数据
        this.refreshMyRooms();
    },

    /**
     * 静默刷新房间列表（不阻塞 UI）
     */
    async refreshMyRooms() {
        // 如果已经在刷新，防止重复请求
        if (this._isRefreshing) return;
        this._isRefreshing = true;

        // 只有在没有缓存数据时才显示加载状态
        const showLoading = this.data.myRooms.length === 0;
        if (showLoading) {
            this.setData({ isLoadingRooms: true });
        }

        try {
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: { action: 'getMyRooms', data: {} }
            });

            if (res.result?.success) {
                const rooms = res.result.rooms || [];
                this.setData({ myRooms: rooms, isLoadingRooms: false });

                // 更新缓存
                try {
                    wx.setStorageSync(MY_ROOMS_CACHE_KEY, rooms);
                } catch (e) {
                    console.warn('[Lobby] Save cache failed:', e);
                }
            }
        } catch (err) {
            console.error('[Lobby] Refresh rooms error:', err);
            this.setData({ isLoadingRooms: false });
        } finally {
            this._isRefreshing = false;
        }
    },

    /**
     * 强制刷新（用于创建/删除房间后）
     */
    async forceRefreshMyRooms() {
        this._isRefreshing = false; // 重置标志
        this.setData({ isLoadingRooms: true });
        await this.refreshMyRooms();
    },

    /**
     * 进入我的房间
     */
    onEnterMyRoom(e) {
        const room = e.currentTarget.dataset.room;
        wx.navigateTo({
            url: `/pages/multi-room/multi-room?roomId=${room.roomId}&code=${room.code}&isHost=1`
        });
    },

    /**
     * 房间码输入
     */
    onCodeInput(e) {
        this.setData({
            roomCodeInput: e.detail.value
        });
    },

    /**
     * 打开加入房间弹窗
     */
    onOpenJoinModal() {
        this.setData({
            showJoinModal: true,
            roomCodeInput: ''
        });
    },

    /**
     * 关闭加入房间弹窗
     */
    onCloseJoinModal() {
        this.setData({
            showJoinModal: false
        });
    },

    /**
     * 确认加入房间
     */
    onConfirmJoin() {
        if (this.data.roomCodeInput.length !== 4) return;

        this.setData({
            roomCode: this.data.roomCodeInput,
            showJoinModal: false
        }, () => {
            this.handleJoinRoom();
        });
    },

    /**
     * 点击创建房间 - 显示菜单选择器
     */
    handleCreateRoom() {
        // 移除原有的 toast 提示，直接显示选择器（空状态由 wxml 处理）
        this.setData({
            showMenuPicker: true,
            selectedListId: this.data.myLists[0]?.id || null,
            pickerIndex: 0,
            roomName: '' // 重置房间名称
        });
    },

    /**
     * 房间名称输入
     */
    onRoomNameInput(e) {
        this.setData({ roomName: e.detail.value });
    },

    /**
     * 跳转去新建列表
     */
    goToCreateList() {
        wx.navigateTo({
            url: '/pages/edit/edit'
        });
    },

    /**
     * 跳转去导入列表
     */
    goToImportList() {
        wx.navigateTo({
            url: '/pages/import/import'
        });
    },

    /**
     * 选择菜单
     */
    onSelectList(e) {
        const id = e.currentTarget.dataset.id;
        this.setData({ selectedListId: id });
    },

    /**
     * 滚轮选择器变化
     */
    onPickerChange(e) {
        const index = e.detail.value[0];
        const selectedList = this.data.myLists[index];
        if (selectedList) {
            this.setData({
                pickerIndex: index,
                selectedListId: selectedList.id
            });
        }
    },

    /**
     * 取消创建房间
     */
    cancelCreateRoom() {
        this.setData({
            showMenuPicker: false,
            roomName: '',
            selectedListId: null
        });
    },

    /**
     * 确认创建房间
     */
    async confirmCreateRoom() {
        const selectedList = this.data.myLists.find(l => l.id === this.data.selectedListId);
        if (!selectedList) return;

        this.setData({ isLoading: true, loadingText: '创建房间中...' });

        try {
            // 1. 调用云函数创建房间
            const userInfo = storage.getUserInfo()
            console.log('[Lobby] Creating room with userInfo:', JSON.stringify(userInfo))
            const createRes = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'create',
                    data: {
                        userInfo: userInfo,
                        roomName: this.data.roomName || selectedList.name || '饭搭子房间'
                    }
                }
            });

            console.log('[Lobby] Create result:', createRes.result);

            if (!createRes.result.success) {
                throw new Error(createRes.result.message || '创建失败');
            }

            const { roomId, code } = createRes.result;

            // 2. 同步菜单
            this.setData({ loadingText: '同步菜单中...' });
            const syncRes = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'syncMenu',
                    data: {
                        roomId: roomId,
                        menuData: selectedList
                    }
                }
            });

            console.log('[Lobby] Sync result:', syncRes.result);

            // 检查菜单同步是否成功
            if (!syncRes.result.success) {
                throw new Error(syncRes.result.message || '菜单同步失败');
            }

            // 3. 等待一小段时间确保数据库更新完成
            this.setData({ loadingText: '准备进入房间...' });
            await new Promise(resolve => setTimeout(resolve, 500));

            // 4. 跳转到房间页
            wx.navigateTo({
                url: `/pages/multi-room/multi-room?roomId=${roomId}&code=${code}&isHost=1`
            });

            // 清理状态
            this.setData({ isLoading: false, showMenuPicker: false });

        } catch (err) {
            console.error('[Lobby] Create error:', err);
            wx.showToast({
                title: err.message || '创建房间失败',
                icon: 'none'
            });
            this.setData({ isLoading: false, showMenuPicker: false });
        }
    },

    /**
     * 加入房间
     */
    async handleJoinRoom() {
        const code = this.data.roomCode;
        if (code.length !== 4) return;

        this.setData({ isLoading: true, loadingText: '加入房间中...' });

        try {
            const userInfo = storage.getUserInfo()
            const res = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'join',
                    data: {
                        code: code,
                        userInfo: userInfo
                    }
                }
            });

            console.log('[Lobby] Join result:', res.result);

            if (!res.result.success) {
                throw new Error(res.result.message || '加入失败');
            }

            const { roomId } = res.result;

            // 跳转到房间页
            wx.navigateTo({
                url: `/pages/multi-room/multi-room?roomId=${roomId}&code=${code}&isHost=0`
            });

        } catch (err) {
            console.error('[Lobby] Join error:', err);
            wx.showToast({
                title: err.message || '加入房间失败',
                icon: 'none'
            });
        } finally {
            this.setData({ isLoading: false });
        }
    },

    /**
     * 显示房间操作菜单
     */
    handleRoomActionSheet(e) {
        const room = e.currentTarget.dataset.room;
        this.setData({
            editingRoom: room
        });

        wx.showActionSheet({
            itemList: ['修改名称', '删除房间'],
            itemColor: '#000000',
            success: (res) => {
                if (res.tapIndex === 0) {
                    // 修改名称
                    this.setData({
                        showRenameModal: true,
                        newRoomName: room.roomName || room.menuTitle || ''
                    });
                } else if (res.tapIndex === 1) {
                    // 删除房间
                    this.handleDeleteRoom();
                }
            },
            fail: () => {
                this.setData({ editingRoom: null });
            }
        });
    },

    /**
     * 删除房间
     */
    handleDeleteRoom(e) {
        // 支持直接调用或通过事件调用
        const room = this.data.editingRoom || (e ? e.currentTarget.dataset.room : null);
        if (!room) return;

        wx.showModal({
            title: '删除房间',
            content: `确定要删除房间「${room.roomName || room.menuTitle}」吗？`,
            confirmColor: '#FF3B30', // Red for destructive action
            success: async (res) => {
                if (res.confirm) {
                    try {
                        const result = await wx.cloud.callFunction({
                            name: 'roomManager',
                            data: {
                                action: 'deleteRoom',
                                data: { roomId: room.roomId }
                            }
                        });

                        if (result.result?.success) {
                            wx.showToast({ title: '已删除', icon: 'success' });
                            this.forceRefreshMyRooms(); // 刷新列表
                        } else {
                            throw new Error(result.result?.message || '删除失败');
                        }
                    } catch (err) {
                        console.error('[Lobby] Delete room error:', err);
                        wx.showToast({ title: err.message || '删除失败', icon: 'none' });
                    }
                }
                // 清理选中状态
                this.setData({ editingRoom: null });
            },
            fail: () => {
                this.setData({ editingRoom: null });
            }
        });
    },

    /**
     * 显示重命名弹窗 (Direct call deprecated, kept for reference if needed)
     */
    handleRenameRoom(e) {
        const room = e.currentTarget.dataset.room;
        this.setData({
            showRenameModal: true,
            editingRoom: room,
            newRoomName: room.roomName || room.menuTitle || ''
        });
    },

    /**
     * 重命名输入
     */
    onNewRoomNameInput(e) {
        this.setData({ newRoomName: e.detail.value });
    },

    /**
     * 确认重命名
     */
    async confirmRenameRoom() {
        const { editingRoom, newRoomName } = this.data;

        if (!newRoomName.trim()) {
            wx.showToast({ title: '名称不能为空', icon: 'none' });
            return;
        }

        try {
            const result = await wx.cloud.callFunction({
                name: 'roomManager',
                data: {
                    action: 'renameRoom',
                    data: {
                        roomId: editingRoom.roomId,
                        newName: newRoomName.trim()
                    }
                }
            });

            if (result.result?.success) {
                wx.showToast({ title: '已更新', icon: 'success' });
                this.setData({ showRenameModal: false, editingRoom: null });
                this.forceRefreshMyRooms(); // 刷新列表
            } else {
                throw new Error(result.result?.message || '修改失败');
            }
        } catch (err) {
            console.error('[Lobby] Rename room error:', err);
            wx.showToast({ title: err.message || '修改失败', icon: 'none' });
        }
    },

    /**
     * 取消重命名
     */
    cancelRenameRoom() {
        this.setData({
            showRenameModal: false,
            editingRoom: null,
            newRoomName: ''
        });
    },

    /**
     * 阻止事件冒泡
     */
    stopPropagation() {
        // 空函数，用于阻止 catchtap 事件冒泡
    }
});
