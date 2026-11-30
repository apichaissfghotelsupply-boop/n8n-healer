/**
 * run-regressions-r8.js — ชุดเพิ่มของ Claude รอบ 8 (v1.2.6) ประกอบชุดตรวจของผู้ตรวจ (checks/audit-fallback-recovery.cjs)
 * ⚠ ไม่ใช้แทนชุดของผู้ตรวจ · เน้นการ “ซ่อม” แถวที่ทางสำรองบันทึกแบบลดระดับ (คิวใช้ไม่ได้ + ตั้งรูปแบบ LOG_Changes ไม่ได้พร้อมกัน):
 *   - ซ่อมไม่ได้ (รูปแบบยังล้ม) → ข้อมูลกู้คืนต้องยังอยู่ครบ และสำเนาในคิว (ถ้ามี) ต้องไม่ถูกลบ
 *   - ทุกเส้นทางที่ drain ซ่อมได้: รีเฟรช · คำสั่งจากฟอร์ม · แก้ไขตรงครั้งถัดไป · หลายแถวพร้อมกัน
 *   - ข้อมูลกู้คืนเสีย/รหัสไม่ตรงแถว → ไม่แตะ ไม่ล้ม · เมนูตรวจความถูกต้องแสดงแถวที่รอซ่อม · ไม่มีอะไรให้ซ่อม = ไม่เขียน LOG_Changes
 *   - ค่าของผู้ใช้มีข้อความเหมือนเครื่องหมายข้อมูลกู้คืน → ยังอ่านข้อมูลกู้คืนจริงได้ถูก
 * เกณฑ์ร่วม: หลังซ่อม แถวเดิม (รหัส LOG-M เดิม · แถวเดียว) มี Entity ID / Old / New เป็นข้อความตรงทุกหลัก และไม่เหลือข้อมูลกู้คืน
 * รัน:  node tests/run-regressions-r8.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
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
console.log('SFG — Regression tests round 8 (Claude) · src=' + SRC + ' · label=' + LABEL + '\n');

const TAG = '[[SFG-RAW]]';
const TEXT_COLS = ['user', 'action', 'entity', 'entityId', 'field', 'oldValue', 'newValue', 'reason', 'source'];

/** ไฟล์อัปเกรด: คอลัมน์ข้อความของ LOG_Changes เป็น General · ไม่มี flag · ใบสั่ง pdnId (ค่าเริ่มต้น "004567") ช่อง SO เป็นข้อความ "000777" */
function oldLogFile(pdnId) {
  const C = fresh();
  const pdn = must(C.sfgCreateOrder(orderPayload(40, { pdnId: pdnId || '004567' })), 'order').pdnId;
  C.clearTableCache_();
  const orders = C.tableOf_('orders'), log = C.tableOf_('changelog');
  const cell = orders.sh.getRange(C.findRow_('orders', pdn)._row, orders.col.salesOrderRef + 1);
  cell.setNumberFormat('@').setValue('000777');
  C.PropertiesService.getDocumentProperties().deleteProperty('COLUMN_FORMAT_VERSION');
  TEXT_COLS.forEach((k) => log.sh.getRange(2, log.col[k] + 1, log.sh.getMaxRows() - 1, 1).setNumberFormat('General'));
  C.clearTableCache_();
  return { C, pdn, cell };
}
function editSo(x, to) {
  const old = x.cell.getValue();
  x.cell.setValue(to);
  return { source: x.C.__mock.ss, range: x.cell, oldValue: old, value: x.cell.getValue() };
}
const edits = (C) => rowsOf(C, 'changelog').filter((r) => r.action === 'SHEET_EDIT');
const queueOf = (C) => C.pendingAuditEvents_();
const isText = (v, s) => typeof v === 'string' && v === s;
const exact = (r, ent, oldV, newV) => !!r && isText(r.entityId, ent) && isText(r.oldValue, oldV) && isText(r.newValue, newV);
const hasRaw = (r) => !!r && String(r.reason).indexOf(TAG) >= 0;
const brief = (rows) => JSON.stringify(rows.map((r) => [r.logId, r.entityId, r.oldValue, r.newValue, hasRaw(r) ? 'RAW' : '-']));
/** setNumberFormat บนแท็บ LOG_Changes ล้มทุกครั้งจนกว่าจะ restore */
function failLogFormats(C) {
  const logName = C.SH.LOG;
  const proto = Object.getPrototypeOf(C.__mock.ss.getSheetByName(logName).getRange(1, 1)), orig = proto.setNumberFormat, st = { fired: 0 };
  proto.setNumberFormat = function (f) { if (this.getSheet().getName() === logName) { st.fired++; throw new Error('injected LOG_Changes format failure'); } return orig.call(this, f); };
  return { st, restore: () => { proto.setNumberFormat = orig; } };
}
/** คิวประวัติใช้ไม่ได้: 'lost' = ล้มก่อนบันทึก (ทุกครั้งจนกว่าจะ restore) · 'savedNoRead' = บันทึกแล้วตอบ error และอ่านกลับไม่ได้ */
function wrapQueue(C, mode) {
  const P = C.PropertiesService, real = P.getDocumentProperties, st = { fired: 0, persisted: 0 };
  P.getDocumentProperties = function () {
    const p = real.call(P), set = p.setProperties, get = p.getProperty;
    p.setProperties = function (o) {
      if (Object.keys(o).some((k) => k.indexOf('SFG_AUDITQ_') === 0)) {
        st.fired++;
        if (mode !== 'lost') { set.call(p, o); st.persisted++; }
        throw new Error('injected audit queue failure (' + mode + ')');
      }
      return set.call(p, o);
    };
    if (mode === 'savedNoRead') p.getProperty = function (k) { if (String(k).indexOf('SFG_AUDITQ_') === 0) throw new Error('injected queue read failure'); return get.call(p, k); };
    return p;
  };
  return { st, restore: () => { P.getDocumentProperties = real; } };
}
/** สร้างแถวแบบลดระดับ: คิวใช้ไม่ได้ + ตั้งรูปแบบ LOG_Changes ไม่ได้ ระหว่าง onEdit */
function degradedEdit(x, to, mode) {
  const w = wrapQueue(x.C, mode || 'lost'), f = failLogFormats(x.C);
  try { x.C.onEdit(editSo(x, to)); } finally { f.restore(); w.restore(); }
  return { w, f };
}

test('R8-H1', 'P2', 'ซ่อมไม่ได้ระหว่างรูปแบบยังล้ม → ข้อมูลกู้คืนยังอยู่ครบ (แถวเดิม) · บริการกลับมา → รีเฟรชซ่อมเป็นข้อความตรงทุกหลัก · รีเฟรชซ้ำคงรหัสเดิมแถวเดียว', () => {
  const x = oldLogFile(), C = x.C;
  const d = degradedEdit(x, '001234');
  ok(d.w.st.fired >= 1 && d.f.st.fired >= 1, 'fault เกิดจริงทั้งคิวและการตั้งรูปแบบ');
  let rows = edits(C);
  ok(rows.length === 1 && hasRaw(rows[0]), 'มีแถวแบบลดระดับ 1 แถวพร้อมข้อมูลกู้คืน: ' + brief(rows));
  const id = rows[0] && rows[0].logId;
  // รีเฟรชครั้งแรกขณะรูปแบบยังล้ม → ยังซ่อมไม่ได้ ต้องไม่ทิ้งข้อมูลกู้คืน
  const f = failLogFormats(C);
  let rr;
  try { rr = C.sfgRefreshAfterAction(); } finally { f.restore(); }
  ok(f.st.fired >= 1, 'fault เกิดจริงระหว่างรีเฟรชครั้งแรก');
  rows = edits(C);
  ok(rr.ok && rows.length === 1 && rows[0].logId === id && hasRaw(rows[0]), 'ขณะยังล้ม: แถวเดิม ข้อมูลกู้คืนยังอยู่: ' + brief(rows));
  ok(/ยังบันทึกประวัติการแก้ไขตรงที่ค้างไม่สำเร็จ/.test(String(rr.text || '')), 'ข้อความรีเฟรชบอกว่ายังค้าง: ' + (rr.text || rr.message));
  // บริการกลับมา
  const r2 = C.sfgRefreshAfterAction();
  rows = edits(C);
  ok(r2.ok && rows.length === 1 && rows[0].logId === id && exact(rows[0], '004567', '000777', '001234') && !hasRaw(rows[0]), 'ซ่อมแล้ว: รหัสเดิม · Entity ID / Old / New เป็นข้อความตรงทุกหลัก · ไม่เหลือข้อมูลกู้คืน: ' + brief(rows));
  ok(/ซ่อมค่าข้อความของประวัติที่บันทึกแบบลดระดับ 1 รายการ/.test(String(r2.text || '')), 'ข้อความรีเฟรชแจ้งการซ่อม: ' + (r2.text || r2.message));
  must(C.sfgRefreshAfterAction(), 'refresh ซ้ำ');
  rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === id && exact(rows[0], '004567', '000777', '001234'), 'รีเฟรชซ้ำ: แถวเดียว รหัสเดิม ค่าคงเดิม: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R8-H2', 'P2', 'คิวบันทึกจริงแต่ยืนยันไม่ได้ + ตั้งรูปแบบล้ม → แถวแบบลดระดับ และสำเนาในคิวต้องยังไม่ถูกลบจนกว่าจะซ่อมได้ · บริการกลับมา → ซ่อมแล้วคิวว่าง แถวเดียว', () => {
  const x = oldLogFile(), C = x.C;
  const d = degradedEdit(x, '001234', 'savedNoRead');
  ok(d.w.st.persisted >= 1 && d.f.st.fired >= 1, 'fault เกิดจริง: คิวบันทึกแล้วแต่ยืนยันไม่ได้ + ตั้งรูปแบบล้ม');
  let rows = edits(C);
  const q = queueOf(C);
  ok(rows.length === 1 && hasRaw(rows[0]), 'แถวแบบลดระดับพร้อมข้อมูลกู้คืน: ' + brief(rows));
  ok(q.length === 1 && rows.length === 1 && q[0].logId === rows[0].logId && isText(q[0].oldValue, '000777') && isText(q[0].newValue, '001234'), 'สำเนาในคิวยังอยู่ (รหัสเดียวกัน ข้อความครบ): ' + JSON.stringify(q.map((r) => [r.logId, r.oldValue, r.newValue])));
  must(C.sfgRefreshAfterAction(), 'refresh');
  rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === q[0].logId && exact(rows[0], '004567', '000777', '001234') && !hasRaw(rows[0]), 'ซ่อมแล้ว แถวเดียว รหัสเดิม: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R8-H3', 'P2', 'ทางคำสั่งจากฟอร์ม · มีแถวแบบลดระดับ แล้วบันทึกคำสั่งใด ๆ หลังบริการกลับมา → คำสั่งซ่อมแถวให้ทันที (ไม่ต้องรีเฟรช)', () => {
  const x = oldLogFile(), C = x.C;
  degradedEdit(x, '001234');
  const id = (edits(C)[0] || {}).logId;
  const r = C.sfgUpdateOrder({ pdnId: x.pdn, remark: 'R8-H3', requestId: 'R8H3' });
  ok(r && r.ok, 'คำสั่งแก้ใบสั่งสำเร็จ: ' + (r && r.message));
  const rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === id && exact(rows[0], '004567', '000777', '001234') && !hasRaw(rows[0]), 'คำสั่งซ่อมแถวแล้ว: ' + brief(rows));
});

test('R8-H4', 'P2', 'ทางแก้ไขตรงครั้งถัดไป · มีแถวแบบลดระดับ แล้วแก้ช่องอื่นตรงในชีตหลังบริการกลับมา → ซ่อมแถวเดิม + บันทึกแถวใหม่เป็นข้อความ (คนละรหัส)', () => {
  const x = oldLogFile(), C = x.C;
  degradedEdit(x, '001234');
  const id1 = (edits(C)[0] || {}).logId;
  C.onEdit(editSo(x, '000042'));
  const rows = edits(C);
  const r1 = rows.find((r) => r.logId === id1), r2 = rows.find((r) => r.logId !== id1);
  ok(rows.length === 2, 'มี 2 แถว: ' + brief(rows));
  ok(exact(r1, '004567', '000777', '001234') && !hasRaw(r1), 'แถวเดิมถูกซ่อม: ' + brief(rows));
  ok(exact(r2, '004567', '001234', '000042') && /^LOG-M/.test(String(r2 && r2.logId)), 'แถวใหม่เป็นข้อความ รหัส LOG-M ของตัวเอง: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R8-H5', 'P2', 'หลายแถวแบบลดระดับ (แก้ 2 ครั้งขณะคิว + รูปแบบใช้ไม่ได้) → รีเฟรชครั้งเดียวซ่อมครบทุกแถว ด้วยรหัสและค่าของแต่ละแถว', () => {
  const x = oldLogFile(), C = x.C;
  degradedEdit(x, '001234');
  degradedEdit(x, '000042');
  let rows = edits(C);
  ok(rows.length === 2 && rows.every(hasRaw), 'มี 2 แถวแบบลดระดับ: ' + brief(rows));
  const ids = rows.map((r) => r.logId);
  const rr = C.sfgRefreshAfterAction();
  rows = edits(C);
  ok(rr.ok && /ซ่อมค่าข้อความของประวัติที่บันทึกแบบลดระดับ 2 รายการ/.test(String(rr.text || '')), 'รีเฟรชแจ้งซ่อม 2 รายการ: ' + (rr.text || rr.message));
  const a = rows.find((r) => r.logId === ids[0]), b = rows.find((r) => r.logId === ids[1]);
  ok(rows.length === 2 && exact(a, '004567', '000777', '001234') && exact(b, '004567', '001234', '000042') && !rows.some(hasRaw), 'ซ่อมครบทั้งสองแถว (รหัสเดิมแต่ละแถว): ' + brief(rows));
});

test('R8-H6', 'P3', 'ข้อมูลกู้คืนเสีย (JSON พัง) หรือรหัสไม่ตรงกับแถว → ไม่แตะแถวนั้น ไม่ล้มทั้งรีเฟรช และเมนูตรวจความถูกต้องยังทำงาน', () => {
  const x = oldLogFile(), C = x.C;
  degradedEdit(x, '001234');
  degradedEdit(x, '000042');
  C.clearTableCache_();
  const tb = C.tableOf_('changelog'), rows0 = C.readRows_('changelog').filter((r) => r.action === 'SHEET_EDIT');
  const bad = rows0[0], foreign = rows0[1];
  const cut = (s) => s.slice(0, s.indexOf(TAG) + TAG.length);
  tb.sh.getRange(bad._row, tb.col.reason + 1).setValue(cut(String(bad.reason)) + '{bad json');
  tb.sh.getRange(foreign._row, tb.col.reason + 1).setValue(String(foreign.reason).replace(String(foreign.logId), 'LOG-MNOTTHISROW'));
  C.clearTableCache_();
  const before = edits(C).map((r) => String(r.reason));
  const rr = C.sfgRefreshAfterAction();
  const after = edits(C);
  ok(rr.ok, 'รีเฟรชไม่ล้ม: ' + (rr.text || rr.message));
  ok(after.length === 2 && after.every((r, i) => String(r.reason) === before[i]), 'ไม่แตะแถวที่ข้อมูลกู้คืนใช้ไม่ได้ (Reason เดิม): ' + brief(after));
  let issues = null, err = null;
  try { issues = C.integrityReport_(); } catch (e) { err = e; }
  ok(!err && Array.isArray(issues), 'เมนูตรวจความถูกต้องทำงาน: ' + (err && err.message));
});

test('R8-H7', 'P3', 'เมนูตรวจความถูกต้องแสดงแถวที่รอซ่อมก่อนซ่อม และไม่แสดงหลังซ่อม', () => {
  const x = oldLogFile(), C = x.C;
  degradedEdit(x, '001234');
  const id = (edits(C)[0] || {}).logId;
  const before = C.integrityReport_().filter((s) => /บันทึกแบบลดระดับและรอซ่อม/.test(s));
  ok(before.length === 1 && before[0].indexOf(id) >= 0 && before[0].indexOf('004567') >= 0, 'ก่อนซ่อม: แสดง 1 รายการ (รหัส + ใบสั่ง): ' + JSON.stringify(before));
  must(C.sfgRefreshAfterAction(), 'refresh');
  const after = C.integrityReport_().filter((s) => /บันทึกแบบลดระดับและรอซ่อม/.test(s));
  eq(after.length, 0, 'หลังซ่อม: ไม่มีรายการรอซ่อม');
});

test('R8-H8', 'P3', 'ควบคุม · ไม่มีแถวแบบลดระดับ → รีเฟรชไม่เขียนอะไรลง LOG_Changes และ Reason ของแถวปกติไม่เปลี่ยน', () => {
  const C = fresh();
  const o = K.newOrder(C, 40);
  must(C.sfgUpdateOrder({ pdnId: o.pdn, remark: 'R8-H8', requestId: 'R8H8' }), 'normal update');
  const reasons0 = rowsOf(C, 'changelog').map((r) => String(r.reason));
  const w0 = C.__mock.ss._writes.length;
  must(C.sfgRefreshAfterAction(), 'refresh');
  const logWrites = C.__mock.ss._writes.slice(w0).filter((w) => w.sheet === C.SH.LOG);
  eq(logWrites.length, 0, 'ไม่มีการเขียน LOG_Changes ระหว่างรีเฟรช');
  eq(rowsOf(C, 'changelog').map((r) => String(r.reason)), reasons0, 'Reason ของทุกแถวคงเดิม');
});

test('R8-H9', 'P3', 'ค่าที่ผู้ใช้แก้มีข้อความเหมือนเครื่องหมายข้อมูลกู้คืน ([[SFG-RAW]] + JSON) → ยังซ่อมด้วยข้อมูลกู้คืนจริงของแถว ค่าตรงทุกตัวอักษร', () => {
  const x = oldLogFile(), C = x.C;
  const tricky = '000' + TAG + '{"id":"LOG-MFAKE","o":"x"}';
  degradedEdit(x, tricky);
  const id = (edits(C)[0] || {}).logId;
  must(C.sfgRefreshAfterAction(), 'refresh');
  const rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === id && exact(rows[0], '004567', '000777', tricky) && !hasRaw(rows[0]), 'ซ่อมด้วยข้อมูลจริง ค่าใหม่ตรงทุกตัวอักษร: ' + brief(rows));
});

K.finish(LABEL, path.join(OUT, `regressions-r8-${LABEL}.json`), 'รอบ 8');
