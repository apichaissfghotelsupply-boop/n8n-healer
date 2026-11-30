/**
 * run-regressions-r9.js — ชุดเพิ่มของ Claude รอบ 9 (v1.2.7) ประกอบชุดตรวจของผู้ตรวจ (checks/audit-repair-coverage.cjs)
 * ⚠ ไม่ใช้แทนชุดของผู้ตรวจ · เน้นกลไกค้นพบแถวรอซ่อมแบบไม่จำกัดขอบเขต และอายุของสำเนาในคิว:
 *   - ไล่ย้อนจากท้ายตารางข้ามหลายช่วงอ่าน · จุดที่จำไว้เมื่อซ่อมไม่จบแล้วมีแถวใหม่ต่อท้าย · ค้นทั้งตารางครั้งแรกหลังอัปเกรด (ข้อมูลของ v1.2.6)
 *   - เมนูตรวจความถูกต้องเห็นแถวรอซ่อมทุกแถว · ซ่อมหลายรอบเดินหน้าจนครบ · ตรวจค่าอ่านกลับไม่ผ่าน = เก็บสำเนาในคิวไว้
 * ใช้ช่วงอ่าน (AUDIT_SCAN_CHUNK) และขนาดรอบ (AUDIT_REPAIR_BATCH) ที่เล็กลงในบางกรณี เพื่อข้ามขอบเขตได้ด้วยข้อมูลน้อย — ตรรกะเดียวกับค่าจริง
 * เกณฑ์ร่วม: ตรวจค่าและชนิด (ข้อความ) ของ Entity ID / Old / New ทุกเหตุการณ์ · รหัสเดิม · จำนวนแถวเดิม
 * รัน:  node tests/run-regressions-r9.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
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
console.log('SFG — Regression tests round 9 (Claude) · src=' + SRC + ' · label=' + LABEL + '\n');

const TAG = '[[SFG-RAW]]';
const PDN = '004567';
const TEXT_COLS = ['user', 'action', 'entity', 'entityId', 'field', 'oldValue', 'newValue', 'reason', 'source'];

function oldLogFile() {
  const C = fresh();
  must(C.sfgCreateOrder(orderPayload(40, { pdnId: PDN })), 'order');
  C.clearTableCache_();
  const orders = C.tableOf_('orders'), log = C.tableOf_('changelog');
  const cell = orders.sh.getRange(C.findRow_('orders', PDN)._row, orders.col.salesOrderRef + 1);
  cell.setNumberFormat('@').setValue('000777');
  C.PropertiesService.getDocumentProperties().deleteProperty('COLUMN_FORMAT_VERSION');
  TEXT_COLS.forEach((k) => log.sh.getRange(2, log.col[k] + 1, log.sh.getMaxRows() - 1, 1).setNumberFormat('General'));
  C.clearTableCache_();
  return { C, cell };
}
const edits = (C) => rowsOf(C, 'changelog').filter((r) => r.action === 'SHEET_EDIT');
const isText = (v, s) => typeof v === 'string' && v === s;
const hasRaw = (r) => !!r && String(r.reason).indexOf(TAG) >= 0;
const queueOf = (C) => C.pendingAuditEvents_();
const props = (C) => C.PropertiesService.getDocumentProperties();
/** คิว + การตั้งรูปแบบ LOG_Changes ใช้ไม่ได้ระหว่างแก้ตรง n ครั้ง · mode 'lost' (ไม่บันทึกคิว) / 'savedNoRead' (บันทึกแต่ยืนยันไม่ได้) */
function outageEdits(x, n, mode) {
  const C = x.C, P = C.PropertiesService, realProps = P.getDocumentProperties, logName = C.SH.LOG;
  const proto = Object.getPrototypeOf(x.cell), realFmt = proto.setNumberFormat, st = { queue: 0, fmt: 0 }, events = [];
  P.getDocumentProperties = function () {
    const p = realProps.call(P), set = p.setProperties, get = p.getProperty;
    p.setProperties = function (o) {
      const k = Object.keys(o).find((key) => key.indexOf('SFG_AUDITQ_') === 0);
      if (!k) return set.call(p, o);
      st.queue++;
      events[events.length - 1].id = k.slice('SFG_AUDITQ_'.length);
      if (mode === 'savedNoRead') set.call(p, o);
      throw new Error('injected queue failure');
    };
    if (mode === 'savedNoRead') p.getProperty = function (k) { if (String(k).indexOf('SFG_AUDITQ_') === 0) throw new Error('injected queue read failure'); return get.call(p, k); };
    return p;
  };
  proto.setNumberFormat = function (f) { if (this.getSheet().getName() === logName) { st.fmt++; throw new Error('injected LOG_Changes format failure'); } return realFmt.call(this, f); };
  try {
    for (let i = 0; i < n; i++) {
      const oldValue = x.cell.getValue();
      x.cell.setValue(String(1234 + events.length).padStart(6, '0'));
      const value = x.cell.getValue();
      events.push({ oldValue, value });
      C.onEdit({ source: C.__mock.ss, range: x.cell, oldValue, value });
    }
  } finally { P.getDocumentProperties = realProps; proto.setNumberFormat = realFmt; }
  return { st, events };
}
/** ทุกเหตุการณ์: แถวเดียวต่อรหัส · Entity ID / Old / New เป็นข้อความตรงต้นทาง · ไม่เหลือข้อมูลกู้คืน */
function allExact(C, events) {
  const rows = edits(C), byId = new Map(rows.map((r) => [r.logId, r]));
  const bad = events.filter((e) => { const r = byId.get(e.id); return !r || !isText(r.entityId, PDN) || !isText(r.oldValue, e.oldValue) || !isText(r.newValue, e.value) || hasRaw(r); });
  return { rows: rows.length, unique: byId.size, bad: bad.length, firstBad: bad[0] && byId.get(bad[0].id) ? [bad[0].id, byId.get(bad[0].id).entityId, byId.get(bad[0].id).oldValue, byId.get(bad[0].id).newValue] : null };
}
/** ทำให้การอ่านค่ากลับของแถว row (ช่วง Entity ID → New Value) ตอบ Entity ID เป็นตัวเลขขณะ active */
function mismatchReadback(C, row) {
  const log = C.tableOf_('changelog'), proto = Object.getPrototypeOf(log.sh.getRange(1, 1)), real = proto.getValues, st = { fired: 0, active: true };
  proto.getValues = function () {
    const out = real.call(this);
    if (st.active && this.getSheet().getName() === log.sh.getName() && this.getRow() <= row && row < this.getRow() + this.getNumRows() &&
        this.getColumn() === log.col.entityId + 1 && this.getNumColumns() >= 4) {
      const i = row - this.getRow();
      if (out[i] && out[i][0] === PDN) { out[i][0] = 4567; st.fired++; }
    }
    return out;
  };
  return { st, restore: () => { proto.getValues = real; } };
}
/** เพิ่มประวัติปกติ n แถวต่อท้าย (เหมือนคำสั่งอื่นในระบบ) */
function appendNormalLogs(C, n) {
  C.withLockWait_(5000, () => { for (let i = 0; i < n; i++) C.logChange_('R9_FILL', 'Test', 'FILL-' + i, 'f', 'a', 'b', 'r9', 'TEST'); C.flushLog_(); });
}

test('R9-J1', 'P2', 'แถวลดระดับต่อกันข้ามหลายช่วงอ่าน (ช่วงอ่าน 5 แถว · 13 เหตุการณ์) → รีเฟรชครั้งเดียวซ่อมครบทุกเหตุการณ์ · เมนูตรวจเห็นครบก่อนซ่อม · รีเฟรชซ้ำคงเดิม', () => {
  const x = oldLogFile(), C = x.C;
  C.AUDIT_SCAN_CHUNK = 5;
  const { st, events } = outageEdits(x, 13, 'lost');
  ok(st.queue === 13 && st.fmt >= 13 && events.every((e) => /^LOG-M/.test(String(e.id))), 'fault เกิดจริงทุกเหตุการณ์ (คิว ' + st.queue + ' · รูปแบบ ' + st.fmt + ')');
  const before = C.pendingRequests_().filter((q) => q.kind === 'audit-repair').map((q) => q.requestId);
  ok(events.every((e) => before.indexOf(e.id) >= 0), 'เมนูตรวจเห็นแถวรอซ่อมครบ ' + before.length + '/13 (รวมแถวแรก)');
  const rr = C.sfgRefreshAfterAction();
  let s = allExact(C, events);
  ok(rr.ok && s.rows === 13 && s.unique === 13 && s.bad === 0, 'รีเฟรชครั้งเดียวซ่อมครบ: ' + JSON.stringify(s) + ' · ' + (rr.text || rr.message));
  for (let i = 0; i < 2; i++) must(C.sfgRefreshAfterAction(), 'refresh ซ้ำ');
  s = allExact(C, events);
  ok(s.rows === 13 && s.unique === 13 && s.bad === 0, 'รีเฟรชซ้ำคงเดิม: ' + JSON.stringify(s));
  eq(C.pendingRequests_().filter((q) => q.kind === 'audit-repair').length, 0, 'ไม่มีรายการรอซ่อม');
  eq(queueOf(C).length, 0, 'คิวว่าง');
});

test('R9-J2', 'P2', 'จุดที่จำไว้ · ตรวจค่ากลับไม่ผ่าน (แถวยังรอซ่อม) แล้วมีประวัติปกติต่อท้ายเกินหลายช่วงอ่าน → รอบถัดไปยังค้นพบและซ่อมได้', () => {
  const x = oldLogFile(), C = x.C;
  C.AUDIT_SCAN_CHUNK = 5;
  const { events } = outageEdits(x, 1, 'lost');
  const row = (edits(C)[0] || {})._row;
  const m = mismatchReadback(C, row);
  let r1;
  try { r1 = C.sfgRefreshAfterAction(); } finally { m.restore(); }
  ok(m.st.fired >= 1, 'fault เกิดจริง (อ่านค่ากลับไม่ตรง ' + m.st.fired + ' ครั้ง)');
  ok(r1.ok && hasRaw(edits(C)[0]) && /ยังรอซ่อม 1 รายการ/.test(String(r1.text || '')), 'ตรวจไม่ผ่าน → ยังรอซ่อม (ข้อมูลกู้คืนอยู่ · ข้อความรีเฟรชแจ้ง): ' + (r1.text || r1.message));
  ok(Number(props(C).getProperty('SFG_AUDIT_RAW_FROM')) === row, 'จำแถวที่รอซ่อมไว้ (แถว ' + row + '): ' + props(C).getProperty('SFG_AUDIT_RAW_FROM'));
  appendNormalLogs(C, 23); // > 4 ช่วงอ่าน หลังแถวรอซ่อม
  const r2 = C.sfgRefreshAfterAction();
  const s = allExact(C, events);
  ok(r2.ok && s.rows === 1 && s.bad === 0, 'ค้นพบผ่านจุดที่จำไว้และซ่อมแล้ว: ' + JSON.stringify(s));
  eq(props(C).getProperty('SFG_AUDIT_RAW_FROM'), null, 'ล้างจุดที่จำไว้เมื่อไม่มีแถวรอซ่อม');
});

test('R9-J3', 'P2', 'ข้อมูลกู้คืนที่ v1.2.6 เขียนไว้ลึกกว่าช่วงท้าย (ไม่มีจุดที่จำไว้) → อัปเกรดเป็น v1.2.7 รีเฟรชครั้งแรกค้นทั้งตารางหนึ่งครั้งและซ่อมได้', () => {
  const x = oldLogFile(), C = x.C;
  C.AUDIT_SCAN_CHUNK = 5;
  const { events } = outageEdits(x, 2, 'lost');
  appendNormalLogs(C, 17);
  // สภาพไฟล์จาก v1.2.6: ไม่มีจุดที่จำไว้ และยังไม่เคยค้นทั้งตาราง
  props(C).deleteProperty('SFG_AUDIT_RAW_FROM');
  props(C).deleteProperty('SFG_AUDIT_RAW_SCANNED');
  ok(edits(C).every(hasRaw), 'แถวลดระดับยังมีข้อมูลกู้คืน (อยู่ลึกกว่า 3 ช่วงอ่าน)');
  must(C.sfgRefreshAfterAction(), 'refresh แรกหลังอัปเกรด');
  const s = allExact(C, events);
  ok(s.rows === 2 && s.bad === 0, 'ค้นทั้งตารางแล้วซ่อมครบ: ' + JSON.stringify(s));
  eq(props(C).getProperty('SFG_AUDIT_RAW_SCANNED'), '1', 'บันทึกว่าค้นทั้งตารางแล้ว (ครั้งต่อไปไม่ต้องค้นซ้ำ)');
});

test('R9-J4', 'P3', 'คิวบันทึกจริงแต่ยืนยันไม่ได้ + ตั้งรูปแบบล้ม → ซ่อมแล้วตรวจค่ากลับไม่ผ่าน → ต้องเก็บสำเนาในคิวไว้ · รอบถัดไปยืนยันได้ จึงล้างคิว', () => {
  const x = oldLogFile(), C = x.C;
  const { st, events } = outageEdits(x, 1, 'savedNoRead');
  ok(st.queue === 1 && queueOf(C).length === 1, 'มีสำเนาในคิว 1 รายการ (บันทึกแต่ยืนยันไม่ได้)');
  const row = (edits(C)[0] || {})._row;
  const m = mismatchReadback(C, row);
  try { must(C.sfgRefreshAfterAction(), 'refresh (อ่านค่ากลับไม่ตรง)'); } finally { m.restore(); }
  ok(m.st.fired >= 1, 'fault เกิดจริง');
  ok(hasRaw(edits(C)[0]) && queueOf(C).length === 1 && queueOf(C)[0].logId === events[0].id, 'ยังยืนยันไม่ได้: ข้อมูลกู้คืนอยู่ และสำเนาในคิวยังอยู่ (รหัสเดิม)');
  must(C.sfgRefreshAfterAction(), 'refresh ถัดไป');
  const s = allExact(C, events);
  ok(s.rows === 1 && s.bad === 0, 'ยืนยันแล้ว: ค่าตรงทุกช่อง แถวเดียว: ' + JSON.stringify(s));
  eq(queueOf(C).length, 0, 'ล้างสำเนาในคิวหลังยืนยันได้');
});

test('R9-J5', 'P2', 'เมนูตรวจความถูกต้องค้นทั้งตาราง: เห็นแถวรอซ่อมที่อยู่ลึก แม้จุดที่จำไว้หาย และตั้งจุดที่จำไว้คืนให้การซ่อมรอบถัดไป', () => {
  const x = oldLogFile(), C = x.C;
  C.AUDIT_SCAN_CHUNK = 5;
  const { events } = outageEdits(x, 1, 'lost');
  appendNormalLogs(C, 12);
  const row = (edits(C)[0] || {})._row;
  props(C).deleteProperty('SFG_AUDIT_RAW_FROM');
  const issues = C.integrityReport_().filter((t) => /บันทึกแบบลดระดับและรอซ่อม/.test(t));
  ok(issues.length === 1 && issues[0].indexOf(events[0].id) >= 0, 'เมนูตรวจเห็นแถวรอซ่อม: ' + JSON.stringify(issues));
  eq(Number(props(C).getProperty('SFG_AUDIT_RAW_FROM')), row, 'ตั้งจุดที่จำไว้คืน');
  must(C.sfgRefreshAfterAction(), 'refresh');
  const s = allExact(C, events);
  ok(s.bad === 0, 'ซ่อมแล้ว: ' + JSON.stringify(s));
});

test('R9-J6', 'P3', 'ซ่อมหลายรอบ (ขนาดรอบ 3 · 7 เหตุการณ์) → เดินหน้าทุกรอบจนครบ รหัสและจำนวนแถวไม่เปลี่ยน · รีเฟรชซ้ำคงเดิม', () => {
  const x = oldLogFile(), C = x.C;
  C.AUDIT_REPAIR_BATCH = 3;
  const { events } = outageEdits(x, 7, 'lost');
  const left = () => edits(C).filter(hasRaw).length;
  const seq = [left()];
  const texts = [];
  for (let i = 0; i < 4; i++) { const r = C.sfgRefreshAfterAction(); texts.push(r.text || r.message); seq.push(left()); }
  eq(seq, [7, 4, 1, 0, 0], 'จำนวนแถวที่ยังรอซ่อมลดลงทุกรอบจนหมด');
  ok(/ยังรอซ่อม 4 รายการ/.test(texts[0]) && /ยังรอซ่อม 1 รายการ/.test(texts[1]), 'ข้อความรีเฟรชแจ้งจำนวนที่เหลือ: ' + JSON.stringify(texts.slice(0, 2)));
  const s = allExact(C, events);
  ok(s.rows === 7 && s.unique === 7 && s.bad === 0, 'ครบ 7 เหตุการณ์ ค่าตรง รหัสเดิม: ' + JSON.stringify(s));
});

test('R9-J7', 'P3', 'ควบคุม · ไฟล์ปกติไม่มีแถวรอซ่อม → ไม่มีจุดที่จำไว้ ค้นทั้งตารางเพียงครั้งแรก และรีเฟรชไม่เขียน LOG_Changes', () => {
  const C = fresh();
  must(C.sfgRefreshAfterAction(), 'refresh');
  eq(props(C).getProperty('SFG_AUDIT_RAW_FROM'), null, 'ไม่มีจุดที่จำไว้');
  eq(props(C).getProperty('SFG_AUDIT_RAW_SCANNED'), '1', 'ค้นทั้งตารางครั้งแรกแล้ว');
  const w0 = C.__mock.ss._writes.length;
  must(C.sfgRefreshAfterAction(), 'refresh ซ้ำ');
  eq(C.__mock.ss._writes.slice(w0).filter((w) => w.sheet === C.SH.LOG).length, 0, 'ไม่มีการเขียน LOG_Changes');
});

K.finish(LABEL, path.join(OUT, `regressions-r9-${LABEL}.json`), 'รอบ 9');
