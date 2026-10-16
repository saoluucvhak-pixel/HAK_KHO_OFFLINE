from convert import *
b, th, sk = read_hakqn('hakqn.xlsx')
thm = {(t['thang'], t['dot']): t['tyLe'] for t in th}
agg = collections.defaultdict(lambda: [0.0]*4); rowth=0; notab=[]
for r in b:
    if r['loai']=='SX':
        agg[r['dot']][0]+=r['nkMT'] or 0; agg[r['dot']][1]+=r['nkBD'] or 0
        t=thm.get((ky_norm(r['ky']), r['dot']))
        if t is None: notab.append((r['src'],r['ky'],r['dot']))
    else: agg[r['dot']][2]+=r['mt']; agg[r['dot']][3]+=r['bdmt'] or 0
print('no TH table', len(notab), notab[:8])
wb=openpyxl.load_workbook('hakqn.xlsx',read_only=True,data_only=True)
for r in list(wb['Baocaokiemke'].iter_rows(values_only=True)):
    if r[0] and isinstance(r[0],str) and r[0].endswith('Total') or (r[0] and r[1] is None and isinstance(r[3],float)):
        print([round(c,2) if isinstance(c,float) else c for c in r[:9]])
for k,v in sorted(agg.items()): print(k,[round(x,2) for x in v], 'CL', round(v[0]-v[2],2), round(v[1]-v[3],2))
