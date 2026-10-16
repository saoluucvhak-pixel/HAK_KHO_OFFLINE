from convert import *
import openpyxl
a, th = read_cnhak('cnhak.xlsx')
thm = {(t['thang'], t['dot']): t['tyLe'] for t in th}
agg = collections.defaultdict(lambda: [0.0]*4)
miss=[]
for r in a:
    k=(r['dot'], r['kho'], r['ht'])
    if r['loai']=='SX':
        t=thm.get((ky_norm(r['ky']), r['dot']))
        if t is None: miss.append(r['src']); t=0
        mt=r['klGo']*(1-t); agg[k][0]+=mt; agg[k][1]+=mt*(r['dk'] or 0)
    elif r['loai']=='N': agg[k][0]+=r['mt'] or 0; agg[k][1]+=r['bdmt'] or 0
    else: agg[k][2]+=r['mt'] or 0; agg[k][3]+=r['bdmt'] or 0
print('TH missing', miss[:5], len(miss))
wb=openpyxl.load_workbook('cnhak.xlsx',read_only=True,data_only=True)
P={}
for r in list(wb['TH_NXT'].iter_rows(values_only=True))[1:]:
    if r[0] and r[1] and r[2]: P[(str(r[0]),r[1],r[2])]=[(r[3] or 0)+(r[5] or 0),(r[4] or 0)+(r[6] or 0),r[9] or 0,r[10] or 0]
bad=0
for k in sorted(set(P)|set(agg)):
    x=agg.get(k,[0]*4); y=P.get(k,[0]*4)
    if any(abs(x[i]-y[i])>0.01 for i in range(4)): bad+=1; print('DIFF',k,[round(v,2) for v in x],[round(v,2) for v in y])
print('keys',len(P),len(agg),'diff',bad)
