"""Đọc file theo dõi dăm CNHAK, HAKQN → dòng chuẩn hóa, kiểm tra lỗi, tạo dữ liệu app Kho dăm keo."""
import openpyxl, datetime, json, collections, re, sys, math

DKMIN, DKMAX = 0.35, 0.65
TOL_BD = 0.02


def num(v):
    if v is None or v == '':
        return None
    if isinstance(v, (int, float)):
        return float(v)
    try:
        return float(str(v).replace(',', '.'))
    except ValueError:
        return None


def iso(d):
    return d.strftime('%Y-%m-%d') if isinstance(d, (datetime.datetime, datetime.date)) else None


def ky_app(d):  # giống engine.kyOf: tháng không số 0 + năm
    return f"{d.month}{d.year}"


def ky_norm(v):  # '12.2023' / '122023' / 12024 → '122023'
    if v is None:
        return None
    s = str(v).strip()
    m = re.match(r'^(\d{1,2})[./](\d{4})$', s)
    if m:
        return f"{int(m.group(1))}{m.group(2)}"
    return s


def notes(r, start):
    return ' | '.join(str(x).strip() for x in r[start:] if isinstance(x, str) and x.strip())


class Row(dict):
    pass


def mk(nm, sheet, rown, **kw):
    r = Row(nm=nm, src=f"{sheet}!{rown}", sheet=sheet, row=rown, flags=[], **kw)
    return r


# ----------------------------------------------------------------- CNHAK
def read_cnhak(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    rows, th = [], []
    R = list(wb['NL_NHAPTT'].iter_rows(values_only=True))
    for i, r in enumerate(R[1:], start=2):
        if not isinstance(r[0], datetime.datetime):
            continue
        rows.append(mk('CNHAK', 'NL_NHAPTT', i, ngay=r[0].date(), ky=r[1], dk=num(r[2]), mt=num(r[3]), bdmt=num(r[4]),
                       dot=str(r[5]).strip() if r[5] is not None else '', ht=str(r[6]).strip() if r[6] else '', kho=str(r[7]).strip() if r[7] else '',
                       loai='N', note=notes(r, 8)))
    R = list(wb['NL_NHAPSX'].iter_rows(values_only=True))
    for i, r in enumerate(R[2:], start=3):
        if not isinstance(r[0], datetime.datetime):
            continue
        rows.append(mk('CNHAK', 'NL_NHAPSX', i, ngay=r[0].date(), ky=r[1], m1u=num(r[2]), m1k=num(r[3]), m1=num(r[4]), m2u=num(r[5]), m2k=num(r[6]), m2=num(r[7]),
                       dk=num(r[8]), klGo=num(r[9]), dot=str(r[10]).strip() if r[10] is not None else '', ht=str(r[11]).strip() if r[11] else '',
                       kho=str(r[12]).strip() if r[12] else '', loai='SX', note=notes(r, 13)))
    R = list(wb['NL_XUATKHO'].iter_rows(values_only=True))
    for i, r in enumerate(R[1:], start=2):
        if not isinstance(r[0], datetime.datetime):
            continue
        rows.append(mk('CNHAK', 'NL_XUATKHO', i, ngay=r[0].date(), ky=r[1], dot=str(r[2]).strip() if r[2] is not None else '', dk=num(r[3]), mt=num(r[4]), bdmt=num(r[5]),
                       ht=str(r[6]).strip() if r[6] else '', kho=str(r[7]).strip() if r[7] else '', loai='X', note=notes(r, 8)))
    R = list(wb['Nhaplieu_tieuhao'].iter_rows(values_only=True))
    for r in R:
        if r[0] is None or r[1] is None or num(r[2]) is None:
            continue
        th.append({'thang': ky_norm(r[0]), 'dot': str(r[1]).strip(), 'tyLe': num(r[2])})
    return rows, th


# ----------------------------------------------------------------- HAKQN
def read_hakqn(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    rows, th, skipped = [], [], []
    R = list(wb['Nhaplieu_dokho'].iter_rows(values_only=True))
    for i, r in enumerate(R[1:], start=2):
        if not isinstance(r[0], datetime.datetime):
            continue
        htnx = r[19]
        if htnx == 'OFF':
            skipped.append(i)
            continue
        d = r[0].date()
        base = dict(ngay=d, ky=r[1], dot=str(r[17]).strip() if r[17] is not None else '', thRow=num(r[11]))
        go, xk = num(r[10]) or 0, num(r[15]) or 0
        if htnx == 'NK' and go:
            rows.append(mk('HAKQN', 'Nhaplieu_dokho', i, loai='SX', kho=r[20] or 'QC', ht='NTP', klGo=go,
                           m1u=num(r[2]), m1k=num(r[3]), m1=num(r[4]), m2u=num(r[5]), m2k=num(r[6]), m2=num(r[7]), dk=num(r[8]),
                           nkMT=num(r[13]), nkBD=num(r[14]), note='', **base))
        if xk:
            if htnx == 'NK':
                kho, dest = 'QC', r[21]
                htx = (r[18] or '').strip() if isinstance(r[18], str) else r[18]
            else:  # XK / XKTT: kho xuất ở cột 'Kho xuất', nơi nhận ở cột 'Kho nhập'
                kho, dest, htx = r[21] or 'QC', r[20], htnx
            rows.append(mk('HAKQN', 'Nhaplieu_dokho', i, loai='X', kho=kho, dest=dest, htGoc=htx, htnx=htnx, mt=xk, bdmt=num(r[16]), dk=num(r[9]),
                           note='', **base))
        elif htnx == 'NK' and not go and not xk:
            skipped.append(i)
    R = list(wb['Nhaplieu_tieuhao'].iter_rows(values_only=True))
    for r in R:
        if r[0] is None or r[1] is None or num(r[2]) is None:
            continue
        th.append({'thang': ky_norm(r[0]), 'dot': str(r[1]).strip(), 'tyLe': num(r[2])})
    return rows, th, skipped


if __name__ == '__main__':
    a, t = read_cnhak('cnhak.xlsx')
    print(len(a), len(t))
    b, t2, s = read_hakqn('hakqn.xlsx')
    print(len(b), len(t2), len(s))
