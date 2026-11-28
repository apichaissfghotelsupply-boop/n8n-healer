/**
 * run-regressions-r6.js — ชุดเพิ่มของ Claude รอบ 6 (v1.2.4) ประกอบชุดตรวจของผู้ตรวจ (checks/migration-format.cjs)
 * ⚠ ไม่ใช้แทนชุดของผู้ตรวจ · เน้นเส้นทางที่สคริปต์ของผู้ตรวจไม่ได้บังคับ: ปรับรูปแบบไม่สำเร็จ / บันทึก flag ไม่สำเร็จ / รีเฟรช
 *   ไฟล์อัปเกรดที่คอลัมน์ข้อความยังเป็น General และยังไม่มี COLUMN_FORMAT_VERSION:
 *   - อ่าน flag ไม่ได้ → ต้องปรับรูปแบบซ้ำ แล้วเก็บ SO 001234 เป็นข้อความ
 *   - ปรับรูปแบบไม่สำเร็จ → หยุดก่อนมีรายการธุรกิจ แจ้งผู้ใช้ · ลองใหม่ด้วยรหัสเดิม = ใบเดียว SO "001234"
 * รัน:  node tests/run-regressions-r6.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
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
console.log('SFG — Regression tests round 6 (Claude) · src=' + SRC + ' · label=' + LABEL + '\n');

/** จำลองไฟล์ที่อัปเกรดแล้วยังไม่รัน Setup: คอลัมน์ SO เป็น General และไม่มี flag */
function oldSheet() {
  const C = fresh(), tb = C.tableOf_('orders');
  tb.sh.getRange(2, tb.col.salesOrderRef + 1, tb.sh.getMaxRows() - 1, 1).setNumberFormat('General');
  C.PropertiesService.getDocumentProperties().deleteProperty('COLUMN_FORMAT_VERSION');
  C.clearTableCache_();
  return C;
}
const sos = (C, pdn) => { C.clearTableCache_(); return rowsOf(C, 'orders').filter((o) => C.str_(o.pdnId) === pdn).map((o) => o.salesOrderRef); };
const heads = (C, rid) => C.readJournal_().heads.filter((x) => x.head.requestId === rid);
const flag = (C) => C.PropertiesService.getDocumentProperties().getProperty('COLUMN_FORMAT_VERSION');
const rangeProto = (C) => Object.getPrototypeOf(C.__mock.ss.getSheetByName(C.SH.ORDERS).getRange(1, 1));
/** ห่อ DocumentProperties ชั่วคราว (opt.getThrows / opt.setThrows / opt.docThrows ครั้งเดียว) */
function wrapProps(C, opt) {
  const P = C.PropertiesService, real = P.getDocumentProperties, st = { get: 0, set: 0, doc: 0 };
  P.getDocumentProperties = function () {
    if (opt.docThrows && !st.doc) { st.doc++; throw new Error('injected getDocumentProperties failure'); }
    const p = real.call(P), get = p.getProperty, set = p.setProperty;
    p.getProperty = function (k) { if (opt.getThrows && k === 'COLUMN_FORMAT_VERSION' && !st.get) { st.get++; throw new Error('injected flag read failure'); } return get.call(p, k); };
    p.setProperty = function (k, v) { if (opt.setThrows && k === 'COLUMN_FORMAT_VERSION' && !st.set) { st.set++; throw new Error('injected flag write failure'); } return set.call(p, k, v); };
    return p;
  };
  return { st, restore: () => { P.getDocumentProperties = real; } };
}
/** ทำให้ setNumberFormat ล้ม n ครั้ง (จำลองการปรับรูปแบบไม่สำเร็จ) */
function failFormats(C, n) {
  const proto = rangeProto(C), orig = proto.setNumberFormat, st = { fired: 0 };
  proto.setNumberFormat = function (f) { if (st.fired < n) { st.fired++; throw new Error('injected setNumberFormat failure'); } return orig.call(this, f); };
  return { st, restore: () => { proto.setNumberFormat = orig; } };
}
const payload = (rid, pdn) => orderPayload(10, { pdnId: pdn || 'R6-PDN', soRef: '001234', requestId: rid });

test('R6-F1', 'P2', 'อ่าน flag ไม่ได้หนึ่งครั้ง → ปรับรูปแบบซ้ำ · สร้างใบสั่งได้ SO "001234" · ลองซ้ำรหัสเดิม = ใบเดียว', () => {
  const C = oldSheet();
  const w = wrapProps(C, { getThrows: true });
  let r1;
  try { r1 = C.sfgCreateOrder(payload('R6F1')); } finally { w.restore(); }
  ok(w.st.get === 1, 'fault เกิดจริง (อ่าน flag ล้ม ' + w.st.get + ' ครั้ง)');
  ok(r1.ok, 'สร้างสำเร็จ: ' + (r1.message || ''));
  eq(sos(C, 'R6-PDN'), ['001234'], 'SO เป็นข้อความ 001234');
  const r2 = C.sfgCreateOrder(payload('R6F1'));
  ok(r2.ok && r2.duplicate, 'ลองซ้ำรหัสเดิม = ผลเดิม');
  eq(sos(C, 'R6-PDN'), ['001234'], 'ยังมีใบเดียว SO 001234');
});

test('R6-F2', 'P2', 'เปิด DocumentProperties ไม่ได้หนึ่งครั้ง → ยังปรับรูปแบบและเก็บ SO "001234"', () => {
  const C = oldSheet();
  const w = wrapProps(C, { docThrows: true });
  let r1;
  try { r1 = C.sfgCreateOrder(payload('R6F2')); } finally { w.restore(); }
  ok(w.st.doc === 1, 'fault เกิดจริง');
  ok(r1.ok, 'สร้างสำเร็จ: ' + (r1.message || ''));
  eq(sos(C, 'R6-PDN'), ['001234'], 'SO เป็นข้อความ 001234');
});

test('R6-F3', 'P1', 'ปรับรูปแบบคอลัมน์ไม่สำเร็จ → หยุดก่อนมีรายการธุรกิจ แจ้งผู้ใช้ · ลองใหม่ด้วยรหัสเดิม = ใบเดียว SO "001234"', () => {
  const C = oldSheet();
  const f = failFormats(C, 1);
  let r1;
  try { r1 = C.sfgCreateOrder(payload('R6F3')); } finally { f.restore(); }
  ok(f.st.fired === 1, 'fault เกิดจริง (setNumberFormat ล้ม)');
  ok(!r1.ok && !r1.uncertain, 'ตอบไม่สำเร็จแบบแน่นอน (ไม่ใช่ uncertain)');
  ok(/ยังบันทึกไม่ได้/.test(r1.message || '') && /ยังไม่มีข้อมูลใดถูกบันทึก/.test(r1.message || ''), 'ข้อความแจ้งผู้ใช้: ' + (r1.message || ''));
  eq(sos(C, 'R6-PDN').length, 0, 'ยังไม่มีใบสั่ง');
  eq(heads(C, 'R6F3').length, 0, 'ไม่มีคำขอใน Journal (ยังไม่เริ่มเขียน)');
  ok(!flag(C), 'ยังไม่ตั้ง flag');
  const r2 = C.sfgCreateOrder(payload('R6F3'));
  ok(r2.ok && !r2.duplicate, 'ลองใหม่ด้วยรหัสเดิม → สร้างครั้งแรกจริง');
  eq(sos(C, 'R6-PDN'), ['001234'], 'ใบเดียว SO 001234');
  eq(String(flag(C)), '1', 'ตั้ง flag แล้ว');
});

test('R6-F4', 'P3', 'บันทึก flag ไม่สำเร็จ → ใบสั่งยังถูกต้อง · คำสั่งถัดไปปรับรูปแบบซ้ำแล้วตั้ง flag ได้', () => {
  const C = oldSheet();
  const w = wrapProps(C, { setThrows: true });
  let r1;
  try { r1 = C.sfgCreateOrder(payload('R6F4')); } finally { w.restore(); }
  ok(w.st.set === 1 && r1.ok, 'fault เกิดจริง และสร้างสำเร็จ');
  eq(sos(C, 'R6-PDN'), ['001234'], 'SO เป็นข้อความ 001234');
  ok(!flag(C), 'flag ยังไม่ถูกตั้ง');
  must(C.sfgCreateOrder(payload('R6F4-B', 'R6-PDN-B')), 'next command');
  eq(sos(C, 'R6-PDN-B'), ['001234'], 'ใบที่สอง SO 001234');
  eq(String(flag(C)), '1', 'คำสั่งถัดไปตั้ง flag ได้');
});

test('R6-F5', 'P2', 'รีเฟรชบนไฟล์ที่ปรับรูปแบบไม่สำเร็จ → เลื่อนการทำคำขอค้างออกไป (ยังค้างใน Journal) · คำสั่งถัดไปทำให้ครบด้วย SO "001234"', () => {
  const C = oldSheet();
  C.__mock.failWrites({ sheet: C.SH.ORDERS, method: 'setValues', count: 1 });
  const r1 = C.sfgCreateOrder(payload('R6F5'));
  C.__mock.clearFaults();
  ok(!r1.ok && r1.uncertain, 'สร้างคำขอค้าง (เขียนชีตล้มหลังบันทึก Journal)');
  // ทำให้ไฟล์กลับเป็นสภาพก่อนปรับรูปแบบ แล้วให้การปรับรูปแบบล้มระหว่างรีเฟรช
  const tb = C.tableOf_('orders');
  tb.sh.getRange(2, tb.col.salesOrderRef + 1, tb.sh.getMaxRows() - 1, 1).setNumberFormat('General');
  C.PropertiesService.getDocumentProperties().deleteProperty('COLUMN_FORMAT_VERSION');
  C.clearTableCache_();
  const f = failFormats(C, 1);
  let rr;
  try { rr = C.sfgRefreshAfterAction(); } finally { f.restore(); }
  ok(f.st.fired === 1, 'fault เกิดจริงระหว่างรีเฟรช');
  ok(/เลื่อนการทำรายการค้าง/.test(String(rr.text || rr.message || '')), 'รีเฟรชแจ้งว่าเลื่อน: ' + (rr.text || rr.message));
  ok(heads(C, 'R6F5').some((h) => h.head.status === 'PENDING'), 'คำขอยังค้าง (PENDING)');
  eq(sos(C, 'R6-PDN').length, 0, 'ยังไม่มีใบสั่ง');
  const r2 = C.sfgCreateOrder(payload('R6F5'));
  ok(r2.ok, 'คำสั่งถัดไป (รหัสเดิม) สำเร็จ: ' + (r2.message || ''));
  eq(sos(C, 'R6-PDN'), ['001234'], 'ใบเดียว SO 001234');
});

test('R6-F6', 'P3', 'ไฟล์ติดตั้งใหม่ (มี flag แล้ว): คำสั่งปกติไม่ปรับรูปแบบซ้ำ', () => {
  const C = fresh();
  const proto = rangeProto(C), orig = proto.setNumberFormat;
  let calls = 0;
  proto.setNumberFormat = function (f) { calls++; return orig.call(this, f); };
  try { must(C.sfgCreateOrder(payload('R6F6')), 'create'); } finally { proto.setNumberFormat = orig; }
  eq(calls, 0, 'ไม่มีการเรียก setNumberFormat ระหว่างคำสั่ง');
  eq(sos(C, 'R6-PDN'), ['001234'], 'SO เป็นข้อความ 001234');
});

K.finish(LABEL, path.join(OUT, `regressions-r6-${LABEL}.json`), 'รอบ 6');
