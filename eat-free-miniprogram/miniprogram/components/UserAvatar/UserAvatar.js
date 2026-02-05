// components/UserAvatar/UserAvatar.js
const AvatarLib = require('../../utils/avatar-lib.js');

Component({
    externalClasses: ['custom-class'],

    properties: {
        src: {
            type: String,
            value: '',
            observer: 'updateImage'
        },
        seed: {
            type: String,
            value: '',
            observer: 'updateImage'
        },
        size: {
            type: String, // 'small', 'medium', 'large' or undefined
            value: ''
        }
    },

    data: {
        imageSrc: ''
    },

    methods: {
        updateImage() {
            const { src, seed } = this.properties;

            // Priority 1: Valid HTTP/HTTPS/Cloud Image URL
            if (src && (src.startsWith('http') || src.startsWith('cloud://'))) {
                this.setData({ imageSrc: src });
            }
            // Priority 2: Generated Avatar from Seed
            else if (seed) {
                const svgUri = AvatarLib.getAvatarURI(seed);
                this.setData({ imageSrc: svgUri });
            }
            // Priority 3: Fallback if no seed (generate temp one based on empty or random)
            else {
                // If no seed provided, generate a deterministic one or random?
                // For now, let's use a default seed "c0-f0" or leave empty (which might show nothing)
                // Better to have a fallback default
                const defaultSeed = 'c0-f0';
                const svgUri = AvatarLib.getAvatarURI(defaultSeed);
                this.setData({ imageSrc: svgUri });
            }
        },

        handleImageError(e) {
            // If image fails to load, fallback to seed
            const { seed } = this.properties;
            const fallbackSeed = seed || 'c0-f10'; // Use a different fallback to indicate issue? or just neutral.
            const svgUri = AvatarLib.getAvatarURI(fallbackSeed);

            // Only update if current src is not already the SVG (to avoid infinite loop)
            if (!this.data.imageSrc.startsWith('data:image/svg+xml')) {
                this.setData({ imageSrc: svgUri });
            }
        }
    },

    lifetimes: {
        attached() {
            this.updateImage();
        }
    }
});
