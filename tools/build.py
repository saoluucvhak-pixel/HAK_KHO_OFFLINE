"""Kiểm tra dữ liệu + quy đổi sang dữ liệu app cho CNHAK và HAKQN."""
from convert import *

HAK_JSON = '/mnt/user-data/outputs/Du_lieu_kho_06-10-2026_da_kiem_tra.json'
NGAY_FILE = {'CNHAK': datetime.date(2026, 10, 2), 'HAKQN': datetime.date(2026, 10, 1)}
ISS = []  # (nm, muc, ma, src, ngay, kho, ht, dot, mt, bdmt, mo_ta, de_xuat)
MUC = {'CAO': 'Cao', 'TB': 'Trung bình', 'THAP': 'Thấp'}


def add(r, muc, ma, mo, dx=''):
    ISS.append(dict(nm=r['nm'], muc=muc, ma=ma, src=r['src'], ngay=r['ngay'], kho=r.get('kho'), ht=r.get('htGoc', r.get('ht')), dot=r.get('dot'),
                    mt=r.get('mt') if r['loai'] != 'SX' else r.get('klGo'), bdmt=r.get('bdmt'), dk=r.get('dk'), mo=mo, dx=dx))
    r['flags'].append(ma)


def f2(v):
    return '' if v is None else f"{v:,.2f}".replace(',', 'X').replace('.', ',').replace('X', '.')


def f4(v):
    return '' if v is None else f"{v:.4f}".replace('.', ',')


# ------------------------------------------------------------------ kiểm tra chung từng dòng
def check_rows(rows, thm, nm):
    seen = collections.defaultdict(list)
    for r in rows:
        d = r['ngay']
        if d > NGAY_FILE[nm]:
            add(r, 'CAO', 'NGAY_SAU_FILE', f'Ngày {d:%d/%m/%Y} sau ngày lập file', 'Kiểm tra lại ngày phiếu')
        kyx = ky_norm(r.get('ky'))
        if kyx and kyx != ky_app(d):
            add(r, 'TB' if r['loai'] == 'SX' else 'THAP', 'KY_LECH', f"Cột kỳ/tháng '{r.get('ky')}' khác tháng của ngày {d:%d/%m/%Y}" + (' → tỷ lệ tiêu hao lấy theo kỳ ghi trên dòng' if r['loai'] == 'SX' else ''),
                'Sửa cột kỳ theo ngày, hoặc sửa ngày')
        if not r.get('dot'):
            add(r, 'CAO', 'THIEU_DOT', 'Thiếu đợt vét bãi', 'Ghi đợt')
        if r['loai'] == 'SX':
            go, dk = r.get('klGo'), r.get('dk')
            if not go or go <= 0:
                add(r, 'CAO', 'SL_KHONG_HOP_LE', f'KL gỗ keo = {f2(go)}', 'Kiểm tra số lượng')
            if dk is None or not (DKMIN <= dk <= DKMAX):
                add(r, 'CAO', 'DK_NGOAI_KHOANG', f'Độ khô áp dụng {f4(dk)} ngoài {DKMIN}–{DKMAX}', 'Kiểm tra mẫu / độ khô')
            t = thm.get((ky_app(d), r['dot']))
            if t is None:
                add(r, 'CAO', 'THIEU_TIEU_HAO', f'Không có tỷ lệ tiêu hao tháng {d.month}/{d.year} – đợt {r["dot"]}', 'Bổ sung tỷ lệ tiêu hao')
            if r.get('thRow') is not None and t is not None and abs(r['thRow'] - t) > 1e-9:
                add(r, 'TB', 'TIEU_HAO_LECH', f'Tỷ lệ tiêu hao trên dòng {r["thRow"]:.4f} khác bảng tiêu hao {t:.4f}', 'Thống nhất tỷ lệ tiêu hao')
            for lab, u, k, v in (('1', 'm1u', 'm1k', 'm1'), ('2', 'm2u', 'm2k', 'm2')):
                if r.get(u) and r.get(k) and r.get(v):
                    calc = r[k] / r[u]
                    if abs(calc - r[v]) > 0.0005:
                        add(r, 'TB', 'MAU_TINH_SAI', f'Mẫu {lab}: khô/ướt = {f4(calc)} khác độ khô ghi {f4(r[v])}', 'Kiểm tra KL mẫu ướt / khô')
                if r.get(v) and not (DKMIN <= r[v] <= DKMAX):
                    add(r, 'TB', 'MAU_NGOAI_KHOANG', f'Mẫu {lab} độ khô {f4(r[v])} ngoài khoảng', 'Kiểm tra mẫu')
            m1, m2 = r.get('m1') or None, r.get('m2') or None
            uu = m1 if m1 else m2
            if uu and dk and abs(uu - dk) > 0.00005:
                add(r, 'THAP', 'DK_KHAC_MAU', f'Độ khô áp dụng {f4(dk)} khác mẫu ưu tiên {f4(uu)}', 'Xác nhận độ khô áp dụng')
            if r.get('nkMT') is not None and t is not None:
                emt = go * (1 - t)
                if abs(emt - r['nkMT']) > 0.01:
                    add(r, 'TB', 'NK_MT_LECH', f'MT dăm trên dòng {f2(r["nkMT"])} ≠ gỗ × (1 − tiêu hao) = {f2(emt)}', 'Kiểm tra công thức')
                if dk and abs(r['nkMT'] * dk - (r['nkBD'] or 0)) > TOL_BD:
                    add(r, 'TB', 'NK_BD_LECH', f'BDMT dăm {f2(r["nkBD"])} ≠ MT × độ khô = {f2(r["nkMT"] * dk)}', 'Kiểm tra công thức')
        else:
            mt, bd, dk = r.get('mt'), r.get('bdmt'), r.get('dk')
            if mt is None or mt <= 0:
                add(r, 'CAO', 'SL_KHONG_HOP_LE', f'MT = {f2(mt)} (thiếu hoặc ≤ 0)', 'Ghi đúng MT theo phiếu cân / chứng từ')
            if bd is None or bd <= 0:
                add(r, 'CAO', 'BDMT_KHONG_HOP_LE', f'BDMT = {f2(bd)}', 'Ghi BDMT')
            if mt and bd and mt > 0 and bd > mt:
                add(r, 'CAO', 'BDMT_LON_HON_MT', f'BDMT {f2(bd)} > MT {f2(mt)}', 'Nhầm cột MT / BDMT')
            dke = dk if dk is not None else (bd / mt if mt and bd is not None and mt > 0 else None)
            if dke is None or not (DKMIN <= dke <= DKMAX):
                add(r, 'CAO', 'DK_NGOAI_KHOANG', f'Độ khô {f4(dke)}' + (' (tính = BDMT ÷ MT)' if dk is None else '') + f' ngoài {DKMIN}–{DKMAX}', 'Kiểm tra số liệu')
            elif dk is None:
                add(r, 'THAP', 'THIEU_DO_KHO', f'Không ghi độ khô, tính từ BDMT ÷ MT = {f4(dke)}', 'Ghi độ khô')
            if mt and dk is not None and bd is not None and abs(mt * dk - bd) > TOL_BD:
                add(r, 'TB', 'BDMT_LECH_CONG_THUC', f'BDMT {f2(bd)} ≠ MT × độ khô = {f2(mt * dk)} (lệch {f2(bd - mt * dk)})', 'Kiểm tra độ khô hoặc BDMT')
        key = (r['loai'], r['ngay'], r.get('kho'), r.get('htGoc', r.get('ht')), round(r.get('mt') or r.get('klGo') or 0, 2))
        seen[key].append(r)
    for k, rs in seen.items():
        if len(rs) > 1 and k[4]:
            for r in rs[1:]:
                add(r, 'TB', 'TRUNG_DONG', f'Trùng ngày, kho, hình thức, số lượng với {rs[0]["src"]}', 'Xóa nếu nhập 2 lần')


# ------------------------------------------------------------------ đối chiếu chéo
def load_hak():
    st = json.load(open(HAK_JSON))['state']
    out = []
    for p in st['phieu']:
        if p.get('deleted') or p.get('tuDong') or p.get('chenhCua') or p.get('nguon') in ('CDXB', 'KQL', 'KQK', 'TON_DAU', 'DGL', 'CDTC'):
            continue
        if p.get('hinhThuc') in ('MUON_QS', 'MUON_QC', 'MUON_DH', 'TĐ') and p.get('mt'):
            out.append(dict(ngay=datetime.date.fromisoformat(p['ngay']), loai=p['loai'], kho=p['kho'], ht=p['hinhThuc'], mt=p['mt'], doKho=p.get('doKho'), so=p.get('soCT'), dkThucTe=p.get('dkThucTe')))
    return out


def match(a_list, b_list, days=5, tol=0.015):
    """Ghép 1–1 theo MT bằng nhau (±tol) và ngày lệch ≤ days."""
    used, res = set(), []
    for a in a_list:
        best, bd = None, 99
        for j, b in enumerate(b_list):
            if j in used or abs((a['mt'] or 0) - (b['mt'] or 0)) > tol:
                continue
            dd = abs((a['ngay'] - b['ngay']).days)
            if dd <= days and dd < bd:
                best, bd = j, dd
        if best is not None:
            used.add(best)
        res.append((a, b_list[best] if best is not None else None))
    return res, [b for j, b in enumerate(b_list) if j not in used]


# ------------------------------------------------------------------ quy đổi hình thức
def map_cnhak(rows, qn_rows):
    """CNHAK: MUON chưa rõ đối tác → dò theo xuất của HAKQN, còn lại theo ghi chú, mặc định DN (HAK)."""
    qn_x = [r for r in qn_rows if r['loai'] == 'X']
    for r in rows:
        h = r['ht']
        r['htGoc'] = h
        if r['loai'] == 'SX':
            r['htApp'] = 'NTP' if h == 'NTP' else 'NTK'
        elif h in ('NTT', 'XTT'):
            r['htApp'] = 'TT'
            if h == 'XTT' and r['loai'] == 'N':
                add(r, 'CAO', 'HUONG_SAI', 'Mã XTT (xuất trung chuyển) ghi ở sheet nhập NL_NHAPTT', 'Đổi thành NTT và lập dòng xuất đối ứng ở kho đi, hoặc xóa nếu trùng')
            if h == 'NTT' and r['loai'] == 'X':
                add(r, 'CAO', 'HUONG_SAI', 'Mã NTT ghi ở sheet xuất', 'Đổi thành XTT')
        elif h == 'XB':
            r['htApp'] = 'XB'
        elif h == 'NM':
            r['htApp'] = 'NM'
        elif h == 'NTK':
            r['htApp'] = 'NTK'
        elif h == 'DC':
            r['htApp'] = 'DC'
        elif h.startswith('MUON'):
            dt = h.split('-')[1] if '-' in h else None
            if not dt:
                n = r.get('note', '').upper()
                if 'QC' in n:
                    dt = 'QC'
                elif 'DN' in n or 'ĐN' in n:
                    dt = 'DN'
                else:
                    m = [x for x in qn_x if abs((x['mt'] or 0) - (r['mt'] or 0)) < 0.015 and abs((x['ngay'] - r['ngay']).days) <= 5]
                    if m:
                        dt = 'QC'
                        r['note'] = (r.get('note', '') + ' | ' if r.get('note') else '') + f'khớp phiếu xuất HAKQN {m[0]["src"]}'
                if not dt:
                    dt = 'DN'
                    add(r, 'TB', 'MUON_CHUA_RO_DOI_TAC', 'Mã MUON không ghi đối tác – tạm gán DN (HAK)', 'Ghi rõ MUON-DN / MUON-QC / MUON-DH')
            r['htApp'] = 'MUON_' + dt
            r['doiTac'] = dt
        else:
            r['htApp'] = h or 'KHAC'
            add(r, 'TB', 'HINH_THUC_LA', f'Hình thức "{h}" chưa có trong quy ước', 'Thống nhất mã')
    # chuyển kho nội bộ: nhập (NTT) – xuất (XTT) theo đợt
    return rows


def map_hakqn(rows):
    for r in rows:
        if r['loai'] == 'SX':
            r['htApp'] = 'NTP'
            continue
        h, dest, htnx = r.get('htGoc'), r.get('dest'), r.get('htnx')
        if htnx in ('XK', 'XKTT'):
            r['htApp'] = 'XB' if htnx == 'XK' else 'TC'
            r['note'] = f'Giao {dest}' if dest else ('Xuất từ kho ' + r['kho'])
            if r['kho'] != 'QC':
                add(r, 'CAO', 'XUAT_KHO_KHONG_THEO_DOI', f'Xuất từ kho {r["kho"]} – file không theo dõi nhập vào kho này (hàng đưa ra {r["kho"]} đã ghi xuất ở QC)', 'Kiểm tra có ghi xuất 2 lần không')
            continue
        if dest == 'QS':
            r['htApp'], r['doiTac'] = 'MUON_QS', 'QS'
            r['note'] = 'Cột kho xuất ghi QS'
        elif h == 'ĐN MƯỢN':
            r['htApp'], r['doiTac'] = 'MUON_DN', 'DN'
            r['note'] = 'HAK (ĐN) mượn' + (f'; cột kho xuất ghi {dest}' if dest and dest != 'QC' else '')
        elif dest == 'ĐH':
            r['htApp'], r['doiTac'] = 'MUON_DH', 'DH'
            r['note'] = 'Cột kho xuất ghi ĐH'
            add(r, 'TB', 'MUON_CHUA_RO_DOI_TAC', 'Xuất ghi kho xuất "ĐH", không ghi hình thức – tạm gán mượn/trả với ĐH', 'Ghi rõ hình thức và đối tác')
        elif h in ('TĐ', 'GKĐN'):
            # đối chiếu với dữ liệu HAK: các lần xuất này khớp phiếu HAK nhập MUON_QC (HAK nhận mượn từ QC) theo tháng
            r['htApp'], r['doiTac'] = 'MUON_DN', 'DN'
            r['note'] = f'Excel ghi {h}' + (' (gửi kho Đà Nẵng)' if h == 'GKĐN' else '') + ' – quy về giao cho HAK (ĐN) mượn'
        elif h == 'TC':
            r['htApp'] = 'TC'
        elif h and str(h).startswith('XB'):
            r['htApp'] = 'XB'
            if h != 'XB':
                r['note'] = 'Tàu ' + h[2:].strip()
        else:
            r['htApp'] = 'XB'
            add(r, 'THAP', 'THIEU_HINH_THUC', 'Có xuất nhưng không ghi hình thức xuất – tạm gán XB', 'Ghi hình thức xuất')
        if dest and dest not in ('QC', 'QS', 'ĐH'):
            r['note'] = (r.get('note', '') + '; ' if r.get('note') else '') + f'cột kho xuất ghi {dest}'
    return rows


# ------------------------------------------------------------------ tồn theo thời gian (tồn âm)
def ton_am(rows, thm, nm):
    ev = collections.defaultdict(list)
    for r in rows:
        if r['loai'] == 'SX':
            t = thm.get((ky_app(r['ngay']), r['dot']), 0)
            mt = (r['klGo'] or 0) * (1 - t)
            ev[r['kho']].append((r['ngay'], 0, mt, mt * (r['dk'] or 0), r))
        elif r['loai'] == 'N':
            ev[r['kho']].append((r['ngay'], 0, r['mt'] or 0, r['bdmt'] or 0, r))
        else:
            ev[r['kho']].append((r['ngay'], 1, -(r['mt'] or 0), -(r['bdmt'] or 0), r))
    out = []
    for kho, L in ev.items():
        L.sort(key=lambda x: (x[0], x[1]))
        m = b = 0
        lo = None
        first = None
        for d, _, dm, db, r in L:
            m += dm
            b += db
            if b < -1 and first is None:
                first = (d, m, b, r)
            if lo is None or b < lo[2]:
                lo = (d, m, b)
        out.append(dict(nm=nm, kho=kho, mt=m, bd=b, first=first, lo=lo))
        if first:
            r = first[3]
            add(r, 'TB', 'TON_AM', f'Kho {kho} bắt đầu âm BDMT từ {first[0]:%d/%m/%Y} ({f2(first[2])} BDMT); thấp nhất {f2(lo[2])} ngày {lo[0]:%d/%m/%Y}',
                'Xuất trước khi ghi nhập, hoặc thiếu dòng nhập / chuyển kho')
    return out
