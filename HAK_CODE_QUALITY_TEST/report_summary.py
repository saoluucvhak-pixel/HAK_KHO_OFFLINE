"""Render report metadata only; never include source, test output or private data."""
import argparse
import json
import os
import pathlib


def render(folder):
    lines=['# Kết quả kiểm tra HAK_KHO_OFFLINE', '']
    data={}
    for name in ('quality', 'security', 'architecture', 'observer'):
        try:
            data[name]=json.loads((folder/(name+'.json')).read_text(encoding='utf-8'))
        except (OSError, ValueError):
            lines.append(f'- {name}: thiếu báo cáo hợp lệ; chưa xác minh.')
    if 'quality' in data:
        q=data['quality']
        lines.append(f"- Code Quality: {q['passed']} nhóm đạt, {q['failed']} nhóm lỗi.")
    if 'security' in data:
        s=data['security']
        lines.append(f"- Quét tĩnh: {s['scannedFiles']} tệp; {s['high']} cảnh báo mức cao; {len(s['findings'])} vị trí cần xem xét.")
        lines.append('- Kết quả quét theo mẫu, chưa xác nhận lỗ hổng. Các vị trí innerHTML cần kiểm tra nguồn dữ liệu và escape.')
    if 'architecture' in data:
        a=data['architecture']
        lines.append(f"- Architecture Analyzer: {a['modules']} mô-đun, {len(a['cycles'])} vòng phụ thuộc; {len(a['impacted'])} tệp trong phân tích tác động khi đổi engine.js hoặc db.js.")
    if 'observer' in data:
        o=data['observer']
        lines.append(f"- Quality Observer: {o['currentIncidents']} sự kiện hiện tại, {len(o['proposals'])} đề xuất. Chỉ đề xuất, không tự sửa mã.")
    lines+=['', 'Phạm vi: kiểm thử tự động và phân tích tĩnh; chưa kiểm tra giao diện, cài đặt tương tác hoặc toàn bộ nghiệp vụ với dữ liệu thực.',
            'Bản HTML ghép sẵn, dữ liệu thử và mã công cụ không nằm trong phạm vi quét bảo mật ứng dụng; xem skippedFiles trong security.json.']
    return '\n'.join(lines)+'\n'


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--reports',default='.qa')
    p.add_argument('--out',default='.qa/summary.md')
    p.add_argument('--github-summary',action='store_true')
    args=p.parse_args()
    text=render(pathlib.Path(args.reports))
    pathlib.Path(args.out).write_text(text,encoding='utf-8')
    if args.github_summary and os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a',encoding='utf-8') as f:
            f.write(text)
