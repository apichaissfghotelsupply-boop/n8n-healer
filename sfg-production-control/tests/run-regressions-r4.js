/**
 * run-regressions-r4.js — ชุดเพิ่มของ Claude รอบ 4 (v1.2.2) ประกอบชุดตรวจจริงของผู้ตรวจ
 * (sfg-production-v1.2.1-review-20261127: checks/request, checks/audit) — ไม่ใช้แทนชุดของผู้ตรวจ
 *   F  ลายนิ้วมือ (v2 ขึ้นไป): “ไม่ส่งฟิลด์” ≠ “ส่งค่าว่าง” · ค่าที่เท่ากันจริงยังเท่ากัน · ลายนิ้วมือ v1 เก่า = legacy
 *   A  ประวัติการแก้ไขตรง: รหัสคงที่ LOG-M… ผ่านทุกทางที่เขียน · กันซ้ำด้วยรหัส แม้อ่านคิวกลับไม่ได้
 * รัน:  node tests/run-regressions-r4.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { makeKit } = require('./reg-kit');

const SRC = process.env.SFG_SRC || path.join(__dirname, '..', 'src');
const LABEL = process.argv[2] || 'run';
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });
const K = makeKit(SRC);
const { test, ok, eq, fresh, must, orderPayload, rowsOf } = K;
console.log('SFG — Regression tests round 4 (Claude) · src=' + SRC + ' · label=' + LABEL + '\n');

const clearCache = (C) => Object.keys(C.__mock.store.cache).forEach((k) => { delete C.__mock.store.cache[k]; });
const plain = (x) => JSON.parse(JSON.stringify(x));
const orderOf = (C, pdn) => rowsOf(C, 'orders').find((o) => o.pdnId === pdn);
function dbEdit(C, label) {
  C.clearTableCache_();
  const tb = C.tableOf_('orders'), row = C.readRows_('orders')[0];
  const cell = tb.sh.getRange(row._row, tb.col.customer + 1), old = cell.getValue();
  cell.setValue(label);
  return { range: cell, source: C.__mock.ss, oldValue: old, value: label };
}
const sheetEdits = (C, v) => rowsOf(C, 'changelog').filter((r) => r.action === 'SHEET_EDIT' && r.newValue === v);
const queued = (C) => C.pendingAuditEvents_().length;
/** ห่อ DocumentProperties: setProperties ของคิวบันทึกสำเร็จแล้วโยน error · getProperty ล้มได้ตามต้องการ */
function wrapProps(C, opt) {
  const realGet = C.PropertiesService.getDocumentProperties;
  const st = { fired: false, persisted: false };
  C.PropertiesService.getDocumentProperties = () => {
    const props = realGet(), set = props.setProperties, get = props.getProperty;
    props.setProperties = function (obj) {
      if (!st.fired && Object.keys(obj).some((k) => k.indexOf('SFG_AUDITQ_') === 0)) {
        st.fired = true;
        if (opt.persist) { set.call(props, obj); st.persisted = true; }
        throw new Error('injected audit queue error (persist=' + !!opt.persist + ')');
      }
      return set.call(props, obj);
    };
    if (opt.failGet) props.getProperty = function (k) { if (String(k).indexOf('SFG_AUDITQ_') === 0) throw new Error('injected getProperty failure'); return get.call(props, k); };
    return props;
  };
  return { st, restore: () => { C.PropertiesService.getDocumentProperties = realGet; } };
}

/* ===================== F: ลายนิ้วมือ v2 ===================== */

test('R4-F1', 'P2', 'แก้ใบสั่งผลิต: ไม่ส่ง soRef (คงเดิม) กับ soRef ว่าง (ล้างค่า) ด้วยรหัสเดิม → conflict ไม่ล้างค่า · รหัสใหม่ล้างค่าได้', () => {
  const C = fresh();
  const o = must(C.sfgCreateOrder(orderPayload(60, { soRef: 'SO-R4' })), 'seed');
  const p1 = { pdnId: o.pdnId, remark: 'แก้หมายเหตุ', requestId: 'R4F1' };
  must(C.sfgUpdateOrder(plain(p1)), 'update 1');
  clearCache(C);
  const r2 = C.sfgUpdateOrder(plain(Object.assign({}, p1, { soRef: '' })));
  ok(!r2.ok && r2.conflict === true && !r2.legacy, 'รหัสเดิม + เจตนาต่าง (ล้าง soRef) → conflict: ' + (r2.message || ''));
  eq(orderOf(C, o.pdnId).salesOrderRef, 'SO-R4', 'SO ยังคงเดิม');
  ok(C.requestFingerprint_('UPDATE_ORDER', p1) !== C.requestFingerprint_('UPDATE_ORDER', Object.assign({}, p1, { soRef: '' })), 'ลายนิ้วมือต่างกัน');
  must(C.sfgUpdateOrder(plain(Object.assign({}, p1, { soRef: '', requestId: 'R4F1-NEW' }))), 'clear with new id');
  eq(orderOf(C, o.pdnId).salesOrderRef, '', 'รหัสใหม่ล้าง SO ได้ (positive control)');
});

test('R4-F2', 'P2', 'ค่าที่เท่ากันจริงยังได้ผลเดิม: null = ค่าว่าง · ช่องว่างล้วน = ค่าว่าง · ตัวเลขในรูปข้อความ = ตัวเลข · สลับลำดับฟิลด์', () => {
  const C = fresh();
  const fp = (p) => C.requestFingerprint_('UPDATE_ORDER', p);
  const base = { pdnId: 'PDN-X', soRef: '', remark: 'abc', qty: 10 };
  eq(fp(Object.assign({}, base, { soRef: null })), fp(base), 'soRef null = soRef ว่าง');
  eq(fp(Object.assign({}, base, { soRef: '   ' })), fp(base), 'soRef ช่องว่างล้วน = soRef ว่าง');
  eq(fp({ qty: ' 10 ', remark: ' abc ', soRef: '', pdnId: 'PDN-X' }), fp(base), 'ตัวเลขข้อความ + trim + สลับลำดับ = เท่ากัน');
  eq(fp(Object.assign({}, base, { cardJobId: 'J', requestId: 'R' })), fp(base), 'ไม่นับ requestId / cardJobId');
  ok(fp(Object.assign({}, base, { soRef: undefined })) !== fp(base), 'ไม่ส่ง soRef ≠ soRef ว่าง');
  ok(fp(Object.assign({}, base, { flag: false })) !== fp(base), 'false ≠ ไม่ส่งฟิลด์');
  ok(new RegExp('^' + C.FP_VERSION + ':[0-9a-f]{64}$').test(fp(base)) && C.FP_VERSION !== 'v1', 'รูปแบบ ' + C.FP_VERSION + ':<sha256> (รุ่นปัจจุบัน ไม่ใช่ v1)');
});

test('R4-F3', 'P2', 'ลายนิ้วมือ v1 ใน Journal/cache (จาก v1.2.1) แล้วส่งรหัสเดิมซ้ำ → legacy conflict ไม่ตอบสำเร็จ ไม่บันทึกซ้ำ', () => {
  const C = fresh();
  const p = orderPayload(30, { requestId: 'R4F3' });
  must(C.sfgCreateOrder(plain(p)), 'create');
  const head = C.readJournal_().heads.filter((x) => x.head.requestId === 'R4F3')[0];
  C.updateJournalHead_(head, { fingerprint: 'v1:' + 'a'.repeat(64) });
  clearCache(C);
  const n0 = rowsOf(C, 'orders').length;
  const r = C.sfgCreateOrder(plain(p));
  ok(!r.ok && r.conflict === true && r.legacy === true, 'Journal v1 → legacy conflict: ' + (r.message || ''));
  C.__mock.store.cache['REQ_R4F3C'] = JSON.stringify({ a: 'CREATE_ORDER', t: '', fp: 'v1:' + 'b'.repeat(64), r: '{}' });
  const r2 = C.sfgCreateOrder(plain(Object.assign({}, p, { requestId: 'R4F3C' })));
  ok(!r2.ok && r2.conflict === true && r2.legacy === true, 'cache v1 → legacy conflict');
  eq(rowsOf(C, 'orders').length, n0, 'ไม่มีใบสั่งผลิตเพิ่ม');
});

/* ===================== A: ประวัติการแก้ไขตรง ===================== */

test('R4-A1', 'P2', 'เขียนคิวสำเร็จแต่ตอบ error และอ่านคิวกลับไม่ได้ (ต้องใช้ทางสำรอง) → ทางสำรองใช้รหัส LOG-M เดิม · drain ไม่เขียนซ้ำ · มี 1 แถว', () => {
  const C = fresh();
  K.newOrder(C, 40);
  const w = wrapProps(C, { persist: true, failGet: true });
  try { C.onEdit(dbEdit(C, 'R4-A1 edit')); } finally { w.restore(); }
  ok(w.st.fired && w.st.persisted, 'fault เกิดจริง และเหตุการณ์อยู่ในคิวก่อน error');
  must(C.sfgRefreshAfterAction(), 'refresh');
  const rows = sheetEdits(C, 'R4-A1 edit');
  eq(rows.length, 1, 'มี SHEET_EDIT แถวเดียว');
  ok(rows.length === 1 && /^LOG-M/.test(String(rows[0].logId)), 'ใช้รหัสคงที่ LOG-M…: ' + (rows[0] && rows[0].logId));
  eq(queued(C), 0, 'คิวว่าง');
});

test('R4-A2', 'P2', 'เขียนคิวสำเร็จแต่ตอบ error (อ่านคิวกลับได้) → ไม่ใช้ทางสำรอง · มี 1 แถว รหัส LOG-M เดิม', () => {
  const C = fresh();
  K.newOrder(C, 40);
  const w = wrapProps(C, { persist: true });
  let ev = null;
  try { C.onEdit(dbEdit(C, 'R4-A2 edit')); } finally { w.restore(); }
  ok(w.st.fired && w.st.persisted, 'fault เกิดจริงหลังบันทึกคิว');
  must(C.sfgRefreshAfterAction(), 'refresh');
  const rows = sheetEdits(C, 'R4-A2 edit');
  ev = rows[0];
  ok(rows.length === 1 && /^LOG-M/.test(String(ev && ev.logId)), 'มีแถวเดียว รหัส LOG-M: ' + JSON.stringify(rows.map((r) => r.logId)));
  eq(queued(C), 0, 'คิวว่าง');
});

test('R4-A3', 'P3', 'คิวใช้ไม่ได้เลย (error ก่อนบันทึก) → ทางสำรองใต้ Lock ใช้รหัส LOG-M เดิม (ไม่เปลี่ยนเป็น LOG-0000xx)', () => {
  const C = fresh();
  K.newOrder(C, 40);
  const w = wrapProps(C, { persist: false });
  try { C.onEdit(dbEdit(C, 'R4-A3 edit')); } finally { w.restore(); }
  ok(w.st.fired && !w.st.persisted, 'fault เกิดก่อนบันทึกคิว');
  const rows = sheetEdits(C, 'R4-A3 edit');
  ok(rows.length === 1 && /^LOG-M/.test(String(rows[0].logId)), 'เขียนทันทีใต้ Lock 1 แถว รหัส LOG-M: ' + JSON.stringify(rows.map((r) => r.logId)));
  must(C.sfgRefreshAfterAction(), 'refresh');
  eq(sheetEdits(C, 'R4-A3 edit').length, 1, 'หลังรีเฟรชยังมีแถวเดียว');
});

test('R4-A4', 'P3', 'Log ปกติที่ยังไม่มีรหัสยังได้รหัส LOG- ตามลำดับ · แถวที่มีรหัสคงที่อยู่แล้วใช้รหัสเดิม', () => {
  const C = fresh();
  const o = K.newOrder(C, 40);
  must(C.sfgUpdateOrder({ pdnId: o.pdn, remark: 'ปกติ', requestId: 'R4A4' }), 'normal update');
  const normal = rowsOf(C, 'changelog').filter((r) => r.action === 'UPDATE_ORDER').pop();
  ok(normal && /^LOG-\d{6}$/.test(String(normal.logId)), 'Log ปกติได้รหัส LOG-xxxxxx: ' + (normal && normal.logId));
  C.withLockWait_(5000, () => {
    C.logChange_('TEST', 'Test', 'X', 'f', 'a', 'b', 'r4', 'TEST');
    C.__logBuffer.push({ logId: 'LOG-MFIXED01', timestamp: C.nowDate_(), user: 't', action: 'TEST_FIXED', entity: 'Test', entityId: 'Y', field: 'f', oldValue: '', newValue: 'z', reason: 'r4', source: 'TEST' });
    C.flushLog_();
  });
  const t = rowsOf(C, 'changelog').filter((r) => r.action === 'TEST' || r.action === 'TEST_FIXED');
  ok(t.length === 2 && /^LOG-\d{6}$/.test(String(t.find((r) => r.action === 'TEST').logId)) && t.find((r) => r.action === 'TEST_FIXED').logId === 'LOG-MFIXED01', 'รหัส: ' + JSON.stringify(t.map((r) => r.action + '=' + r.logId)));
});

K.finish(LABEL, path.join(OUT, `regressions-r4-${LABEL}.json`), 'รอบ 4');
