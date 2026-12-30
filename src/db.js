// Lưu trữ SQLite (sql.js – WebAssembly, không cần module native) vào file trên đĩa
'use strict';
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const SL = require('./saoluu');
const { ghiNguyenTu, doiTenBen } = require('./ghi-an-toan');
const QG = require('./quyen-ghi');

const SCHEMA_VERSION = 2;
const BACKUP_DAILY_KEEP = 60;   // bản sao lưu tự động theo ngày (kho-YYYY-MM-DD.sqlite): 60 ngày gần nhất
const BACKUP_MANUAL_KEEP = 30;  // bản bấm "Sao lưu ngay" / trước khi tách lô (kho-YYYY-MM-DD-giờ.sqlite): nhóm RIÊNG, không đẩy bản theo ngày ra
const BACKUP_SAFETY_KEEP = 30;  // bản "kho-truoc-*": trước xóa / nhập hàng loạt, ghi toàn bộ
const BACKUP_UPGRADE_KEEP = 10; // bản "kho-truoc-app-*", "kho-truoc-v*": trước khi nâng cấp phần mềm / lược đồ
const BACKUP_RESTORE_KEEP = 20; // bản "kho-truoc-khoi-phuc*": dữ liệu ngay trước mỗi lần khôi phục
// Nhóm xoay vòng của một tệp sao lưu (null = không bao giờ tự xóa, VD bản chốt năm kho-nam-YYYY).
const nhomSaoLuu = n => /^kho-\d{4}-\d{2}-\d{2}\.sqlite$/.test(n) ? 'ngay'
  : /^kho-\d{4}-\d{2}-\d{2}-\d+/.test(n) ? 'thuCong'
  : /^kho-truoc-(app-|v\d)/.test(n) ? 'nangCap'
  : n.startsWith('kho-truoc-khoi-phuc') ? 'khoiPhuc'
  : n.startsWith('kho-truoc-') ? 'anToan' : null;
const GIU_SAO_LUU = { ngay: BACKUP_DAILY_KEEP, thuCong: BACKUP_MANUAL_KEEP, anToan: BACKUP_SAFETY_KEEP, nangCap: BACKUP_UPGRADE_KEEP, khoiPhuc: BACKUP_RESTORE_KEEP };
const BULK_DEL = 20;            // xóa từ ngần này dòng trở lên trong một lần ghi → sao lưu trước
const BULK_UP = 300;            // thêm / sửa từ ngần này dòng trở lên trong một lần ghi → sao lưu trước
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localStamp = (d = new Date()) => localDay(d) + '-' + [d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join('') + String(d.getMilliseconds()).padStart(3, '0');
const LOG_IN_MEMORY = 3000;   // giao diện chỉ nạp 3.000 dòng nhật ký mới nhất; CSDL giữ toàn bộ
const TABLES = {
  phieu: { key: 'id', cols: ['id', 'loai', 'ngay', 'ky', 'dot', 'hinhThuc', 'kho', 'mt', 'doKho', 'bdmt', 'bdmtTay', 'klGo', 'trangThai', 'deleted', 'deletedReason', 'ghiChu', 'nguon', 'canIds', 'src', 'version', 'createdAt', 'updatedAt',
    // v2: đưa các trường nghiệp vụ từ cột JSON extra lên cột thật
    'doKhoTheo', 'pairId', 'daoCua', 'daHuy', 'doiTac', 'canDoiId', 'canDoiTcId', 'slTay', 'createdBy', 'lyDo', 'thamChieu'] },
  can_xe: { key: 'id', cols: ['id', 'tram', 'soPhieu', 'ngay', 'ngay1', 'gio1', 'ngay2', 'gio2', 'bienSo', 'can1', 'can2', 'kl', 'kieuCan', 'loaiHang', 'khachHang', 'nguonGoc', 'khoHang', 'ghiChu', 'nhom', 'phieuIds', 'boQua', 'src', 'importedAt'] },
  tieu_hao: { key: null, cols: ['thang', 'dot', 'tyLe'] },
  kiem_ke: { key: 'id', cols: ['id', 'ngay', 'kho', 'bdmt', 'mt', 'nguoi', 'ghiChu'] },
  snapshot: { key: 'id', cols: ['id', 'ten', 'createdAt', 'source', 'data'] },
  audit_log: { key: null, cols: ['at', 'action', 'refId', 'detail'] },
};
const STATE_OF = { phieu: 'phieu', can_xe: 'canXe', tieu_hao: 'tieuHao', kiem_ke: 'kiemKe', snapshot: 'snapshots', audit_log: 'log' };
const META_KEYS = ['cfg', 'canMap', 'reviewed', 'theme', 'source', 'company', 'danhMuc', 'users', 'currentUser', 'xacNhanMuon', 'canDoiKhop', 'pivotViews', 'buTruMuon', 'khoaSo', 'luuTru', 'luuTruChoDon', 'luuTruGopChoDon', 'luuTruInfo', 'canTemplates', 'canDefaultTemplate', 'canImportBatches', 'chotDa'];
const snake = c => c.replace(/[A-Z]/g, m => '_' + m.toLowerCase());
const JSON_COLS = new Set(['canIds', 'phieuIds', 'src', 'data']);
const BOOL_COLS = new Set(['bdmtTay', 'deleted', 'boQua', 'daHuy', 'slTay']);

class Store {
  constructor(dir, fileName, opt) {
    this.dir = dir;
    this.file = path.join(dir, fileName || 'kho.sqlite');
    this.backupDir = path.join(dir, 'backups');
    this.archive = !!(opt && opt.archive);
    fs.mkdirSync(this.archive ? dir : this.backupDir, { recursive: true });
    this.lastSaved = null;
  }
  async open(version) {
    const wasm = require.resolve('sql.js/dist/sql-wasm.wasm');
    this.SQL = await initSqlJs({ wasmBinary: fs.readFileSync(wasm) });
    this.recovered = null;
    if (fs.existsSync(this.file)) {
      const buf = fs.readFileSync(this.file), chk = this.inspect(buf);
      // File hỏng: KHÔNG tự đổi file, KHÔNG tự mở dữ liệu trống – báo lên để người dùng chọn cách phục hồi (xem recover)
      if (!chk.ok) throw this.corruptError('hong', chk.reason);
      this.db = new this.SQL.Database(buf);
    } else if (!this.archive && this.listBackups().length) {
      // Không thấy file dữ liệu nhưng có bản sao lưu: không âm thầm tạo dữ liệu trống
      throw this.corruptError('mat', 'Không thấy file ' + path.basename(this.file));
    } else this.db = new this.SQL.Database();
    this.checkSchema(this.schemaVersion());
    if (version) this.prepareUpgrade(version);
    this.migrate();
  }
  prepareUpgrade(version) {
    if (this.archive || !fs.existsSync(this.file)) return null;
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Phiên bản nâng cấp không hợp lệ');
    const target = path.join(this.backupDir, 'kho-truoc-app-' + version + '.sqlite');
    if (fs.existsSync(target)) {
      if (!this.inspect(fs.readFileSync(target)).ok) throw new Error('Bản sao lưu nâng cấp không đọc được: ' + target);
      return target;
    }
    fs.copyFileSync(this.file, target, fs.constants.COPYFILE_EXCL);
    if (!this.inspect(fs.readFileSync(target)).ok) throw new Error('Không xác minh được bản sao lưu nâng cấp: ' + target);
    return target;
  }
  // Kiểm tra một bản CSDL (Buffer): mở được, integrity_check = ok; trả về số phiếu nếu đọc được
  inspect(buf) {
    // tệp 0 byte KHÔNG phải cơ sở dữ liệu hợp lệ (sql.js mở nó như CSDL trống → sẽ âm thầm thay dữ liệu bằng bản trắng)
    if (!buf || !buf.length) return { ok: false, reason: 'tệp rỗng (0 byte)' };
    let d = null;
    try {
      d = new this.SQL.Database(buf);
      const ic = d.exec('PRAGMA integrity_check');
      const ok = ic[0] && ic[0].values.length === 1 && ic[0].values[0][0] === 'ok';
      if (!ok) return { ok: false, reason: 'integrity_check: ' + JSON.stringify(ic[0] ? ic[0].values.slice(0, 3) : ic) };
      let phieu = null; try { phieu = d.exec('SELECT COUNT(*) FROM phieu')[0].values[0][0]; } catch (e) { /* bản trống / chưa có bảng */ }
      return { ok: true, phieu, schema: this.schemaVersion(d) };
    } catch (e) { return { ok: false, reason: e.message }; }
    finally { try { d && d.close(); } catch (e) { /* bỏ qua */ } }
  }
  // Các bản sao lưu đọc được, mới → cũ (tối đa max bản)
  validBackups(max = 10) {
    const out = [];
    for (const b of this.listBackups()) {
      if (out.length >= max) break;
      let r; try { r = this.inspect(fs.readFileSync(path.join(this.backupDir, b.name))); } catch (e) { r = { ok: false }; }
      if (r.ok && r.schema <= SCHEMA_VERSION) out.push(Object.assign({}, b, { phieu: r.phieu }));
    }
    return out;
  }
  corruptError(kind, reason) {
    const e = new Error(kind === 'mat' ? 'Không thấy file dữ liệu: ' + reason : 'File dữ liệu bị hỏng: ' + reason);
    e.code = 'DB_HONG'; e.kind = kind; e.reason = reason; e.file = this.file; e.backups = this.validBackups(10);
    return e;
  }
  // Phục hồi có kiểm soát sau open() báo DB_HONG: name = tên bản sao lưu (đã kiểm tra đọc được), hoặc null = bắt đầu dữ liệu trống.
  // File hỏng được đổi tên giữ lại (.hong-<giờ>), không bao giờ xóa.
  recover(name) {
    let buf = null;
    if (name) {
      const src = path.join(this.backupDir, path.basename(name));
      if (!fs.existsSync(src)) throw new Error('Không tìm thấy bản sao lưu ' + name);
      buf = fs.readFileSync(src);
      const r = this.inspect(buf); if (!r.ok) throw new Error('Bản sao lưu không đọc được: ' + r.reason);
      this.checkSchema(r.schema);
    }
    let bad = null;
    if (fs.existsSync(this.file)) { bad = this.file + '.hong-' + Date.now(); fs.renameSync(this.file, bad); }
    if (buf) { fs.writeFileSync(this.file, buf); this.db = new this.SQL.Database(buf); } else this.db = new this.SQL.Database();
    this.recovered = { bad, from: name ? path.basename(name) : null };
    this.migrate(); this.flush();
    return this.recovered;
  }
  schemaVersion(db = this.db) { try { const r = db.exec(`SELECT value FROM meta WHERE key = 'schema_version'`); return r[0] ? +r[0].values[0][0] : 0; } catch (e) { return 0; } }
  checkSchema(version) {
    if (version > SCHEMA_VERSION) throw new Error(`Cơ sở dữ liệu dùng schema v${version}. Hãy mở bằng phiên bản ứng dụng mới hơn (bản này hỗ trợ đến v${SCHEMA_VERSION}).`);
  }
  migrate() {
    const d = this.db, from = this.schemaVersion();
    this.checkSchema(from);
    d.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`);
    for (const [t, def] of Object.entries(TABLES)) {
      const cols = def.cols.map(c => `${snake(c)} ${c === def.key ? 'TEXT PRIMARY KEY' : ''}`).join(', ');
      d.exec(`CREATE TABLE IF NOT EXISTS ${t} (${def.key ? '' : 'seq INTEGER PRIMARY KEY AUTOINCREMENT, '}${cols}, extra TEXT)`);
      // thêm cột mới cho bảng đã có (nâng cấp schema), không mất dữ liệu cũ
      const have = new Set((d.exec(`PRAGMA table_info(${t})`)[0] || { values: [] }).values.map(r => r[1]));
      def.cols.forEach(c => { if (!have.has(snake(c))) d.exec(`ALTER TABLE ${t} ADD COLUMN ${snake(c)}`); });
    }
    d.exec(`CREATE INDEX IF NOT EXISTS ix_phieu_ngay ON phieu(kho, ngay)`);
    d.exec(`CREATE INDEX IF NOT EXISTS ix_phieu_lo ON phieu(dot, kho, ngay)`);
    d.exec(`CREATE INDEX IF NOT EXISTS ix_phieu_ht ON phieu(hinh_thuc, ngay)`);
    d.exec(`CREATE INDEX IF NOT EXISTS ix_phieu_doitac ON phieu(doi_tac)`);
    d.exec(`CREATE INDEX IF NOT EXISTS ix_can_so ON can_xe(tram, so_phieu)`);
    d.exec(`CREATE INDEX IF NOT EXISTS ix_can_ngay ON can_xe(ngay)`);
    if (from && from < SCHEMA_VERSION && fs.existsSync(this.file)) {
      // nâng cấp dữ liệu cũ: sao lưu trước, ghi lại để các trường lên cột thật, đối chiếu số dòng + tổng MT
      const bak = path.join(this.backupDir, `kho-truoc-v${SCHEMA_VERSION}-${Date.now()}.sqlite`);
      fs.copyFileSync(this.file, bak);
      const before = this.load(), chk = st => ({ n: (st.phieu || []).length, mt: (st.phieu || []).reduce((a, p) => a + (+p.mt || 0), 0), can: (st.canXe || []).length, kl: (st.canXe || []).reduce((a, t) => a + (+t.kl || 0), 0), log: (st.log || []).length });
      this.save(before, { noBackup: true });
      const a = chk(before), b = chk(this.load());
      if (a.n !== b.n || a.can !== b.can || Math.abs(a.mt - b.mt) > 1e-6 || Math.abs(a.kl - b.kl) > 1e-6) {
        this.db = new this.SQL.Database(fs.readFileSync(bak)); this.flush();
        throw new Error(`Nâng cấp dữ liệu v${from}→v${SCHEMA_VERSION} không khớp (${JSON.stringify(a)} ≠ ${JSON.stringify(b)}); đã giữ nguyên dữ liệu cũ.`);
      }
      this.migrated = { from, to: SCHEMA_VERSION, backup: path.basename(bak), check: a };
    }
    d.run(`INSERT OR REPLACE INTO meta VALUES ('schema_version', ?)`, [String(SCHEMA_VERSION)]);
    if (this.migrated && !this.archive) this.flush();   // ghi dấu schema mới xuống đĩa ngay: nếu không, lần mở sau nâng cấp lại từ v1 và tạo thêm một bản sao lưu
  }
  load() {
    const st = {};
    const meta = {};
    const r = this.db.exec('SELECT key, value FROM meta');
    if (r[0]) r[0].values.forEach(([k, v]) => (meta[k] = v));
    META_KEYS.forEach(k => { if (meta[k] != null) { try { st[k] = JSON.parse(meta[k]); } catch (e) {} } });
    for (const [t, def] of Object.entries(TABLES)) {
      const res = this.db.exec(t === 'audit_log'
        ? `SELECT * FROM (SELECT ${def.cols.map(snake).join(', ')}, extra, seq FROM ${t} ORDER BY seq DESC LIMIT ${LOG_IN_MEMORY}) ORDER BY seq`
        : `SELECT ${def.cols.map(snake).join(', ')}, extra FROM ${t} ${def.key ? '' : 'ORDER BY seq'}`);
      st[STATE_OF[t]] = res[0] ? res[0].values.map(row => {
        const o = {};
        def.cols.forEach((c, i) => {
          let v = row[i];
          if (v == null) return;
          if (JSON_COLS.has(c)) { try { v = JSON.parse(v); } catch (e) {} }
          else if (BOOL_COLS.has(c)) v = !!v;
          o[c] = v;
        });
        const ex = row[def.cols.length];
        if (ex) { try { Object.assign(o, JSON.parse(ex)); } catch (e) {} }
        if (t === 'snapshot' && o.data) { Object.assign(o, o.data); delete o.data; }
        if (t === 'audit_log') { o.id = o.refId; delete o.refId; }
        return o;
      }) : [];
    }
    // log lưu theo thứ tự cũ → mới, giao diện dùng mới → cũ
    st.log = (st.log || []).reverse();
    st._meta = { file: this.file, savedAt: meta.saved_at || null, recovered: this.recovered || null, migrated: this.migrated || null, schema: SCHEMA_VERSION, logTotal: (this.db.exec('SELECT COUNT(*) FROM audit_log')[0] || { values: [[0]] }).values[0][0] };
    return st;
  }
  rowValues(t, def, o) {
    const extra = {};
    Object.keys(o).forEach(k => { if (!def.cols.includes(k) && o[k] !== undefined && !(t === 'audit_log' && k === 'id')) extra[k] = o[k]; });
    const vals = def.cols.map(c => {
      const v = o[c];
      if (v == null) return null;
      if (JSON_COLS.has(c)) return JSON.stringify(v);
      if (BOOL_COLS.has(c)) return v ? 1 : 0;
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    });
    vals.push(Object.keys(extra).length ? JSON.stringify(extra) : null);
    return vals;
  }
  // Ghi theo thay đổi: chỉ các dòng thêm / sửa / xóa và khóa meta đổi; nhật ký chỉ thêm (không cắt)
  applyDelta(dl) {
    if (!dl || typeof dl !== 'object') throw new Error('delta không hợp lệ');
    const d = this.db;
    // kiểm tra trước khi ghi: dòng có khóa phải có id (SQLite cho phép khóa NULL ở cột TEXT PRIMARY KEY)
    let nDel = 0, nUp = 0;
    for (const [t, ch] of Object.entries(dl.tables || {})) {
      const def = TABLES[t]; if (!def || !ch) continue;
      if (def.key) {
        (ch.upsert || []).forEach(o => { if (!o || o[def.key] == null || o[def.key] === '') throw new Error(`Dòng ${t} thiếu ${def.key} – không ghi.`); });
        nDel += (ch.del || []).length; nUp += (ch.upsert || []).length;
      }
    }
    if (nDel >= BULK_DEL) this.requireSafetyBackup('xoa-hang-loat');
    else if (nUp >= BULK_UP) this.requireSafetyBackup('nhap-lon');
    let lockedRejected = [];
    if (dl.meta && Object.prototype.hasOwnProperty.call(dl.meta, 'company')) {
      const g = this.guardLockedCompany(dl.meta.company);
      if (g) { dl = Object.assign({}, dl, { meta: Object.assign({}, dl.meta, { company: g.value }) }); lockedRejected = g.rejected; }
    }
    d.exec('BEGIN');
    try {
      Object.entries(dl.meta || {}).forEach(([k, v]) => { if (META_KEYS.includes(k)) d.run('INSERT OR REPLACE INTO meta VALUES (?, ?)', [k, JSON.stringify(v == null ? null : v)]); });
      d.run(`INSERT OR REPLACE INTO meta VALUES ('saved_at', ?)`, [new Date().toISOString()]);
      for (const [t, ch] of Object.entries(dl.tables || {})) {
        const def = TABLES[t]; if (!def) continue;
        const ins = d.prepare(`INSERT OR REPLACE INTO ${t} (${def.cols.map(snake).join(', ')}, extra) VALUES (${def.cols.map(() => '?').join(', ')}, ?)`);
        if (def.key) {
          (ch.del || []).forEach(id => d.run(`DELETE FROM ${t} WHERE ${snake(def.key)} = ?`, [id]));
          (ch.upsert || []).forEach(o => { if (t === 'snapshot') o = { id: o.id, ten: o.ten, createdAt: o.createdAt, source: o.source, data: { phieu: o.phieu, tieuHao: o.tieuHao } }; ins.run(this.rowValues(t, def, o)); });
        } else if (t === 'audit_log') {
          (ch.append || []).forEach(l => ins.run(this.rowValues(t, def, Object.assign({}, l, { refId: l.id, id: undefined }))));
        } else if (ch.replace) {
          d.exec(`DELETE FROM ${t}`); ch.replace.forEach(o => ins.run(this.rowValues(t, def, o)));
        }
        ins.free();
      }
      this._auditLockedRejected(d, lockedRejected);
      d.exec('COMMIT');
    } catch (e) { d.exec('ROLLBACK'); throw e; }
    this.flushOrReload();
    this.lastSaved = new Date();
    this.dailyBackup();
    return this.lastSaved.toISOString();
  }
  save(st, opt) {
    const d = this.db;
    if (!this.archive) {
      // Ghi toàn bộ thay thế mọi dòng: từ chối khi trạng thái gửi lên rỗng mà CSDL đang có phiếu (lỗi giao diện sẽ xóa sạch dữ liệu)
      const cur = +(d.exec('SELECT COUNT(*) FROM phieu')[0] || { values: [[0]] }).values[0][0], inc = (st.phieu || []).length;
      if (cur > 0 && inc === 0 && !(opt && opt.allowEmpty)) throw new Error(`Từ chối ghi: dữ liệu gửi lên không có phiếu nào trong khi CSDL đang có ${cur} phiếu.`);
      if (cur > 0 && Math.abs(inc - cur) >= Math.max(BULK_DEL, cur * 0.1)) this.requireSafetyBackup('ghi-toan-bo');
    }
    const lockedCo = this.guardLockedCompany(st.company);
    if (lockedCo) st = Object.assign({}, st, { company: lockedCo.value });
    d.exec('BEGIN');
    try {
      for (const k of META_KEYS) d.run('INSERT OR REPLACE INTO meta VALUES (?, ?)', [k, JSON.stringify(st[k] == null ? null : st[k])]);
      const now = new Date().toISOString();
      d.run(`INSERT OR REPLACE INTO meta VALUES ('saved_at', ?)`, [now]);
      for (const [t, def] of Object.entries(TABLES)) {
        // nhật ký chỉ thêm qua applyDelta; ghi toàn bộ không xóa lịch sử (bộ nhớ chỉ giữ 3.000 dòng mới nhất)
        if (t === 'audit_log' && !(opt && opt.replaceLog) && (d.exec('SELECT COUNT(*) FROM audit_log')[0] || { values: [[0]] }).values[0][0] > 0) continue;
        d.exec(`DELETE FROM ${t}`);
        let rows = st[STATE_OF[t]] || [];
        if (t === 'audit_log') rows = rows.slice().reverse().map(l => Object.assign({}, l, { refId: l.id, id: undefined }));
        if (t === 'snapshot') rows = rows.map(s => ({ id: s.id, ten: s.ten, createdAt: s.createdAt, source: s.source, data: { phieu: s.phieu, tieuHao: s.tieuHao } }));
        const stmt = d.prepare(`INSERT INTO ${t} (${def.cols.map(snake).join(', ')}, extra) VALUES (${def.cols.map(() => '?').join(', ')}, ?)`);
        for (const o of rows) stmt.run(this.rowValues(t, def, o));
        stmt.free();
      }
      if (opt && opt.auditEntry) {
        const def = TABLES.audit_log;
        d.run(`INSERT INTO audit_log (${def.cols.map(snake).join(', ')}, extra) VALUES (${def.cols.map(() => '?').join(', ')}, ?)`, this.rowValues('audit_log', def, opt.auditEntry));
      }
      if (lockedCo) this._auditLockedRejected(d, lockedCo.rejected);
      d.exec('COMMIT');
    } catch (e) { d.exec('ROLLBACK'); throw e; }
    this.flushOrReload();
    this.lastSaved = new Date();
    if (!(opt && opt.noBackup)) this.dailyBackup();
    return this.lastSaved.toISOString();
  }
  // ---- Gắn dữ liệu với công ty theo giấy phép HAK (mã số thuế). Khóa meta riêng, không nằm trong META_KEYS nên giao diện không ghi đè.
  // Thao tác chỉ ADMIN được ghi (mở khóa sổ, xóa hẳn phiếu đã xóa, xóa toàn bộ phiếu): trả lý do hoặc null. main.js kiểm vai trò.
  _hienTrangQuyen() {
    let khoaSoDen = '';
    try { khoaSoDen = QG.denKhoa(JSON.parse(this.getMeta('khoaSo') || 'null')); } catch (e) {}
    const one = sql => +((this.db.exec(sql)[0] || { values: [[0]] }).values[0][0]);
    const d = this.db;
    return {
      khoaSoDen,
      soPhieu: one('SELECT COUNT(*) FROM phieu'),
      laPhieuDaXoa: id => { const q = d.prepare('SELECT COALESCE(deleted, 0) FROM phieu WHERE id = ?'); try { q.bind([id]); return q.step() && !!q.get()[0]; } finally { q.free(); } },
    };
  }
  lyDoCanAdminDelta(dl) { return this.archive ? null : QG.lyDoCanAdminDelta(dl, this._hienTrangQuyen()); }
  lyDoCanAdminSave(st) { return this.archive ? null : QG.lyDoCanAdminSave(st, this._hienTrangQuyen()); }
  getMeta(key) {
    const st = this.db.prepare('SELECT value FROM meta WHERE key = ?');
    try { st.bind([key]); return st.step() ? st.get()[0] : null; } finally { st.free(); }
  }
  setMeta(key, value) {
    this.db.run('INSERT OR REPLACE INTO meta VALUES (?, ?)', [key, value == null ? null : String(value)]);
    this.flushOrReload();
  }
  /** Database ID (UUID): định danh duy nhất cho mỗi cơ sở dữ liệu kho. */
  getDatabaseId() {
    return this.getMeta('databaseId') || null;
  }
  ensureDatabaseId(preferredId = null) {
    let id = this.getDatabaseId();
    if (!id) {
      id = preferredId || require('crypto').randomUUID();
      this.setMeta('databaseId', id);
    }
    return id;
  }
  /** Công ty đã gắn với dữ liệu này: {mst, ten, boundAt} hoặc null (dữ liệu chưa gắn). */
  getCompanyBinding() {
    try { const o = JSON.parse(this.getMeta('giayPhepCongTy') || 'null'); return o && typeof o.mst === 'string' && o.mst ? o : null; } catch (e) { return null; }
  }
  /** Dữ liệu đã có nghiệp vụ chưa (phiếu / lượt cân / kiểm kê): để quyết định có cần hỏi trước khi gắn công ty. */
  hasBusinessData() {
    for (const t of ['phieu', 'can_xe', 'kiem_ke', 'tieu_hao', 'snapshot']) {
      try { const r = this.db.exec(`SELECT COUNT(*) FROM ${t}`); if (r[0] && +r[0].values[0][0] > 0) return true; } catch (e) { /* bảng chưa có */ }
    }
    // dữ liệu lưu ở bảng meta: sổ mượn / bù trừ, xác nhận mượn, mẫu nhập Excel, danh mục kho đã chỉnh, lưu trữ lô
    for (const k of ['buTruMuon', 'xacNhanMuon', 'canTemplates', 'canImportBatches', 'luuTruInfo']) {
      try { const v = JSON.parse(this.getMeta(k) || 'null'); if (Array.isArray(v) ? v.length : (v && typeof v === 'object' ? Object.keys(v).length : false)) return true; } catch (e) { /* bỏ qua */ }
    }
    return false;
  }
  /** Gắn dữ liệu với công ty của giấy phép và đồng bộ thông tin công ty (tên, MST, địa chỉ…) vào cấu hình đơn vị. Trả {changed}. */
  applyLicensedCompany(c, info = {}) {
    let cur = {}; try { cur = JSON.parse(this.getMeta('company') || '{}') || {}; } catch (e) { cur = {}; }
    // chỉ các trường TRÙNG giữa công cụ cấp phép và cấu hình đơn vị của app (tên, mã số thuế, địa chỉ); trường khác người dùng tự sửa, giữ nguyên
    const next = Object.assign({}, cur, { ten: c.TenCty, mst: c.MST, diaChi: c.DiaChi });
    const before = this.getCompanyBinding();
    const binding = { mst: c.MST, ten: c.TenCty, boundAt: before && before.mst === c.MST ? before.boundAt : new Date().toISOString(), mode: info.mode || null };
    const changed = !before || before.mst !== c.MST || JSON.stringify(cur) !== JSON.stringify(next) || before.ten !== c.TenCty;
    if (!changed) return { changed: false, firstBind: false, diffs: [] };
    // thay đổi cụ thể (để báo người dùng): chỉ các trường theo giấy phép
    const diffs = [['ten', 'Tên công ty'], ['mst', 'Mã số thuế'], ['diaChi', 'Địa chỉ']]
      .filter(([k]) => String(cur[k] == null ? '' : cur[k]).trim() !== String(next[k] == null ? '' : next[k]).trim())
      .map(([k, label]) => ({ field: k, label, old: String(cur[k] == null ? '' : cur[k]).trim(), new: String(next[k] == null ? '' : next[k]).trim() }));
    const d = this.db; d.exec('BEGIN');
    try {
      d.run('INSERT OR REPLACE INTO meta VALUES (?, ?)', ['company', JSON.stringify(next)]);
      d.run('INSERT OR REPLACE INTO meta VALUES (?, ?)', ['giayPhepCongTy', JSON.stringify(binding)]);
      d.exec('COMMIT');
    } catch (e) { d.exec('ROLLBACK'); throw e; }
    this.flushOrReload();
    return { changed: true, firstBind: !before, diffs };
  }
  /** Ghi một dòng vào nhật ký (audit_log) từ tiến trình chính, không đụng dữ liệu khác (vd. AUTH_RESET_BY_LICENSE khi chưa mở giao diện). */
  appendAudit(entry) {
    const d = this.db, def = TABLES.audit_log;
    d.exec('BEGIN');
    try {
      d.run(`INSERT INTO audit_log (${def.cols.map(snake).join(', ')}, extra) VALUES (${def.cols.map(() => '?').join(', ')}, ?)`, this.rowValues('audit_log', def, { at: entry.at, action: entry.action, refId: entry.id == null ? null : entry.id, detail: entry.detail }));
      d.exec('COMMIT');
    } catch (e) { d.exec('ROLLBACK'); throw e; }
    this.flushOrReload();
  }
  /** Trường công ty do giấy phép khóa (tên, MST, địa chỉ): khi dữ liệu đã gắn công ty thì ghi từ giao diện / IPC / nhập khôi phục KHÔNG được đổi chúng
   *  (giá trị giữ theo giấy phép, đồng bộ lại ở lần mở sau). Trả null nếu chưa gắn công ty; ngược lại {value, rejected[]}. */
  guardLockedCompany(incoming) {
    if (!this.getCompanyBinding()) return null;
    let cur = {}; try { cur = JSON.parse(this.getMeta('company') || '{}') || {}; } catch (e) { cur = {}; }
    if (incoming == null) return { value: cur, rejected: [] };
    if (typeof incoming !== 'object' || Array.isArray(incoming)) return { value: cur, rejected: ['company'] };
    const out = Object.assign({}, incoming), rejected = [];
    for (const k of ['ten', 'mst', 'diaChi']) {
      if (String(out[k] == null ? '' : out[k]).trim() !== String(cur[k] == null ? '' : cur[k]).trim()) { out[k] = cur[k]; rejected.push(k); }
    }
    return { value: out, rejected };
  }
  _auditLockedRejected(d, rejected) {
    if (!rejected || !rejected.length) return;
    const def = TABLES.audit_log;
    d.run(`INSERT INTO audit_log (${def.cols.map(snake).join(', ')}, extra) VALUES (${def.cols.map(() => '?').join(', ')}, ?)`, this.rowValues('audit_log', def, { at: new Date().toLocaleString('vi-VN'), action: 'TRUONG_KHOA_BI_TU_CHOI', refId: null, detail: 'Từ chối sửa trường công ty do giấy phép khóa: ' + rejected.join(', ') + ' (giữ giá trị theo giấy phép).' }));
  }
  finishArchiveRestore(name, lo) {
    const r = this.db.exec("SELECT value FROM meta WHERE key = 'luuTruChoDon'");
    const pending = JSON.parse(r[0]?.values[0][0] || 'null');
    if (!Array.isArray(pending) || !pending.some(e => e?.file === name && e.lo === lo)) {
      throw new Error('Sổ kho chưa ghi nhận lô đã khôi phục.');
    }
    return Archive.removeLo(path.join(this.dir, 'LuuTru'), name, lo);
  }
  finishArchiveMerge(target, names) {
    const r = this.db.exec("SELECT value FROM meta WHERE key = 'luuTruGopChoDon'");
    const pending = JSON.parse(r[0]?.values[0][0] || 'null');
    if (!pending || pending.target !== target) {
      throw new Error('Sổ kho chưa ghi nhận trạng thái gộp năm đã lưu.');
    }
    const expected = pending.names || [];
    if (names && (names.length !== expected.length || names.some(name => !expected.includes(name)))) {
      throw new Error('Danh sách tệp nguồn không khớp sổ kho.');
    }
    const dir = path.join(this.dir, 'LuuTru');
    if (!fs.existsSync(path.join(dir, safeArchive(target)))) throw new Error('Không tìm thấy tệp năm đã ghi sổ.');
    return Archive.cleanupMerged(dir, expected);
  }
  restoreBundle(bundle, label, opts = {}) {
    const binding = this.getCompanyBinding();
    const targetMeta = {
      productId: SL.PRODUCT_ID,
      mst: binding ? binding.mst : null,
      databaseId: this.getDatabaseId(),
      maxSchemaVersion: SCHEMA_VERSION,
    };
    const man = bundle && bundle.manifest ? bundle.manifest : {};
    const stCompany = bundle && bundle.payload && bundle.payload.state && bundle.payload.state.company;
    SL.verifyRestoreBinding({
      productId: man.productId || SL.PRODUCT_ID,
      mst: man.mst || (stCompany && stCompany.mst) || null,
      databaseId: man.databaseId || null,
      schemaVersion: man.schemaVersion || 2,
    }, targetMeta, opts);
    const backup = this.safetyBackup('khoi-phuc-zip');
    if (!backup) throw new Error('Không tạo được bản sao an toàn trước khi khôi phục: ' + (this.backupError || 'không có tệp SQLite'));
    const result = SL.apDungGoi(bundle, this.dir, state => this.save(state, {
      allowEmpty: true,
      noBackup: true,
      auditEntry: { at: new Date().toISOString(), action: 'KHOI_PHUC_SAO_LUU', detail: label + ' (bản an toàn ' + backup + ')' }
    }), { ...opts, targetMeta });
    return { ...result, backup, state: this.load() };
  }
  // Ghi file sau COMMIT trong bộ nhớ. Nếu ghi file lỗi thì bộ nhớ đã chạy trước đĩa: nạp lại từ file bền (bản đã ghi thành công gần nhất)
  // để bộ nhớ = đĩa, rồi báo lỗi. Giao diện gửi lại cùng thay đổi sẽ cho đúng một kết quả, không nhân đôi dòng nhật ký.
  flushOrReload() {
    try { this.flush(); } catch (e) {
      try { this.db = new this.SQL.Database(fs.readFileSync(this.file)); } catch (x) { /* file đĩa không đọc được: giữ bộ nhớ, lần ghi sau sẽ thử lại */ }
      throw new Error('Không ghi được file dữ liệu (' + e.message + '). Thay đổi CHƯA được lưu bền – hãy thử lại.');
    }
  }
  flush() {
    // Chỉ dùng khi kiểm thử lỗi ghi tệp: nếu đặt biến môi trường KHO_FAULT_FLUSH = đường dẫn một tệp cờ đang tồn tại thì lần ghi kế tiếp báo lỗi một lần (xóa tệp cờ). Không đặt biến thì không có tác dụng.
    const cờ = process.env.KHO_FAULT_FLUSH; if (cờ && fs.existsSync(cờ)) { try { fs.unlinkSync(cờ); } catch (x) { /* bỏ qua */ } throw new Error('Lỗi ghi tệp (giả lập KHO_FAULT_FLUSH)'); }
    const data = Buffer.from(this.db.export());
    ghiNguyenTu(this.file, data, { mkdir: false });   // ghi nguyên tử + fsync + thử lại khi Windows giữ tệp tạm thời
  }
  // Sao lưu theo ngày (hoặc thủ công khi force). Tự kiểm tra bản vừa tạo mở được. Lỗi không làm hỏng thao tác ghi dữ liệu:
  // lưu vào backupError, báo qua onBackupError; riêng force (người dùng bấm) thì ném lỗi để giao diện hiện thông báo.
  dailyBackup(force) {
    if (this.archive) return null;
    try {
      const now = new Date(), day = localDay(now);
      const name = `kho-${day}${force ? '-' + localStamp(now).slice(11) : ''}.sqlite`;
      const target = path.join(this.backupDir, name);
      if (!force && fs.existsSync(target)) return null;
      if (!fs.existsSync(this.file)) throw new Error('Chưa có file dữ liệu để sao lưu');
      fs.copyFileSync(this.file, target);
      const v = this.inspect(fs.readFileSync(target));
      if (!v.ok) { try { fs.unlinkSync(target); } catch (e) { /* bỏ qua */ } throw new Error('Bản sao lưu vừa tạo không đọc được: ' + v.reason); }
      // Bản chốt theo năm: mỗi lần sao lưu ghi đè kho-nam-YYYY.sqlite nên cuối năm giữ lại bản cuối cùng của năm; không bao giờ bị xoay vòng xóa
      try { const yf = path.join(this.backupDir, `kho-nam-${day.slice(0, 4)}.sqlite`), tmp = yf + '.tmp'; fs.copyFileSync(target, tmp); fs.renameSync(tmp, yf); } catch (x) { /* bản theo ngày đã có; lỗi ở đây không làm hỏng sao lưu */ }
      this.rotateBackups();
      // File chứng thư PDF: sao chép bổ sung vào backups/ChungThu (không xóa bản cũ); lỗi ở đây không làm hỏng bản sao lưu
      let pdf = null, pdfError = null;
      try { pdf = this.mirrorChungThu(); } catch (x) { pdfError = x.message; }
      // Tệp lưu trữ lô / năm (LuuTru): phản chiếu bổ sung vào backups/LuuTru kèm manifest SHA-256 và kiểm đọc lại; lỗi ở đây không làm hỏng bản sao lưu chính
      let luuTru = null, luuTruError = null;
      try { luuTru = this.mirrorLuuTru(); if (luuTru.bad.length) luuTruError = `${luuTru.bad.length} tệp lưu trữ phản chiếu không khớp mã SHA-256: ${luuTru.bad.slice(0, 3).join(', ')}`; } catch (x) { luuTruError = x.message; }
      this.lastBackup = { name, at: now.toISOString(), phieu: v.phieu, pdf, pdfError, luuTru, luuTruError }; this.backupError = null;
      return name;
    } catch (e) {
      this.backupError = e.message;
      if (typeof this.onBackupError === 'function') { try { this.onBackupError(e); } catch (x) { /* bỏ qua */ } }
      if (force) throw e;
      return null;
    }
  }
  // Bản sao lưu an toàn trước thao tác nguy hiểm (nâng cấp, khôi phục, xóa / nhập hàng loạt). Không bị cuốn chiếu cùng bản theo ngày.
  requireSafetyBackup(tag) {
    if (this.archive || !fs.existsSync(this.file)) return;
    if (!this.safetyBackup(tag)) {
      throw new Error('Không sao lưu được dữ liệu trước khi ghi. Thay đổi chưa được lưu: ' + (this.backupError || 'không rõ nguyên nhân'));
    }
  }
  safetyBackup(tag) {
    if (this.archive || !fs.existsSync(this.file)) return null;
    try {
      let name = `kho-truoc-${tag}-${localStamp()}.sqlite`, target = path.join(this.backupDir, name);
      for (let k = 2; fs.existsSync(target); k++) { name = `kho-truoc-${tag}-${localStamp()}-${k}.sqlite`; target = path.join(this.backupDir, name); }   // không bao giờ ghi đè bản an toàn đã có
      fs.copyFileSync(this.file, target);
      const v = this.inspect(fs.readFileSync(target));
      if (!v.ok) { try { fs.unlinkSync(target); } catch (e) { /* bỏ qua */ } throw new Error('Bản sao lưu an toàn không đọc được: ' + v.reason); }
      this.rotateBackups();
      return name;
    } catch (e) {
      this.backupError = e.message;
      if (typeof this.onBackupError === 'function') { try { this.onBackupError(e); } catch (x) { /* bỏ qua */ } }
      return null;
    }
  }
  rotateBackups() {
    const all = this.listBackups(), rm = b => { try { fs.unlinkSync(path.join(this.backupDir, b.name)); } catch (e) { /* bỏ qua */ } };
    // Mỗi nhóm xoay vòng riêng. Trước đây bản thủ công chung nhóm với bản theo ngày (60) nên lưu trữ cả năm (mỗi lô một bản)
    // hoặc bấm "Sao lưu ngay" nhiều lần xóa sạch lịch sử theo ngày; bản trước nâng cấp / trước khôi phục bị bản trước-xóa đẩy ra.
    for (const [nhom, giu] of Object.entries(GIU_SAO_LUU)) all.filter(b => nhomSaoLuu(b.name) === nhom).slice(giu).forEach(rm);
  }
  listBackups() {
    if (!fs.existsSync(this.backupDir)) return [];
    return fs.readdirSync(this.backupDir).filter(f => f.endsWith('.sqlite')).map(f => {
      const s = fs.statSync(path.join(this.backupDir, f));
      return { name: f, size: s.size, mtime: s.mtime.toISOString() };
    }).sort((a, b) => b.mtime.localeCompare(a.mtime));
  }
  restoreBackup(name, opts = {}) {
    const src = path.join(this.backupDir, path.basename(name));
    if (!fs.existsSync(src)) throw new Error('Không tìm thấy bản sao lưu');
    const buf = fs.readFileSync(src), chk = this.inspect(buf);
    if (!chk.ok) throw new Error('Bản sao lưu không đọc được, giữ nguyên dữ liệu hiện tại: ' + chk.reason);
    this.checkSchema(chk.schema);
    // Kiểm tra binding MST / databaseId của bản sao lưu SQLite trước khi hoán đổi
    const inspectDb = new this.SQL.Database(buf);
    let srcMst = null, srcDbId = null;
    try {
      const r1 = inspectDb.exec("SELECT value FROM meta WHERE key='giayPhepCongTy'");
      const b = JSON.parse(r1[0]?.values[0]?.[0] || 'null');
      if (b && b.mst) srcMst = b.mst;
      const r2 = inspectDb.exec("SELECT value FROM meta WHERE key='databaseId'");
      srcDbId = r2[0]?.values[0]?.[0] || null;
    } catch (_) {} finally { try { inspectDb.close(); } catch (_) {} }
    const curBind = this.getCompanyBinding();
    SL.verifyRestoreBinding({
      productId: SL.PRODUCT_ID,
      mst: srcMst,
      databaseId: srcDbId,
      schemaVersion: chk.schema,
    }, {
      productId: SL.PRODUCT_ID,
      mst: curBind ? curBind.mst : null,
      databaseId: this.getDatabaseId(),
      maxSchemaVersion: SCHEMA_VERSION,
    }, opts);
    if (!this.safetyBackup('khoi-phuc')) throw new Error('Không sao lưu được dữ liệu hiện tại trước khi khôi phục, dừng lại để không mất dữ liệu: ' + (this.backupError || ''));
    const old = this.db;
    try {
      this.db = new this.SQL.Database(buf);
      ghiNguyenTu(this.file, buf, { mkdir: false });
      this.migrate(); this.flush();
    } catch (e) {
      this.db = old; try { this.flush(); } catch (x) { /* bỏ qua */ }   // trả lại dữ liệu đang dùng
      throw e;
    }
    let chungThu = null; try { this.restoreChungThu(); chungThu = this.lastChungThuRestore; } catch (x) { chungThu = { restored: 0, kept: 0, bad: [], error: x.message }; /* PDF không khôi phục được: dữ liệu phiếu vẫn đã khôi phục */ }
    let luuTru = null; try { luuTru = this.restoreLuuTru(); } catch (x) { luuTru = { restored: 0, kept: 0, bad: [], error: x.message }; }
    const st = this.load(); st._meta.luuTruKhoiPhuc = luuTru; st._meta.chungThuKhoiPhuc = chungThu;
    return st;
  }
  // Phản chiếu chứng thư và kiểm SHA-256 của từng bản sao.
  mirrorChungThu() {
    const result = SL.mirrorWithManifest(path.join(this.dir, 'ChungThu'), path.join(this.backupDir, 'ChungThu'), path.join(this.backupDir, 'ChungThu.manifest.json'));
    if (result.bad.length) throw new Error('Chứng thư sao lưu sai SHA-256: ' + result.bad.join(', '));
    return result.copied;
  }
  // Phản chiếu LuuTru/ sang backups/LuuTru/ (chỉ bổ sung / cập nhật, không xóa), ghi backups/LuuTru.manifest.json (SHA-256) và kiểm đọc lại
  mirrorLuuTru() { return SL.mirrorWithManifest(path.join(this.dir, 'LuuTru'), path.join(this.backupDir, 'LuuTru'), path.join(this.backupDir, 'LuuTru.manifest.json'), { hopLe: (rel, buf) => !rel.endsWith('.sqlite') || (buf.length > 0 && this.inspect(buf).ok) }); }
  // Khôi phục các tệp lưu trữ còn thiếu từ bản phản chiếu (không ghi đè tệp đang có; tệp sai băm bị bỏ qua)
  restoreLuuTru() { return SL.restoreMissing(path.join(this.backupDir, 'LuuTru'), path.join(this.dir, 'LuuTru'), path.join(this.backupDir, 'LuuTru.manifest.json')); }
  // Kiểm tra một bản sao lưu .sqlite ở bộ nhớ, không đụng dữ liệu đang dùng: toàn vẹn + số phiếu / lô / ngày cuối / bản chốt
  inspectBackup(name) {
    const src = path.join(this.backupDir, path.basename(String(name || '')));
    if (!fs.existsSync(src)) throw new Error('Không tìm thấy bản sao lưu');
    const buf = fs.readFileSync(src), chk = this.inspect(buf);
    if (!chk.ok) return { ok: false, reason: chk.reason, name: path.basename(src), size: buf.length };
    const d = new this.SQL.Database(buf);
    try {
      const one = q => { try { const r = d.exec(q); return r[0] ? r[0].values[0][0] : null; } catch (e) { return null; } };
      return { ok: true, name: path.basename(src), size: buf.length, mtime: fs.statSync(src).mtime.toISOString(), phieu: one('SELECT COUNT(*) FROM phieu WHERE COALESCE(deleted,0)=0'), lo: one(`SELECT COUNT(DISTINCT dot) FROM phieu WHERE COALESCE(deleted,0)=0 AND dot IS NOT NULL AND dot<>''`), ngayCuoi: one('SELECT MAX(ngay) FROM phieu WHERE COALESCE(deleted,0)=0'), snapshots: one('SELECT COUNT(*) FROM snapshot'), savedAt: one(`SELECT value FROM meta WHERE key='saved_at'`) };
    } finally { try { d.close(); } catch (e) { /* bỏ qua */ } }
  }
  // Khôi phục ngược: chép từ backups/ChungThu về ChungThu/ những file còn thiếu (máy mới / sau khi mất thư mục)
  // Chỉ chép file còn thiếu và chỉ khi khớp SHA-256 trong ChungThu.manifest.json (bản phản chiếu sai băm bị bỏ qua, báo trong lastChungThuRestore.bad). Trả số file đã chép.
  restoreChungThu() {
    const r = SL.restoreMissing(path.join(this.backupDir, 'ChungThu'), path.join(this.dir, 'ChungThu'), path.join(this.backupDir, 'ChungThu.manifest.json'));
    this.lastChungThuRestore = r;
    return r.restored;
  }
}

// ---------- Tệp lưu trữ (theo lô / theo năm): cùng cấu trúc CSDL, đặt trong thư mục LuuTru ----------
const tongTep = st => ({ phieu: (st.phieu || []).length, mt: +(st.phieu || []).reduce((a, p) => a + (+p.mt || 0) + (+p.klGo || 0), 0).toFixed(6), bdmt: +(st.phieu || []).reduce((a, p) => a + (+p.bdmt || 0), 0).toFixed(6), canXe: (st.canXe || []).length, snapshots: (st.snapshots || []).length });
async function openArchive(dir, name) { const s = new Store(dir, name, { archive: true }); await s.open(); return s; }
const safeArchive = n => { const b = path.basename(String(n || '')); if (!/^[\w.\-]+\.sqlite$/.test(b)) throw new Error('Tên tệp lưu trữ không hợp lệ'); return b; };
const Archive = {
  async write(dir, name, st, overwrite) {
    name = safeArchive(name); const f = path.join(dir, name);
    if (fs.existsSync(f) && !overwrite) throw new Error('Đã có tệp lưu trữ ' + name);
    const tmp = name.replace(/\.sqlite$/, '.dang-ghi.sqlite'); try { fs.unlinkSync(path.join(dir, tmp)); } catch (e) {}
    const s = await openArchive(dir, tmp); s.save(st, { noBackup: true, replaceLog: true });
    const a = tongTep(st), b = tongTep((await openArchive(dir, tmp)).load());
    if (JSON.stringify(a) !== JSON.stringify(b)) { fs.unlinkSync(path.join(dir, tmp)); throw new Error(`Ghi tệp lưu trữ không khớp (${JSON.stringify(a)} ≠ ${JSON.stringify(b)})`); }
    doiTenBen(path.join(dir, tmp), f);
    return { file: name, size: fs.statSync(f).size, check: b };
  },
  async read(dir, name) { name = safeArchive(name); if (!fs.existsSync(path.join(dir, name))) throw new Error('Không tìm thấy tệp ' + name); const st = (await openArchive(dir, name)).load(); delete st._meta; return st; },
  async list(dir) {
    if (!fs.existsSync(dir)) return [];
    const out = [];
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.sqlite') && !x.includes('.dang-ghi'))) {
      const s = fs.statSync(path.join(dir, f)); let info = null;
      try { const st = await Archive.read(dir, f); info = { luuTruInfo: st.luuTruInfo || [], tong: tongTep(st) }; } catch (e) { info = { loi: e.message }; }
      out.push(Object.assign({ name: f, size: s.size, mtime: s.mtime.toISOString() }, info));
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  },
  // Gộp nhiều tệp (theo lô) thành một tệp (theo năm); tệp nguồn giữ nguyên khi opt.keepSource = true cho tới khi SQLite xác nhận đã lưu
  async merge(dir, names, target, opt = {}) {
    target = safeArchive(target); names = names.map(safeArchive).filter(n => n !== target);
    const targetFile = path.join(dir, target);
    const existing = fs.existsSync(targetFile) ? await Archive.read(dir, target) : null;
    const parts = existing ? [existing] : [];
    const keys = { phieu: row => row.id, canXe: row => row.id, snapshots: row => row.id,
      kiemKe: row => row.id, tieuHao: row => row.thang + '|' + row.dot, luuTruInfo: row => row.lo };
    const indices = opt.keepSource && existing ? Object.entries(keys).map(([key, getId]) => [
      key, getId, new Map((existing[key] || []).map(row => [getId(row), JSON.stringify(row)])),
    ]) : [];
    const seenRows = new Set();
    for (const name of names) {
      const part = await Archive.read(dir, name);
      for (const [key, getId] of Object.entries({ phieu: keys.phieu, canXe: keys.canXe })) {
        for (const row of part[key] || []) {
          const id = key + '|' + getId(row);
          if (seenRows.has(id)) throw new Error('Các tệp nguồn có phiếu trùng mã – không gộp.');
          seenRows.add(id);
        }
      }
      const alreadyMerged = indices.length && part.phieu.length && indices.every(([key, getId, index]) =>
        (part[key] || []).every(row => index.get(getId(row)) === JSON.stringify(row)));
      if (alreadyMerged) continue;
      if (indices.some(([key, getId, index]) => (key === 'phieu' || key === 'canXe') &&
          (part[key] || []).some(row => index.has(getId(row))))) {
        throw new Error('Dữ liệu tệp năm trùng mã nhưng không khớp với tệp nguồn.');
      }
      parts.push(part);
    }
    if (opt.keepSource && existing && parts.length === 1) {
      return { file: target, size: fs.statSync(targetFile).size, check: tongTep(existing) };
    }
    if (!parts.length) throw new Error('Không tìm thấy tệp nguồn để gộp.');
    const st = Object.assign({}, parts[parts.length - 1]);
    const uniq = (k, key) => { const m = new Map(); parts.forEach(p => (p[k] || []).forEach(o => m.set(key(o), o))); return [...m.values()]; };
    st.phieu = uniq('phieu', o => o.id); st.canXe = uniq('canXe', o => o.id); st.snapshots = uniq('snapshots', o => o.id); st.kiemKe = uniq('kiemKe', o => o.id);
    st.tieuHao = uniq('tieuHao', o => o.thang + '|' + o.dot); st.log = [].concat(...parts.map(p => p.log || []));
    st.luuTruInfo = uniq('luuTruInfo', o => o.lo);
    const r = await Archive.write(dir, target, st, true);
    if (!opt.keepSource) {
      Archive.cleanupMerged(dir, names);
    }
    return r;
  },
  cleanupMerged(dir, names) {
    const done = path.join(dir, 'da_gop');
    fs.mkdirSync(done, { recursive: true });
    const moved = [];
    for (const n of names) {
      const name = safeArchive(n);
      const src = path.join(dir, name);
      if (fs.existsSync(src)) {
        fs.renameSync(src, path.join(done, name));
        moved.push(name);
      }
    }
    return { ok: true, moved };
  },
  // Bỏ một lô ra khỏi tệp (sau khi khôi phục lô về dữ liệu đang dùng)
  async removeLo(dir, name, lo) {
    name = safeArchive(name);
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) return { removed: true };
    const st = await Archive.read(dir, name);
    const ids = new Set((st.phieu || []).filter(p => p.dot === lo).map(p => p.id));
    if (!ids.size) return { removed: false };
    st.phieu = st.phieu.filter(p => !ids.has(p.id));
    st.canXe = (st.canXe || []).filter(t => !(t.phieuIds || []).some(i => ids.has(i)));
    st.luuTruInfo = (st.luuTruInfo || []).filter(i => i.lo !== lo);
    const daKP = path.join(dir, 'da_khoi_phuc'); fs.mkdirSync(daKP, { recursive: true });
    fs.copyFileSync(file, path.join(daKP, name.replace(/\.sqlite$/, '') + '-' + Date.now() + '.sqlite'));
    if (!st.phieu.length) { fs.unlinkSync(file); return { removed: true }; }
    return Archive.write(dir, name, st, true);
  },
};
module.exports = { Store, SCHEMA_VERSION, Archive, nhomSaoLuu, GIU_SAO_LUU };
