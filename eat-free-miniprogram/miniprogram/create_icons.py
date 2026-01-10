import base64
import os

# 创建简单的纯色图标作为占位符
# 81x81 像素的 PNG 图标

# 1x1 橙色像素的 base64 PNG (用于 active 状态)
# 1x1 灰色像素的 base64 PNG (用于 normal 状态)

# 简单的创建一个 base64 编码的小图标
# 这里我们使用 Python 的 zlib 和 struct 创建简单的 PNG

import struct
import zlib

def create_png(width, height, rgb_color):
    """创建一个纯色 PNG 图片"""
    def png_chunk(chunk_type, data):
        chunk_len = struct.pack('>I', len(data))
        chunk_crc = struct.pack('>I', zlib.crc32(chunk_type + data) & 0xffffffff)
        return chunk_len + chunk_type + data + chunk_crc
    
    # PNG signature
    signature = b'\x89PNG\r\n\x1a\n'
    
    # IHDR chunk
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    ihdr = png_chunk(b'IHDR', ihdr_data)
    
    # IDAT chunk (rows with filter byte)
    raw_data = b''
    for y in range(height):
        raw_data += b'\x00'  # filter byte
        for x in range(width):
            raw_data += bytes(rgb_color)
    
    compressed = zlib.compress(raw_data)
    idat = png_chunk(b'IDAT', compressed)
    
    # IEND chunk
    iend = png_chunk(b'IEND', b'')
    
    return signature + ihdr + idat + iend

# 创建图标
size = 81
gray = (102, 102, 102)  # #666666
orange = (255, 140, 0)  # #FF8C00

icons = {
    'tab-home.png': gray,
    'tab-home-active.png': orange,
    'tab-list.png': gray,
    'tab-list-active.png': orange,
    'tab-settings.png': gray,
    'tab-settings-active.png': orange,
}

os.makedirs('images', exist_ok=True)

for filename, color in icons.items():
    png_data = create_png(size, size, color)
    with open(f'images/{filename}', 'wb') as f:
        f.write(png_data)
    print(f'Created {filename}')

print('All icons created successfully!')
