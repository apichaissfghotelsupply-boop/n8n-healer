/**
 * run-regressions-r5.js — ชุดเพิ่มของ Claude รอบ 5 (v1.2.3) · เขียนจาก “คำอธิบาย” ในผลตรวจ v1.2.2 ของผู้ตรวจ
 * ⚠ ไม่ใช่ชุดตรวจของผู้ตรวจ และไม่ใช้แทน — ไฟล์ชุดตรวจรอบนี้ยังไม่มาถึงเซสชันพัฒนา (ดู FIX_REPORT.md)
 *   ID  เลขเอกสารที่หน้าตาเป็นตัวเลข (เช่น PDN 12345.10 กับ 12345.1) ต้องไม่ถูกมองเป็นคำขอเดียวกัน
 *   TXT เลขอ้างอิง (เช่น SO 001234) ต้องเก็บเป็นข้อความ ไม่เสียศูนย์นำหน้า — ทั้งไฟล์ใหม่ ไฟล์ที่อัปเกรด และแถวที่เพิ่มใหม่
 * รัน:  node tests/run-regressions-r5.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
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
console.log('SFG — Regression tests round 5 (Claude, from reviewer description) · src=' + SRC + ' · label=' + LABEL + '\n');

const clearCache = (C) => Object.keys(C.__mock.store.cache).forEach((k) => { delete C.__mock.store.cache[k]; });
const plain = (x) => JSON.parse(JSON.stringify(x));
const orderOf = (C, pdn) => { C.clearTableCache_(); return C.readRows_('orders').find((o) => C.str_(o.pdnId) === pdn); };
/** ค่าในเซลล์จริงของคอลัมน์ (ไม่ผ่าน str_) */
function rawCell(C, t, field, pdn) {
  C.clearTableCache_();
  const tb = C.tableOf_(t), row = C.readRows_(t).find((o) => C.str_(o.pdnId) === pdn);
  return row ? tb.sh.getRange(row._row, tb.col[field] + 1).getValue() : undefined;
}

/* ===================== ID: เลขเอกสารที่หน้าตาเป็นตัวเลข ===================== */

test('R5-ID1', 'P1', 'PDN 12345.10 กับ 12345.1 เป็นคนละใบ: ใช้รหัสคำขอเดิมแก้หมายเหตุใบที่สอง → ต้องไม่ตอบว่าสำเร็จ (conflict) · รหัสใหม่บันทึกได้', () => {
  const C = fresh();
  must(C.sfgCreateOrder(orderPayload(10, { pdnId: '12345.10' })), 'create 12345.10');
  must(C.sfgCreateOrder(orderPayload(10, { pdnId: '12345.1' })), 'create 12345.1');
  ok(orderOf(C, '12345.10') && orderOf(C, '12345.1') && orderOf(C, '12345.10')._row !== orderOf(C, '12345.1')._row, 'มี 2 ใบแยกกันในชีต');
  must(C.sfgUpdateOrder({ pdnId: '12345.10', remark: 'หมายเหตุ A', requestId: 'R5ID1' }), 'update first');
  clearCache(C);
  const r2 = C.sfgUpdateOrder({ pdnId: '12345.1', remark: 'หมายเหตุ A', requestId: 'R5ID1' });
  ok(!(r2.ok && r2.duplicate), 'ไม่ตอบว่าบันทึกซ้ำสำเร็จ: ' + (r2.message || ''));
  ok(!r2.ok && r2.conflict === true, 'รหัสเดิมกับใบสั่งอื่น → conflict');
  eq(C.str_(orderOf(C, '12345.1').remark), '', 'ใบที่สองยังไม่ถูกแก้ (ไม่มีการเขียน)');
  must(C.sfgUpdateOrder({ pdnId: '12345.1', remark: 'หมายเหตุ A', requestId: 'R5ID1-NEW' }), 'update with new id');
  eq(C.str_(orderOf(C, '12345.1').remark), 'หมายเหตุ A', 'รหัสใหม่บันทึกใบที่สองได้');
  eq(C.str_(orderOf(C, '12345.10').remark), 'หมายเหตุ A', 'ใบแรกถูกต้อง');
});

test('R5-ID2', 'P1', 'ลายนิ้วมือ: ข้อความตัวเลขรูปแบบไม่มาตรฐานไม่ถูกรวมกับตัวเลขอื่น (12345.10 ≠ 12345.1, 1.0 ≠ 1) · ตัวเลขรูปแบบมาตรฐานยังเท่ากัน (100 = "100")', () => {
  const C = fresh();
  const fp = (p) => C.requestFingerprint_('UPDATE_ORDER', p);
  ok(fp({ pdnId: '12345.10', remark: 'x' }) !== fp({ pdnId: '12345.1', remark: 'x' }), '12345.10 ≠ 12345.1');
  ok(fp({ pdnId: 'X', soRef: '1.0' }) !== fp({ pdnId: 'X', soRef: '1' }), '1.0 ≠ 1');
  ok(fp({ pdnId: 'X', soRef: '001234' }) !== fp({ pdnId: 'X', soRef: '1234' }), '001234 ≠ 1234');
  eq(fp({ pdnId: 'X', qty: '100' }), fp({ pdnId: 'X', qty: 100 }), '"100" = 100');
  eq(fp({ pdnId: 'X', qty: ' 12.5 ' }), fp({ pdnId: 'X', qty: 12.5 }), '" 12.5 " = 12.5');
  eq(fp({ pdnId: '12345.1' }), fp({ pdnId: 12345.1 }), '"12345.1" = 12345.1 (รหัสเดียวกัน)');
});

/* ===================== TXT: เลขอ้างอิงเป็นข้อความ ===================== */

test('R5-TXT1', 'P2', 'หลัง Setup: ใบสั่งที่มี SO 001234 อ่านกลับได้ 001234 (ไม่เสียศูนย์นำหน้า) · แก้เป็น 000777 ก็ยังครบ', () => {
  const C = fresh();
  const o = must(C.sfgCreateOrder(orderPayload(10, { soRef: '001234' })), 'create');
  const v = rawCell(C, 'orders', 'salesOrderRef', o.pdnId);
  ok(v === '001234', 'ค่าในเซลล์ = "001234" (ข้อความ) · ได้ ' + JSON.stringify(v));
  must(C.sfgUpdateOrder({ pdnId: o.pdnId, soRef: '000777', requestId: 'R5TXT1' }), 'update soRef');
  eq(rawCell(C, 'orders', 'salesOrderRef', o.pdnId), '000777', 'แก้เป็น 000777 แล้วยังเป็นข้อความครบ');
});

test('R5-TXT2', 'P2', 'ไฟล์ที่อัปเกรดโดยยังไม่รัน Setup (คอลัมน์ข้อความยังไม่มีรูปแบบ @) → คำสั่งแรกปรับรูปแบบให้เอง · SO 001234 ไม่เสียศูนย์', () => {
  const C = fresh();
  const tb = C.tableOf_('orders');
  tb.sh.getRange(2, tb.col.salesOrderRef + 1, tb.sh.getMaxRows() - 1, 1).setNumberFormat('General');
  C.PropertiesService.getDocumentProperties().deleteProperty('COLUMN_FORMAT_VERSION');
  C.clearTableCache_();
  const o = must(C.sfgCreateOrder(orderPayload(10, { soRef: '001234' })), 'create');
  const v = rawCell(C, 'orders', 'salesOrderRef', o.pdnId);
  ok(v === '001234', 'ค่าในเซลล์ = "001234" · ได้ ' + JSON.stringify(v));
});

test('R5-TXT3', 'P2', 'แถวที่ระบบเพิ่มใหม่ (เกินจำนวนแถวที่มีอยู่) ยังเก็บเลขอ้างอิงเป็นข้อความ', () => {
  const C = fresh();
  const tb = C.tableOf_('orders');
  tb.sh._maxRows = Math.max(tb.sh.getLastRow(), 1); // ไม่มีแถวว่างเหลือ → ต้อง insert แถวใหม่
  C.clearTableCache_();
  const o = must(C.sfgCreateOrder(orderPayload(10, { soRef: '000123' })), 'create');
  ok(C.tableOf_('orders').sh.getMaxRows() > 1, 'มีการเพิ่มแถว');
  const v = rawCell(C, 'orders', 'salesOrderRef', o.pdnId);
  ok(v === '000123', 'ค่าในเซลล์ = "000123" · ได้ ' + JSON.stringify(v));
});

test('R5-TXT4', 'P3', 'PDN ที่กรอกเองแบบตัวเลขขึ้นต้นด้วยศูนย์ (00123) และรายการ/ล็อตที่อ้างถึง ยังเป็นข้อความ (control)', () => {
  const C = fresh();
  const o = must(C.sfgCreateOrder(orderPayload(10, { pdnId: '00123' })), 'create');
  eq(o.pdnId, '00123', 'เลข PDN ที่ตอบกลับ');
  eq(rawCell(C, 'orders', 'pdnId', '00123'), '00123', 'DB_Orders เก็บ 00123');
  ok(rowsOf(C, 'lines').some((l) => C.str_(l.pdnId) === '00123'), 'DB_OrderLines อ้างถึง 00123');
});

K.finish(LABEL, path.join(OUT, `regressions-r5-${LABEL}.json`), 'รอบ 5');
