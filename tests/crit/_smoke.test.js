'use strict';
// Kiểm tra hạ tầng gắn thẻ: không gắn vào tiêu chí nào (không tính bằng chứng).
const test = require('node:test'); const assert = require('node:assert/strict');
const { tag } = require('../helpers/crit');
test('crit.tag tạo thẻ [ID] và từ chối ID sai', () => {
  assert.equal(tag(['TC-01', 'LC-02']), '[TC-01][LC-02]');
  assert.throws(() => tag('TC-1'));
  assert.throws(() => tag('XX-01'));
});
