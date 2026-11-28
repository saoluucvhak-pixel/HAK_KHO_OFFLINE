#!/usr/bin/env python3
"""Biến một ảnh bất kỳ thành ảnh nền theme Kính (làm mờ nhẹ, chỉnh tông, nén nhỏ) rồi ghi vào renderer-src/assets/.
Dùng:  python scripts/xu-ly-anh-nen.py <ảnh-gốc> <suong|luc|dem> [--lat]
Cần:   pip install pillow      Sau đó chạy:  npm run build:renderer
Ảnh ra: renderer-src/assets/kinh-<tên>.jpg (nhúng thẳng vào app, dùng ngoại tuyến)."""
import sys, os
from PIL import Image, ImageFilter, ImageEnhance, ImageOps
if len(sys.argv) < 3 or sys.argv[2] not in ('suong', 'luc', 'dem'): sys.exit(__doc__)
src, name = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
if '--lat' in sys.argv: im = ImageOps.mirror(im)
im.thumbnail((1600, 1000)); im = im.filter(ImageFilter.GaussianBlur(0.8))
if name == 'dem':
    g = ImageOps.autocontrast(ImageOps.grayscale(im), cutoff=1)
    im = Image.blend(ImageOps.colorize(g, black=(6, 16, 26), white=(70, 130, 160)), Image.new('RGB', im.size, (13, 29, 44)), 0.35)
else:  # sáng: pha trắng xanh (sương) hoặc trắng xanh lá (lục) để chữ trên kính luôn dễ đọc
    mau, k = ((222, 238, 252), 0.22) if name == 'suong' else ((238, 247, 240), 0.08)
    im = Image.blend(ImageEnhance.Color(im).enhance(0.7 if name == 'suong' else 1.05), Image.new('RGB', im.size, mau), k)
out = os.path.join(os.path.dirname(__file__), '..', 'renderer-src', 'assets', f'kinh-{name}.jpg')
im.save(out, quality=62, optimize=True, progressive=True)
print('Đã ghi', os.path.normpath(out), os.path.getsize(out) // 1024, 'KB')
