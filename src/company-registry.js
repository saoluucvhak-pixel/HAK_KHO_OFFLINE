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
  try {
    fs.writeFileSync(tmp, content, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch (_) {}
    throw e;
  }
}

function normalizeAbsPath(p) {
  if (typeof p !== 'string' || !p.trim()) return '';
  const resolved = path.resolve(p.trim());
  try {
    if (fs.existsSync(resolved)) return fs.realpathSync.native(resolved);
  } catch (_) {}
  return resolved;
}

function isSubOrSamePath(a, b) {
  const na = normalizeAbsPath(a).toLowerCase();
  const nb = normalizeAbsPath(b).toLowerCase();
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

  recoverFromLkg() {
    if (!fs.existsSync(this.lkgFile)) throw new Error('Không có bản sao lưu Last Known Good của Registry.');
    const parsed = JSON.parse(fs.readFileSync(this.lkgFile, 'utf8'));
    if (!parsed || !Array.isArray(parsed.companies)) throw new Error('Bản LKG không hợp lệ.');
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
    if (fs.existsSync(this.file)) {
      try {
        writeAtomic(this.lkgFile, fs.readFileSync(this.file, 'utf8'));
      } catch (_) {}
    }
    writeAtomic(this.file, full);
    try { fs.rmSync(this.journalFile, { force: true }); } catch (_) {}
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

  register({ mst, tenCty, databaseId, dataDir, profileDir, legacy = false }) {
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

  setActive(companyId) {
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

  updateCompany(companyId, patch) {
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

  tombstone(companyId) {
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
