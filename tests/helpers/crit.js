'use strict';
// Gắn test với tiêu chí nghiệm thu KHO: crit('TC-12', 'mô tả', fn) hoặc crit(['TC-12','LC-03'], ...).
// Quy ước (bắt buộc): chỉ gắn thẻ khi CHÍNH test đó khẳng định (assert) đúng yêu cầu "Expected" của tiêu chí trong
// docs/standards/09_KHO/HAK_KHO_OFFLINE_ACCEPTANCE_CHECKLIST.md. Không gắn thẻ theo tên nhóm. Test bị SKIP không được tính PASS.
// scripts/run-criteria.js đọc kết quả TAP, gom theo thẻ [ID] và sinh docs/evidence/kcs-3.8.0/criteria-results.json.
const test = require('node:test');
const ID_RE = /^(TC|LC|KHO|RC)-\d{2}$/;
function tag(ids) {
  const list = [].concat(ids);
  for (const id of list) if (!ID_RE.test(id)) throw new Error('ID tiêu chí không hợp lệ: ' + id);
  return list.map(i => `[${i}]`).join('');
}
function crit(ids, title, fn, opts) { return test(`${tag(ids)} ${title}`, opts || {}, fn); }
crit.skip = (ids, title, fn) => test(`${tag(ids)} ${title}`, { skip: true }, fn);
module.exports = { crit, tag, ID_RE };
