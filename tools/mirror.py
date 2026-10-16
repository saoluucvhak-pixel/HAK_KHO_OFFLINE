"""Bỏ toàn bộ dòng mượn của CNHAK, HAKQN; thay bằng phiếu mượn / trả của HAK (độ khô giao dịch của HAK) – xác nhận 07/10/2026."""
import json, datetime
from convert import mk

HAK = json.load(open('/home/claude/nm/hak_muon.json'))
TU = datetime.date(2025, 11, 21)  # HAK có số liệu từ ngày này; trước đó đã chốt bằng phiếu bù trừ 20/11/2025
LY_BO = 'Bỏ dòng mượn của file nhà máy – thay bằng phiếu mượn / trả của HAK (xác nhận 07/10/2026)'


def dot_at(rows, d):
    sx = sorted([r for r in rows if r['loai'] == 'SX' and not r.get('drop') and r['ngay'] <= d], key=lambda r: r['ngay'])
    return sx[-1]['dot'] if sx else ''


def apply(nm, rows, ht_hak, kho_giao, kho_nhan):
    """kho_giao: kho nhà máy xuất khi HAK nhận mượn; kho_nhan(kho HAK) → kho nhà máy nhận khi HAK trả."""
    bo = []
    for r in rows:
        if not r.get('drop') and str(r.get('htApp', '')).startswith('MUON') and r.get('doiTac') == 'DN' and r['ngay'] >= TU:
            r['drop'] = LY_BO
            bo.append(r)
    them = []
    for i, h in enumerate(sorted([h for h in HAK if h['ht'] == ht_hak], key=lambda h: (h['ngay'], h['so'])), 1):
        d = datetime.date.fromisoformat(h['ngay'])
        nhan = h['loai'] == 'XK'  # HAK trả → nhà máy nhận
        r = mk(nm, 'HAK', i, ngay=d, ky=None, dot=dot_at(rows, d), loai='N' if nhan else 'X', kho=kho_nhan(h['kho']) if nhan else kho_giao,
               ht='MUON_DN', htGoc=f'HAK {h["ht"]}', htApp='MUON_DN', doiTac='DN', mt=h['mt'], bdmt=h['bdmtSo'], dk=h['dkSo'],
               note=f'Theo phiếu HAK {h["so"]} ({"HAK trả" if nhan else "HAK nhận mượn"} tại {h["kho"]}), độ khô giao dịch HAK {h["dkSo"]:.6f}'.replace('.', ','))
        r['src'] = f'HAK {h["so"]}'
        r['muonNguon'] = {'don': 'HAK', 'id': h['id'], 'so': h['so'], 'kho': h['kho'], 'file': 'Chuyển dữ liệu 07/10/2026'}
        them.append(r)
    rows.extend(them)
    return bo, them


def match_hakqn_xuat(qn_rows, cn_rows):
    """Dòng xuất của HAKQN (XB / TC / không mã) thực chất là giao cho HAK mượn: tìm chuỗi ngày liên tiếp có tổng MT = phiếu HAK nhận MUON_QC."""
    hak_n = sorted([h for h in HAK if h['ht'] == 'MUON_QC' and h['loai'] == 'TT'], key=lambda h: h['ngay'])
    cand = sorted([r for r in qn_rows if r['loai'] == 'X' and not r.get('drop') and not r['src'].startswith('HAK') and r.get('htApp') in ('XB', 'TC', 'MUON_DN') and r['kho'] == 'QC'], key=lambda r: (r['ngay'], r['row']))
    qc_from_qs = [r for r in cn_rows if r.get('htApp') == 'MUON_QC' and r['loai'] == 'X']
    out = []
    for h in hak_n:
        d = datetime.date.fromisoformat(h['ngay'])
        pool = [r for r in cand if not r.get('drop') and d - datetime.timedelta(days=40) <= r['ngay'] <= d + datetime.timedelta(days=1)]
        best = None
        for j in range(len(pool) - 1, -1, -1):
            s = 0
            for i in range(j, -1, -1):
                s += pool[i]['mt']
                diff = h['mt'] - s
                extra = next((q for q in qc_from_qs if abs(q['mt'] - diff) < 0.02 and abs((q['ngay'] - d).days) <= 3), None) if diff > 0.02 else None
                if abs(diff) < 0.02 or extra:
                    best = (pool[i:j + 1], extra)
                    break
                if s > h['mt'] + 0.02:
                    break
            if best:
                break
        if best:
            rs, extra = best
            for r in rs:
                r['drop'] = f'Dòng xuất ghi {r.get("htGoc") or "không mã"} nhưng là giao cho HAK mượn – trùng phiếu HAK {h["so"]} ({h["mt"]:,.2f} MT)'.replace(',', 'X').replace('.', ',').replace('X', '.') + (f'; phần {extra["mt"]:,.2f} MT là hàng QS cho QC mượn'.replace(',', 'X').replace('.', ',').replace('X', '.') if extra else '')
                out.append(r)
    return out
