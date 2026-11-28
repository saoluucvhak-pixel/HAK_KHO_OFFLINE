#!/usr/bin/env python3
"""Biến một ảnh bất kỳ thành ảnh nền theme Kính (làm mờ nhẹ, chỉnh tông, nén nhỏ) rồi ghi vào renderer-src/assets/.
Dùng:  python scripts/xu-ly-anh-nen.py <ảnh-gốc> <bộ-ảnh: keo|thung|...> <suong|luc|dem> [--lat]
       (bộ ảnh = tên nhóm ảnh nền; mỗi bộ có đủ 3 tông Sương/Lục/Đêm)
Cần:   pip install pillow      Sau đó chạy:  npm run build:renderer
Ảnh ra: renderer-src/assets/kinh-<bộ>-<tông>.jpg (nhúng thẳng vào app, dùng ngoại tuyến)."""
import sys, os
from PIL import Image, ImageFilter, ImageEnhance, ImageOps
if len(sys.argv) < 4 or sys.argv[3] not in ('suong', 'luc', 'dem') or not sys.argv[2].isalnum(): sys.exit(__doc__)
src, bo, name = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(src).convert('RGB')
if '--lat' in sys.argv: im = ImageOps.mirror(im)
im.thumbnail((1600, 1000)); im = im.filter(ImageFilter.GaussianBlur(0.8))
if name == 'dem':
    g = ImageOps.autocontrast(ImageOps.grayscale(im), cutoff=1)
    im = Image.blend(ImageOps.colorize(g, black=(6, 16, 26), white=(70, 130, 160)), Image.new('RGB', im.size, (13, 29, 44)), 0.35)
else:  # sáng: pha trắng xanh (sương) hoặc trắng xanh lá (lục) để chữ trên kính luôn dễ đọc
    mau, k = ((222, 238, 252), 0.22) if name == 'suong' else ((238, 247, 240), 0.08)
    im = Image.blend(ImageEnhance.Color(im).enhance(0.7 if name == 'suong' else 1.05), Image.new('RGB', im.size, mau), k)
out = os.path.join(os.path.dirname(__file__), '..', 'renderer-src', 'assets', f'kinh-{bo}-{name}.jpg')
im.save(out, quality=62, optimize=True, progressive=True)
print('Đã ghi', os.path.normpath(out), os.path.getsize(out) // 1024, 'KB')
