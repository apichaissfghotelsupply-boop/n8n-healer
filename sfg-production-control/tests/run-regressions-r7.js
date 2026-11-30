/**
 * run-regressions-r7.js — ชุดเพิ่มของ Claude รอบ 7 (v1.2.5) ประกอบชุดตรวจของผู้ตรวจ (checks/audit-text-migration.cjs)
 * v1.2.6: R7-G5 / G7 ตรวจเพิ่มว่าช่อง Entity ID / Old / New ถูกซ่อมเป็นข้อความตรงทุกหลักหลังรีเฟรช (ผลตรวจ v1.2.5 ชี้ว่าเดิมตรวจแค่ Reason + จำนวนแถว)
 * ⚠ ไม่ใช้แทนชุดของผู้ตรวจ · เน้นเส้นทางที่สคริปต์ของผู้ตรวจไม่ได้บังคับ:
 *   - ตั้งรูปแบบ LOG_Changes ล้ม “ต่อเนื่อง” (ไม่ใช่ครั้งเดียว) ทั้งทาง onEdit · รีเฟรช · คำสั่งจากฟอร์ม
 *   - ทางสำรองเมื่อคิวใช้ไม่ได้จริง และกรณีเขียนคิวแล้วได้ error (พฤติกรรมเดิม v1.2.2) ร่วมกับการตั้งรูปแบบล้ม
 *   - หลายเหตุการณ์ในคิว · รหัสข้อมูล (Entity ID) ที่เป็นตัวเลขขึ้นต้นด้วย 0
 * สภาพไฟล์: เทียบเท่าไฟล์อัปเกรดของผู้ตรวจ (ไม่มี COLUMN_FORMAT_VERSION) แต่เข้มกว่า — คอลัมน์ข้อความ “ทุกคอลัมน์” ของ LOG_Changes เป็น General
 * เกณฑ์ร่วม: ไม่มีช่วงใดที่มีแถวประวัติซึ่งค่าถูกแปลงเป็นตัวเลขแล้วคิวถูกล้าง · จบด้วยแถวเดียว รหัส LOG-M เดิม ค่าข้อความครบทุกหลัก
 * รัน:  node tests/run-regressions-r7.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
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
console.log('SFG — Regression tests round 7 (Claude) · src=' + SRC + ' · label=' + LABEL + '\n');

const TEXT_COLS = ['user', 'action', 'entity', 'entityId', 'field', 'oldValue', 'newValue', 'reason', 'source'];

/** ไฟล์อัปเกรด: LOG_Changes คอลัมน์ข้อความเป็น General · ไม่มี flag · ช่อง SO ต้นทางเป็นข้อความ "000777" */
function oldLogFile(pdnId) {
  const C = fresh();
  const pdn = must(C.sfgCreateOrder(orderPayload(40, pdnId ? { pdnId } : {})), 'order').pdnId;
  C.clearTableCache_();
  const orders = C.tableOf_('orders'), log = C.tableOf_('changelog');
  const cell = orders.sh.getRange(C.findRow_('orders', pdn)._row, orders.col.salesOrderRef + 1);
  cell.setNumberFormat('@').setValue('000777');
  C.PropertiesService.getDocumentProperties().deleteProperty('COLUMN_FORMAT_VERSION');
  TEXT_COLS.forEach((k) => log.sh.getRange(2, log.col[k] + 1, log.sh.getMaxRows() - 1, 1).setNumberFormat('General'));
  C.clearTableCache_();
  return { C, pdn, cell };
}
/** แก้ SO ต้นทางตรงในชีต → event แบบเดียวกับ onEdit (ค่าจากการอ่านเซลล์จริง) */
function editSo(x, to) {
  const old = x.cell.getValue();
  x.cell.setValue(to);
  return { source: x.C.__mock.ss, range: x.cell, oldValue: old, value: x.cell.getValue() };
}
/** onEdit ขณะผู้ใช้อื่นถือ Lock (เหตุการณ์ถูกเก็บในคิวก่อน) */
function editWhileBusy(x, to) {
  const ev = editSo(x, to);
  x.C.__mock.ss._lock.busy = true;
  try { x.C.onEdit(ev); } finally { x.C.__mock.ss._lock.busy = false; }
}
const edits = (C) => rowsOf(C, 'changelog').filter((r) => r.action === 'SHEET_EDIT');
const queueOf = (C) => C.pendingAuditEvents_();
const isText = (v, s) => typeof v === 'string' && v === s;
const textRow = (r, oldV, newV) => !!r && /^LOG-M/.test(String(r.logId)) && isText(r.oldValue, oldV) && isText(r.newValue, newV);
const brief = (rows) => JSON.stringify(rows.map((r) => [r.logId, r.entityId, r.oldValue, r.newValue]));
const toasts = (C) => C.__mock.ss._toasts;
/** ไม่มีแถวประวัติที่ค่าเป็นชนิดอื่นที่ไม่ใช่ข้อความ (เช่น 777 / 1234) */
const noConvertedRows = (C) => edits(C).every((r) => typeof r.oldValue === 'string' && typeof r.newValue === 'string' && typeof r.entityId === 'string');

/** setNumberFormat บนแท็บ LOG_Changes ล้ม n ครั้ง (Infinity = ทุกครั้ง) · pick(range) เลือกเฉพาะช่วงที่จะให้ล้ม */
function failLogFormats(C, n, pick) {
  const logName = C.SH.LOG;
  const proto = Object.getPrototypeOf(C.__mock.ss.getSheetByName(logName).getRange(1, 1)), orig = proto.setNumberFormat, st = { fired: 0 };
  proto.setNumberFormat = function (f) {
    if (st.fired < n && this.getSheet().getName() === logName && (!pick || pick(this))) { st.fired++; throw new Error('injected LOG_Changes format failure'); }
    return orig.call(this, f);
  };
  return { st, restore: () => { proto.setNumberFormat = orig; } };
}
/** คิวประวัติใช้ไม่ได้: 'lost' = ล้มก่อนบันทึก · 'saved' = บันทึกแล้วตอบ error · 'savedNoRead' = บันทึกแล้วตอบ error และอ่านคิวกลับไม่ได้ */
function wrapQueue(C, mode) {
  const P = C.PropertiesService, real = P.getDocumentProperties, st = { fired: 0, persisted: false };
  P.getDocumentProperties = function () {
    const p = real.call(P), set = p.setProperties, get = p.getProperty;
    p.setProperties = function (o) {
      if (!st.fired && Object.keys(o).some((k) => k.indexOf('SFG_AUDITQ_') === 0)) {
        st.fired++;
        if (mode !== 'lost') { set.call(p, o); st.persisted = true; }
        throw new Error('injected audit queue failure (' + mode + ')');
      }
      return set.call(p, o);
    };
    if (mode === 'savedNoRead') p.getProperty = function (k) { if (String(k).indexOf('SFG_AUDITQ_') === 0) throw new Error('injected queue read failure'); return get.call(p, k); };
    return p;
  };
  return { st, restore: () => { P.getDocumentProperties = real; } };
}

/* ===================== G: ประวัติการแก้ไขตรงเมื่อตั้งรูปแบบ LOG_Changes ไม่สำเร็จ ===================== */

test('R7-G1', 'P2', 'onEdit · ตั้งรูปแบบ LOG_Changes ล้มต่อเนื่อง → ไม่เขียนแถว เก็บในคิว (LOG-M + ข้อความครบ) แจ้งผู้ใช้ · รีเฟรชขณะยังล้มก็ยังไม่เขียน · บริการกลับมา → แถวเดียว "000777" → "001234"', () => {
  const x = oldLogFile(), C = x.C;
  const f = failLogFormats(C, Infinity);
  let q = [], rr;
  try {
    C.onEdit(editSo(x, '001234'));
    ok(f.st.fired >= 1, 'fault เกิดจริง (ตั้งรูปแบบ LOG_Changes ล้ม ' + f.st.fired + ' ครั้ง)');
    eq(edits(C).length, 0, 'ยังไม่เขียนแถวประวัติขณะตั้งรูปแบบไม่ได้');
    q = queueOf(C);
    ok(q.length === 1 && textRow(q[0], '000777', '001234'), 'คิวเก็บเหตุการณ์พร้อมรหัส LOG-M และค่าข้อความครบ: ' + brief(q));
    ok(toasts(C).some((t) => /ระบบเก็บไว้แล้ว/.test(t)), 'แจ้งผู้ใช้ว่าเก็บไว้แล้ว (ไม่เงียบ): ' + JSON.stringify(toasts(C)));
    rr = C.sfgRefreshAfterAction();
    eq(edits(C).length, 0, 'รีเฟรชขณะยังตั้งรูปแบบไม่ได้ → ยังไม่เขียน');
    eq(queueOf(C).length, 1, 'คิวยังอยู่');
    ok(rr.ok && /ยังบันทึกประวัติการแก้ไขตรงที่ค้างไม่สำเร็จ \(เก็บไว้ในคิว/.test(rr.text || ''), 'รีเฟรชแจ้งว่ายังค้างในคิว: ' + (rr.text || rr.message));
  } finally { f.restore(); }
  must(C.sfgRefreshAfterAction(), 'refresh หลังบริการกลับมา');
  const rows = edits(C);
  ok(rows.length === 1 && textRow(rows[0], '000777', '001234') && rows[0].logId === (q[0] && q[0].logId), 'แถวเดียว รหัส LOG-M เดิม ค่าข้อความครบ: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G2', 'P2', 'ทางรีเฟรช · เหตุการณ์อยู่ในคิวก่อน (Lock ไม่ว่าง) แล้วรีเฟรชขณะตั้งรูปแบบล้มต่อเนื่อง → ไม่เขียน ไม่ล้างคิว · รีเฟรชถัดไป → แถวเดียว ข้อความครบ', () => {
  const x = oldLogFile(), C = x.C;
  editWhileBusy(x, '001234');
  const q = queueOf(C);
  ok(q.length === 1 && textRow(q[0], '000777', '001234') && edits(C).length === 0, 'ก่อนรีเฟรช: อยู่ในคิวเป็นข้อความ ยังไม่มีแถว: ' + brief(q));
  const f = failLogFormats(C, Infinity);
  let rr;
  try { rr = C.sfgRefreshAfterAction(); } finally { f.restore(); }
  ok(f.st.fired >= 1, 'fault เกิดจริงระหว่างรีเฟรช');
  ok(rr.ok, 'รีเฟรชไม่ล้มทั้งคำสั่ง: ' + (rr.text || rr.message));
  eq(edits(C).length, 0, 'ไม่เขียนแถวขณะตั้งรูปแบบไม่ได้');
  eq(queueOf(C).length, 1, 'ไม่ล้างคิว');
  must(C.sfgRefreshAfterAction(), 'refresh ถัดไป');
  const rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === (q[0] && q[0].logId) && textRow(rows[0], '000777', '001234'), 'แถวเดียว รหัสเดิม ข้อความครบ: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G3', 'P2', 'ทางคำสั่งจากฟอร์ม · ปรับรูปแบบทั้งไฟล์สำเร็จ แต่ตั้งรูปแบบ “แถวที่จะเขียน” ของประวัติไม่ได้ → คำสั่งธุรกิจยังสำเร็จ ประวัติไม่ถูกเขียนผิด ยังอยู่ในคิว · รีเฟรชถัดไปเขียนครบ', () => {
  const x = oldLogFile(), C = x.C;
  editWhileBusy(x, '001234');
  const id = (queueOf(C)[0] || {}).logId;
  const f = failLogFormats(C, Infinity, (r) => r.getNumRows() < 10); // ไม่กระทบการปรับรูปแบบทั้งคอลัมน์ (999 แถว)
  let r;
  try { r = C.sfgUpdateOrder({ pdnId: x.pdn, remark: 'R7-G3', requestId: 'R7G3' }); } finally { f.restore(); }
  ok(f.st.fired >= 1, 'fault เกิดจริงที่แถวของประวัติ');
  ok(r && r.ok, 'คำสั่งแก้ใบสั่งยังสำเร็จ: ' + (r && r.message));
  eq(edits(C).length, 0, 'ยังไม่เขียนแถว SHEET_EDIT');
  ok(queueOf(C).length === 1 && queueOf(C)[0].logId === id, 'เหตุการณ์ยังอยู่ในคิวด้วยรหัสเดิม');
  must(C.sfgRefreshAfterAction(), 'refresh');
  const rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === id && textRow(rows[0], '000777', '001234'), 'แถวเดียว รหัสเดิม ข้อความครบ: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G4', 'P2', 'ทางสำรอง (คิวใช้ไม่ได้จริง) · ตั้งรูปแบบล้มครั้งเดียว → เขียนทันทีด้วยรหัส LOG-M เป็นข้อความครบ ไม่มีหมายเหตุลดระดับ · รีเฟรชแล้วยังแถวเดียว', () => {
  const x = oldLogFile(), C = x.C;
  const w = wrapQueue(C, 'lost'), f = failLogFormats(C, 1);
  try { C.onEdit(editSo(x, '001234')); } finally { f.restore(); w.restore(); }
  ok(w.st.fired === 1 && !w.st.persisted && f.st.fired === 1, 'fault เกิดจริงทั้งคิวและการตั้งรูปแบบ');
  let rows = edits(C);
  ok(rows.length === 1 && textRow(rows[0], '000777', '001234'), 'เขียนทันที 1 แถว ข้อความครบ: ' + brief(rows));
  ok(rows.length === 1 && rows[0].reason === 'แก้ไขตรงในแท็บฐานข้อมูล', 'เหตุผลปกติ (ไม่ใช่โหมดลดระดับ): ' + (rows[0] && rows[0].reason));
  ok(!toasts(C).some((t) => /ไม่สำเร็จ/.test(t)), 'ไม่มีคำเตือนผิดพลาด: ' + JSON.stringify(toasts(C)));
  must(C.sfgRefreshAfterAction(), 'refresh');
  rows = edits(C);
  eq(rows.length, 1, 'หลังรีเฟรชยังแถวเดียว');
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G5', 'P2', 'ทางสำรอง (คิวใช้ไม่ได้จริง) · ตั้งรูปแบบล้มต่อเนื่อง → ไม่ทิ้งเหตุการณ์: บันทึก 1 แถว (LOG-M) เก็บค่าตามต้นทางครบทุกหลักในช่อง Reason และแจ้งผู้ใช้ · v1.2.6: บริการกลับมาแล้วรีเฟรช → ช่อง Entity ID / Old / New เป็นข้อความตรงทุกหลัก ไม่ซ้ำ', () => {
  const x = oldLogFile('004567'), C = x.C;
  const w = wrapQueue(C, 'lost'), f = failLogFormats(C, Infinity);
  try { C.onEdit(editSo(x, '001234')); } finally { f.restore(); w.restore(); }
  ok(w.st.fired === 1 && !w.st.persisted && f.st.fired >= 1, 'fault เกิดจริงทั้งคิวและการตั้งรูปแบบ');
  let rows = edits(C);
  eq(rows.length, 1, 'บันทึกแถวประวัติ 1 แถว (ไม่ทิ้งเหตุการณ์)');
  const rs = String(rows[0] && rows[0].reason);
  ok(rows.length === 1 && /^LOG-M/.test(String(rows[0].logId)), 'รหัส LOG-M: ' + (rows[0] && rows[0].logId));
  ok(rs.indexOf('"000777"') >= 0 && rs.indexOf('"001234"') >= 0 && rs.indexOf('"004567"') >= 0, 'Reason เก็บรหัส/ค่าเดิม/ค่าใหม่ตามต้นทางครบทุกหลัก: ' + rs);
  ok(toasts(C).some((t) => /ค่าตามต้นทางครบทุกหลักอยู่ในช่อง Reason/.test(t)), 'แจ้งผู้ใช้ (ไม่เงียบ): ' + JSON.stringify(toasts(C)));
  const id = rows[0] && rows[0].logId;
  must(C.sfgRefreshAfterAction(), 'refresh');
  rows = edits(C);
  eq(rows.length, 1, 'หลังรีเฟรชยังแถวเดียว (ไม่ซ้ำ)');
  // v1.2.6 (ผลตรวจ v1.2.5): ข้อมูลใน Reason อย่างเดียวไม่พอ — ช่องหลักต้องถูกซ่อมเป็นข้อความตรงทุกหลักหลังบริการกลับมา
  ok(rows.length === 1 && rows[0].logId === id && isText(rows[0].entityId, '004567') && textRow(rows[0], '000777', '001234'), 'หลังรีเฟรช: รหัสเดิม · Entity ID / Old / New เป็นข้อความตรงทุกหลัก: ' + brief(rows));
  ok(rows.length === 1 && String(rows[0].reason).indexOf('[[SFG-RAW]]') < 0, 'ทิ้งข้อมูลกู้คืนเมื่อแถวถูกต้องแล้ว: ' + (rows[0] && rows[0].reason));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G6', 'P2', 'เขียนคิวแล้วได้ error แต่บันทึกจริง (อ่านคิวกลับได้) · ตั้งรูปแบบล้มต่อเนื่อง → ไม่ใช้ทางสำรอง ไม่เขียนแถวผิด · บริการกลับมา → แถวเดียว รหัสเดิม ข้อความครบ', () => {
  const x = oldLogFile(), C = x.C;
  const w = wrapQueue(C, 'saved'), f = failLogFormats(C, Infinity);
  try { C.onEdit(editSo(x, '001234')); } finally { f.restore(); w.restore(); }
  ok(w.st.fired === 1 && w.st.persisted && f.st.fired >= 1, 'fault เกิดจริง: คิวบันทึกแล้วตอบ error + ตั้งรูปแบบล้ม');
  eq(edits(C).length, 0, 'ยังไม่เขียนแถว');
  const q = queueOf(C);
  ok(q.length === 1 && textRow(q[0], '000777', '001234'), 'อยู่ในคิวเป็นข้อความ: ' + brief(q));
  must(C.sfgRefreshAfterAction(), 'refresh');
  const rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === (q[0] && q[0].logId) && textRow(rows[0], '000777', '001234'), 'แถวเดียว รหัสเดิม ข้อความครบ: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G7', 'P3', 'เขียนคิวแล้วได้ error และอ่านคิวกลับไม่ได้ (ทางสำรองทำงานขณะคิวก็มีเหตุการณ์นี้) · ตั้งรูปแบบล้มต่อเนื่อง → แถวเดียว (ค่าตามต้นทางอยู่ใน Reason) · drain ภายหลังไม่เขียนซ้ำ · v1.2.6: ช่องหลักถูกซ่อมเป็นข้อความตรงทุกหลัก', () => {
  const x = oldLogFile(), C = x.C;
  const w = wrapQueue(C, 'savedNoRead'), f = failLogFormats(C, Infinity);
  try { C.onEdit(editSo(x, '001234')); } finally { f.restore(); w.restore(); }
  ok(w.st.fired === 1 && w.st.persisted && f.st.fired >= 1, 'fault เกิดจริง: คิวบันทึกแล้ว แต่ตอบ error และอ่านกลับไม่ได้ + ตั้งรูปแบบล้ม');
  let rows = edits(C);
  ok(rows.length === 1 && /"000777"/.test(String(rows[0].reason)) && /"001234"/.test(String(rows[0].reason)), 'ทางสำรองบันทึก 1 แถว ค่าตามต้นทางอยู่ใน Reason: ' + brief(rows));
  const id = rows[0] && rows[0].logId;
  must(C.sfgRefreshAfterAction(), 'refresh');
  rows = edits(C);
  ok(rows.length === 1 && rows[0].logId === id, 'drain ไม่เขียนซ้ำ (รหัสเดียวกัน): ' + brief(rows));
  ok(rows.length === 1 && isText(rows[0].entityId, x.pdn) && textRow(rows[0], '000777', '001234'), 'v1.2.6: หลังรีเฟรช Entity ID / Old / New เป็นข้อความตรงทุกหลัก: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G8', 'P2', 'หลายเหตุการณ์ในคิว (Lock ไม่ว่าง 2 ครั้ง) · รีเฟรชขณะตั้งรูปแบบล้มต่อเนื่อง → คงอยู่ทั้งสอง · บริการกลับมา → 2 แถว รหัสเดิมทุกแถว ค่าข้อความตรงกับต้นทาง', () => {
  const x = oldLogFile(), C = x.C;
  editWhileBusy(x, '001234');
  editWhileBusy(x, '000042');
  const q = queueOf(C).map((r) => ({ id: r.logId, old: r.oldValue, value: r.newValue }));
  const want = [['000777', '001234'], ['001234', '000042']];
  ok(q.length === 2 && want.every((p) => q.some((e) => isText(e.old, p[0]) && isText(e.value, p[1]))), 'คิวมี 2 เหตุการณ์เป็นข้อความ: ' + JSON.stringify(q));
  const f = failLogFormats(C, Infinity);
  try { C.sfgRefreshAfterAction(); } finally { f.restore(); }
  ok(edits(C).length === 0 && queueOf(C).length === 2, 'ขณะล้ม: ไม่เขียน และคิวยังมี 2 เหตุการณ์');
  must(C.sfgRefreshAfterAction(), 'refresh');
  const rows = edits(C);
  eq(rows.length, 2, 'มี 2 แถว');
  ok(q.every((e) => rows.some((r) => r.logId === e.id && isText(r.oldValue, e.old) && isText(r.newValue, e.value))), 'ทุกแถวใช้รหัสเดิมและค่าข้อความตรงกับคิว: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R7-G9', 'P2', 'รหัสข้อมูลเป็นตัวเลขขึ้นต้นด้วย 0 (ใบสั่ง "004567") · ตั้งรูปแบบล้มครั้งเดียว → Entity ID ในประวัติเป็นข้อความ "004567" ไม่ใช่ 4567', () => {
  const x = oldLogFile('004567'), C = x.C;
  const f = failLogFormats(C, 1);
  try { C.onEdit(editSo(x, '001234')); } finally { f.restore(); }
  ok(f.st.fired === 1, 'fault เกิดจริง');
  must(C.sfgRefreshAfterAction(), 'refresh');
  const rows = edits(C);
  ok(rows.length === 1 && isText(rows[0].entityId, '004567') && textRow(rows[0], '000777', '001234'), 'Entity ID / ค่าเดิม / ค่าใหม่ เป็นข้อความครบ: ' + brief(rows));
  ok(noConvertedRows(C), 'ไม่มีค่าที่ถูกแปลงเป็นตัวเลข');
});

test('R7-G10', 'P3', 'ควบคุม · ไฟล์ติดตั้งใหม่ (มี flag และรูปแบบครบ) → onEdit เขียนทันที แถวเดียว ข้อความครบ ไม่มีคำเตือน', () => {
  const C = fresh();
  const pdn = must(C.sfgCreateOrder(orderPayload(40)), 'order').pdnId;
  C.clearTableCache_();
  const orders = C.tableOf_('orders');
  const x = { C, pdn, cell: orders.sh.getRange(C.findRow_('orders', pdn)._row, orders.col.salesOrderRef + 1) };
  x.cell.setValue('000777');
  C.onEdit(editSo(x, '001234'));
  const rows = edits(C);
  ok(rows.length === 1 && textRow(rows[0], '000777', '001234'), 'เขียนทันที ข้อความครบ: ' + brief(rows));
  eq(queueOf(C).length, 0, 'คิวว่าง');
  ok(!toasts(C).some((t) => /⚠/.test(t)), 'ไม่มีคำเตือน: ' + JSON.stringify(toasts(C)));
});

K.finish(LABEL, path.join(OUT, `regressions-r7-${LABEL}.json`), 'รอบ 7');
