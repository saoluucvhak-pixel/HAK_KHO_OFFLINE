// Mô-đun: view-tong-quan. Build ghép vào app.js tại dấu «MODULE:view-tong-quan» (cùng phạm vi IIFE của app.js, đúng vị trí cũ nên thứ tự nạp không đổi).
// ================= VIEWS =================
const VIEWS = {};

// ---------- Tổng quan ----------
const TQ = { lo: '', ky: undefined }; // ky: kỳ (yyyy-MM) đang xem; undefined = kỳ mới nhất có phiếu; '' = mọi kỳ
// Kỳ mặc định của Tổng quan: lô đã chốt → tháng chốt; lô đang mở → tháng có phiếu gần nhất của lô; mọi lô → tháng hiện hành
function kyMacDinhTQ() {
  if (!TQ.lo) return todayISO().slice(0, 7);
  const lo = loOf(TQ.lo);
  if (lo && lo.trangThai === 'DONG' && lo.ngayDong) return lo.ngayDong.slice(0, 7);
  const ks = S.phieu.filter(p => !p.deleted && p.dot === TQ.lo && p.ngay).map(p => p.ngay.slice(0, 7)).sort();
  return ks.length ? ks[ks.length - 1] : todayISO().slice(0, 7);
}
VIEWS['tong-quan'] = {
  html() {
    if (TQ.lo && !loChoices().includes(TQ.lo)) TQ.lo = '';
    const RPf = TQ.lo ? RP().filter(p => p.dot === TQ.lo) : RP();
    const b = E.bckk(RPf, S.tieuHao), g = b.grand;
    // Kỳ: nhập sản xuất và xuất bán trong kỳ (theo tháng của ngày phiếu), cùng phạm vi lô đang chọn
    const kyList = [...new Set(RP().filter(p => !p.deleted && p.ngay).map(p => p.ngay.slice(0, 7)))].sort().reverse();
    // Kỳ mặc định: lô đã chốt → tháng ngày chốt (không chọn được); lô đang mở → tháng gần nhất của lô; mọi lô → tháng hiện hành
    const loTq = TQ.lo ? loOf(TQ.lo) : null, kyKhoa = !!(loTq && loTq.trangThai === 'DONG' && loTq.ngayDong);
    if (kyKhoa) TQ.ky = loTq.ngayDong.slice(0, 7);
    else if (TQ.ky === undefined) TQ.ky = kyMacDinhTQ();
    const kyOpts = [...new Set([...kyList, TQ.ky].filter(Boolean))].sort().reverse();
    const kyLoc = TQ.ky ? RPf.filter(p => p.ngay && p.ngay.startsWith(TQ.ky)) : RPf, thmK = E.thMap(S.tieuHao);
    const sxK = kyLoc.filter(p => p.loai === 'SX' && E.isActive(p)).reduce((a, p) => { const c = E.calc(p, thmK); a.mt += c.sMT; a.bd += c.sBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const xbK = kyLoc.filter(p => p.loai === 'XK' && E.isActive(p) && !p.canBang && nhomHT(p.hinhThuc) === 'XUAT_BAN').reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.calc(p, thmK).xBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    // Hao hụt bãi = phần tiêu hao trên gỗ nguyên liệu (klGo × tỷ lệ tiêu hao); hao hụt vận chuyển = phiếu HH lập từ định mức bốc xếp
    const haoBai = kyLoc.filter(p => p.loai === 'SX' && E.isActive(p)).reduce((a, p) => { const th = thmK.get(`${p.ky}|${p.dot}`); if (th == null) return a; const mt = (p.klGo || 0) * th; a.mt += mt; a.bd += mt * (p.doKho || 0); a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const haoVC = kyLoc.filter(p => p.loai === 'XK' && E.isActive(p) && (p.hinhThuc === 'HH' || p.nguon === 'HAO_HUT_VC')).reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.effBdmt(p) || 0; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    // Xuất trung chuyển: đúng nhóm "Xuất trung chuyển" của danh sách phiếu (trung chuyển nội bộ / trung chuyển xuất bán)
    const xtcK = kyLoc.filter(p => p.loai === 'XK' && E.isActive(p) && kieuOf(p) === 'Xuất trung chuyển').reduce((a, p) => { a.mt += p.mt || 0; a.bd += E.calc(p, thmK).xBD; a.n++; return a; }, { mt: 0, bd: 0, n: 0 });
    const kyTen = TQ.ky ? `${TQ.ky.slice(5)}/${TQ.ky.slice(0, 4)}` : 'mọi kỳ';
    const pIdLo = TQ.lo ? new Set(RPf.map(p => p.id)) : null;
    const iss = openIssues().filter(i => !pIdLo || (i.id && pIdLo.has(i.id))), cao = iss.filter(i => i.level === 'CAO').length;
    const kk = TQ.lo ? null : latestKiemKe();
    // Lô đã có kết quả kiểm kê (KQL): lệch = hao hụt thực của lô, cộng các kho; dương = hao hụt
    const kkLo = TQ.lo ? S.danhMuc.kho.filter(k => k.active).map(k => haoHutLo(TQ.lo, k.ma)).filter(r => r && r.kiemKe) : [];
    const lech = kk ? g.clBD - kk.total : kkLo.length ? kkLo.reduce((a, r) => a + r.hh, 0) : null;
    const maxAbs = Math.max(1, ...b.groups.flatMap(x => x.kids.map(k => Math.abs(k.clBD))));
    const bar = v => { const w = Math.min(50, Math.abs(v) / maxAbs * 50); return `<div class="bar"><i class="${v < 0 ? 'n' : 'p'}" style="width:${w}%"></i></div>`; };
    const rb = E.runningBalance(RPf, S.tieuHao);
    const top = iss.slice(0, 6), m = byId();
    const flow = E.dongChayHangHoa ? E.dongChayHangHoa(RPf, S.tieuHao, { dot: TQ.lo, cfg: cfg() }) : null;
    const flowHtml = flow ? `
      <div class="panel" style="margin-top:16px"><header><h2>Dòng chảy hàng hóa & Cân đối chuỗi cung ứng (Sankey Flow)</h2><span class="hint">Toàn bộ đường đi từ Gỗ nguyên liệu → Sản xuất dăm → Kho Nhà Máy → Trung chuyển → Cảng & Xuất bán tàu</span></header>
        <div class="pad" style="overflow-x:auto">
          <div style="display:flex;align-items:center;gap:12px;min-width:780px;padding:12px 6px">
            <div style="flex:1;background:var(--bg-box);border:1px solid var(--border);border-radius:6px;padding:10px;text-align:center">
              <span class="muted" style="font-size:12px;display:block">1. Gỗ nhập bãi</span>
              <b style="font-size:16px;color:var(--pri)">${f2(flow.summary.goNhap)}</b> <small>tấn tươi</small>
              <div class="muted" style="font-size:11px;margin-top:4px">Tiêu hao bãi: -${f2(flow.summary.haoBai)} t</div>
            </div>
            <div style="font-size:20px;color:var(--text-muted)">➔</div>
            <div style="flex:1;background:var(--bg-box);border:1px solid var(--border);border-radius:6px;padding:10px;text-align:center">
              <span class="muted" style="font-size:12px;display:block">2. Sản xuất Dăm</span>
              <b style="font-size:16px">${f2(flow.summary.damSanXuatMT)}</b> <small>MT</small>
              <div class="muted" style="font-size:11px;margin-top:4px">${f2(flow.summary.damSanXuatBD)} BDMT</div>
            </div>
            <div style="font-size:20px;color:var(--text-muted)">➔</div>
            <div style="flex:1;background:var(--bg-box);border:1px solid var(--border);border-radius:6px;padding:10px;text-align:center">
              <span class="muted" style="font-size:12px;display:block">3. Kho Nhà Máy</span>
              <b style="font-size:16px;color:var(--pos)">Tồn: ${f2(flow.summary.tonKhoNhaMayMT)}</b> <small>MT</small>
              <div class="muted" style="font-size:11px;margin-top:4px">Đã chuyển đi: ${f2(flow.summary.ttNhaMayDenCangMT)} MT</div>
            </div>
            <div style="font-size:20px;color:var(--text-muted)">➔</div>
            <div style="flex:1;background:var(--bg-box);border:1px solid var(--border);border-radius:6px;padding:10px;text-align:center">
              <span class="muted" style="font-size:12px;display:block">4. Kho Cảng (TS/DQ)</span>
              <b style="font-size:16px;color:var(--info)">Tồn: ${f2(flow.summary.tonKhoCangMT)}</b> <small>MT</small>
              <div class="muted" style="font-size:11px;margin-top:4px">Hao VC: -${f2(flow.summary.haoVanChuyenBD)} BDMT</div>
            </div>
            <div style="font-size:20px;color:var(--text-muted)">➔</div>
            <div style="flex:1;background:var(--bg-box);border:1px solid var(--border);border-radius:6px;padding:10px;text-align:center">
              <span class="muted" style="font-size:12px;display:block">5. Xuất bán tàu</span>
              <b style="font-size:16px;color:var(--neg)">${f2(flow.summary.xuatBanTauMT)}</b> <small>MT</small>
              <div class="muted" style="font-size:11px;margin-top:4px">${f2(flow.summary.xuatBanTauBD)} BDMT</div>
            </div>
          </div>
        </div>
      </div>
    ` : '';

    return `
    <div class="panel"><div class="bar-f"><label>Lô <select id="tq_lo"><option value="">Mọi lô</option>${loChoices().map(l => `<option ${l === TQ.lo ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label>Kỳ <select id="tq_ky" ${kyKhoa ? 'disabled title="Lô đã chốt: kỳ là tháng chốt lô"' : ''}>${kyOpts.map(k => `<option value="${k}" ${k === TQ.ky ? 'selected' : ''}>${k.slice(5)}/${k.slice(0, 4)}</option>`).join('')}<option value="" ${TQ.ky === '' ? 'selected' : ''}>Mọi kỳ</option></select></label><span class="muted" style="font-size:12.5px">${TQ.lo ? `Đang xem riêng lô ${esc(TQ.lo)}: tồn, cân kho, tồn lũy kế, hàng tồn lâu và nghi vấn chỉ tính phiếu của lô này.` : 'Chọn một lô để xem tổng quan riêng cho lô đó.'}</span><button class="btn pri sm" id="btn_xuat_executive" style="margin-left:auto" title="Xuất trọn gói Báo cáo Quản trị (Tổng quan KPI, NXT Kho, Dòng chảy Sankey và Radar đối soát)">📦 Xuất gói Báo cáo Quản trị (Excel)</button></div></div>
    <div class="ledger">
      <div><small>Tồn sổ BDMT</small><strong class="${sgn(g.clBD)}">${f2(g.clBD)}</strong><em>Nhập ${f2(g.tnBD)} · Xuất ${f2(g.xBD)}</em></div>
      <div><small>Tồn sổ MT</small><strong class="${sgn(g.clMT)}">${f2(g.clMT)}</strong><em>Nhập ${f2(g.tnMT)} · Xuất ${f2(g.xMT)}</em></div>
      <div><small>Nhập sản xuất trong kỳ (${kyTen})</small><strong>${f2(sxK.mt)} MT</strong><em>BDMT ${f2(sxK.bd)} · ${sxK.n} phiếu</em></div>
      <div><small>Xuất bán trong kỳ (${kyTen})</small><strong>${f2(xbK.mt)} MT</strong><em>BDMT ${f2(xbK.bd)} · ${xbK.n} phiếu</em></div>
      <div><small>Xuất trung chuyển trong kỳ (${kyTen})</small><strong>${f2(xtcK.mt)} MT</strong><em>BDMT ${f2(xtcK.bd)} · ${xtcK.n} phiếu</em></div>
      <div><small>Hao hụt bãi trong kỳ (${kyTen})</small><strong>${f2(haoBai.mt)} MT</strong><em>BDMT ${f2(haoBai.bd)} · ${haoBai.n} phiếu nhập SX</em></div>
      <div><small>Hao hụt vận chuyển trong kỳ (${kyTen})</small><strong>${f2(haoVC.mt)} MT</strong><em>BDMT ${f2(haoVC.bd)} · ${haoVC.n} phiếu HH</em></div>
      <div><small>Lệch so với kiểm kê (BDMT)</small><strong class="${lech == null ? 'muted' : sgn(-Math.abs(lech))}" ${lech == null ? 'style="font-size:19px"' : ''}>${lech == null ? (TQ.lo ? 'Lô chưa kiểm kê' : 'Chưa kiểm kê') : f2(lech)}</strong><em>${kk ? `Kiểm kê ${dVN(kk.ngay)}: ${f2(kk.total)}` : kkLo.length ? `Kiểm kê lô ${dVN(kkLo.map(r => r.kqNgay).sort().pop())} · các kho cộng lại` : TQ.lo ? 'Lô này chưa có kết quả kiểm kê (KQL)' : '<a href="#kiem-ke">Nhập biên bản kiểm kê</a>'}</em></div>
      <div><small>Hàng tồn lâu (trên ${cfg().tonLauNgay || 60} ngày)</small>${(() => { const lim = new Date(Date.now() - (cfg().tonLauNgay || 60) * 864e5).toISOString().slice(0, 10); let m = 0, b = 0; const ks = new Set(); for (const k of RS().kho.values()) for (const l of k.q) if (l.ngay < lim && (!TQ.lo || l.dot === TQ.lo)) { m += l.mt; b += l.bd; ks.add(k.kho); } return `<strong class="${b > 0.5 ? 'neg' : ''}">${f2(b)}</strong><em>BDMT · ${f2(m)} MT${ks.size ? ' · kho ' + [...ks].join(', ') : ''}</em>`; })()}</div>
      <div><small>Nghi vấn chưa xem xét</small><strong class="${cao ? 'neg' : ''}">${iss.length}</strong><em>${cao} mức cao · <a href="#nghi-van">xem danh sách</a></em></div>
    </div>
    ${flowHtml}
    <div class="panel"><header><h2>Cân kho theo đợt và kho</h2><span class="hint">Chênh lệch = tổng nhập (TT + SX sau tiêu hao) − xuất. Vạch giữa là 0.</span></header>
      <table class="scale">${b.groups.map(gr => `
        <tr class="grp"><td>Đợt ${esc(gr.key)}</td><td class="num">${f2(gr.total.clMT)} MT</td><td></td><td class="num big ${sgn(gr.total.clBD)}">${f2(gr.total.clBD)}</td><td class="muted">BDMT</td></tr>` +
        gr.kids.map(k => `<tr class="kid"><td class="kid-l">${esc(k.key)}</td><td class="num muted">${f2(k.clMT)} MT</td><td style="width:40%">${bar(k.clBD)}</td><td class="num big ${sgn(k.clBD)}">${f2(k.clBD)}</td><td class="muted">BDMT</td></tr>`).join('')).join('')}
      </table></div>
    <div class="grid2">
      <div class="panel"><header><h2>Tồn BDMT lũy kế theo kho</h2></header><div class="pad">${rb.map(s => spark(s)).join('')}</div></div>
      <div class="panel"><header><h2>Cần xem trước</h2><a class="btn sm" href="#nghi-van">Tất cả</a></header>
        <table class="g compact"><tbody>${top.map(i => { const p = m.get(i.id); return `<tr class="${p ? 'click' : ''}" data-id="${i.id || ''}"><td><span class="lv ${i.level}">${LV[i.level]}</span></td><td>${p ? `${LOAI[p.loai]} · ${dVN(p.ngay)}` : ''}</td><td class="wrap">${esc(i.msg)}</td></tr>`; }).join('') || '<tr><td class="empty">Không có nghi vấn.</td></tr>'}</tbody></table>
      </div>
    </div>`;
  },
  bind() { bindRowOpen(); const f = $('#tq_lo'); if (f) f.onchange = e => { TQ.lo = e.target.value; TQ.ky = undefined; render(); }; const fk = $('#tq_ky'); if (fk) fk.onchange = e => { TQ.ky = e.target.value; render(); }; const bx = $('#btn_xuat_executive'); if (bx) bx.onclick = () => exportExcel('executive'); },
};
function spark(s) {
  const pts = s.series; if (pts.length < 2) return '';
  const W = 560, H = 110, xs = pts.map(p => Date.parse(p.ngay)), ys = pts.map(p => p.bd);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...ys), y1 = Math.max(0, ...ys);
  const X = x => 4 + (x - x0) / (x1 - x0 || 1) * (W - 8), Y = y => 6 + (y1 - y) / (y1 - y0 || 1) * (H - 12);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(Date.parse(p.ngay)).toFixed(1)},${Y(p.bd).toFixed(1)}`).join('');
  return `<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between"><b>${esc(s.kho)}</b><span class="num ${sgn(s.bd)}">${f2(s.bd)} BDMT · thấp nhất ${f2(s.minBD)}</span></div>
  <svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Tồn BDMT lũy kế kho ${esc(s.kho)}">
  <line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-dasharray="3 3" opacity=".35"/>
  <path d="${d}" fill="none" stroke="var(--accent)" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>
  <div class="muted" style="display:flex;justify-content:space-between;font-size:12px"><span>${pts[0].ngay}</span><span>${pts[pts.length - 1].ngay}</span></div></div>`;
}
function latestKiemKe() {
  if (!S.kiemKe.length) return null;
  const ngay = S.kiemKe.map(k => k.ngay).sort().pop();
  const rows = S.kiemKe.filter(k => k.ngay === ngay);
  return { ngay, rows, total: rows.reduce((s, k) => s + (k.bdmt || 0), 0) };
}
