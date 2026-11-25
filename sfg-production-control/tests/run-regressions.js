/**
 * run-regressions.js — ชุดทดสอบทำซ้ำปัญหาจากรายงานตรวจ (Review รอบที่ 1)
 * รัน:  node tests/run-regressions.js [label]          (label เช่น before / after ใช้ตั้งชื่อไฟล์ผล)
 * รันกับโค้ดชุดอื่น:  SFG_SRC=/path/to/src node tests/run-regressions.js before
 *
 * หลักการ: ทดสอบ "ผลทางธุรกิจที่คาดหวัง" ผ่าน API สาธารณะของระบบ (sfg* ที่ฟอร์มเรียก) ไม่ผูกกับรายละเอียดภายใน
 * เพื่อให้รันได้ทั้งกับโค้ดก่อนแก้ (คาดว่าจะ FAIL) และหลังแก้ (ต้อง PASS)
 * เวลาอ้างอิง: อังคาร 24/11/2026 10:00 (Asia/Bangkok)
 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { createGlobals, localDate } = require('./gas-mock');

const SRC = process.env.SFG_SRC || path.join(__dirname, '..', 'src');
const LABEL = process.argv[2] || 'run';
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

function boot() {
  const G = createGlobals({ srcDir: SRC });
  const ctx = vm.createContext(G);
  const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.gs')).sort();
  vm.runInContext(files.map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n;\n'), ctx, { filename: 'bundle.gs' });
  ctx.SFG_NOW_OVERRIDE = localDate(2026, 11, 24, 10, 0).getTime();
  return ctx;
}

const results = [];
let cur = null;
function test(id, prio, name, fn) {
  cur = { id, prio, name, checks: [], status: 'PASS', error: null };
  try { fn(); } catch (e) { cur.status = 'FAIL'; cur.error = (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : String(e)); }
  if (cur.checks.some((c) => !c.ok)) cur.status = 'FAIL';
  results.push(cur);
  console.log(`${cur.status === 'PASS' ? '✅' : '❌'} ${id} [${prio}] ${name}`);
  cur.checks.filter((c) => !c.ok).forEach((c) => console.log('     ✗ ' + c.msg));
  if (cur.error) console.log('     ! ' + cur.error);
}
function ok(cond, msg) { cur.checks.push({ ok: !!cond, msg }); return !!cond; }
function eq(a, b, msg) { const g = JSON.stringify(a) === JSON.stringify(b); cur.checks.push({ ok: g, msg: msg + ` (ได้ ${JSON.stringify(a)} คาดหวัง ${JSON.stringify(b)})` }); return g; }

/* ---------- ตัวช่วยสร้างสถานการณ์ผ่าน API สาธารณะ ---------- */
function fresh() {
  const C = boot();
  C.setupSystem();
  const R = {};
  R.cut = C.sfgAddResource({ name: 'Cutter A', internalExternal: 'Internal', processes: ['CUT'] }).resourceId;
  R.sewA = C.sfgAddResource({ name: 'Sewer A', internalExternal: 'Internal', processes: ['SEW'] }).resourceId;
  R.sewB = C.sfgAddResource({ name: 'Sewer B', internalExternal: 'Internal', processes: ['SEW'] }).resourceId;
  R.out = C.sfgAddResource({ name: 'Vendor A', internalExternal: 'External', processes: ['SEW'] }).resourceId;
  C.__R = R;
  return C;
}
function must(r, what) { if (!r || !r.ok) throw new Error('เตรียมข้อมูลไม่สำเร็จ (' + what + '): ' + (r && r.message)); return r; }
function newOrder(C, qty, due) {
  const r = must(C.sfgCreateOrder({ customer: 'Reg Hotel', dueDate: due || '2026-12-10', lines: [{ product: 'Reg Napkin', productType: 'Napkin', fabricType: 'Cotton 100%', qty, unit: 'ผืน', material: 'Ready' }] }), 'order');
  return { pdn: r.pdnId, line: r.pdnId + '-L01', batch: r.pdnId + '-L01-B01' };
}
function cutJob(C, batch, qty, start, end) {
  return must(C.sfgCreateJobs({ batchId: batch, process: 'CUT', confirmOver: true, overReason: 'test', assignments: [{ resId: C.__R.cut, qty, start: start || '2026-11-25T08:30', end: end || '2026-11-25T10:30' }] }), 'cut job').jobIds[0];
}
function cutDone(C, batch, qty) {
  const id = cutJob(C, batch, qty);
  must(C.sfgRecordOutput({ jobId: id, goodQty: qty, close: true, reason: 'ครบตามแผน' }), 'cut output');
  return id;
}
function sewJob(C, batch, resId, qty, opt) {
  opt = opt || {};
  const ext = resId === C.__R.out;
  const a = ext ? { resId, qty, start: opt.start || '2026-11-25', expectedReturn: opt.expectedReturn || '2026-11-27', confirmedReturn: opt.confirmedReturn || '' }
    : { resId, qty, start: opt.start || '2026-11-26T08:30', end: opt.end || '2026-11-26T12:00' };
  return must(C.sfgCreateJobs({ batchId: batch, process: 'SEW', step: opt.step || '', predId: opt.predId || '', confirmOver: true, overReason: 'test', assignments: [a] }), 'sew job').jobIds[0];
}
function tx(C, p) { return C.sfgRecordSewingTx(p); }
function M(C) { C.clearTableCache_(); return C.buildModel_(C.loadData_()); }
function J(C, id) { return M(C).jobs[id]; }
function rows(C, t) { C.clearTableCache_(); return C.readRows_(t).length; }
function setJobField(C, id, changes) { C.clearTableCache_(); const r = C.findRow_('jobs', id); C.updateRow_('jobs', r, changes); C.clearTableCache_(); }
function grid(C, name) { const sh = C.__mock.ss.getSheetByName(name); return sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())).getValues(); }
function setDate(C, name, a1, d) { const sh = C.__mock.ss.getSheetByName(name); sh.getRange(a1).setValue(d); C.onEdit({ range: sh.getRange(a1), source: C.__mock.ss }); }
function colOf(g, row, re) { const r = g[row - 1] || []; for (let j = 0; j < r.length; j++) if (re.test(String(r[j]))) return j + 1; return -1; }
function rowOf(g, hhmm, from) { for (let i = (from || 1) - 1; i < g.length; i++) if (String(g[i][0]) === hhmm) return i + 1; return -1; }
const mentions = (j, re) => (j.flags || []).some((f) => re.test(f.th + ' ' + (f.detail || '')));

console.log('SFG V1 — Regression tests from review round 1 · src=' + SRC + ' · label=' + LABEL + '\n');

/* ======================= P1 ======================= */

test('R2', 'P1', 'แจ้งไม่สำเร็จต้องไม่บันทึกบางส่วน (ตรวจครบก่อนเขียน)', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: s, type: 'SEND', qty: 100 }), 'send');
  const n0 = rows(C, 'sewtx');
  const r = tx(C, { jobId: s, type: 'RECEIVE', qty: 10, close: true });
  ok(!r.ok, 'ปิดงานก่อนครบโดยไม่มีเหตุผลต้องถูกปฏิเสธ: ' + (r.message || ''));
  eq(J(C, s).sq.received, 0, 'ยอดรับคืนต้องไม่เพิ่มเมื่อคำสั่งล้มเหลว');
  eq(rows(C, 'sewtx'), n0, 'ไม่มีแถวธุรกรรมค้างจากคำสั่งที่ล้มเหลว');
  // แก้ใบสั่งผลิต: เปลี่ยนหมายเหตุ (ไม่ต้องมีเหตุผล) + แก้จำนวน (ต้องมีเหตุผล) โดยไม่ใส่เหตุผล
  const r2 = C.sfgUpdateOrder({ pdnId: o.pdn, remark: 'ควรไม่ถูกบันทึก', lines: [{ lineId: o.line, qty: 150 }] });
  ok(!r2.ok, 'แก้จำนวนสั่งโดยไม่มีเหตุผลต้องถูกปฏิเสธ');
  C.clearTableCache_();
  eq(String(C.findRow_('orders', o.pdn).remark), '', 'หมายเหตุใบสั่งผลิตต้องไม่ถูกบันทึกบางส่วน');
  // ค่าตั้ง: ค่าแรกถูก ค่าที่สองผิด → ต้องไม่บันทึกอะไรเลย
  const r3 = C.sfgSaveSettings({ values: { SLOT_MINUTES: '60', DISPLAY_START: 'xx' } });
  ok(!r3.ok, 'ค่าตั้งผิดรูปแบบต้องถูกปฏิเสธ');
  C.clearTableCache_();
  eq(String(C.readSettings_().SLOT_MINUTES), '30', 'ค่าตั้งที่ถูกต้องในคำสั่งเดียวกันต้องไม่ถูกบันทึกบางส่วน');
});

test('R3', 'P1', 'VOID รายการรับคืนแล้ว งานต้องไม่ค้างสถานะเสร็จ + มีคำเตือน', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: s, type: 'SEND', qty: 100 }), 'send');
  must(tx(C, { jobId: s, type: 'RECEIVE', qty: 100 }), 'receive');
  eq(J(C, s).status, 'Completed', 'รับครบ 100 → งานเสร็จ');
  const rec = J(C, s).txs.find((t) => t.type === 'RECEIVE');
  const v = C.sfgVoidEntry({ entryId: rec.id, reason: 'บันทึกผิดงาน' });
  ok(v.ok, 'VOID รายการรับคืนได้: ' + (v.message || ''));
  const j = J(C, s);
  eq(j.sq.pendingSew, 100, 'ยอดค้างกลับเป็น 100');
  ok(j.status !== 'Completed', 'สถานะต้องไม่เป็น Completed เมื่อยังมีของค้าง (ได้ ' + j.status + ')');
  ok(j.sewStatus !== 'Fully Received', 'สถานะงานเย็บต้องไม่ใช่รับคืนครบ (ได้ ' + j.sewStatus + ')');
  // ตาข่ายนิรภัย: ถ้าข้อมูลถูกแก้ให้เป็น Completed ทั้งที่ยังมีของค้าง ระบบต้องเตือน
  setJobField(C, s, { jobStatus: 'Completed' });
  const m = M(C);
  ok(mentions(m.jobs[s], /ค้าง/), 'งานที่ปิดแล้วแต่ยังมีของค้าง ต้องมีธงเตือน');
  ok(C.attentionItems_(m).some((a) => a.jobId === s), 'และต้องขึ้นใน Attention Required');
});

test('R4', 'P1', 'ห้ามลดยอดรับคืนขั้นต้นทางให้ต่ำกว่าที่ส่งต่อขั้นถัดไปแล้ว', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const A = sewJob(C, o.batch, C.__R.sewA, 100, { step: 'เย็บต่อผืน' });
  const B = sewJob(C, o.batch, C.__R.sewB, 100, { step: 'ติดป้าย/ปัก', predId: A, start: '2026-11-26T13:00', end: '2026-11-26T16:00' });
  must(tx(C, { jobId: A, type: 'SEND', qty: 100 }), 'A send');
  must(tx(C, { jobId: A, type: 'RECEIVE', qty: 100 }), 'A receive');
  must(tx(C, { jobId: B, type: 'SEND', qty: 100 }), 'B send');
  const r = tx(C, { jobId: A, type: 'ADJUST_RECEIVE', qty: -50, reason: 'นับใหม่' });
  ok(!r.ok, 'ปรับลดรับคืนของ A เหลือ 50 ต้องถูกปฏิเสธ เพราะส่งต่อ B แล้ว 100: ' + (r.message || ''));
  eq(J(C, A).sq.received, 100, 'ยอดรับคืนของ A ต้องคงเดิม');
});

test('R5', 'P1', 'ยกเลิกงานเย็บที่ยังมีของอยู่กับช่างไม่ได้ / งานยกเลิกเดิมยังรับของคืนได้', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.out, 100);
  must(tx(C, { jobId: s, type: 'SEND', qty: 100 }), 'send');
  const r = C.sfgCancelJob({ jobId: s, reason: 'เปลี่ยนผู้รับเย็บ' });
  ok(!r.ok, 'ต้องปฏิเสธการยกเลิกเพราะยังมีของ 100 ชิ้นอยู่กับผู้รับเย็บ: ' + (r.message || ''));
  ok(J(C, s).status !== 'Cancelled', 'สถานะต้องไม่เปลี่ยนเป็น Cancelled');
  // ข้อมูลเดิมที่ถูกยกเลิกไปแล้ว (เช่น แก้ในชีตโดยตรง) ต้องยังสะสางของคืนได้
  setJobField(C, s, { jobStatus: 'Cancelled' });
  const cj = C.sfgGetContext('receive').jobs.find((x) => x.id === s);
  ok(cj && cj.open === 100, 'ฟอร์มยังเลือกงานยกเลิกที่มีของค้างได้ (ข้อมูลตั้งต้นของ Sidebar มีงานนี้พร้อมยอดค้าง 100): ' + JSON.stringify(cj ? { status: cj.status, open: cj.open } : null));
  const r2 = tx(C, { jobId: s, type: 'RECEIVE', qty: 100 });
  ok(r2.ok, 'งานที่ถูกยกเลิกแต่ยังมีของค้าง ต้องบันทึกรับคืนได้: ' + (r2.message || ''));
  eq(J(C, s).sq.pendingSew, 0, 'หลังรับคืน ยอดค้างเป็น 0');
});

test('R6', 'P1', 'ยกเลิกขั้นเย็บถัดไป (ยังไม่ส่งของ) แล้วงานเดิมต้องกลับเป็นขั้นสุดท้ายและทำ QC ได้', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const A = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: A, type: 'SEND', qty: 100 }), 'A send');
  must(tx(C, { jobId: A, type: 'RECEIVE', qty: 100 }), 'A receive');
  const B = sewJob(C, o.batch, C.__R.sewB, 100, { predId: A, start: '2026-11-27T08:30', end: '2026-11-27T12:00' });
  ok(J(C, A).isFinal === false, 'เมื่อมีขั้น B งาน A เป็นขั้นกลาง');
  must(C.sfgCancelJob({ jobId: B, reason: 'เปลี่ยนใจ ไม่ต้องติดป้าย' }), 'cancel B');
  ok(J(C, A).isFinal === true, 'ยกเลิก B แล้ว A ต้องเป็นขั้นสุดท้าย');
  const r = tx(C, { jobId: A, type: 'QC', qcPass: 100, qcFail: 0 });
  ok(r.ok, 'บันทึก QC ที่ A ได้: ' + (r.message || ''));
  eq(J(C, A).sq.qcPass, 100, 'ผ่าน QC 100');
});

test('R7', 'P1', 'ยกเลิกใบสั่งผลิตแล้วงานของ PDN นั้นต้องไม่อยู่ในภาระงาน / ห้ามยกเลิกถ้ายังมีของค้าง', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  const c1 = cutJob(C, o.batch, 100, '2026-11-25T08:30', '2026-11-25T10:30');
  const s1 = sewJob(C, o.batch, C.__R.sewA, 100);
  const r = C.sfgUpdateOrder({ pdnId: o.pdn, status: 'Cancelled', reason: 'ลูกค้ายกเลิก' });
  ok(r.ok, 'ยกเลิกใบสั่งผลิตได้: ' + (r.message || ''));
  const m = M(C);
  ok(!m.jobs[c1].active && !m.jobs[s1].active, 'งานตัดและงานเย็บของ PDN ที่ยกเลิกต้องไม่ active');
  eq(C.capacityDay_(m, C.__R.cut, C.dayOf_(C.toLM_(localDate(2026, 11, 25)))).planned, 0, 'ชั่วโมงจองของช่างตัดในวันนั้นต้องเป็น 0');
  const o2 = newOrder(C, 50);
  cutDone(C, o2.batch, 50);
  const s2 = sewJob(C, o2.batch, C.__R.out, 50);
  must(tx(C, { jobId: s2, type: 'SEND', qty: 50 }), 'send');
  const r2 = C.sfgUpdateOrder({ pdnId: o2.pdn, status: 'Cancelled', reason: 'ลูกค้ายกเลิก' });
  ok(!r2.ok, 'ยกเลิก PDN ที่ยังมีของอยู่กับผู้รับเย็บต้องถูกปฏิเสธ: ' + (r2.message || ''));
  C.clearTableCache_();
  eq(String(C.findRow_('orders', o2.pdn).orderStatus), 'Open', 'สถานะ PDN ยังเป็น Open');
});

test('R13', 'P1', 'ผู้ใช้ 2 คนใช้ข้อมูลเก่า: ระบบตรวจกับข้อมูลล่าสุดใต้ Lock เสมอ', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  const i1 = C.sfgGetJobInfo(s), i2 = C.sfgGetJobInfo(s);
  ok(i1.availableInput === 100 && i2.availableInput === 100, 'ทั้งสองคนเห็นชิ้นงานพร้อมส่ง 100');
  must(tx(C, { requestId: 'u1', jobId: s, type: 'SEND', qty: 100 }), 'user1');
  const r = tx(C, { requestId: 'u2', jobId: s, type: 'SEND', qty: 100 });
  ok(!r.ok, 'คนที่สองถูกปฏิเสธเพราะชิ้นงานถูกส่งไปแล้ว: ' + (r.message || ''));
  eq(J(C, s).sq.sent, 100, 'ยอดส่งรวมยังเป็น 100');
});

test('R14', 'P1', 'ฝั่งเซิร์ฟเวอร์ปฏิเสธคำสั่งที่ Job บนการ์ดไม่ตรงกับ Job ที่จะบันทึก', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const a = sewJob(C, o.batch, C.__R.sewA, 50);
  const b = sewJob(C, o.batch, C.__R.sewB, 50, { start: '2026-11-26T13:00', end: '2026-11-26T16:00' });
  const n0 = rows(C, 'sewtx');
  const r = tx(C, { jobId: b, cardJobId: a, type: 'SEND', qty: 10 });
  ok(!r.ok, 'ต้องปฏิเสธเมื่อการ์ดแสดง ' + a + ' แต่คำสั่งส่งไป ' + b);
  eq(rows(C, 'sewtx'), n0, 'ไม่มีธุรกรรมถูกบันทึก');
});

test('R15', 'P1', 'ปิดงานเย็บต้องไม่ทิ้งของค้าง / ปิดก่อนครบต้องมีเหตุผล (ทั้งเย็บและตัด)', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: s, type: 'SEND', qty: 100 }), 'send');
  must(tx(C, { jobId: s, type: 'RECEIVE', qty: 90 }), 'receive 90');
  const r = tx(C, { jobId: s, type: 'RECEIVE', qty: 5, close: true, reason: 'จบงาน' });
  ok(!r.ok, 'รับคืน 5 แล้วสั่งปิดงานขณะยังมีของอยู่กับช่างอีก 5 ชิ้น ต้องถูกปฏิเสธ: ' + (r.message || ''));
  ok(J(C, s).status !== 'Completed', 'สถานะยังไม่เสร็จ');
  eq(J(C, s).sq.received, 90, 'ไม่บันทึกรับคืนบางส่วนเมื่อคำสั่งถูกปฏิเสธ');
  must(tx(C, { jobId: s, type: 'ADJUST_SEND', qty: -10, reason: 'คืนผ้าที่ไม่ได้เย็บกลับคลัง' }), 'adjust send');
  const r2 = tx(C, { jobId: s, type: 'RECEIVE', qty: 0, close: true, reason: 'ลูกค้าลดจำนวน' });
  ok(r2.ok, 'เมื่อไม่มีของค้างแล้ว ปิดงานก่อนครบพร้อมเหตุผลได้ (ไม่ต้องรับคืนเพิ่ม): ' + (r2.message || ''));
  const j = J(C, s);
  eq(j.status, 'Completed', 'สถานะเสร็จ');
  ok(!mentions(j, /ค้าง/), 'ไม่มีธงของค้างหลังปิดงานอย่างถูกต้อง');
  const o2 = newOrder(C, 100);
  const c = cutJob(C, o2.batch, 100);
  const r3 = C.sfgRecordOutput({ jobId: c, goodQty: 90, close: true });
  ok(!r3.ok, 'ปิดงานตัดก่อนครบ (90/100) โดยไม่มีเหตุผลต้องถูกปฏิเสธ');
  const r4 = C.sfgRecordOutput({ jobId: c, goodQty: 90, close: true, reason: 'ผ้าหมด' });
  ok(r4.ok, 'ปิดงานตัดก่อนครบพร้อมเหตุผลได้');
});

test('R16', 'P1', '(พบเพิ่ม) เปลี่ยนแผน: ห้ามย้ายงานไปช่างใหม่ขณะของยังอยู่กับช่างเดิม / ปลดปัญหาแล้วสถานะตรงกับยอด', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: s, type: 'SEND', qty: 100 }), 'send');
  const r = C.sfgReschedule({ jobId: s, newResId: C.__R.sewB, newStart: '2026-11-27T08:30', newEnd: '2026-11-27T12:00', reason: 'ย้ายงาน' });
  ok(!r.ok, 'ย้ายไปช่างใหม่ขณะของ 100 ชิ้นอยู่กับช่างเดิมต้องถูกปฏิเสธ: ' + (r.message || ''));
  eq(J(C, s).resId, C.__R.sewA, 'ผู้รับผิดชอบยังเป็นช่างเดิม');
  const r2 = C.sfgReschedule({ jobId: s, newStart: '2026-11-27T08:30', newEnd: '2026-11-27T12:00', reason: 'เลื่อนเวลา (ช่างเดิม)' });
  ok(r2.ok, 'เลื่อนเวลาโดยไม่เปลี่ยนช่างทำได้: ' + (r2.message || ''));
  must(C.sfgReportIssue({ jobId: s, mode: 'block', category: 'อื่นๆ', reason: 'เครื่องเสีย', owner: 'ช่างซ่อม', action: 'ซ่อม' }), 'block');
  must(tx(C, { jobId: s, type: 'RECEIVE', qty: 100 }), 'receive while blocked');
  eq(J(C, s).status, 'Blocked', 'ระหว่างติดปัญหา สถานะคงเป็น Blocked');
  must(C.sfgReportIssue({ jobId: s, mode: 'resolve', note: 'ซ่อมเสร็จ' }), 'resolve');
  eq(J(C, s).status, 'Completed', 'ปลดปัญหาแล้ว งานที่รับคืนครบต้องเป็น Completed ทันที');
});

/* ======================= P2 / P3 ======================= */

test('R8', 'P2', 'งานเสร็จก่อนเวลา: ตาราง/กำลังการผลิตใช้เวลาจริง และไม่แสดงซ้อนผิด', () => {
  const C = fresh();
  const o1 = newOrder(C, 100), o2 = newOrder(C, 50);
  const A = cutJob(C, o1.batch, 100, '2026-11-26T08:30', '2026-11-26T12:00');
  must(C.sfgStartJob({ jobId: A, actualStart: '2026-11-26T08:30' }), 'start A');
  must(C.sfgRecordOutput({ jobId: A, goodQty: 100, close: true, entryDate: '2026-11-26T10:00', actualEnd: '2026-11-26T10:00' }), 'close A');
  const B = cutJob(C, o2.batch, 50, '2026-11-26T10:00', '2026-11-26T12:00');
  const m = M(C);
  ok(!mentions(m.jobs[B], /ซ้อน/), 'ส่วนคำนวณ: B ไม่ซ้อนกับ A');
  setDate(C, '01 ตารางตัด', 'B3', localDate(2026, 11, 26));
  const g = grid(C, '01 ตารางตัด');
  const col = colOf(g, 6, /Cutter A/);
  const cells = ['10:00', '10:30', '11:00', '11:30'].map((t) => String(g[rowOf(g, t, 12) - 1][col - 1]));
  ok(cells.every((v) => v.indexOf('ซ้อน') < 0), 'ตาราง 10:00–12:00 ต้องไม่แสดง "ซ้อน": ' + JSON.stringify(cells));
  ok(cells.join('|').indexOf(B) >= 0, 'ตารางแสดงงาน B ในช่วง 10:00–12:00');
  const day = C.dayOf_(C.toLM_(localDate(2026, 11, 26)));
  eq(C.capacityDay_(m, C.__R.cut, day).planned, 90 + 120, 'ชั่วโมงจองของวัน = เวลาจริงของ A (1.5 ชม.) + แผนของ B (2 ชม.)');
});

test('R9', 'P2', 'ตารางต้องไม่ระบายงานทับเวลาพัก/วันหยุด (ให้ตรงกับการคำนวณ)', () => {
  const C = fresh();
  const o = newOrder(C, 500);
  const X = cutJob(C, o.batch, 50, '2026-11-25T11:00', '2026-11-25T14:00');
  const m = M(C);
  eq(C.bookedMinutesOnDay_(m, C.__R.cut, m.jobs[X].s, m.jobs[X].e, C.dayOf_(m.jobs[X].s)), 120, 'คำนวณ 11:00–14:00 = 2 ชม. (หักพัก)');
  setDate(C, '01 ตารางตัด', 'B3', localDate(2026, 11, 25));
  let g = grid(C, '01 ตารางตัด');
  let col = colOf(g, 6, /Cutter A/);
  const brk = ['12:00', '12:30'].map((t) => String(g[rowOf(g, t, 12) - 1][col - 1]));
  ok(brk.every((v) => /พัก/.test(v)), 'ช่อง 12:00–13:00 แสดงเป็น "พัก": ' + JSON.stringify(brk));
  ok(String(g[rowOf(g, '13:00', 12) - 1][col - 1]).indexOf(X) >= 0, 'หลังพัก 13:00 แสดงงานต่อพร้อม Job ID');
  must(C.sfgAddAvailability({ resId: 'ALL', type: 'HOLIDAY', dateFrom: '2026-11-30', reason: 'วันหยุดทดสอบ' }), 'holiday');
  const Y = cutJob(C, o.batch, 60, '2026-11-27T16:00', '2026-12-01T10:30');
  const m2 = M(C);
  ok(!mentions(m2.jobs[Y], /นอกปฏิทิน|ทับ/) && !(m2.jobs[Y].flags || []).some((f) => f.code === 'OFF_CAL'), 'งานข้ามวันที่ผ่านวันหยุดตามปกติ ต้องไม่ถูกเตือนว่านอกปฏิทิน');
  setDate(C, '01 ตารางตัด', 'B3', localDate(2026, 11, 30));
  g = grid(C, '01 ตารางตัด');
  col = colOf(g, 6, /Cutter A/);
  const hol = ['09:00', '10:00', '14:00'].map((t) => String(g[rowOf(g, t, 12) - 1][col - 1]));
  ok(hol.every((v) => /วันหยุด/.test(v)), 'วันหยุด 30/11 แสดงเป็น "วันหยุด" ไม่ใช่เวลาทำงานของงาน Y: ' + JSON.stringify(hol));
  const Z = cutJob(C, o.batch, 10, '2026-11-30T13:00', '2026-11-30T14:00');
  const m3 = M(C);
  ok((m3.jobs[Z].flags || []).some((f) => f.code === 'OFF_CAL'), 'งานที่วางในวันหยุดทั้งงาน ต้องถูกเตือนนอกปฏิทิน');
  setDate(C, '01 ตารางตัด', 'B3', localDate(2026, 11, 30));
  g = grid(C, '01 ตารางตัด');
  ok(g.some((r) => r.slice(1, 4).some((v) => String(v).indexOf(Z) >= 0)), 'และยังมองเห็นในตาราง (เพื่อให้ผู้วางแผนแก้ไข)');
});

test('R10', 'P2', 'ห้ามวันส่งเย็บเลยวันรับคืน (เลื่อนแผน / แผนรายงวด / บันทึกส่ง)', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.out, 100, { start: '2026-11-25', expectedReturn: '2026-11-27' });
  const r = C.sfgReschedule({ jobId: s, newStart: '2026-12-05', reason: 'ผู้รับเย็บคิวเต็ม' });
  ok(!r.ok, 'เลื่อนวันส่งเป็น 5/12 ขณะวันรับคืน 27/11 ต้องถูกปฏิเสธ: ' + (r.message || ''));
  const r2 = C.sfgSetReturnPlan({ jobId: s, installments: [{ date: '2026-11-20', qty: 100 }] });
  ok(!r2.ok, 'แผนรับคืนงวดที่อยู่ก่อนวันส่งต้องถูกปฏิเสธ');
  const r3 = tx(C, { jobId: s, type: 'SEND', qty: 100, date: '2026-11-24T10:00', expectedReturn: '2026-11-20' });
  ok(!r3.ok, 'บันทึกส่งพร้อมวันคืนคาดการณ์ก่อนวันส่งต้องถูกปฏิเสธ');
  const r4 = C.sfgReschedule({ jobId: s, newStart: '2026-12-05', expectedReturn: '2026-12-12', reason: 'ผู้รับเย็บคิวเต็ม' });
  ok(r4.ok, 'เลื่อนพร้อมแก้วันคืนให้ถูกลำดับได้: ' + (r4.message || ''));
});

test('R11', 'P2', 'ชิ้นงานพร้อมบางส่วน: ต้องเตือนจำนวนที่ขาด', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 40);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  const m = M(C);
  ok(mentions(m.jobs[s], /ขาด|ไม่พอ/), 'งานเย็บ 100 แต่ตัดเสร็จและมีแผนตัดเพียง 40 ต้องเตือนว่าขาด: ' + JSON.stringify(m.jobs[s].flags.map((f) => f.th + ': ' + f.detail)));
  ok(m.jobs[s].flags.some((f) => /60/.test(f.detail || '')), 'ระบุจำนวนที่ขาด 60');
  ok(C.attentionItems_(m).some((a) => a.jobId === s), 'ขึ้นใน Attention Required');
});

test('R12', 'P3', 'วันลาซ้อน OT: หักช่วงลาออก (OT ใช้ได้กับวันหยุดบริษัทเท่านั้น)', () => {
  const C = fresh();
  must(C.sfgAddAvailability({ resId: C.__R.sewA, type: 'LEAVE', dateFrom: '2026-11-26', reason: 'ลาป่วย' }), 'leave');
  const r = C.sfgAddAvailability({ resId: C.__R.sewA, type: 'OVERTIME', dateFrom: '2026-11-26', timeFrom: '17:30', timeTo: '19:00', reason: 'OT' });
  ok(r.ok && (r.warnings || []).some((w) => /ลา/.test(w)), 'บันทึก OT ทับวันลาได้แต่ต้องเตือน: ' + JSON.stringify(r.warnings || []));
  const m = M(C);
  eq(C.ivTotal_(C.dayProfile_(m, C.__R.sewA, C.dayOf_(C.toLM_(localDate(2026, 11, 26)))).windows), 0, 'วันลา + OT ของคนเดียวกัน → เวลาพร้อมทำงาน 0');
  must(C.sfgAddAvailability({ resId: 'ALL', type: 'HOLIDAY', dateFrom: '2026-11-30', reason: 'วันหยุด' }), 'holiday');
  must(C.sfgAddAvailability({ resId: C.__R.sewB, type: 'OVERTIME', dateFrom: '2026-11-30', timeFrom: '09:00', timeTo: '12:00', reason: 'มาทำงานวันหยุด (อนุมัติ)' }), 'ot holiday');
  const m2 = M(C);
  eq(C.ivTotal_(C.dayProfile_(m2, C.__R.sewB, C.dayOf_(C.toLM_(localDate(2026, 11, 30)))).windows), 180, 'วันหยุดบริษัท + OT ที่อนุมัติ → นับ 3 ชม.');
});

test('R17', 'P3', '(ทดสอบเพิ่ม) อัปเกรดไฟล์ที่ติดตั้ง v1.0: ซ่อมโครงสร้างแล้วข้อมูลเดิมอยู่ครบ งานใหม่ลงคอลัมน์ถูก และเก็บเหตุผลปิดงานได้', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: s, type: 'SEND', qty: 100 }), 'send');
  must(tx(C, { jobId: s, type: 'RECEIVE', qty: 60 }), 'receive 60');
  // จำลองไฟล์ที่ติดตั้ง v1.0: DB_Jobs ยังไม่มีคอลัมน์ Close Reason และ SCHEMA_VERSION = 1
  const sh = C.__mock.ss.getSheetByName(C.SCHEMA.jobs.sheet);
  const nR = sh.getLastRow(), nC = sh.getLastColumn();
  const vals = sh.getRange(1, 1, nR, nC).getValues();
  const idx = vals[0].indexOf('Close Reason');
  if (idx >= 0) {
    sh.getRange(1, 1, nR, nC).clearContent();
    sh.getRange(1, 1, nR, nC - 1).setValues(vals.map((r) => r.filter((_, i) => i !== idx)));
  }
  C.PropertiesService.getDocumentProperties().setProperty('SCHEMA_VERSION', '1');
  const m0 = M(C);
  const nJobs = Object.keys(m0.jobs).length, nOrders = rows(C, 'orders');
  const snap = JSON.stringify({ st: m0.jobs[s].status, sq: m0.jobs[s].sq, res: m0.jobs[s].resId, qty: m0.jobs[s].plannedQty });
  C.setupSystem();
  const hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  ok(hdr.indexOf('Close Reason') >= 0, 'ติดตั้ง/ซ่อมโครงสร้างซ้ำแล้วเพิ่มคอลัมน์ Close Reason ให้ (ต่อท้ายตาราง)');
  const m1 = M(C);
  eq(Object.keys(m1.jobs).length, nJobs, 'จำนวนงานเท่าเดิม');
  eq(rows(C, 'orders'), nOrders, 'ไม่เติม DEMO หรือใบสั่งผลิตซ้ำ');
  ok(m0.jobs[s].plannedQty === 100, 'อ่านจำนวนตามแผนของงานเดิมได้ก่อนอัปเกรด (100)');
  eq(JSON.stringify({ st: m1.jobs[s].status, sq: m1.jobs[s].sq, res: m1.jobs[s].resId, qty: m1.jobs[s].plannedQty }), snap, 'สถานะ ยอด ช่าง และจำนวนของงานเดิมไม่เปลี่ยน');
  const o2 = newOrder(C, 50);
  cutDone(C, o2.batch, 50);
  const s2 = sewJob(C, o2.batch, C.__R.sewB, 50, { start: '2026-11-27T08:30', end: '2026-11-27T10:00' });
  const j2 = J(C, s2);
  eq([j2.resId, j2.plannedQty, j2.batchId, j2.status], [C.__R.sewB, 50, o2.batch, 'Planned'], 'งานที่สร้างหลังอัปเกรดอ่านกลับได้ถูกคอลัมน์');
  must(tx(C, { jobId: s, type: 'ADJUST_SEND', qty: -40, reason: 'คืนผ้าที่ไม่ได้เย็บกลับคลัง' }), 'adjust send');
  const r = tx(C, { jobId: s, type: 'RECEIVE', qty: 0, close: true, reason: 'ลูกค้าลดจำนวน' });
  ok(r.ok, 'ปิดงานก่อนครบพร้อมเหตุผลบนไฟล์ที่อัปเกรดแล้วได้: ' + (r.message || ''));
  const j = J(C, s);
  eq(j.status, 'Completed', 'สถานะเสร็จ');
  eq(j.closeReason, 'ลูกค้าลดจำนวน', 'เหตุผลปิดงานถูกเก็บในคอลัมน์ใหม่');
});

/* ---------- สรุป ---------- */
const sum = { PASS: 0, FAIL: 0 };
results.forEach((r) => { sum[r.status]++; });
const checks = results.reduce((a, r) => a + r.checks.length, 0), passed = results.reduce((a, r) => a + r.checks.filter((c) => c.ok).length, 0);
console.log(`\nสรุป (${LABEL}): ผ่าน ${sum.PASS} · ไม่ผ่าน ${sum.FAIL} · จุดตรวจผ่าน ${passed}/${checks}`);
fs.writeFileSync(path.join(OUT, `regressions-${LABEL}.json`), JSON.stringify({ label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: sum, checks, passed, results }, null, 2));
if (sum.FAIL) process.exitCode = 1;
