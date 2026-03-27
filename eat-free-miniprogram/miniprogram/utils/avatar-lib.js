/**
 * Avatar Library (Omakase Style)
 * 
 * Generates unique, lightweight SVG avatars based on a "seed" string.
 * Seed format: "c{colorIndex}-f{faceIndex}", e.g., "c3-f12"
 */

const COLORS = [
    '#FFDBDB', // 0: 樱色 (Sakura) - Pale Pink
    '#FFEFD5', // 1: 肌色 (Hada) - Papaya Whip
    '#FFFACD', // 2: 柠檬绸 (Lemon Chiffon)
    '#E0FFF0', // 3: 蜜瓜 (Honeydew) - Pale Green
    '#E0F7FA', // 4: 水色 (Mizu) - Cyan Tint
    '#E6E6FA', // 5: 藤紫 (Fuji) - Lavender
    '#F5F5DC', // 6: 米色 (Beige)
    '#FFE4E1', // 7: 迷雾玫瑰 (Misty Rose)
    '#F0F8FF', // 8: 爱丽丝蓝 (Alice Blue)
    '#FAF0E6', // 9: 亚麻 (Linen)
];

// Simple emojis/chars as "patterns" for V1 to keep it lightweight and no external assets needed
// In V2, these can be replaced with complex SVG paths
const PATTERNS = [
    '🍙', // 0: Onigiri
    '🍣', // 1: Sushi
    '🍜', // 2: Ramen
    '🍱', // 3: Bento
    '🍤', // 4: Tempura
    '🍥', // 5: Fish Cake
    '🍡', // 6: Dango
    '🍵', // 7: Matcha
    '', // 8: Dumpling
    '🍛', // 9: Curry
    '🍚', // 10: Rice
    '🍧', // 11: Shaved Ice
    '🍘', // 12: Rice Cracker
    '🍢', // 13: Oden
    '🍮', // 14: Pudding
    '🍎', // 15: Apple
    '🍞', // 16: Bread
    '🍟', // 17: French Fries
    '🍕', // 18: Pizza
    '🍔', // 19: Hamburger
];

const PATTERN_NAMES = [
    '饭团', '寿司', '拉面', '便当',
    '天妇罗', '鱼板', '团子', '抹茶',
    '饺子', '咖喱', '干饭', '刨冰',
    '仙贝', '关东煮', '布丁', '苹果',
    '吐司', '薯条', '披萨', '汉堡'
];

const ADJECTIVES = [
    '刚出炉的', '超大份', '加辣的', '冰镇',
    '深夜的', '暴走的', '佛系的', '元气',
    '流浪的', '究极', '传说中的', '以食为天的',
    '减肥中的', '正在熬夜的', '想放假的', '加薪的',
    '限定', '特供', '私房', '也不想吃的'
];

const AvatarLib = {
    /**
     * Generates a random avatar seed
     * @returns {string} e.g. "c3-f12"
     */
    generateSeed: function () {
        const c = Math.floor(Math.random() * COLORS.length);
        const f = Math.floor(Math.random() * PATTERNS.length);
        return `c${c}-f${f}`;
    },

    /**
     * Parses a seed into components
     * @param {string} seed 
     * @returns {object} { colorIndex, patternIndex }
     */
    parseSeed: function (seed) {
        if (!seed || typeof seed !== 'string') return { colorIndex: 0, patternIndex: 0 };

        try {
            const parts = seed.split('-');
            const c = parseInt(parts[0].replace('c', ''), 10) || 0;
            const f = parseInt(parts[1].replace('f', ''), 10) || 0;
            return {
                colorIndex: Math.abs(c) % COLORS.length,
                patternIndex: Math.abs(f) % PATTERNS.length
            };
        } catch (e) {
            return { colorIndex: 0, patternIndex: 0 };
        }
    },

    /**
     * Generates the SVG Data URI for an avatar
     * @param {string} seed 
     * @returns {string} data:image/svg+xml;base64,...
     */
    getAvatarURI: function (seed) {
        const { colorIndex, patternIndex } = this.parseSeed(seed);
        const bgColor = COLORS[colorIndex];
        const emoji = PATTERNS[patternIndex];

        // Simple SVG structure
        const svg = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
            <rect width="100" height="100" fill="${bgColor}" />
            <text x="50" y="65" font-size="50" text-anchor="middle" fill="#333">${emoji}</text>
        </svg>
        `.trim();

        // Encode to Base64
        // Note: In WeChat MiniProgram, we can use simple replacement for SVG if strict base64 isn't required for <image>, 
        // but base64 is safer for compatibility. 
        // We can use a simple btoa polyfill or just returning utf8 format for data uri if supported.
        // WeChat <image> src supports 'data:image/svg+xml;utf8,...' but keep it safe with base64 or encoded URI.

        // Using encodeURIComponent is often enough and cleaner than base64 for SVGs in web,
        // but checks for MiniProgram compatibility:
        // MiniProgram <image> src supports data:image/svg+xml,<svg>...</svg> (URL encoded)

        const encodedSvg = encodeURIComponent(svg)
            .replace(/'/g, '%27')
            .replace(/"/g, '%22');

        return `data:image/svg+xml;charset=utf-8,${encodedSvg}`;
    },

    /**
     * Generates a creative nickname based on the seed
     * @param {string} seed 
     * @returns {string} e.g. "深夜的饭团"
     */
    getNickname: function (seed) {
        const { colorIndex, patternIndex } = this.parseSeed(seed);

        // 使用 colorIndex 来决定形容词 (为了保持一致性，但也允许随机性)
        // 这里只是简单的哈希映射，确保同一个 seed 生成同一个名字
        const adjIndex = (colorIndex + patternIndex) % ADJECTIVES.length;

        const adj = ADJECTIVES[adjIndex];
        const noun = PATTERN_NAMES[patternIndex] || '吃货';

        return `${adj}${noun}`;
    },


};

module.exports = AvatarLib;
