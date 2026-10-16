from out import *
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

FN = 'Arial'
H = PatternFill('solid', fgColor='0E7C86')
HF = Font(name=FN, bold=True, color='FFFFFF', size=10)
BF = Font(name=FN, size=10)
BB = Font(name=FN, size=10, bold=True)
TF = Font(name=FN, size=14, bold=True, color='0E5F68')
thin = Side(style='thin', color='C8D3D6')
BOR = Border(left=thin, right=thin, top=thin, bottom=thin)
FILL = {'Cao': PatternFill('solid', fgColor='FDE2E1'), 'Trung bình': PatternFill('solid', fgColor='FFF2CC'), 'Thấp': PatternFill('solid', fgColor='EEF4F5')}
NUM = 'Operational detail removed'
DK = 'Operational detail removed'

wb = Workbook()


def sheet(name, title, sub=None):
    ws = wb.create_sheet(name)
    ws['A1'] = title
    ws['A1'].font = TF
    if sub:
        ws['A2'] = sub
        ws['A2'].font = Font(name=FN, size=10, italic=True, color='555555')
    ws.sheet_view.showGridLines = False
    return ws


def header(ws, row, cols, widths=None):
    for j, c in enumerate(cols, 1):
        x = ws.cell(row=row, column=j, value=c)
        x.font, x.fill, x.border = HF, H, BOR
        x.alignment = Alignment(wrap_text=True, vertical='center', horizontal='center')
    ws.row_dimensions[row].height = 32
    if widths:
        for j, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(j)].width = w
    ws.freeze_panes = ws.cell(row=row + 1, column=1)


def put(ws, row, vals, fmts=None, bold=False, fill=None):
    for j, v in enumerate(vals, 1):
        x = ws.cell(row=row, column=j, value=v)
        x.font = BB if bold else BF
        x.border = BOR
        if fill:
            x.fill = fill
        f = (fmts or {}).get(j)
        if f:
            x.number_format = f
        elif isinstance(v, (int, float)) and not isinstance(v, bool):
            x.number_format = NUM
        if isinstance(v, str) and len(v) > 40:
            x.alignment = Alignment(wrap_text=True, vertical='top')


wb.remove(wb.active)

# ------------------------------------------------------------------ Tổng quan
ws = sheet('Tong_quan', 'KIỂM TRA DỮ LIỆU THEO DÕI DĂM CNHAK, HAKQN VÀ CHUYỂN SANG APP KHO DĂM KEO',
           'Operational detail removed')
header(ws, 4, ['Chỉ tiêu', 'CNHAK', 'HAKQN', 'Ghi chú'], [52, 18, 18, 70])
tot = {}
for nm, rows, thm in (('CNHAK', cn, thm_cn), ('HAKQN', qn, thm_qn)):
    nMT = nBD = xMT = xBD = 0
    for r in rows:
        if r['loai'] == 'SX':
            t = thm.get((ky_norm(r['ky']), r['dot']), 0)
            if nm == 'HAKQN':
                nMT += r['nkMT'] or 0; nBD += r['nkBD'] or 0
            else:
                m = r['klGo'] * (1 - t); nMT += m; nBD += m * (r['dk'] or 0)
        elif r['loai'] == 'N':
            nMT += r['mt'] or 0; nBD += r['bdmt'] or 0
        else:
            xMT += r['mt'] or 0; xBD += r['bdmt'] or 0
    tot[nm] = (nMT, nBD, xMT, xBD)
cnt = {nm: collections.Counter(i['muc'] for i in ISS if i['nm'] == nm) for nm in ('CNHAK', 'HAKQN')}
lines = [
    ('Số dòng số liệu đọc từ file', len([x for x in CN_ALL if x['sheet'] != 'HAK']), len([x for x in QN_ALL if x['sheet'] != 'HAK']), 'HAKQN: mỗi ngày tách thành phiếu nhập sản xuất và phiếu xuất; bỏ 24 dòng OFF / không có số lượng'),
    ('Số phiếu tạo trong app (đang ghi sổ)', len(cn), len(qn), f'Giữ nguyên MT, độ khô, BDMT các dòng còn lại; bỏ dòng mượn với HAK và thêm phiếu HAK (xem Thay_muon_HAK, Dong_bo_CNHAK)'),
    ('Tổng nhập MT', tot['CNHAK'][0], tot['HAKQN'][0], 'Tính lại từ dữ liệu gốc – khớp pivot TH_NXT (CNHAK) và Baocaokiemke (HAKQN)'),
    ('Tổng nhập BDMT', tot['CNHAK'][1], tot['HAKQN'][1], ''),
    ('Tổng xuất MT', tot['CNHAK'][2], tot['HAKQN'][2], ''),
    ('Tổng xuất BDMT', tot['CNHAK'][3], tot['HAKQN'][3], ''),
    ('Tồn sổ MT (nhập − xuất)', '=B7-B9', '=C7-C9', 'Gồm cả chênh còn treo của các đợt cũ chưa xử lý kiểm kê'),
    ('Tồn sổ BDMT (nhập − xuất)', '=B8-B10', '=C8-C10', 'Operational detail removed'),
    ('Dòng lỗi mức Cao', cnt['CNHAK']['CAO'], cnt['HAKQN']['CAO'], 'Xem sheet Loi_CNHAK, Loi_HAKQN'),
    ('Dòng lỗi mức Trung bình', cnt['CNHAK']['TB'], cnt['HAKQN']['TB'], ''),
    ('Dòng lỗi mức Thấp', cnt['CNHAK']['THAP'], cnt['HAKQN']['THAP'], ''),
]
for i, (a, b, c, d) in enumerate(lines, 5):
    put(ws, i, [a, b, c, d], {2: '#,##0' if i in (5, 6, 13, 14, 15) else NUM, 3: '#,##0' if i in (5, 6, 13, 14, 15) else NUM})
r0 = 17
ws.cell(row=r0, column=1, value='Phát hiện chính').font = TF
FIND = []
for i, t in enumerate(FIND, r0 + 1):
    c = ws.cell(row=i, column=1, value=f'{i - r0}. {t}')
    c.font = BF
    c.alignment = Alignment(wrap_text=True, vertical='top')
    ws.merge_cells(start_row=i, start_column=1, end_row=i, end_column=4)
    ws.row_dimensions[i].height = 44

# ------------------------------------------------------------------ Lỗi
for nm in ('CNHAK', 'HAKQN'):
    ws = sheet('Loi_' + nm, f'DANH SÁCH DÒNG CẦN KIỂM TRA – {nm}', 'Mức Cao: sai số liệu, phải sửa · Trung bình: cần xác nhận · Thấp: thiếu thông tin, app đã tự xử lý')
    header(ws, 4, ['STT', 'Mức', 'Mã lỗi', 'Vị trí (sheet!dòng)', 'Ngày', 'Kho', 'Hình thức', 'Đợt', 'MT / KL gỗ', 'BDMT', 'Độ khô', 'Mô tả', 'Đề xuất xử lý'],
           [6, 11, 24, 22, 11, 8, 12, 11, 13, 13, 9, 70, 42])
    L = sorted([i for i in ISS if i['nm'] == nm], key=lambda i: ({'CAO': 0, 'TB': 1, 'THAP': 2}[i['muc']], i['ma'], str(i['ngay'])))
    for k, i in enumerate(L, 5):
        m = MUC[i['muc']]
        put(ws, k, [k - 4, m, i['ma'], i['src'], i['ngay'], i['kho'], i['ht'], i['dot'], i['mt'], i['bdmt'], i['dk'], i['mo'], i['dx']], {5: 'dd/mm/yyyy', 11: DK}, fill=FILL[m])
    ws.auto_filter.ref = f'A4:M{len(L) + 4}'

# ------------------------------------------------------------------ Dòng bỏ CNHAK
ws = sheet('Dong_bo_CNHAK', 'CNHAK – DÒNG KHÔNG GHI SỔ VÀ DÒNG ĐỔI HÌNH THỨC THEO XÁC NHẬN 07/10/2026', 'Dòng bỏ vẫn lưu trong app dạng phiếu đã xóa (tích "Phiếu đã huỷ" ở Tất cả phiếu để xem).')
header(ws, 4, ['STT', 'Xử lý', 'Vị trí', 'Ngày', 'Nhập / xuất', 'Kho', 'Mã file cũ', 'Đợt', 'MT', 'BDMT', 'Lý do / ghi chú'], [6, 14, 18, 11, 10, 7, 11, 10, 13, 13, 90])
L = [(r, 'Bỏ', r['drop']) for r in DROP] + [(r, 'Đổi → ' + r['htApp'], r.get('note', '')) for r in cn if r.get('note', '').startswith(('Trung chuyển ra', 'HAK trả tại TS', 'Chuyển kho nội bộ', 'Điều chỉnh BDMT hàng cho HAK'))]
L.sort(key=lambda t: (t[0]['ngay'], t[1]))
for k, (r, xl, ly) in enumerate(L, 5):
    put(ws, k, [k - 4, xl, r['src'], r['ngay'], 'Nhập' if r['loai'] == 'N' else 'Xuất', r['kho'], r['htGoc'], r['dot'], r['mt'], r['bdmt'], ly], {4: 'dd/mm/yyyy'})
ws.auto_filter.ref = f'A4:K{len(L) + 4}'

# ------------------------------------------------------------------ Thay dòng mượn bằng phiếu HAK
ws = sheet('Thay_muon_HAK', 'DÒNG MƯỢN ĐÃ BỎ VÀ PHIẾU MƯỢN / TRẢ CỦA HAK THAY VÀO (từ 21/11/2025)', 'Dòng bỏ lưu trong app dạng phiếu đã xóa. Phiếu thay vào lấy đúng số lượng và độ khô giao dịch của HAK.')
header(ws, 4, ['Nhà máy', 'Xử lý', 'Vị trí / số phiếu HAK', 'Ngày', 'Nhập / xuất', 'Kho', 'Mã file cũ', 'Đợt', 'MT', 'BDMT', 'Độ khô', 'Ghi chú'], [9, 9, 20, 11, 10, 6, 12, 9, 13, 13, 9, 90])
L = [('CNHAK', 'Bỏ', r, r['drop']) for r in CN_BO_MUON] + [('HAKQN', 'Bỏ', r, r['drop']) for r in QN_BO_MUON + QN_TRUNG_HAK] + [('CNHAK', 'Thêm', r, r['note']) for r in CN_THEM] + [('HAKQN', 'Thêm', r, r['note']) for r in QN_THEM]
L.sort(key=lambda t: (t[0], t[2]['ngay'], t[1]))
k = 5
for nm in ('CNHAK', 'HAKQN'):
    s0 = k
    for n_, xl, r, ly in [t for t in L if t[0] == nm]:
        sg = 1 if xl == 'Thêm' else -1
        put(ws, k, [nm, xl, r['src'], r['ngay'], 'Nhập' if r['loai'] == 'N' else 'Xuất', r['kho'], r.get('htGoc') or '', r['dot'], r['mt'], r['bdmt'], (r['bdmt'] / r['mt']) if r.get('mt') and r.get('bdmt') else r.get('dk'), ly], {4: 'dd/mm/yyyy', 11: DK},
            fill=PatternFill('solid', fgColor='E8F5E9') if xl == 'Thêm' else None)
        k += 1
    for xl in ('Bỏ', 'Thêm'):
        for ln, lb in (('X', 'Xuất'), ('N', 'Nhập')):
            put(ws, k, [nm, xl, f'Cộng {lb.lower()}', '', lb, '', '', '', f'=SUMIFS(I{s0}:I{k - 1},B{s0}:B{k - 1},"{xl}",E{s0}:E{k - 1},"{lb}")', f'=SUMIFS(J{s0}:J{k - 1},B{s0}:B{k - 1},"{xl}",E{s0}:E{k - 1},"{lb}")', '', ''], bold=True, fill=PatternFill('solid', fgColor='E6F2F3'))
            k += 1
    k += 1
ws.auto_filter.ref = f'A4:L{k}'

# ------------------------------------------------------------------ Tồn theo đợt – kho
ws = sheet('Ton_dot_kho', 'TỒN SỔ THEO ĐỢT VÀ KHO (tính từ dữ liệu gốc, khớp file)', 'Tồn = nhập − xuất. Tồn khác 0 ở đợt đã vét bãi là chênh chưa ghi kết quả kiểm kê.')
header(ws, 4, ['Nhà máy', 'Đợt', 'Kho', 'Nhập MT', 'Nhập BDMT', 'Xuất MT', 'Xuất BDMT', 'Tồn MT', 'Tồn BDMT', 'Độ khô tồn'], [10, 12, 8, 15, 15, 15, 15, 15, 15, 11])
k = 5
for nm, rows, thm in (('CNHAK', cn, thm_cn), ('HAKQN', qn, thm_qn)):
    g = collections.defaultdict(lambda: [0.0] * 4)
    for r in rows:
        key = (r['dot'], r['kho'])
        if r['loai'] == 'SX':
            if nm == 'HAKQN':
                g[key][0] += r['nkMT'] or 0; g[key][1] += r['nkBD'] or 0
            else:
                t = thm.get((ky_norm(r['ky']), r['dot']), 0); m = r['klGo'] * (1 - t); g[key][0] += m; g[key][1] += m * (r['dk'] or 0)
        elif r['loai'] == 'N':
            g[key][0] += r['mt'] or 0; g[key][1] += r['bdmt'] or 0
        else:
            g[key][2] += r['mt'] or 0; g[key][3] += r['bdmt'] or 0
    s0 = k
    for (dot, kho), v in sorted(g.items()):
        put(ws, k, [nm, dot, kho, v[0], v[1], v[2], v[3], f'=D{k}-F{k}', f'=E{k}-G{k}', f'=IF(ABS(H{k})>0.005,I{k}/H{k},"")'], {10: DK})
        k += 1
    put(ws, k, [nm, 'Cộng', '', f'=SUM(D{s0}:D{k - 1})', f'=SUM(E{s0}:E{k - 1})', f'=SUM(F{s0}:F{k - 1})', f'=SUM(G{s0}:G{k - 1})', f'=SUM(H{s0}:H{k - 1})', f'=SUM(I{s0}:I{k - 1})', ''], bold=True, fill=PatternFill('solid', fgColor='E6F2F3'))
    k += 2

# ------------------------------------------------------------------ Chuyển kho CNHAK
ws = sheet('Chuyen_kho_CNHAK', 'TRUNG CHUYỂN NỘI BỘ CNHAK THEO ĐỢT (XTT ở kho đi – NTT ở kho đến)', 'Lệch MT khác 0: thiếu một chân hoặc hai chân ghi khác đợt. Lệch BDMT: chênh độ khô nội bộ chưa xử lý.')
header(ws, 4, ['Đợt', 'Xuất XTT MT', 'Xuất XTT BDMT', 'Nhập NTT MT', 'Nhập NTT BDMT', 'Lệch MT', 'Lệch BDMT (xuất − nhập)', 'Kho xuất', 'Kho nhập'], [12, 15, 15, 15, 15, 14, 16, 30, 40])
for k, (dot, c) in enumerate(sorted(CK.items()), 5):
    put(ws, k, [dot, c['xMT'], c['xBD'], c['nMT'], c['nBD'], f'=B{k}-D{k}', f'=C{k}-E{k}', ', '.join(f'{a} {f2(b)}' for a, b in c['xKho'].items()), ', '.join(f'{a} {f2(b)}' for a, b in c['nKho'].items())])
e = 4 + len(CK)
put(ws, e + 1, ['Cộng'] + [f'=SUM({get_column_letter(j)}5:{get_column_letter(j)}{e})' for j in range(2, 8)] + ['', ''], bold=True)

# ------------------------------------------------------------------ Đối chiếu chéo theo tháng
ws = sheet('Doi_chieu_cheo', 'ĐỐI CHIẾU DÒNG MƯỢN CŨ CỦA NHÀ MÁY (TRƯỚC KHI THAY) VỚI HAK THEO THÁNG (MT)', 'Để tham khảo – các dòng này đã được thay bằng phiếu HAK. Dữ liệu HAK lấy từ app HAK (bản 06/10/2026, có từ 11/2025). Chênh khác 0: một bên thiếu / ghi khác tháng / khác số lượng.')
header(ws, 4, ['Nội dung', 'Tháng', 'Bên A – MT', 'Bên B – MT', 'Chênh A − B', 'Bên A – BDMT', 'Bên B – BDMT', 'Số dòng A', 'Số dòng B'], [58, 10, 15, 15, 15, 15, 15, 10, 10])
k = 5
for c in CROSS:
    A = [a for a, b in c['pairs']]
    B = [b for a, b in c['pairs'] if b] + c['rest']
    put(ws, k, [c['ten'], '', f'A = {c["ghiA"]}', f'B = {c["ghiB"]}', '', '', '', '', ''], bold=True, fill=PatternFill('solid', fgColor='E6F2F3'))
    k += 1
    ma, mb = collections.defaultdict(lambda: [0, 0, 0]), collections.defaultdict(lambda: [0, 0, 0])
    for x, m in ((A, ma), (B, mb)):
        for r in x:
            t = m[r['ngay'].strftime('%m/%Y')]
            t[0] += r['mt'] or 0; t[1] += r['bd'] or 0; t[2] += 1
    s0 = k
    for mon in sorted(set(ma) | set(mb), key=lambda s: (s[3:], s[:2])):
        a, b = ma.get(mon, [0, 0, 0]), mb.get(mon, [0, 0, 0])
        put(ws, k, ['', mon, a[0], b[0], f'=C{k}-D{k}', a[1], b[1], a[2], b[2]], {8: '0', 9: '0'})
        k += 1
    put(ws, k, ['Cộng', '', f'=SUM(C{s0}:C{k - 1})', f'=SUM(D{s0}:D{k - 1})', f'=C{k}-D{k}', f'=SUM(F{s0}:F{k - 1})', f'=SUM(G{s0}:G{k - 1})', f'=SUM(H{s0}:H{k - 1})', f'=SUM(I{s0}:I{k - 1})'], {8: '0', 9: '0'}, bold=True)
    k += 2

# ------------------------------------------------------------------ Số dư mượn
ws = sheet('So_du_muon', 'SỐ DƯ MƯỢN / TRẢ THEO FILE CŨ (TRƯỚC KHI THAY) SO VỚI HAK (BDMT)', 'Dương: đơn vị đang nợ đối tác · Âm: đối tác đang nợ đơn vị. Hai bên phải bằng nhau và ngược dấu.')
header(ws, 4, ['Cặp đối tác', 'Sổ của', 'Nhận về', 'Giao đi', 'Số dư theo file (dương: đơn vị nợ)', 'Số dư theo app HAK (nhìn từ HAK)', 'Tổng hai bên (phải = 0)', 'Ghi chú'], [24, 10, 15, 15, 16, 22, 18, 70])
NOTE = {}
for k, s in enumerate(SODU, 5):
    put(ws, k, [s['ten'], s['nm'], s['nhan'], s['giao'], f'=C{k}-D{k}', s['hak'][2] if s['hak'] else None, f'=E{k}+F{k}' if s['hak'] else None, NOTE.get(s['ten'], '')])

# ------------------------------------------------------------------ Quy đổi mã
ws = sheet('Quy_doi_ma', 'QUY ĐỔI MÃ FILE CŨ SANG APP VÀ GIẢ ĐỊNH ĐÃ DÙNG')
header(ws, 3, ['Nhà máy', 'Mã / cột file cũ', 'Phiếu trong app', 'Hình thức app', 'Ghi chú'], [10, 32, 22, 16, 80])
MAP = [
    ('CNHAK', 'NL_NHAPSX – NTP', 'Nhập sản xuất', 'NTP', 'KL gỗ keo × (1 − tỷ lệ tiêu hao tháng – đợt); mẫu QS ưu tiên 1, QC ưu tiên 2; độ khô áp dụng khác mẫu thì giữ độ khô áp dụng của file'),
    ('CNHAK', 'NL_NHAPSX / NL_NHAPTT – NTK', 'Nhập sản xuất / nhập khác', 'NTK', 'Tồn đầu kỳ chuyển sổ 01/01/2024'),
    ('CNHAK', 'NL_XUATKHO XTT / NL_NHAPTT NTT', 'Xuất / nhập trung chuyển', 'TT', 'Giữ 2 chân như file, không ghép cặp, không tạo phiếu chênh lệch cho số liệu cũ'),
    ('CNHAK', 'Từ 08/11/2025: XTT QS → DN / DN1', 'Xuất cho mượn tại QS', 'MUON_DN', 'Operational detail removed'),
    ('CNHAK', 'Từ 08/11/2025: XTT DN → TS (+ NTT TS)', 'Nhập HAK trả tại TS', 'MUON_DN', 'Bỏ chân xuất DN; chân nhập TS thành HAK trả'),
    ('CNHAK', 'Từ 08/11/2025: MUON-DN / MUON-QC ở kho DN', 'Bỏ', '', 'Dòng mượn cũ ghi trùng'),
    ('CNHAK', 'Mọi dòng mượn với HAK từ 21/11/2025 (kể cả các dòng đổi ở trên)', 'Bỏ', '', 'Thay bằng phiếu mượn / trả MUON_QS của HAK (xem Thay_muon_HAK)'),
    ('CNHAK', 'XB', 'Xuất bán', 'XB', 'Ghi sổ theo độ khô của file'),
    ('CNHAK', 'NM', 'Nhập khác', 'NM', 'Nhập mua từ nhà máy khác (khớp hàng HAKQN bán)'),
    ('CNHAK', 'MUON-DN / MUON-QC / MUON', 'Nhập mượn / xuất mượn', 'MUON_DN / MUON_QC', 'MUON không ghi đối tác: theo ghi chú; khớp phiếu xuất HAKQN → QC; còn lại tạm gán DN. 2 cặp MUON nhập TS – xuất DN cùng số lượng → chuyển kho nội bộ TT'),
    ('CNHAK', 'DC', 'Nhập / xuất điều chỉnh', 'DC', 'Giữ nguyên kể cả dòng sai để app báo nghi vấn'),
    ('HAKQN', 'Nhaplieu_dokho – NK (KL gỗ keo)', 'Nhập sản xuất', 'NTP', 'Mỗi ngày 1 phiếu; mẫu QC ưu tiên 1, QS ưu tiên 2'),
    ('HAKQN', 'Operational detail removed', 'Xuất bán', 'XB', 'Hình thức trống tạm gán XB (25 dòng)'),
    ('HAKQN', 'TĐ, GKĐN, ĐN MƯỢN, TC và các dòng XB trùng phiếu HAK', 'Bỏ (từ 21/11/2025)', '', 'Thay bằng phiếu mượn / trả MUON_QC của HAK (xem Thay_muon_HAK)'),
    ('Cả hai', 'Phiếu mượn / trả của HAK từ 21/11/2025', 'Xuất cho mượn tại kho nhà máy / nhập HAK trả', 'MUON_DN', 'Số lượng và độ khô giao dịch theo app HAK; CNHAK nhận trả vào TS; HAKQN nhận trả vào kho DN (HAKDN) hoặc TS theo kho HAK giao'),
    ('HAKQN', 'Cột kho xuất ghi QS / ĐH', 'Xuất mượn', 'MUON_QS / MUON_DH', 'Cột "Kho xuất" thực chất ghi nơi nhận'),
    ('HAKQN', 'XKTT', 'Xuất', 'TC', 'Trung chuyển ra cảng Dung Quất 2025 – file không theo dõi kho nhận'),
    ('HAKQN', 'Dòng XK (kho nhập TS / DQ)', 'Xuất bán', 'XB', 'Bán / giao ra cảng; ghi chú nơi nhận'),
    ('Cả hai', 'Đợt vét bãi', 'Lô', 'giữ nguyên mã', 'Tất cả lô để MỞ (xác nhận 07/10/2026: chưa vét bãi xong)'),
    ('Cả hai', 'Kho', 'Danh mục kho', '', 'CNHAK: QS (nhà máy), DN, DN1, TS (kho xuất bán), DQ, DQ1 · HAKQN: QC (nhà máy), DQ. Cách tính độ khô xuất: bình quân thời điểm'),
    ('Cả hai', 'Thông tin đơn vị', 'Cài đặt & sao lưu', '', 'Tên viết tắt CNHAK / HAKQN; tên mẫu QS–QC / QC–QS. Địa chỉ, MST, người ký để trống – bổ sung trong app'),
]
for k, m in enumerate(MAP, 4):
    put(ws, k, list(m))

wb.move_sheet('Tong_quan', -10)
OUT = '/home/claude/nm/Kiem_tra_du_lieu_CNHAK_HAKQN_07-10-2026.xlsx'
wb.save(OUT)
print(OUT, {nm: len([i for i in ISS if i['nm'] == nm]) for nm in ('CNHAK', 'HAKQN')})
