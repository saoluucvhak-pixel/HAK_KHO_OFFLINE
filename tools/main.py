from build import *
import uuid

cn, cn_th = read_cnhak('cnhak.xlsx')
qn, qn_th, qn_skip = read_hakqn('hakqn.xlsx')
map_hakqn(qn)
map_cnhak(cn, qn)
thm_cn = {(t['thang'], t['dot']): t['tyLe'] for t in cn_th}
thm_qn = {(t['thang'], t['dot']): t['tyLe'] for t in qn_th}
check_rows(cn, thm_cn, 'CNHAK')
check_rows(qn, thm_qn, 'HAKQN')
# mượn ghi như chuyển kho: MUON nhập kho A và MUON xuất kho B cùng MT trong 3 ngày
mn = [r for r in cn if r.get('htApp', '').startswith('MUON') and r['loai'] == 'N']
mx = [r for r in cn if r.get('htApp', '').startswith('MUON') and r['loai'] == 'X']
for a, b in match(mn, mx, days=3, tol=0.015)[0]:
    if b and a['kho'] != b['kho']:
        add(a, 'TB', 'MUON_NHU_CHUYEN_KHO', f'Nhập mượn {a["kho"]} và xuất mượn {b["kho"]} ({b["src"]}) cùng {f2(a["mt"])} MT – nghi là chuyển kho nội bộ ghi mã mượn', 'Nếu là chuyển kho thì đổi sang XTT / NTT')


# ---------------- quy đổi theo xác nhận 07/10/2026
from restructure import restructure_cnhak, internal_pairs
CN_ALL = cn
NOIBO = internal_pairs(cn, ISS)
DROP = restructure_cnhak(cn)
cn = [r for r in CN_ALL if not r.get('drop')]
_bo = {r['src'] for r in DROP}
_noibo = {r['src'] for r in NOIBO}
ISS[:] = [i for i in ISS if not (i['nm'] == 'CNHAK' and (i['src'] in _bo or (i['src'] in _noibo and i['ma'] in ('MUON_NHU_CHUYEN_KHO', 'MUON_CHUA_RO_DOI_TAC'))
          or (i['ma'] == 'HUONG_SAI' and any(r['src'] == i['src'] and r['htApp'] == 'MUON_DN' for r in cn))))]
TON = ton_am(cn, thm_cn, 'CNHAK') + ton_am(qn, thm_qn, 'HAKQN')

# ---------------- chuyển kho nội bộ CNHAK theo đợt
CK = collections.defaultdict(lambda: dict(xMT=0, xBD=0, nMT=0, nBD=0, xKho=collections.Counter(), nKho=collections.Counter()))
for r in cn:
    if r.get('htApp') == 'TT':
        c = CK[r['dot']]
        if r['loai'] == 'X':
            c['xMT'] += r['mt'] or 0; c['xBD'] += r['bdmt'] or 0; c['xKho'][r['kho']] += r['mt'] or 0
        else:
            c['nMT'] += r['mt'] or 0; c['nBD'] += r['bdmt'] or 0; c['nKho'][r['kho']] += r['mt'] or 0
for dot, c in CK.items():
    if abs(c['xMT'] - c['nMT']) > 0.5:
        ISS.append(dict(nm='CNHAK', muc='CAO', ma='CHUYEN_KHO_LECH', src='NL_NHAPTT / NL_XUATKHO', ngay=None, kho='', ht='NTT/XTT', dot=dot, mt=c['xMT'] - c['nMT'], bdmt=c['xBD'] - c['nBD'], dk=None,
                        mo=f'Đợt {dot}: xuất trung chuyển {f2(c["xMT"])} MT ≠ nhập trung chuyển {f2(c["nMT"])} MT (lệch {f2(c["xMT"] - c["nMT"])} MT)', dx='Thiếu chân nhập / xuất, hoặc hai chân ghi khác đợt'))

# ---------------- đối chiếu chéo
hak = load_hak()
TU = datetime.date(2025, 11, 21)
def rows_of(lst, cond, tu=None):
    return [dict(src=r['src'], ngay=r['ngay'], mt=r['mt'], bd=r.get('bdmt'), dk=(r['bdmt'] / r['mt'] if r.get('mt') and r.get('bdmt') else r.get('dk')), kho=r['kho'], ht=r.get('htGoc'), loai=r['loai'], note=r.get('note', '')) for r in lst if cond(r) and (tu is None or r['ngay'] >= tu)]
def hak_rows(cond):
    return [dict(src=h['so'], ngay=h['ngay'], mt=h['mt'], bd=(h['mt'] * (h['dkThucTe'] if h.get('dkThucTe') else (h['doKho'] or 0))), dk=h.get('dkThucTe') or h.get('doKho'), kho=h['kho'], ht=h['ht'], loai=h['loai'], note='') for h in hak if cond(h)]

CROSS = []  # (cap, ben A, ben B, cặp)
def cross(ten, A, B, ghiA, ghiB):
    pairs, rest = match(A, B, days=7)
    CROSS.append(dict(ten=ten, ghiA=ghiA, ghiB=ghiB, pairs=pairs, rest=rest))

cross('CNHAK nhận HAK trả  ↔  HAK xuất MUON_QS (từ 21/11/2025)',
      rows_of(cn, lambda r: r.get('doiTac') == 'DN' and r['loai'] == 'N', TU), hak_rows(lambda h: h['ht'] == 'MUON_QS' and h['loai'] == 'XK'),
      'CNHAK nhập (MUON / MUON-DN)', 'HAK xuất MUON_QS (BDMT theo độ khô giao dịch)')
cross('CNHAK cho HAK mượn (gồm trung chuyển ra DN)  ↔  HAK nhập MUON_QS (từ 21/11/2025)',
      rows_of(cn, lambda r: r.get('doiTac') == 'DN' and r['loai'] == 'X', TU), hak_rows(lambda h: h['ht'] == 'MUON_QS' and h['loai'] == 'TT'),
      'CNHAK xuất (MUON / MUON-DN)', 'HAK nhập MUON_QS')
cross('HAKQN cho HAK mượn (ĐN MƯỢN, TĐ, GKĐN)  ↔  HAK nhập MUON_QC (từ 21/11/2025)',
      rows_of(qn, lambda r: r.get('doiTac') == 'DN' and r['loai'] == 'X', TU), hak_rows(lambda h: h['ht'] == 'MUON_QC' and h['loai'] == 'TT'),
      'HAKQN xuất (ĐN MƯỢN / TĐ / GKĐN)', 'HAK nhập MUON_QC')
cross('HAKQN nhận HAK trả  ↔  HAK xuất MUON_QC (từ 21/11/2025)',
      rows_of(qn, lambda r: r.get('doiTac') == 'DN' and r['loai'] == 'N', TU), hak_rows(lambda h: h['ht'] == 'MUON_QC' and h['loai'] == 'XK'),
      'HAKQN nhập từ HAK (không có trong file)', 'HAK xuất MUON_QC (trả QC)')
cross('HAKQN xuất cho QS / ĐH / bán ra cảng  ↔  CNHAK nhập (MUON, NM)',
      rows_of(qn, lambda r: r.get('htApp') in ('MUON_QS', 'MUON_DH') or (r.get('htnx') == 'XK')), rows_of(cn, lambda r: r['loai'] == 'N' and (r.get('htApp') in ('NM', 'MUON_QC'))),
      'HAKQN xuất', 'CNHAK nhập NM / MUON từ QC')

# số dư mượn mỗi bên
def so_du(rows, dt, tu=None):
    ok = lambda r: r.get('doiTac') == dt and (tu is None or r['ngay'] >= tu)
    n = sum(r['bdmt'] or 0 for r in rows if ok(r) and r['loai'] == 'N')
    x = sum(r['bdmt'] or 0 for r in rows if ok(r) and r['loai'] == 'X')
    return n, x, n - x
SODU = []
st_hak = json.load(open(HAK_JSON))['state']
def hak_sodu(ht):
    n = sum(h['mt'] * (h['doKho'] or 0) for h in hak if h['ht'] == ht and h['loai'] == 'TT')
    x = sum(h['mt'] * (h['dkThucTe'] if h.get('dkThucTe') else (h['doKho'] or 0)) for h in hak if h['ht'] == ht and h['loai'] == 'XK')
    return n, x, n - x
for nm, rows, dt, ht_hak, ten in (('CNHAK', cn, 'DN', 'MUON_QS', 'CNHAK ↔ HAK'), ('CNHAK', cn, 'QC', None, 'CNHAK ↔ HAKQN'), ('HAKQN', qn, 'DN', 'MUON_QC', 'HAKQN ↔ HAK (mượn)'),
                                  ('HAKQN', qn, 'QS', None, 'HAKQN ↔ CNHAK'), ('HAKQN', qn, 'DH', None, 'HAKQN ↔ ĐH')):
    a = so_du(rows, dt, TU if ht_hak else None)
    SODU.append(dict(ten=ten, nm=nm, nhan=a[0], giao=a[1], so=a[2], hak=hak_sodu(ht_hak) if ht_hak else None, ht_hak=ht_hak))


# ---------------- thay dòng mượn bằng phiếu HAK (xác nhận 07/10/2026)
import mirror
CN_BO_MUON, CN_THEM = mirror.apply('CNHAK', CN_ALL, 'MUON_QS', 'QS', lambda k: 'TS')
QN_ALL = qn
for r in QN_ALL:
    if r.get('htGoc') == 'TC':   # trung chuyển ra cho HAK – xác nhận câu 1
        r['htApp'], r['doiTac'] = 'MUON_DN', 'DN'
QN_TRUNG_HAK = mirror.match_hakqn_xuat(QN_ALL, CN_ALL)
QN_BO_MUON, QN_THEM = mirror.apply('HAKQN', QN_ALL, 'MUON_QC', 'QC', lambda k: 'DN' if k == 'HAKDN' else 'TS')
cn = [r for r in CN_ALL if not r.get('drop')]
qn = [r for r in QN_ALL if not r.get('drop')]
_bo2 = {r['src'] for r in CN_BO_MUON + QN_BO_MUON + QN_TRUNG_HAK}
ISS[:] = [i for i in ISS if i['src'] not in _bo2 and i['ma'] != 'TON_AM']
TON = ton_am(cn, thm_cn, 'CNHAK') + ton_am(qn, thm_qn, 'HAKQN')
json.dump(dict(n_cn=len(cn), n_qn=len(qn), skip=len(qn_skip)), open('/tmp/claude-0/-home-claude/2a2b7fa1-2508-591c-89a3-b2dbde683a2c/scratchpad/meta.json', 'w'))
