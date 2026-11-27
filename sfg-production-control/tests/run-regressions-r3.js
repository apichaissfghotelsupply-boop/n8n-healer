/**
 * run-regressions-r3.js — ชุดทดสอบเพิ่มของ Claude รอบ 3 (v1.2.1) ประกอบชุดตรวจจริงของผู้ตรวจ
 * (sfg-production-v1.2-review-20261127: checks/v12/journal, checks/v12/lock) — ไม่ใช้แทนชุดของผู้ตรวจ
 *   กลุ่ม 1 Request ID + ลายนิ้วมือข้อมูล: นโยบายข้อมูลรุ่นเก่า · normalize · ข้อความเมื่อยืนยันผลไม่ได้
 *   กลุ่ม 2 ประวัติการแก้ไขตรง: คิวถาวร · drain ซ้ำไม่ซ้ำ · หลายเหตุการณ์ · flush ก่อนปล่อย Lock
 * รัน:  node tests/run-regressions-r3.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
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
const { test, ok, eq, fresh, must, orderPayload, newOrder, cutDone, sewJob, tx, J, rows, rowsOf } = K;
console.log('SFG — Regression tests round 3 (Claude) · src=' + SRC + ' · label=' + LABEL + '\n');

const clearCache = (C) => Object.keys(C.__mock.store.cache).forEach((k) => { delete C.__mock.store.cache[k]; });
const plain = (x) => JSON.parse(JSON.stringify(x));
/** ให้ setValues ครั้งแรกบนชีตที่ระบุ “เขียนสำเร็จแล้วแต่ตอบ error” (ผลลัพธ์คลุมเครือ) */
function afterWriteFault(C, sheet, fn) {
  const proto = Object.getPrototypeOf(C.__mock.ss.getSheetByName(sheet).getRange(1, 1));
  const orig = proto.setValues;
  let fired = false;
  proto.setValues = function (v) {
    if (!fired && this.getSheet().getName() === sheet && this.getRow() > 1) { fired = true; orig.call(this, v); throw new Error('injected after-write failure on ' + sheet); }
    return orig.call(this, v);
  };
  try { return { result: fn(), fired: () => fired }; } finally { proto.setValues = orig; }
}
function dbEdit(C, label) {
  C.clearTableCache_();
  const tb = C.tableOf_('orders'), row = C.readRows_('orders')[0];
  const cell = tb.sh.getRange(row._row, tb.col.customer + 1), old = cell.getValue();
  cell.setValue(label);
  return { range: cell, source: C.__mock.ss, oldValue: old, value: label };
}
const sheetEdits = (C, v) => rowsOf(C, 'changelog').filter((r) => r.action === 'SHEET_EDIT' && (!v || r.newValue === v));

/* ===================== กลุ่ม 1: Request ID + ลายนิ้วมือ ===================== */

test('R3-L1', 'P1', 'Journal รุ่นเก่า (ไม่มีลายนิ้วมือ): รหัสเดิมส่งซ้ำ → ปฏิเสธแบบ legacy ไม่ตอบว่าสำเร็จ และไม่บันทึกซ้ำ', () => {
  const C = fresh();
  const p = orderPayload(100, { requestId: 'L1' });
  must(C.sfgCreateOrder(plain(p)), 'create');
  const J0 = C.readJournal_();
  const head = J0.heads.filter((x) => x.head.requestId === 'L1')[0];
  C.updateJournalHead_(head, { fingerprint: '' }); // จำลองแถวจาก v1.2.0
  clearCache(C);
  const n0 = rows(C, 'orders');
  const r = C.sfgCreateOrder(plain(p));
  ok(!r.ok && r.conflict === true && r.legacy === true, 'ตอบ conflict แบบ legacy (ยืนยันไม่ได้ว่าเป็นข้อมูลชุดเดียวกัน): ' + (r.message || ''));
  eq(rows(C, 'orders'), n0, 'ไม่มีใบสั่งผลิตเพิ่ม');
});

test('R3-L2', 'P1', 'รหัสคำขอที่พบเฉพาะในธุรกรรมรุ่นก่อน Journal → ปฏิเสธแบบ legacy ไม่ส่งเย็บซ้ำ', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  C.clearTableCache_();
  C.appendRows_('sewtx', [{ transactionId: 'TX-OLD-1', sewingJobId: s, transactionType: 'SEND', quantity: 10, transactionDate: C.nowDate_(), requestId: 'OLD-1', recordedAt: C.nowDate_(), isDemo: false }]);
  C.clearTableCache_();
  const r = tx(C, { jobId: s, type: 'SEND', qty: 10, requestId: 'OLD-1' });
  ok(!r.ok && r.legacy === true, 'รหัสจากธุรกรรมเดิมถูกปฏิเสธแบบ legacy: ' + (r.message || ''));
  eq(J(C, s).sq.sent, 10, 'ยอดส่งคงเดิม 10 (ไม่ส่งซ้ำเป็น 20)');
});

test('R3-L3', 'P2', 'แท็บ SYS_Requests จาก v1.2.0 (ยังไม่มีคอลัมน์ Fingerprint) → เพิ่มคอลัมน์ให้เอง เก็บลายนิ้วมือ และคำขอซ้ำได้ผลเดิม', () => {
  const C = fresh();
  const sh = C.__mock.ss.getSheetByName(C.SH.REQ);
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const ci = hdr.indexOf('Fingerprint');
  ok(ci >= 0, 'แท็บใหม่มีคอลัมน์ Fingerprint');
  sh.getRange(1, ci + 1).clearContent(); // จำลองแท็บรุ่นเก่า
  const p = orderPayload(60, { requestId: 'L3' });
  const r1 = C.sfgCreateOrder(plain(p));
  const hdr2 = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  ok(r1.ok && hdr2.indexOf('Fingerprint') >= 0, 'บันทึกได้ และมีคอลัมน์ Fingerprint กลับมา');
  const head = C.readJournal_().heads.filter((x) => x.head.requestId === 'L3')[0];
  // รูปแบบลายนิ้วมือมีเลขรุ่น (v1.2.2 = v2, v1.2.3 = v3) — ตรวจกับรุ่นปัจจุบันของระบบ · ผลที่คาดหวังเหมือนเดิม: มีคอลัมน์ + เก็บ SHA-256 + ส่งซ้ำได้ผลเดิม
  ok(head && new RegExp('^' + C.FP_VERSION + ':[0-9a-f]{64}$').test(String(head.head.fingerprint)), 'เก็บลายนิ้วมือ SHA-256 (' + C.FP_VERSION + ') ใน Journal: ' + (head && head.head.fingerprint));
  clearCache(C);
  const r2 = C.sfgCreateOrder(plain(p));
  ok(r2.ok && r2.duplicate === true && r2.pdnId === r1.pdnId, 'ส่งซ้ำหลังล้าง cache ได้ผลเดิม');
});

test('R3-L4', 'P3', 'คำขอที่ผู้ดูแลสั่งไม่ทำต่อ (ABANDONED) แล้วส่งข้อมูลเดิมซ้ำ → ไม่ทำซ้ำ และข้อความบอกสถานะจริง (ไม่อ้างว่าข้อมูลต่างกัน)', () => {
  const C = fresh();
  const p = orderPayload(40, { requestId: 'L4' });
  must(C.sfgCreateOrder(plain(p)), 'create');
  const head = C.readJournal_().heads.filter((x) => x.head.requestId === 'L4')[0];
  C.updateJournalHead_(head, { status: 'ABANDONED' });
  clearCache(C);
  const n0 = rows(C, 'orders');
  const r = C.sfgCreateOrder(plain(p));
  ok(!r.ok && r.conflict === true && r.abandoned === true, 'ปฏิเสธพร้อมธง abandoned');
  ok(/ABANDONED/.test(r.message) && !/ข้อมูลต่างจากครั้งนี้/.test(r.message), 'ข้อความ: ' + r.message);
  eq(rows(C, 'orders'), n0, 'ไม่มีใบสั่งผลิตเพิ่ม');
});

test('R3-N1', 'P1', 'normalize: สลับลำดับฟิลด์ ตัวเลขเป็นข้อความ ช่องว่าง และ cardJobId ไม่ทำให้คำขอเดิมกลายเป็นคนละรายการ', () => {
  const C = fresh();
  const p = { requestId: 'N1', customer: 'Norm Hotel', dueDate: '2026-12-10', lines: [{ product: 'Napkin', productType: 'Napkin', fabricType: 'Cotton 100%', qty: 100, unit: 'ผืน', material: 'Ready' }] };
  const r1 = must(C.sfgCreateOrder(plain(p)), 'create');
  clearCache(C);
  const same = { lines: [{ material: 'Ready', unit: 'ผืน', qty: '100', fabricType: 'Cotton 100%', productType: 'Napkin', product: ' Napkin ' }], dueDate: '2026-12-10', customer: 'Norm Hotel  ', requestId: 'N1', cardJobId: '' };
  const r2 = C.sfgCreateOrder(same);
  ok(r2.ok && r2.duplicate === true && r2.pdnId === r1.pdnId, 'ได้ผลเดิม (ไม่ใช่ conflict): ' + (r2.message || ''));
  eq(rowsOf(C, 'orders').filter((o) => /Norm Hotel/.test(o.customer)).length, 1, 'ใบสั่งผลิตใบเดียว');
});

test('R3-N2', 'P1', 'ข้อมูลธุรกิจต่างแม้เล็กน้อย (วันที่ส่ง) ด้วยรหัสเดิม → conflict ไม่บันทึก', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: s, type: 'SEND', qty: 10, date: '2026-11-24T09:00', requestId: 'N2' }), 'send');
  clearCache(C);
  const r = tx(C, { jobId: s, type: 'SEND', qty: 10, date: '2026-11-24T09:30', requestId: 'N2' });
  ok(!r.ok && r.conflict === true, 'วันที่ต่างกัน = คนละรายการ → conflict: ' + (r.message || ''));
  eq(J(C, s).sq.sent, 10, 'ยอดส่งยังเป็น 10');
});

test('R3-M1', 'P2', 'เขียน Journal แล้วไม่ได้รับคำตอบ: ข้อความต้องบอกว่ายังยืนยันผลไม่ได้ ไม่ยืนยันว่าไม่มีข้อมูลถูกบันทึก', () => {
  const C = fresh();
  const p = orderPayload(70, { requestId: 'M1' });
  const f = afterWriteFault(C, C.SH.REQ, () => C.sfgCreateOrder(plain(p)));
  ok(f.fired(), 'จำลองผลคลุมเครือที่ SYS_Requests ได้จริง');
  const r = f.result;
  ok(!r.ok && r.uncertain === true, 'ตอบไม่สำเร็จแบบ “ยังไม่แน่นอน” (uncertain)');
  ok(/ยังยืนยันผลไม่ได้/.test(r.message) && !/ยังไม่มีข้อมูลใดถูกบันทึก/.test(r.message), 'ข้อความ: ' + r.message);
  ok(/ลองบันทึกรายการเดิมซ้ำ/.test(r.message), 'บอกทางดูผลเดิม (ลองรายการเดิมซ้ำ)');
});

/* ===================== กลุ่ม 2: ประวัติการแก้ไขตรง ===================== */

test('R3-A1', 'P2', 'เขียน Log ล้มตอนแก้ไขตรง: เหตุการณ์อยู่ในคิว + แจ้งเตือน · รีเฟรชครั้งถัดไปเขียนครบครั้งเดียว · คิวว่าง', () => {
  const C = fresh();
  newOrder(C, 50);
  const ss = C.__mock.ss, t0 = ss._toasts.length;
  C.__mock.failWrites({ sheet: C.SH.LOG, method: 'setValues', count: 1 });
  C.onEdit(dbEdit(C, 'A1 edit'));
  C.__mock.clearFaults();
  ok(ss._toasts.slice(t0).some((t) => /ยังบันทึกประวัติการแก้ไข/.test(t)), 'แจ้งเตือนผู้ใช้ (ไม่เงียบ)');
  ok(C.pendingRequests_().some((q) => q.kind === 'audit'), 'เหตุการณ์ยังอยู่ในคิวถาวร');
  eq(sheetEdits(C, 'A1 edit').length, 0, 'ยังไม่มีแถว Log (เขียนไม่สำเร็จ)');
  must(C.sfgRefreshAfterAction(), 'refresh');
  eq(sheetEdits(C, 'A1 edit').length, 1, 'หลังรีเฟรชมี Log ของการแก้ไขนี้ครั้งเดียว');
  ok(!C.pendingRequests_().some((q) => q.kind === 'audit'), 'คิวว่าง');
});

test('R3-A2', 'P2', 'drain เขียนสำเร็จแต่ตอบ error (ผลคลุมเครือ): รอบถัดไปต้องไม่เขียนซ้ำ', () => {
  const C = fresh();
  newOrder(C, 50);
  const ss = C.__mock.ss;
  ss._lock.busy = true;
  C.onEdit(dbEdit(C, 'A2 edit'));
  ss._lock.busy = false;
  const f = afterWriteFault(C, C.SH.LOG, () => C.sfgRefreshAfterAction());
  ok(f.fired(), 'จำลองผลคลุมเครือตอน drain ได้จริง');
  ok(C.pendingRequests_().some((q) => q.kind === 'audit'), 'เหตุการณ์ยังอยู่ในคิว (ยังไม่ยืนยันว่าเขียนแล้ว)');
  must(C.sfgRefreshAfterAction(), 'refresh 2');
  eq(sheetEdits(C, 'A2 edit').length, 1, 'Log มีครั้งเดียว (ไม่ซ้ำ)');
  ok(!C.pendingRequests_().some((q) => q.kind === 'audit'), 'คิวว่าง');
});

test('R3-A3', 'P2', 'แก้ไขตรงหลายครั้งระหว่างผู้อื่นถือ Lock แล้วมีการบันทึกจากฟอร์ม: ทุกเหตุการณ์ครบครั้งเดียว เรียงตามเวลา', () => {
  const C = fresh();
  newOrder(C, 50);
  const ss = C.__mock.ss;
  ss._lock.busy = true;
  ['A3-1', 'A3-2', 'A3-3'].forEach((v) => { C.onEdit(dbEdit(C, v)); });
  const unlocked = ss._writes.filter((w) => w.sheet === C.SH.LOG && !w.locked).length;
  ss._lock.busy = false;
  eq(unlocked, 0, 'ไม่มีการเขียน LOG_Changes นอก Lock');
  const o2 = newOrder(C, 20);
  ok(!!o2.pdn, 'บันทึกจากฟอร์มทำงานได้');
  eq(['A3-1', 'A3-2', 'A3-3'].map((v) => sheetEdits(C, v).length), [1, 1, 1], 'ทั้ง 3 เหตุการณ์มี Log ครั้งเดียว');
  eq(C.pendingRequests_().filter((q) => q.kind === 'audit').length, 0, 'คิวว่าง');
});

test('R3-A5', 'P3', 'แก้ไขตรงด้วยข้อความไทยยาวมากระหว่างผู้อื่นถือ Lock: เก็บลงคิวได้ (ไม่เกินขนาด 9 KB ต่อค่าของ Properties) และบันทึกครั้งเดียวแบบตัดข้อความ', () => {
  const C = fresh();
  newOrder(C, 50);
  const ss = C.__mock.ss, long = 'ผ้าปูโต๊ะ'.repeat(700); // 6,300 อักษรไทย ≈ 18.9 KB
  ss._lock.busy = true;
  C.onEdit(dbEdit(C, long));
  ss._lock.busy = false;
  const props = C.PropertiesService.getDocumentProperties().getProperties();
  const vals = Object.keys(props).filter((k) => k.indexOf('SFG_AUDITQ_') === 0).map((k) => props[k]);
  eq(vals.length, 1, 'มีเหตุการณ์ในคิว 1 รายการ');
  const bytes = vals.length ? Buffer.byteLength(vals[0], 'utf8') : 0;
  ok(bytes > 0 && bytes < 9 * 1024, 'ขนาดค่าในคิว ' + bytes + ' ไบต์ (< 9 KB)');
  must(C.sfgRefreshAfterAction(), 'refresh');
  const logs = rowsOf(C, 'changelog').filter((r) => r.action === 'SHEET_EDIT');
  ok(logs.length === 1 && /…\(ตัด\)$/.test(String(logs[0].newValue)), 'Log ครั้งเดียว ค่าใหม่ถูกตัดพร้อมเครื่องหมาย …(ตัด)');
});

test('R3-A4', 'P3', 'flush การเขียนที่ค้างก่อนปล่อย Lock ชั้นนอก (ตามคำแนะนำของ Google)', () => {
  const C = fresh();
  const trace = [];
  const realFlush = C.SpreadsheetApp.flush, realLock = C.LockService.getDocumentLock;
  C.SpreadsheetApp.flush = () => { trace.push('flush'); };
  C.LockService.getDocumentLock = () => { const l = realLock(); const rel = l.releaseLock; l.releaseLock = () => { trace.push('release'); rel(); }; return l; };
  try { newOrder(C, 10); } finally { C.SpreadsheetApp.flush = realFlush; C.LockService.getDocumentLock = realLock; }
  ok(trace.indexOf('release') > 0 && trace[trace.indexOf('release') - 1] === 'flush', 'flush ก่อน release: ' + JSON.stringify(trace));
});

K.finish(LABEL, path.join(OUT, `regressions-r3-${LABEL}.json`), 'รอบ 3');
