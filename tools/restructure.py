"""CNHAK: trung chuyển ra HAK (kho DN) = chi nhánh cho HAK mượn; bỏ các dòng mượn cũ ghi trùng ở kho DN (xác nhận 07/10/2026)."""
import datetime
CUT = datetime.date(2025, 11, 8)       # đợt hàng đầu tiên chuyển ra DN nối với phiếu mượn 23/11/2025
QC_TU, QC_DEN = datetime.date(2025, 12, 1), datetime.date(2025, 12, 3)  # lô 509,17 MT ra DN rồi cho QC mượn


def pair_of(x, pool):
    best, bd = None, 9
    for n in pool:
        if n.get('used') or abs((n['mt'] or 0) - (x['mt'] or 0)) > 0.015:
            continue
        d = abs((n['ngay'] - x['ngay']).days)
        if d <= 1 and d < bd:
            best, bd = n, d
    return best


def restructure_cnhak(rows):
    DROP = []
    def drop(r, ly):
        r['drop'] = ly; DROP.append(r)
    nhap_tt = [r for r in rows if r['loai'] == 'N' and r['htGoc'] in ('NTT', 'XTT') and r['ngay'] >= CUT]
    # 1. XTT QS → DN: thành xuất cho mượn tại QS, bỏ chân nhập ở DN
    for x in [r for r in rows if r['loai'] == 'X' and r['htGoc'] == 'XTT' and r['kho'] == 'QS' and r['ngay'] >= CUT]:
        n = pair_of(x, [q for q in nhap_tt if q['kho'] in ('DN', 'DN1')])
        if not n:
            continue
        n['used'] = True
        qc = QC_TU <= x['ngay'] <= QC_DEN
        x['htApp'], x['doiTac'] = ('MUON_QC', 'QC') if qc else ('MUON_DN', 'DN')
        x['note'] = f'Trung chuyển ra {n["kho"]} = cho {"QC" if qc else "HAK"} mượn (file cũ XTT, chân nhập {n["src"]} đã bỏ)'
        drop(n, f'Chân nhập trung chuyển vào {n["kho"]} – đã ghi thành cho mượn tại QS ({x["src"]})')
    # 2. XTT DN → TS: thành HAK trả tại TS, bỏ chân xuất ở DN
    for x in [r for r in rows if r['loai'] == 'X' and r['htGoc'] == 'XTT' and r['kho'] in ('DN', 'DN1') and r['ngay'] >= CUT]:
        n = pair_of(x, [q for q in nhap_tt if q['kho'] == 'TS'])
        drop(x, f'Chuyển {x["kho"]} → TS – hàng tại DN là HAK đang mượn, ghi thành HAK trả tại TS' + (f' ({n["src"]})' if n else ''))
        if n:
            n['used'] = True
            n['htApp'], n['doiTac'] = 'MUON_DN', 'DN'
            n['note'] = f'HAK trả tại TS (file cũ {n["htGoc"]} từ {x["kho"]}, chân xuất {x["src"]} đã bỏ)'
            n['flags'] = [f for f in n['flags'] if f != 'HUONG_SAI']
    # 2b. điều chỉnh chỉ có BDMT: DC xuất QS ↔ NTT nhập DN cùng ngày, cùng BDMT → điều chỉnh BDMT cho mượn
    for n in [r for r in rows if r['loai'] == 'N' and r['kho'] in ('DN', 'DN1') and not r.get('mt') and r.get('bdmt') and r['ngay'] >= CUT and not r.get('drop')]:
        x = next((r for r in rows if r['loai'] == 'X' and r['htGoc'] == 'DC' and r['kho'] == 'QS' and not r.get('mt') and abs((r.get('bdmt') or 0) - n['bdmt']) < 0.005 and r['ngay'] == n['ngay']), None)
        if x:
            x['htApp'], x['doiTac'] = 'MUON_DN', 'DN'
            x['note'] = f'Điều chỉnh BDMT hàng cho HAK mượn (file cũ DC, chân nhập {n["src"]} đã bỏ)'
            drop(n, f'Chân nhập điều chỉnh BDMT vào {n["kho"]} – ghi thành điều chỉnh cho mượn tại QS ({x["src"]})')
    # 3. dòng mượn cũ ghi ở kho DN (đã thay bằng các dòng trên)
    for r in rows:
        if r.get('drop'):
            continue
        if r['htGoc'].startswith('MUON') and r['kho'] in ('DN', 'DN1') and r['ngay'] >= CUT:
            drop(r, 'Dòng mượn cũ ghi ở kho DN – thay bằng trung chuyển ra / về HAK ghi thành cho mượn / HAK trả')
    return DROP


def internal_pairs(rows, ISS):
    """2 cặp MUON nhập TS – xuất DN cùng số lượng (2024–2025): chuyển kho nội bộ."""
    srcs = {i['src'] for i in ISS if i['ma'] == 'MUON_NHU_CHUYEN_KHO'}
    out = []
    for r in rows:
        if r['src'] in srcs:
            mate = next((x for x in rows if x['loai'] == 'X' and x['htGoc'] == 'MUON' and abs((x['mt'] or 0) - (r['mt'] or 0)) < 0.015 and abs((x['ngay'] - r['ngay']).days) <= 3 and x['kho'] != r['kho']), None)
            for q in (r, mate):
                if q:
                    q['htApp'] = 'TT'; q.pop('doiTac', None)
                    q['note'] = 'Chuyển kho nội bộ (file cũ ghi MUON)'
                    out.append(q)
    return out
