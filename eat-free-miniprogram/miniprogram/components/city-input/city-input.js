// components/city-input/city-input.js
/**
 * 城市输入组件
 * 支持手动输入城市名，调用 AI 进行纠错和菜单生成
 * v2: 支持从云数据库加载已保存的城市菜单
 */
Component({
    properties: {
        // 初始城市
        initialCity: {
            type: String,
            value: ''
        }
    },

    data: {
        inputValue: '',
        loading: false,
        errorMsg: '',
        correction: '',
        hotCities: [
            '北京', '上海', '广州', '深圳',
            '成都', '重庆', '西安', '杭州',
            '武汉', '长沙', '南京', '天津',
            '郑州', '兰州', '哈尔滨', '沈阳'
        ],
        recentCities: [],
        savedMenus: []  // 从云数据库获取的已保存菜单
    },

    lifetimes: {
        attached() {
            // 加载历史记录
            this.loadRecentCities();
            // 加载云端保存的城市菜单
            this.loadSavedMenus();

            // 设置初始值
            if (this.properties.initialCity) {
                this.setData({ inputValue: this.properties.initialCity });
            }
        }
    },

    methods: {
        // 加载云端保存的城市菜单
        async loadSavedMenus() {
            try {
                const result = await wx.cloud.callFunction({
                    name: 'getLocalMenu',
                    data: { action: 'getSavedMenus' }
                });

                if (result.result?.success && result.result.data) {
                    this.setData({ savedMenus: result.result.data });
                    console.log('[CityInput] Loaded saved menus:', result.result.data);
                }
            } catch (e) {
                console.error('[CityInput] Load saved menus failed:', e);
            }
        },

        // 切换到已保存的城市（不消耗AI次数）
        async onSelectSavedMenu(e) {
            const cityName = e.currentTarget.dataset.city;
            this.setData({ loading: true, errorMsg: '' });

            try {
                const result = await wx.cloud.callFunction({
                    name: 'getLocalMenu',
                    data: {
                        action: 'switchToCity',
                        cityInput: cityName
                    }
                });

                if (result.result?.success) {
                    const menuData = result.result.data;
                    // 【关键修复】更新本地缓存，确保 getSpringFestivalSpecialMenu 能读取
                    const cacheKey = `localMenu_${menuData.cityName}`;
                    this.setMenuCache(cacheKey, menuData);
                    // 设置当前选择城市标记
                    wx.setStorageSync('currentLocalMenuCity', menuData.cityName);

                    this.saveToRecent(menuData.cityName);
                    this.triggerEvent('success', {
                        data: menuData,
                        fromCache: false,
                        fromSaved: true
                    });
                } else {
                    this.setData({ errorMsg: result.result?.error || '切换失败' });
                }
            } catch (err) {
                console.error('[CityInput] Switch to saved menu error:', err);
                this.setData({ errorMsg: '切换失败，请重试' });
            } finally {
                this.setData({ loading: false });
            }
        },

        // 加载最近选择的城市
        loadRecentCities() {
            try {
                const recent = wx.getStorageSync('recentCities') || [];
                this.setData({ recentCities: recent.slice(0, 5) });
            } catch (e) {
                console.error('[CityInput] Load recent cities failed:', e);
            }
        },

        // 保存城市到历史记录
        saveToRecent(cityName) {
            try {
                let recent = wx.getStorageSync('recentCities') || [];
                // 移除重复项
                recent = recent.filter(c => c !== cityName);
                // 添加到开头
                recent.unshift(cityName);
                // 只保留最近5个
                recent = recent.slice(0, 5);
                wx.setStorageSync('recentCities', recent);
                this.setData({ recentCities: recent });
            } catch (e) {
                console.error('[CityInput] Save recent city failed:', e);
            }
        },

        // 输入事件
        onInput(e) {
            this.setData({
                inputValue: e.detail.value,
                errorMsg: '',
                correction: ''
            });
        },

        // 确认输入
        async onConfirm() {
            const city = this.data.inputValue.trim();
            if (!city) {
                this.setData({ errorMsg: '请输入城市名称' });
                return;
            }

            await this.fetchLocalMenu(city);
        },

        // 选择热门城市
        onSelectHotCity(e) {
            const city = e.currentTarget.dataset.city;
            this.setData({ inputValue: city });
            this.fetchLocalMenu(city);
        },

        // 选择最近城市
        onSelectRecentCity(e) {
            const city = e.currentTarget.dataset.city;
            this.setData({ inputValue: city });
            this.fetchLocalMenu(city);
        },

        // 调用云函数获取地方菜单
        async fetchLocalMenu(cityInput) {
            this.setData({
                loading: true,
                errorMsg: '',
                correction: ''
            });

            try {
                // 先检查缓存
                const cacheKey = `localMenu_${cityInput}`;
                const cached = this.getMenuCache(cacheKey);
                if (cached) {
                    console.log('[CityInput] Using cached menu for:', cityInput);
                    this.saveToRecent(cached.cityName);
                    this.triggerEvent('success', { data: cached, fromCache: true });
                    this.setData({ loading: false });
                    return;
                }

                // 调用云函数
                const result = await wx.cloud.callFunction({
                    name: 'getLocalMenu',
                    data: { cityInput }
                });

                console.log('[CityInput] Cloud function result:', result);

                if (result.result && result.result.success) {
                    const menuData = result.result.data;
                    const quotaInfo = result.result.quota;

                    // 显示纠错信息
                    if (menuData.correction) {
                        this.setData({ correction: menuData.correction });
                    }

                    // 显示限额提醒（3次后提醒）
                    if (quotaInfo && quotaInfo.showWarning) {
                        wx.showModal({
                            title: '温馨提示',
                            content: quotaInfo.message || `今天还剩 ${quotaInfo.remaining} 次搜索机会`,
                            showCancel: false,
                            confirmText: '知道了'
                        });
                    }

                    // 保存到缓存
                    this.setMenuCache(cacheKey, menuData);
                    // 设置当前选择城市标记
                    wx.setStorageSync('currentLocalMenuCity', menuData.cityName);

                    // 保存到历史
                    this.saveToRecent(menuData.cityName);

                    // 触发成功事件
                    this.triggerEvent('success', {
                        data: menuData,
                        fromCache: false
                    });
                } else {
                    const error = result.result?.error || '获取菜单失败';
                    this.setData({ errorMsg: error });
                    this.triggerEvent('error', { error });
                }
            } catch (err) {
                console.error('[CityInput] Error:', err);
                this.setData({ errorMsg: '网络错误，请重试' });
                this.triggerEvent('error', { error: err.message });
            } finally {
                this.setData({ loading: false });
            }
        },

        // 获取缓存的菜单
        getMenuCache(key) {
            try {
                const cache = wx.getStorageSync(key);
                if (cache && cache.expireAt > Date.now()) {
                    return cache.data;
                }
                // 清除过期缓存
                if (cache) {
                    wx.removeStorageSync(key);
                }
                return null;
            } catch (e) {
                return null;
            }
        },

        // 设置菜单缓存（有效期到正月十五）
        setMenuCache(key, data) {
            try {
                // 缓存到 2026-03-03 23:59:59（正月十五结束）
                const expireAt = new Date('2026-03-03T23:59:59').getTime();
                wx.setStorageSync(key, {
                    data,
                    expireAt,
                    createdAt: Date.now()
                });
            } catch (e) {
                console.error('[CityInput] Cache save failed:', e);
            }
        }
    }
});
