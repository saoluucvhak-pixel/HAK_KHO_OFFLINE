'use strict';
// Bằng chứng theo tiêu chí TC: Task Registry / Drain khi chuyển công ty (module thật, tác vụ giả lập có thời gian chạy).
const assert = require('node:assert/strict');
const { crit } = require('../helpers/crit');
const { TaskRegistry } = require('../../src/task-registry');

const sleep = ms => new Promise(r => setTimeout(r, ms));

crit('TC-16', 'Chuyển công ty khi backup/OCR/import/sync đang chạy: hủy hợp tác tác vụ hủy được, chờ tác vụ không hủy được, chặn tác vụ mới, callback muộn không ghi sang context mới', async () => {
  const tr = new TaskRegistry();
  const writes = [];
  const gen1 = tr.getGeneration();
  const cancelled = [];
  // OCR, import, sync: hủy được, kiểm tra isCurrent() trước khi ghi
  const coop = type => tr.run({ type, cancellable: true, onCancel: () => cancelled.push(type) }, async h => {
    await sleep(80);
    if (h.isCurrent()) writes.push(type + '@' + h.generation);
    return h.isCurrent();
  });
  const ocr = coop('ocr'), imp = coop('import'), sync = coop('sync');
  // backup: không hủy được, chạy xong rồi mới được chuyển
  const backup = tr.run({ type: 'backup', cancellable: false }, async h => { await sleep(120); writes.push('backup@' + h.generation); return 'xong'; });
  assert.equal(tr.listActive().length, 4);
  const drain = tr.drain({ timeoutMs: 3000 });
  assert.equal(tr.getState(), 'DRAINING_TASKS');
  assert.throws(() => tr.register({ type: 'import' }), e => e.code === 'CONTEXT_DRAINING', 'không nhận tác vụ mới khi đang chuyển');
  await assert.rejects(tr.drain({ timeoutMs: 10 }), e => e.code === 'SWITCH_IN_PROGRESS', 'không chuyển hai lần chồng nhau');
  const res = await drain;
  assert.equal(res.ok, true); assert.equal(res.drained, 4);
  assert.deepEqual(cancelled.sort(), ['import', 'ocr', 'sync']);
  assert.deepEqual(await Promise.all([ocr, imp, sync]), [false, false, false], 'tác vụ bị hủy thấy isCurrent() = false và không ghi');
  assert.equal(await backup, 'xong');
  assert.deepEqual(writes, ['backup@' + gen1], 'chỉ backup (không hủy được) hoàn tất trong context cũ');
  assert.equal(tr.listActive().length, 0);
  // sang context mới: callback cũ không thể ghi, tác vụ mới chạy với generation mới
  const gen2 = tr.advanceGeneration();
  assert.equal(gen2, gen1 + 1); assert.equal(tr.getState(), 'ACTIVE');
  assert.throws(() => tr.assertContext(gen1), e => e.code === 'STALE_CONTEXT_REJECTED');
  assert.doesNotThrow(() => tr.assertContext(gen2));
  const late = tr.register({ type: 'ocr' }); assert.equal(late.generation, gen2); assert.equal(late.isCurrent(), true); late.complete();
  // tác vụ lỗi vẫn được dọn (không kẹt drain về sau)
  await assert.rejects(tr.run({ type: 'import' }, async () => { throw new Error('lỗi import'); }), /lỗi import/);
  assert.equal(tr.listActive().length, 0);
  assert.equal((await tr.drain({ timeoutMs: 100 })).ok, true);
});

crit('TC-43', 'Worker không phản hồi khi chuyển công ty: DRAIN_TIMEOUT, không ép thoát tác vụ đang commit, không báo thành công, generation giữ nguyên; thử lại được sau khi worker xong', async () => {
  const tr = new TaskRegistry();
  const gen = tr.getGeneration();
  let cancelCalled = false, finish;
  const stuck = tr.register({ type: 'backup', cancellable: true, criticalCommit: true, onCancel: () => { cancelCalled = true; } });
  const hung = new Promise(r => { finish = r; });
  hung.then(() => stuck.complete());
  const res = await tr.drain({ timeoutMs: 60 });
  assert.equal(res.ok, false); assert.equal(res.code, 'DRAIN_TIMEOUT');
  assert.equal(res.blocking.length, 1); assert.equal(res.blocking[0].type, 'backup'); assert.equal(res.blocking[0].criticalCommit, true);
  assert.equal(cancelCalled, false, 'tác vụ đang commit không bị ép hủy');
  assert.equal(stuck.isCurrent(), true, 'tác vụ vẫn hợp lệ trong context hiện tại');
  assert.equal(tr.getGeneration(), gen, 'không sang context mới khi chưa drain xong');
  assert.equal(tr.getState(), 'ACTIVE'); assert.equal(tr.isAcceptingNewTasks(), true, 'ứng dụng vẫn dùng được, không treo ở trạng thái đang chuyển');
  assert.equal(tr.listActive().length, 1);
  // tác vụ thường (hủy được) bị hủy trong lần drain thất bại, vẫn không có thành công giả
  const second = await tr.drain({ timeoutMs: 40 });
  assert.equal(second.ok, false); assert.equal(second.code, 'DRAIN_TIMEOUT');
  // worker xong → thử lại thành công
  finish();
  await sleep(10);
  const ok = await tr.drain({ timeoutMs: 500 });
  assert.equal(ok.ok, true);
  assert.equal(tr.advanceGeneration(), gen + 1);
});
