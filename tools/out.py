from main import *

NOW = '2026-10-07T12:00:00.000Z'
CFG_FLAGS = {'tuDongTuNgay': '2026-10-07', 'tuDongChenhLech': False, '_boTuDong': True, '_v3CL': True, '_hai_pp': True, '_traDK': True, '_dk2': True, '_v3CL2': True}
SYS_HT = [
    ['CDXB', 'Cân đối kho (chênh lệch nhập – xuất các phiếu chọn)', 'NX', 'CDXB', False], ['DGL', 'Cân đối kho định kỳ (đánh giá lại độ khô tồn, chỉ chênh lệch MT)', 'NX', 'DGL', False],
    ['CDTC', 'Cân đối trung chuyển theo đợt', 'NX', 'CDTC', False], ['KQL', 'Kết quả lô (chênh lệch kiểm kê)', 'NX', 'KET_QUA_LO', False],
    ['TON_DAU', 'Tồn đầu lô (từ kiểm kê lô trước)', 'N', 'TON_DAU', False], ['CHUYEN_LO', 'Chuyển tồn kiểm kê sang lô sau', 'X', 'TON_DAU', False],
    ['CL', 'Chênh lệch độ khô ghi sổ – thực tế (tạo theo phiếu xuất)', 'NX', 'CDTC', False], ['TTXB', 'Trung chuyển xuất bán (nhà máy → kho trung chuyển)', 'NX', 'TTXB', True],
    ['DC', 'Điều chỉnh kho', 'NX', 'DIEU_CHINH', False], ['XB', 'Xuất bán / xuất tàu', 'X', 'XUAT_BAN', False], ['NTP', 'Nhập thành phẩm từ sản xuất', 'N', 'SAN_XUAT', False],
]
FAC = {
    'CNHAK': dict(
        company=dict(ten='CNHAK – NHÀ MÁY QUẾ SƠN', diaChi='', mst='', noiLap='', nguoiLap='', keToan='', giamDoc='', tat='CNHAK', mau1='QS', mau2='QC'),
        kho=[('QS', 'Kho nhà máy Quế Sơn', 'NHA_MAY'), ('DN', 'Hàng CNHAK tại kho Đà Nẵng (HAKDN)', 'KHAC'), ('DN1', 'Kho Đà Nẵng – bãi 1', 'KHAC'), ('TS', 'Cảng Tiên Sa', 'TRUNG_CHUYEN'),
             ('DQ', 'Cảng Dung Quất', 'KHAC'), ('DQ1', 'Cảng Dung Quất – bãi 1', 'KHAC')],
        ht=[['TT', 'Trung chuyển nội bộ (XTT ở kho đi / NTT ở kho đến)', 'NX', 'CHUYEN_KHO', True], ['NTK', 'Nhập tồn đầu kỳ (chuyển từ sổ cũ)', 'N', 'DIEU_CHINH', False],
            ['NM', 'Nhập mua từ nhà máy khác', 'N', 'DIEU_CHINH', False],
            ['MUON_DN', 'Mượn / trả với HAK (Đà Nẵng)', 'NX', 'MUON', False], ['MUON_QC', 'Mượn / trả với Quế Cường (HAKQN)', 'NX', 'MUON', False], ['MUON_DH', 'Mượn / trả với Đại Hiệp', 'NX', 'MUON', False]],
        doiTac=[('DN', 'HAK – Công ty TNHH Hoàng Anh Khôi (kho Đà Nẵng)', 'MUON_DN'), ('QC', 'HAKQN – Nhà máy Quế Cường', 'MUON_QC'), ('DH', 'Nhà máy Đại Hiệp', 'MUON_DH')],
        tram=[('QS', 'Trạm cân Quế Sơn', 'QS')]),
    'HAKQN': dict(
        company=dict(ten='HAKQN – NHÀ MÁY QUẾ CƯỜNG', diaChi='', mst='', noiLap='', nguoiLap='', keToan='', giamDoc='', tat='HAKQN', mau1='QC', mau2='QS'),
        kho=[('QC', 'Kho nhà máy Quế Cường', 'NHA_MAY'), ('DQ', 'Cảng Dung Quất', 'KHAC'), ('DN', 'Hàng HAK trả tại kho Đà Nẵng (HAKDN)', 'KHAC'), ('TS', 'Cảng Tiên Sa', 'TRUNG_CHUYEN')],
        ht=[['TC', 'Xuất trung chuyển ra cảng Dung Quất (file cũ XKTT)', 'X', 'XUAT_BAN', False],
            ['MUON_DN', 'Mượn / trả với HAK (Đà Nẵng) – theo phiếu mượn / trả của HAK', 'NX', 'MUON', False], ['MUON_QS', 'Mượn / trả với Quế Sơn (CNHAK)', 'NX', 'MUON', False],
            ['MUON_DH', 'Mượn / trả với Đại Hiệp', 'NX', 'MUON', False]],
        doiTac=[('DN', 'HAK – Công ty TNHH Hoàng Anh Khôi (kho Đà Nẵng)', 'MUON_DN'), ('QS', 'CNHAK – Nhà máy Quế Sơn', 'MUON_QS'), ('DH', 'Nhà máy Đại Hiệp', 'MUON_DH')],
        tram=[('QC', 'Trạm cân Quế Cường', 'QC')]),
}


def r6(v):
    return None if v is None else round(v, 6)


def build_state(nm, rows, th):
    F = FAC[nm]
    ph, n = [], 0
    rows = sorted(rows, key=lambda r: (r['ngay'], {'SX': 0, 'N': 1, 'X': 2}[r['loai']], r['row']))
    for r in rows:
        n += 1
        d = r['ngay']
        base = dict(ngay=iso(d), ky=ky_app(d), dot=r['dot'], hinhThuc=r['htApp'], kho=r['kho'], trangThai='THUC_TE', deleted=False,
                    ghiChu='; '.join(x for x in [r.get('note') or '', ('' if r['sheet'] == 'HAK' else f'Từ file cũ {r["src"]}' + (f' (mã {r.get("htGoc")})' if r.get('htGoc') and r.get('htGoc') != r['htApp'] else ''))] if x),
                    src=dict(sheet=r['sheet'], row=r['row']), createdAt='07/10/2026', createdBy='Chuyển từ file Excel', version=1)
        if r.get('doiTac'):
            base['doiTac'] = r['doiTac']
        if r.get('muonNguon'):
            base['muonNguon'] = r['muonNguon']
        if r['loai'] == 'SX':
            p = dict(id=f'SX-{nm}-{n}', loai='SX', klGo=r6(r['klGo']), doKho=None, **base)
            m1, m2, dk = r.get('m1') or None, r.get('m2') or None, r.get('dk')
            uu = m1 if m1 else m2
            if uu and dk and abs(uu - dk) <= 0.00005:
                if m1:
                    p['mauDN'] = r6(m1)
                if m2:
                    p['mauDH'] = r6(m2)
            else:
                p['doKho'] = r6(dk)
                if m1 or m2:
                    p['ghiChu'] += f'; mẫu {FAC[nm]["company"]["mau1"]} {f4(m1)} / {FAC[nm]["company"]["mau2"]} {f4(m2)}, độ khô áp dụng theo file cũ {f4(dk)}'
        else:
            mt, bd, dk = r.get('mt'), r.get('bdmt'), r.get('dk')
            if dk is None and mt and bd is not None and mt != 0:
                dk = bd / mt
            tay = not (mt is not None and dk is not None and bd is not None and abs(mt * dk - bd) < 1e-6)
            p = dict(id=f'{"TT" if r["loai"] == "N" else "XK"}-{nm}-{n}', loai='TT' if r['loai'] == 'N' else 'XK', mt=r6(mt), doKho=r6(dk), bdmt=r6(bd), bdmtTay=tay, doKhoTheo='TAY', **base)
        if r.get('drop'):
            p['deleted'] = True
            p['deletedReason'] = 'Chuyển dữ liệu: ' + r['drop']
        ph.append(p)
    lo = []
    for dot in sorted({r['dot'] for r in rows if r['dot']}):
        ds = sorted(r['ngay'] for r in rows if r['dot'] == dot)
        lo.append(dict(ma=dot, ten='Lô ' + dot, ngayMo=iso(ds[0]), trangThai='MO'))
    ht = [dict(ma=a, ten=b, huong=c, nhom=d, doiUng=e, active=True) for a, b, c, d, e in SYS_HT + F['ht']]
    seen, ht2 = set(), []
    for h in reversed(ht):
        if h['ma'] not in seen:
            seen.add(h['ma'])
            ht2.append(h)
    ht2.reverse()
    dm = dict(kho=[dict(ma=a, ten=b, vaiTro=c, dkMethod='BQ_TT', ghiChu='', active=True) for a, b, c in F['kho']], hinhThuc=ht2, lo=lo,
              doiTac=[dict(ma=a, ten=b, loai='MUON', htMuon=c, ghiChu='', active=True) for a, b, c in F['doiTac']],
              tramCan=[dict(ma=a, ten=b, kho=c, ghiChu='', active=True) for a, b, c in F['tram']], _tdCap=True)
    # chốt số dư mượn trước 21/11/2025 (ngày bắt đầu đối chiếu với HAK) bằng phiếu bù trừ
    bt = []
    for h in sorted({p['hinhThuc'] for p in ph if p['hinhThuc'].startswith('MUON_')}):
        ds = sorted([p for p in ph if p['hinhThuc'] == h and not p['deleted'] and p['ngay'] <= '2025-11-20'], key=lambda p: p['ngay'])
        if not ds:
            continue
        nh = [p for p in ds if p['loai'] == 'TT']; tr = [p for p in ds if p['loai'] == 'XK']
        nb = sum(p['bdmt'] or 0 for p in nh); tb = sum(p['bdmt'] or 0 for p in tr)
        bt.append(dict(id=f'BT-{nm}-{h}', ht=h, doiTac=h[5:], tu=ds[0]['ngay'], den='2025-11-20', dauKy=0, nhMT=sum(p['mt'] or 0 for p in nh), nhBD=nb, trMT=sum(p['mt'] or 0 for p in tr), trBD=tb,
                       cuoiKy=nb - tb, soDoiTac=None, ghiChu='Chốt số dư mượn theo file cũ trước ngày bắt đầu đối chiếu với HAK (21/11/2025)', phieuIds=[p['id'] for p in ds], nguoi='ADMIN', luc='12:00:00 7/10/2026'))
    state = dict(cfg=dict(CFG_FLAGS), canMap={}, reviewed={}, theme='light', source=f'Theo dõi dăm {nm} (Excel)', company=F['company'], danhMuc=dm,
                 users=[{'ten': 'ADMIN'}, {'ten': 'KTKHO'}], currentUser='ADMIN', xacNhanMuon=None, canDoiKhop=[], pivotViews=None, buTruMuon=bt, khoaSo=None,
                 phieu=ph, canXe=[], tieuHao=[dict(t) for t in th], kiemKe=[], snapshots=[],
                 log=[dict(at='12:00:00 7/10/2026', user='ADMIN', action='NHAP_EXCEL', detail=f'Chuyển số liệu từ file theo dõi dăm {nm}: {len(ph)} phiếu, {len(th)} dòng tiêu hao')])
    return dict(app='kho-dam-keo-hak', version='3.1.22', savedAt=NOW, state=state)


ST = {'CNHAK': build_state('CNHAK', CN_ALL, cn_th), 'HAKQN': build_state('HAKQN', QN_ALL, qn_th)}
for k, v in ST.items():
    json.dump(v, open(f'/home/claude/nm/Du_lieu_kho_{k}_07-10-2026.json', 'w'), ensure_ascii=False)
    print(k, len(v['state']['phieu']))
