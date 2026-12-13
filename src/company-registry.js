'use strict';
// Company Registry V3.3: quản lý danh sách hồ sơ công ty độc lập (Company ID, MST đầy đủ, Database ID, Data Dir, Profile Dir, LKG, Tombstone, Journal).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const P = require('./license/protocol');

const REGISTRY_FILE = 'company_registry.json';
const REGISTRY_LKG = 'company_registry.lkg.json';
const REGISTRY_JOURNAL = 'company_registry.journal.json';
const REGISTRY_SCHEMA = 1;

function sha256(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function writeAtomic(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  require('./ghi-an-toan').ghiNguyenTu(file, content, { tmp, mode: 0o600, mkdir: false });
}

function normalizeAbsPath(p) {
  if (typeof p !== 'string' || !p.trim()) return '';
  const resolved = path.resolve(p.trim());
  try {
    if (fs.existsSync(resolved)) return fs.realpathSync.native(resolved);
  } catch (_) {}
  return resolved;
}

// Chuẩn hóa để SO SÁNH chồng lấn: giải realpath (gồm tên 8.3 trên Windows, ví dụ RUNNER~1) cho phần tổ tiên
// đã tồn tại sâu nhất, rồi nối phần đuôi chưa tồn tại. Không dùng cho giá trị lưu trong registry.
function canonicalForCompare(p) {
  const resolved = normalizeAbsPath(p);
  if (!resolved) return '';
  let head = resolved; const tail = [];
  for (let i = 0; i < 4096; i++) {
    try { if (fs.existsSync(head)) { return path.join(fs.realpathSync.native(head), ...tail.reverse()); } } catch (_) { break; }
    const up = path.dirname(head);
    if (up === head) break;
    tail.push(path.basename(head)); head = up;
  }
  return resolved;
}

function isSubOrSamePath(a, b) {
  const na = canonicalForCompare(a).toLowerCase();
  const nb = canonicalForCompare(b).toLowerCase();
  if (!na || !nb) return false;
  if (na === nb) return true;
  return na.startsWith(nb + path.sep) || nb.startsWith(na + path.sep);
}

function isSafePathCandidate(p) {
  if (typeof p !== 'string' || !p.trim()) return false;
  if (/[\x00-\x1f]/.test(p) || p.startsWith('\\\\')) return false; // chặn UNC / control chars ngoài phạm vi
  if (!path.isAbsolute(p.trim())) return false;
  return true;
}

/** Tệp registry hợp lệ (JSON đúng schema + checksum khớp)? Dùng để không bao giờ ghi đè bản LKG tốt bằng bản hỏng. */
function isValidRegistryFile(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!parsed || parsed.schemaVersion !== REGISTRY_SCHEMA || !Array.isArray(parsed.companies)) return false;
    if (parsed.checksum) {
      const body = JSON.stringify({ schemaVersion: parsed.schemaVersion, activeCompanyId: parsed.activeCompanyId, companies: parsed.companies });
      if (sha256(body) !== parsed.checksum) return false;
    }
    return true;
  } catch (_) { return false; }
}

class CompanyRegistry {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.file = path.join(rootDir, REGISTRY_FILE);
    this.lkgFile = path.join(rootDir, REGISTRY_LKG);
    this.journalFile = path.join(rootDir, REGISTRY_JOURNAL);
    this.state = { schemaVersion: REGISTRY_SCHEMA, activeCompanyId: null, companies: [] };
  }

  load() {
    fs.mkdirSync(this.rootDir, { recursive: true });
    if (fs.existsSync(this.file)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (!parsed || parsed.schemaVersion !== REGISTRY_SCHEMA || !Array.isArray(parsed.companies)) {
          throw new Error('Cấu trúc Company Registry không hợp lệ.');
        }
        if (parsed.checksum) {
          const body = JSON.stringify({ schemaVersion: parsed.schemaVersion, activeCompanyId: parsed.activeCompanyId, companies: parsed.companies });
          if (sha256(body) !== parsed.checksum) throw new Error('Checksum Company Registry không khớp.');
        }
        this.state = {
          schemaVersion: parsed.schemaVersion,
          activeCompanyId: parsed.activeCompanyId || null,
          companies: parsed.companies,
        };
        this._consumeJournal(parsed.checksum);
        return this.state;
      } catch (e) {
        const err = new Error('Hồ sơ công ty (Registry) bị hỏng: ' + e.message);
        err.code = 'REGISTRY_CORRUPT';
        err.hasLkg = fs.existsSync(this.lkgFile);
        throw err;
      }
    }
    return this.state;
  }

  /** Journal còn sót = lần commit trước bị ngắt. Registry luôn ghi nguyên tử nên tệp chính vẫn nhất quán (bản cũ hoặc bản mới);
   *  journal chỉ để ghi nhận kết quả (completed = tệp chính đã là bản mới). Journal hỏng được giữ lại làm bằng chứng, không được tin. */
  _consumeJournal(mainChecksum) {
    this.interruptedCommit = null;
    if (!fs.existsSync(this.journalFile)) return;
    try {
      const j = JSON.parse(fs.readFileSync(this.journalFile, 'utf8'));
      if (!j || j.op !== 'COMMIT' || typeof j.checksum !== 'string') throw new Error('journal không hợp lệ');
      this.interruptedCommit = { at: j.at, completed: !!mainChecksum && j.checksum === mainChecksum };
      fs.rmSync(this.journalFile, { force: true });
    } catch (_) {
      try { fs.renameSync(this.journalFile, this.journalFile + '.corrupt-' + Date.now()); } catch (__) { /* giữ nguyên */ }
      this.interruptedCommit = { corrupt: true };
    }
  }

  recoverFromLkg() {
    if (!fs.existsSync(this.lkgFile)) throw new Error('Không có bản sao lưu Last Known Good của Registry.');
    const parsed = JSON.parse(fs.readFileSync(this.lkgFile, 'utf8'));
    if (!parsed || !Array.isArray(parsed.companies)) throw new Error('Bản LKG không hợp lệ.');
    // Giữ bản hỏng làm bằng chứng (không để _commit chép nó đè lên LKG)
    if (fs.existsSync(this.file)) {
      try { fs.renameSync(this.file, path.join(this.rootDir, 'company_registry.corrupt-' + Date.now() + '.json')); } catch (_) { /* không giữ được: _commit vẫn không chép bản hỏng vào LKG */ }
    }
    this.state = {
      schemaVersion: parsed.schemaVersion || REGISTRY_SCHEMA,
      activeCompanyId: parsed.activeCompanyId || null,
      companies: parsed.companies,
    };
    this._commit();
    return this.state;
  }

  _commit() {
    const core = {
      schemaVersion: REGISTRY_SCHEMA,
      activeCompanyId: this.state.activeCompanyId,
      companies: this.state.companies,
    };
    const checksum = sha256(JSON.stringify(core));
    const full = JSON.stringify({ ...core, checksum, updatedAt: new Date().toISOString() }, null, 2);

    // Journal trước khi commit
    writeAtomic(this.journalFile, JSON.stringify({ op: 'COMMIT', at: new Date().toISOString(), checksum }));
    if (fs.existsSync(this.file) && isValidRegistryFile(this.file)) { // chỉ bản đang tốt mới thành LKG
      try {
        writeAtomic(this.lkgFile, fs.readFileSync(this.file, 'utf8'));
      } catch (_) {}
    }
    writeAtomic(this.file, full);
    try { fs.rmSync(this.journalFile, { force: true }); } catch (_) {}
  }

  /** Chạy một thay đổi rồi commit; commit lỗi thì khôi phục trạng thái trong bộ nhớ (không để bộ nhớ lệch đĩa). */
  _tx(fn) {
    const snap = JSON.stringify(this.state);
    try { return fn(); } catch (e) { this.state = JSON.parse(snap); throw e; }
  }

  list(includeTombstone = false) {
    return this.state.companies
      .filter(c => includeTombstone || c.status !== 'TOMBSTONE')
      .map(c => ({ ...c }));
  }

  getById(companyId) {
    return this.state.companies.find(c => c.companyId === companyId) || null;
  }

  getActive() {
    if (!this.state.activeCompanyId) return null;
    const c = this.getById(this.state.activeCompanyId);
    return c && c.status !== 'TOMBSTONE' ? c : null;
  }

  findByMst(mst) {
    const norm = P.normalizeMst(mst);
    if (!norm) return null;
    return this.state.companies.find(c => c.mst === norm) || null;
  }

  register(opts) { return this._tx(() => this._register(opts)); }
  setActive(companyId) { return this._tx(() => this._setActive(companyId)); }
  updateCompany(companyId, patch) { return this._tx(() => this._updateCompany(companyId, patch)); }
  // Kiểm tra trước (không ghi) thư mục dữ liệu mới của hồ sơ: dùng trước khi chép dữ liệu để không chép dở rồi mới bị từ chối.
  kiemTraDataDir(companyId, dir) {
    if (!this.getById(companyId)) throw new Error('Không tìm thấy hồ sơ công ty.');
    if (!isSafePathCandidate(dir)) throw new Error('Đường dẫn thư mục dữ liệu không hợp lệ.');
    const normData = normalizeAbsPath(dir);
    for (const other of this.state.companies) {
      if (other.companyId !== companyId && isSubOrSamePath(other.dataDir, normData)) {
        const err = new Error(`Thư mục dữ liệu bị chồng lấn với hồ sơ "${other.tenCty || other.companyId}".`);
        err.code = 'OVERLAPPING_PATH';
        throw err;
      }
    }
    return normData;
  }
  tombstone(companyId) { return this._tx(() => this._tombstone(companyId)); }

  _register({ mst, tenCty, databaseId, dataDir, profileDir, legacy = false }) {
    const normMst = mst ? P.normalizeMst(mst) : '';
    if (mst && !/^\d{10}(-\d{3})?$/.test(normMst)) {
      const err = new Error('Mã số thuế phải gồm 10 số hoặc 10 số-3 số chi nhánh.');
      err.code = 'INVALID_MST';
      throw err;
    }
    if (!isSafePathCandidate(dataDir)) {
      const err = new Error('Đường dẫn thư mục dữ liệu không hợp lệ.');
      err.code = 'INVALID_PATH';
      throw err;
    }
    const normData = normalizeAbsPath(dataDir);

    // Kiểm tra trùng MST (không dùng 10 số đầu để gộp công ty và chi nhánh!)
    if (normMst) {
      const dup = this.state.companies.find(c => c.mst === normMst);
      if (dup) {
        if (dup.status === 'TOMBSTONE') {
          // Đăng ký lại tombstone: giữ đúng identity, không reset auth/databaseId
          dup.status = 'ACTIVE';
          if (tenCty) dup.tenCty = tenCty;
          dup.lastOpenedAt = new Date().toISOString();
          this._commit();
          return { company: { ...dup }, reactivated: true };
        }
        const err = new Error(`Công ty với MST ${normMst} đã được đăng ký trong hệ thống.`);
        err.code = 'DUPLICATE_MST';
        throw err;
      }
    }

    // Kiểm tra chồng lấn đường dẫn giữa các hồ sơ
    for (const c of this.state.companies) {
      if (isSubOrSamePath(c.dataDir, normData)) {
        const err = new Error(`Thư mục dữ liệu bị chồng lấn với hồ sơ "${c.tenCty || c.companyId}".`);
        err.code = 'OVERLAPPING_PATH';
        throw err;
      }
    }

    const companyId = crypto.randomUUID();
    const profDir = profileDir
      ? normalizeAbsPath(profileDir)
      : path.join(this.rootDir, 'profiles', companyId);

    const entry = {
      companyId,
      mst: normMst || '',
      tenCty: String(tenCty || '').trim(),
      databaseId: databaseId || crypto.randomUUID(),
      dataDir: normData,
      profileDir: profDir,
      legacy: !!legacy,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      lastOpenedAt: new Date().toISOString(),
    };
    this.state.companies.push(entry);
    if (!this.state.activeCompanyId) this.state.activeCompanyId = companyId;
    this._commit();
    return { company: { ...entry }, reactivated: false };
  }

  _setActive(companyId) {
    const c = this.getById(companyId);
    if (!c || c.status === 'TOMBSTONE') {
      const err = new Error('Không tìm thấy hồ sơ công ty đang hoạt động.');
      err.code = 'COMPANY_NOT_FOUND';
      throw err;
    }
    this.state.activeCompanyId = companyId;
    c.lastOpenedAt = new Date().toISOString();
    this._commit();
    return { ...c };
  }

  _updateCompany(companyId, patch) {
    const c = this.getById(companyId);
    if (!c) throw new Error('Không tìm thấy hồ sơ công ty.');
    if (patch.mst !== undefined) {
      const normMst = patch.mst ? P.normalizeMst(patch.mst) : '';
      if (normMst && this.state.companies.some(x => x.companyId !== companyId && x.mst === normMst)) {
        const err = new Error(`MST ${normMst} đã thuộc về hồ sơ khác.`);
        err.code = 'DUPLICATE_MST';
        throw err;
      }
      c.mst = normMst;
    }
    if (patch.tenCty !== undefined) c.tenCty = String(patch.tenCty || '').trim();
    if (patch.databaseId !== undefined) c.databaseId = patch.databaseId;
    // Mốc lần đầu mở được dữ liệu của hồ sơ: từ đó trở đi mất thư mục / tệp dữ liệu là SỰ CỐ (không phải cài mới) → không tự tạo kho trống.
    if (patch.daCoDuLieuLuc !== undefined) c.daCoDuLieuLuc = patch.daCoDuLieuLuc ? String(patch.daCoDuLieuLuc) : undefined;
    if (patch.dataDir !== undefined) {
      if (!isSafePathCandidate(patch.dataDir)) throw new Error('Đường dẫn thư mục dữ liệu không hợp lệ.');
      const normData = normalizeAbsPath(patch.dataDir);
      for (const other of this.state.companies) {
        if (other.companyId !== companyId && isSubOrSamePath(other.dataDir, normData)) {
          const err = new Error(`Thư mục dữ liệu bị chồng lấn với hồ sơ "${other.tenCty || other.companyId}".`);
          err.code = 'OVERLAPPING_PATH';
          throw err;
        }
      }
      c.dataDir = normData;
    }
    this._commit();
    return { ...c };
  }

  _tombstone(companyId) {
    const c = this.getById(companyId);
    if (!c) throw new Error('Không tìm thấy hồ sơ công ty.');
    c.status = 'TOMBSTONE';
    c.removedAt = new Date().toISOString();
    if (this.state.activeCompanyId === companyId) {
      const next = this.state.companies.find(x => x.status !== 'TOMBSTONE');
      this.state.activeCompanyId = next ? next.companyId : null;
    }
    this._commit();
    return { ...c };
  }
}

module.exports = {
  CompanyRegistry,
  REGISTRY_FILE,
  REGISTRY_LKG,
  REGISTRY_JOURNAL,
  isSubOrSamePath,
  isSafePathCandidate,
  normalizeAbsPath,
};
