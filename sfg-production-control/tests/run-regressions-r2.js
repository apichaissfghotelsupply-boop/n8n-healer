/**
 * run-regressions-r2.js — ชุดทำซ้ำปัญหาจากรายงานตรวจรอบที่ 2 (ตรวจ v1.1.0)
 *
 * ⚠ ชุดตรวจต้นฉบับของผู้ตรวจ (REVIEW_V1_1_TH.md / run-review.js / checks/) ไม่ได้แนบมาถึงเซสชันพัฒนา
 *   ชุดนี้เขียนขึ้นจากคำอธิบายสถานการณ์ในรายงาน — ไม่ใช่ชุดตรวจต้นฉบับ และไม่ใช้แทนการรัน run-review.js
 *   รหัส V11-01 … V11-08 / RISK1 ตั้งตามลำดับหัวข้อในข้อความรายงาน (ตาราง “ปัญหาเดิมที่ยังค้าง” แล้วตามด้วย “ตรวจต่อพบอีก 3 กลุ่ม”)
 *
 * รัน:  node tests/run-regressions-r2.js [label]            (label เช่น before / after / dist)
 *       SFG_SRC=/path/to/src node tests/run-regressions-r2.js before
 * หลักการ: ทดสอบผลทางธุรกิจผ่าน API สาธารณะ (sfg* ที่ฟอร์มเรียก) + Mock ที่จำลองการเขียนล้มเหลวและสถานะ Lock
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { makeKit, localDate } = require('./reg-kit');

const SRC = process.env.SFG_SRC || path.join(__dirname, '..', 'src');
const LABEL = process.argv[2] || 'run';
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });
const K = makeKit(SRC);
const { test, ok, eq, fresh, must, orderPayload, newOrder, cutJob, cutDone, sewJob, tx, M, J, rows, rowsOf, setField, grid, setDate, colOf, rowOf } = K;

console.log('SFG — Regression tests from review round 2 · src=' + SRC + ' · label=' + LABEL + '\n');

/* ===================== ปัญหาเดิมที่ยังค้าง ===================== */

test('V11-01', 'P1', 'VOID/ปรับยอดต้องไม่ทำให้ยอดของงานตัดงานใดงานหนึ่งติดลบ (แม้ยอดรวมล็อตไม่ติดลบ)', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  const A = cutJob(C, o.batch, 50, '2026-11-25T08:30', '2026-11-25T10:00');
  const B = cutJob(C, o.batch, 50, '2026-11-25T10:00', '2026-11-25T11:30');
  must(C.sfgRecordOutput({ jobId: A, goodQty: 50 }), 'A 50');
  must(C.sfgRecordOutput({ jobId: B, goodQty: 50 }), 'B 50');
  must(C.sfgRecordOutput({ jobId: A, adjustQty: -50, reason: 'นับใหม่' }), 'ปรับ A −50');
  const orig = rowsOf(C, 'outlog').find((r) => r.jobId === A && String(r.entryType).toUpperCase() === 'OUTPUT');
  const r = C.sfgVoidEntry({ entryId: orig.entryId, reason: 'บันทึกผิด' });
  ok(!r.ok, 'VOID ผลผลิตเดิมของ A หลังปรับลดแล้วต้องถูกปฏิเสธ (A จะเหลือ −50): ' + (r.message || ''));
  const m = M(C);
  eq([m.jobs[A].out.good, m.jobs[B].out.good], [0, 50], 'ยอดทำได้ A / B คงเดิม');
  ok(!C.integrityReport_().some((x) => /ติดลบ/.test(x)), 'เมนูตรวจความถูกต้องไม่พบยอดติดลบ');
});

test('V11-02', 'P1', 'เริ่มงานเย็บไม่ได้ถ้ายังไม่มีชิ้นงาน (ชิ้นงานพร้อม = 0 และยังไม่เคยส่ง)', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  const r = C.sfgStartJob({ jobId: s });
  ok(!r.ok, 'กดเริ่มงานเย็บที่ยังไม่มีชิ้นงานต้องถูกปฏิเสธ: ' + (r.message || ''));
  let j = J(C, s);
  eq(j.status, 'Planned', 'สถานะยังเป็นวางแผน');
  ok(j.as === null, 'ไม่มีเวลาเริ่มจริง');
  cutDone(C, o.batch, 100);
  const r2 = C.sfgStartJob({ jobId: s, sendQty: 40 });
  ok(r2.ok, 'เมื่อมีชิ้นงานแล้ว เริ่มงานพร้อมส่งชิ้นงานได้: ' + (r2.message || ''));
  j = J(C, s);
  eq([j.status, j.sq.sent], ['In Progress', 40], 'เริ่มงานแล้วพร้อมยอดส่ง 40');
});

test('V11-03', 'P1', 'ส่งคำขอสร้างใบสั่งผลิตเดิมซ้ำหลัง cache กันซ้ำหาย ต้องไม่ได้ใบที่สอง', () => {
  const C = fresh();
  const n0 = rows(C, 'orders');
  const payload = orderPayload(100, { requestId: 'RQ-CACHE-1' });
  const r1 = must(C.sfgCreateOrder(JSON.parse(JSON.stringify(payload))), 'create');
  Object.keys(C.__mock.store.cache).forEach((k) => { delete C.__mock.store.cache[k]; });
  const r2 = C.sfgCreateOrder(JSON.parse(JSON.stringify(payload)));
  ok(r2.ok, 'คำขอซ้ำตอบสำเร็จ (ไม่ใช่ error): ' + (r2.message || ''));
  eq(rows(C, 'orders'), n0 + 1, 'มีใบสั่งผลิตเพิ่มเพียงใบเดียว');
  ok(r2.duplicate === true, 'ระบบแจ้งว่าเป็นคำขอที่บันทึกไปแล้ว');
  eq(r2.pdnId, r1.pdnId, 'ตอบเลข PDN เดิม');
});

test('V11-04', 'P2', 'รัน Setup ซ้ำต้องไม่ลดระดับการป้องกันชีตที่เจ้าของตั้งไว้', () => {
  const C = fresh();
  const ss = C.__mock.ss;
  const names = [C.SH.CUT, C.SH.DASH, C.SH.JOBDB, C.SH.LOG];
  names.forEach((n) => {
    const sh = ss.getSheetByName(n);
    const p = sh.getProtections('SHEET')[0] || sh.protect();
    p.setWarningOnly(false);
    p.setDescription('เจ้าของล็อกห้ามแก้');
  });
  C.setupSystem();
  const st = names.map((n) => { const ps = ss.getSheetByName(n).getProtections('SHEET'); return n + ' · ' + ps.length + ' · ' + ps.map((p) => (p.isWarningOnly() ? 'warn' : 'strict') + ' · ' + p.getDescription()).join(' | '); });
  ok(names.every((n) => { const ps = ss.getSheetByName(n).getProtections('SHEET'); return ps.length === 1 && ps[0].isWarningOnly() === false && ps[0].getDescription() === 'เจ้าของล็อกห้ามแก้'; }),
    'การป้องกันแบบห้ามแก้และคำอธิบายของเจ้าของคงเดิมทุกแท็บ: ' + JSON.stringify(st));
});

test('V11-05', 'P3', 'หาเวลาทำงานไม่พบในขอบเขตค้นหา ต้องแจ้งว่าไม่พบ ไม่เสนอเวลาจบที่เป็นไปไม่ได้', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  must(C.sfgAddAvailability({ resId: C.__R.sewA, type: 'LEAVE', dateFrom: '2026-11-26', dateTo: '2027-06-30', reason: 'ลายาว' }), 'leave');
  const r = C.sfgSuggestEnd({ batchId: o.batch, process: 'SEW', resId: C.__R.sewA, start: '2026-11-26T08:30', minutes: 120, qty: 100 });
  ok(!r.ok, 'ต้องแจ้งว่าไม่พบเวลาทำงานพอ: ' + JSON.stringify(r));
  ok(!r.end, 'ไม่เสนอเวลาจบ');
  const r2 = C.sfgSuggestEnd({ batchId: o.batch, process: 'SEW', resId: C.__R.sewB, start: '2026-11-26T08:30', minutes: 120, qty: 100 });
  ok(r2.ok && /2026-11-26T10:30/.test(String(r2.end)), 'ช่างที่ไม่ลายังคำนวณได้ตามปกติ (08:30 + 2 ชม. = 10:30): ' + JSON.stringify(r2.end));
});

/* ===================== ตรวจต่อพบเพิ่ม ===================== */

test('V11-06a', 'P1', 'ส่งเย็บล้มกลางทาง (บันทึกส่งสำเร็จ แต่เขียนสถานะงานไม่สำเร็จ): ลองใหม่ด้วยคำขอเดิมต้องซ่อมให้ครบ ไม่ส่งซ้ำ', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  C.__mock.failWrites({ sheet: C.SH.JOBDB, method: 'setValues', count: 1 });
  const r1 = tx(C, { jobId: s, type: 'SEND', qty: 10, requestId: 'RQ-SEND-1' });
  C.__mock.clearFaults();
  ok(!r1.ok, 'ครั้งแรกแจ้งว่าบันทึกไม่ครบ: ' + (r1.message || ''));
  ok(C.integrityReport_().some((x) => /RQ-SEND-1/.test(x)), 'เมนูตรวจความถูกต้องแจ้งว่ามีคำขอที่บันทึกค้าง (RQ-SEND-1)');
  const r2 = tx(C, { jobId: s, type: 'SEND', qty: 10, requestId: 'RQ-SEND-1' });
  ok(r2.ok, 'ส่งคำขอเดิมซ้ำแล้วสำเร็จ: ' + (r2.message || ''));
  const j = J(C, s);
  eq(j.sq.sent, 10, 'ยอดส่ง 10 (ไม่ซ้ำเป็น 20)');
  eq(j.status, 'In Progress', 'สถานะงานถูกซ่อมเป็นกำลังทำ');
  ok(j.as !== null, 'มีเวลาเริ่มจริง');
  ok(!C.integrityReport_().some((x) => /RQ-SEND-1/.test(x)), 'หลังซ่อมแล้วไม่มีคำขอค้าง');
});

test('V11-06b', 'P1', 'เปลี่ยนแผนรับคืนล้มกลางทาง: แผนเดิมต้องไม่หาย และลองใหม่แล้วได้แผนใหม่ครบชุดเดียว', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.out, 100, { start: '2026-11-25', expectedReturn: '2026-11-30' });
  must(tx(C, { jobId: s, type: 'SEND', qty: 100 }), 'send');
  must(C.sfgSetReturnPlan({ jobId: s, installments: [{ date: '2026-11-28', qty: 50 }, { date: '2026-11-30', qty: 50 }] }), 'plan เดิม');
  const plan = () => rowsOf(C, 'retplan').filter((r) => r.sewingJobId === s).map((r) => Number(r.plannedQty)).sort((a, b) => a - b);
  const p2 = { jobId: s, installments: [{ date: '2026-11-29', qty: 60 }, { date: '2026-12-01', qty: 40 }], requestId: 'RQ-PLAN-1' };
  C.__mock.failWrites({ sheet: C.SH.RETPLAN, method: 'setValues', count: 1 });
  const r1 = C.sfgSetReturnPlan(JSON.parse(JSON.stringify(p2)));
  C.__mock.clearFaults();
  ok(!r1.ok, 'ครั้งแรกแจ้งว่าบันทึกไม่ครบ: ' + (r1.message || ''));
  const mid = plan();
  ok(JSON.stringify(mid) === '[50,50]' || JSON.stringify(mid) === '[40,60]', 'หลังล้มเหลว แผนต้องเป็นชุดเดิมหรือชุดใหม่ครบชุด ไม่หายและไม่ปน (ได้ ' + JSON.stringify(mid) + ')');
  const r2 = C.sfgSetReturnPlan(JSON.parse(JSON.stringify(p2)));
  ok(r2.ok, 'ลองใหม่ด้วยคำขอเดิมสำเร็จ: ' + (r2.message || ''));
  eq(plan(), [40, 60], 'ได้แผนใหม่ 60 + 40 ครบชุดเดียว');
});

test('V11-06c', 'P1', 'สร้างใบสั่งผลิตสำเร็จแต่เขียน Change Log ล้มเหลว: ลองใหม่ด้วยคำขอเดิมต้องไม่สร้างใบที่สอง และ Log ครบ', () => {
  const C = fresh();
  const n0 = rows(C, 'orders');
  const payload = orderPayload(80, { customer: 'Log Fail Hotel', requestId: 'RQ-PDN-1' });
  C.__mock.failWrites({ sheet: C.SH.LOG, method: 'setValues', count: 1 });
  const r1 = C.sfgCreateOrder(JSON.parse(JSON.stringify(payload)));
  C.__mock.clearFaults();
  ok(!r1.ok, 'ครั้งแรกแจ้งว่าบันทึกไม่ครบ: ' + (r1.message || ''));
  const r2 = C.sfgCreateOrder(JSON.parse(JSON.stringify(payload)));
  ok(r2.ok, 'ลองใหม่ด้วยคำขอเดิมสำเร็จ: ' + (r2.message || ''));
  eq(rows(C, 'orders'), n0 + 1, 'มีใบสั่งผลิตเพิ่มเพียงใบเดียว');
  const pdn = rowsOf(C, 'orders').filter((r) => r.customer === 'Log Fail Hotel').map((r) => r.pdnId);
  eq(pdn.length, 1, 'ใบสั่งผลิตของลูกค้านี้มีใบเดียว');
  ok(rowsOf(C, 'changelog').some((r) => String(r.entityId) === String(pdn[0])), 'Change Log ของการสร้างใบสั่งผลิตถูกบันทึกครบ');
  eq(r2.pdnId, pdn[0], 'ตอบเลข PDN เดียวกับที่สร้างไว้');
});

test('V11-06d', 'P1', 'คำขอที่ค้างต้องถูกทำให้ครบก่อนคำสั่งถัดไปของผู้ใช้คนอื่น (ไม่ทิ้งข้อมูลครึ่ง ๆ กลาง ๆ ไว้)', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const s = sewJob(C, o.batch, C.__R.sewA, 100);
  const o2 = newOrder(C, 30);
  const c2 = cutJob(C, o2.batch, 30);
  C.__mock.failWrites({ sheet: C.SH.JOBDB, method: 'setValues', count: 1 });
  const r1 = tx(C, { jobId: s, type: 'SEND', qty: 10, requestId: 'RQ-SEND-2' });
  C.__mock.clearFaults();
  ok(!r1.ok, 'ครั้งแรกแจ้งว่าบันทึกไม่ครบ');
  const r3 = C.sfgRecordOutput({ jobId: c2, goodQty: 5, requestId: 'RQ-OTHER-1' });
  ok(r3.ok, 'คำสั่งของผู้ใช้อื่นทำงานได้: ' + (r3.message || ''));
  const j = J(C, s);
  eq([j.status, j.sq.sent], ['In Progress', 10], 'คำขอที่ค้างถูกทำให้ครบก่อน (สถานะ + ยอดส่ง)');
  const r2 = tx(C, { jobId: s, type: 'SEND', qty: 10, requestId: 'RQ-SEND-2' });
  ok(r2.ok && r2.duplicate === true, 'ส่งคำขอเดิมซ้ำภายหลัง → ตอบว่าบันทึกแล้ว');
  eq(J(C, s).sq.sent, 10, 'ยอดส่งยังเป็น 10');
});

test('V11-07', 'P1', 'ยกเลิกใบสั่งผลิตแล้ว ฟอร์มเก่าต้องสร้าง/เริ่ม/ส่งงานหรือแบ่งล็อตของ PDN นั้นไม่ได้', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  must(C.sfgUpdateOrder({ pdnId: o.pdn, status: 'Cancelled', reason: 'ลูกค้ายกเลิก' }), 'cancel order');
  const n0 = rows(C, 'jobs');
  const r = C.sfgCreateJobs({ batchId: o.batch, process: 'SEW', confirmOver: true, overReason: 'test', assignments: [{ resId: C.__R.sewA, qty: 100, start: '2026-11-26T08:30', end: '2026-11-26T12:00' }] });
  ok(!r.ok, 'สร้างงานใหม่ภายใต้ PDN ที่ยกเลิกแล้วต้องถูกปฏิเสธ: ' + (r.message || ''));
  eq(rows(C, 'jobs'), n0, 'ไม่มีงานใหม่');
  const rb = C.sfgAddBatches({ lineId: o.line, sizes: '10' });
  ok(!rb.ok, 'แบ่งล็อตเพิ่มใน PDN ที่ยกเลิกต้องถูกปฏิเสธ: ' + (rb.message || ''));
  // ลำดับเหตุการณ์จากรายงาน: ฟอร์มสร้างงานเปิดค้างไว้ → PDN ถูกยกเลิก → ส่งฟอร์มเดิม (งานเกิดขึ้นแล้วในข้อมูลเก่า) → กดเริ่มงาน
  const o2 = newOrder(C, 50);
  cutDone(C, o2.batch, 50);
  const s2 = sewJob(C, o2.batch, C.__R.sewB, 50);
  setField(C, 'orders', o2.pdn, { orderStatus: 'Cancelled' });
  const rs = C.sfgStartJob({ jobId: s2, sendQty: 10 });
  ok(!rs.ok, 'เริ่มงานของ PDN ที่ยกเลิกแล้วต้องถูกปฏิเสธ: ' + (rs.message || ''));
  const rt = tx(C, { jobId: s2, type: 'SEND', qty: 10 });
  ok(!rt.ok, 'ส่งเย็บงานของ PDN ที่ยกเลิกแล้วต้องถูกปฏิเสธ: ' + (rt.message || ''));
  const j2 = J(C, s2);
  eq([j2.status, j2.sq.sent], ['Planned', 0], 'งานไม่กลายเป็นกำลังทำ และไม่มีการส่งชิ้นงาน');
});

test('V11-08', 'P2', 'งานสองงานของคนเดียวกันซ้อนกันคร่อมพัก: ช่องพักต้องแสดงพัก ไม่แสดงเป็นงานซ้อน', () => {
  const C = fresh();
  const o = newOrder(C, 200);
  cutDone(C, o.batch, 200);
  sewJob(C, o.batch, C.__R.sewA, 50, { start: '2026-11-26T11:30', end: '2026-11-26T14:15' });
  sewJob(C, o.batch, C.__R.sewA, 50, { start: '2026-11-26T11:30', end: '2026-11-26T14:15' });
  setDate(C, C.SH.SEW, 'D3', localDate(2026, 11, 26));
  const g = grid(C, C.SH.SEW);
  let hr = -1, col = -1;
  for (let r = 1; r <= 14 && col < 0; r++) { const c = colOf(g, r, /Sewer A/); if (c > 0) { hr = r; col = c; } }
  ok(col > 0, 'พบคอลัมน์ของ Sewer A');
  const cell = (t) => { const r = rowOf(g, t, hr + 1); return r > 0 ? String(g[r - 1][col - 1]) : '(ไม่พบแถว ' + t + ')'; };
  const brk = ['12:00', '12:30'].map(cell), work = ['11:30', '13:00'].map(cell);
  ok(brk.every((v) => /พัก/.test(v) && !/ซ้อน/.test(v)), 'ช่อง 12:00–13:00 แสดงพัก ไม่ใช่งานซ้อน: ' + JSON.stringify(brk));
  ok(work.every((v) => /ซ้อน/.test(v)), 'ช่วงเวลาทำงาน 11:30 และ 13:00 ยังเตือนงานซ้อน: ' + JSON.stringify(work));
  const sh = C.__mock.ss.getSheetByName(C.SH.SEW);
  const bg = (t) => sh.getRange(rowOf(g, t, hr + 1), col).getBackgrounds()[0][0];
  ok(bg('12:00') !== bg('11:30'), 'สีช่องพักต่างจากสีเตือนงานซ้อน (' + bg('12:00') + ' / ' + bg('11:30') + ')');
});

test('RISK1', 'P1', 'รีเฟรช/onEdit ต้องเขียนข้อมูลร่วม (DB_ / LOG_ / SYS_ และหน้าจอ 01–06) ภายใต้ Document Lock เท่านั้น', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  sewJob(C, o.batch, C.__R.sewA, 100);
  const ss = C.__mock.ss;
  const shared = (n) => /^(DB_|LOG_|SYS_)/.test(n) || C.VIEW_SHEETS.indexOf(n) >= 0;
  const unlocked = () => ss._writes.filter((w) => shared(w.sheet) && !w.locked).map((w) => w.sheet + '.' + w.method);
  const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
  ss._writes = []; C.menuRefresh();
  const u1 = uniq(unlocked());
  ss._writes = []; C.sfgRefreshAfterAction();
  const u2 = uniq(unlocked());
  const db = ss.getSheetByName(C.SH.JOBDB);
  const hdr = db.getRange(1, 1, 1, db.getLastColumn()).getValues()[0];
  const cell = db.getRange(2, hdr.indexOf('Job Note') + 1);
  cell.setValue('แก้ตรงในชีต'); // ผู้ใช้พิมพ์เอง (ไม่นับ)
  ss._writes = []; C.onEdit({ range: cell, source: ss, value: 'แก้ตรงในชีต', oldValue: '' });
  const u3 = uniq(unlocked());
  const v = ss.getSheetByName(C.SH.CUT);
  v.getRange('B3').setValue(localDate(2026, 11, 25)); // ผู้ใช้เปลี่ยนตัวกรอง (ไม่นับ)
  ss._writes = []; C.onEdit({ range: v.getRange('B3'), source: ss });
  const u4 = uniq(unlocked());
  eq(u1, [], 'เมนูรีเฟรช: ไม่มีการเขียนข้อมูลร่วมนอก Lock');
  eq(u2, [], 'รีเฟรชหลังบันทึกจากฟอร์ม: ไม่มีการเขียนข้อมูลร่วมนอก Lock');
  eq(u3, [], 'แก้แท็บฐานข้อมูลตรง → บันทึก Change Log ภายใต้ Lock');
  eq(u4, [], 'เปลี่ยนตัวกรองหน้าจอ → วาดหน้าจอใหม่ภายใต้ Lock');
  ok(rowsOf(C, 'changelog').some((r) => r.action === 'SHEET_EDIT'), 'การแก้ไขตรงในชีตยังถูกบันทึก Change Log');
  ok(ss._lock.held === false, 'ปล่อย Lock คืนหลังทำงานเสร็จทุกครั้ง');
});

test('RISK1b', 'P1', 'ขณะผู้ใช้อื่นถือ Lock: คำสั่งบันทึกถูกปฏิเสธโดยไม่เขียนอะไร · รีเฟรชแจ้งว่าไม่ว่าง · การแก้ไขตรงในชีตยังมี Change Log (ครั้งเดียว หลังได้ Lock)', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  const c = cutJob(C, o.batch, 100);
  const ss = C.__mock.ss;
  const db = ss.getSheetByName(C.SH.JOBDB);
  const hdr = db.getRange(1, 1, 1, db.getLastColumn()).getValues()[0];
  const cell = db.getRange(2, hdr.indexOf('Job Note') + 1);
  const logs0 = rowsOf(C, 'changelog').length;
  ss._lock.busy = true;
  ss._writes = [];
  const r = C.sfgRecordOutput({ jobId: c, goodQty: 10 });
  const wrote = ss._writes.filter((w) => /^(DB_|LOG_|SYS_)/.test(w.sheet)).length;
  const rr = C.sfgRefreshAfterAction();
  cell.setValue('แก้ระหว่างมีคนบันทึก');
  ss._writes = [];
  C.onEdit({ range: cell, source: ss, value: 'แก้ระหว่างมีคนบันทึก', oldValue: '' });
  // v1.2.1 (ข้อกำหนดผู้ตรวจรอบ 3): ห้ามเขียน LOG_Changes นอก Lock แม้รอ Lock ไม่ได้ → เหตุการณ์ต้องเข้าคิวถาวร แล้วเขียนภายหลังภายใต้ Lock
  const logWritesWhileBusy = ss._writes.filter((w) => w.sheet === C.SH.LOG).length;
  const queuedWhileBusy = C.pendingRequests_().some((q) => q.kind === 'audit');
  ss._lock.busy = false;
  ok(!r.ok && /ผู้ใช้อื่น/.test(r.message || ''), 'คำสั่งบันทึกถูกปฏิเสธพร้อมข้อความให้ลองใหม่: ' + (r.message || ''));
  eq(wrote, 0, 'ไม่มีการเขียนข้อมูลร่วมใด ๆ ระหว่างรอ Lock');
  ok(!rr.ok, 'รีเฟรชหลังบันทึกแจ้งว่าไม่สำเร็จ (ไม่วาดทับระหว่างคนอื่นบันทึก): ' + (rr.message || ''));
  eq(logWritesWhileBusy, 0, 'แก้ไขตรงระหว่างผู้อื่นถือ Lock: ไม่เขียน LOG_Changes นอก Lock');
  ok(queuedWhileBusy, 'เหตุการณ์แก้ไขตรงถูกเก็บในคิวถาวร (ไม่หาย)');
  const rr2 = C.sfgRefreshAfterAction();
  const edits = rowsOf(C, 'changelog').filter((x) => x.action === 'SHEET_EDIT');
  ok(rr2.ok && edits.length === 1 && rowsOf(C, 'changelog').length === logs0 + 1, 'ผู้อื่นปล่อย Lock แล้วรีเฟรช: Change Log ของการแก้ไขตรงมีครั้งเดียว (ไม่หาย ไม่ซ้ำ)');
  eq(J(C, c).out.good, 0, 'ยอดงานไม่เปลี่ยน');
});

/* ===================== พฤติกรรมที่ต้องคงไว้ + คู่มือ ===================== */

test('K1', 'P2', '(คงพฤติกรรม) ส่ง 100 รับคืน/QC 60 ชิ้นที่คืนมาโดยไม่ได้เย็บ 40 → ปรับยอดส่ง −40 → ส่งช่างอื่น 40 → ผ่าน QC รวม 100', () => {
  const C = fresh();
  const o = newOrder(C, 100);
  cutDone(C, o.batch, 100);
  const a = sewJob(C, o.batch, C.__R.sewA, 100);
  must(tx(C, { jobId: a, type: 'SEND', qty: 100 }), 'send 100');
  must(tx(C, { jobId: a, type: 'RECEIVE', qty: 60 }), 'receive 60');
  must(tx(C, { jobId: a, type: 'QC', qcPass: 60, qcFail: 0 }), 'qc 60');
  must(tx(C, { jobId: a, type: 'ADJUST_SEND', qty: -40, reason: 'ผ้า 40 ชิ้นที่ยังไม่ได้เย็บคืนกลับมาจริง' }), 'adjust −40');
  eq(J(C, a).sq.pendingSew, 0, 'ยอดอยู่กับช่าง A = 0');
  eq(M(C).batches[o.batch].cutAvailable, 40, 'ชิ้นงานพร้อมส่งต่อ 40');
  const b = sewJob(C, o.batch, C.__R.sewB, 40, { start: '2026-11-27T08:30', end: '2026-11-27T12:00' });
  must(tx(C, { jobId: b, type: 'SEND', qty: 40 }), 'send 40');
  must(tx(C, { jobId: b, type: 'RECEIVE', qty: 40 }), 'receive 40');
  must(tx(C, { jobId: b, type: 'QC', qcPass: 40, qcFail: 0 }), 'qc 40');
  eq(M(C).batches[o.batch].qcPass, 100, 'ยอดผ่าน QC ของล็อตรวม 100');
});

test('K2', 'P2', '(ทดสอบเพิ่ม) แก้ปฏิทินมาตรฐานจากเมนูตั้งค่า: แก้วันเดิม + เพิ่มวัน · ล้มกลางทางแล้วปฏิทินไม่ว่าง และลองใหม่ได้ครบ', () => {
  const C = fresh();
  const cal = () => rowsOf(C, 'calendars').filter((r) => r.calendarId === 'STD').map((r) => Number(r.weekday) + ' ' + r.workStart + '-' + r.workEnd + ' พัก ' + r.breakStart + '-' + r.breakEnd).sort();
  eq(cal().length, 5, 'ค่าตั้งต้น จันทร์–ศุกร์ 5 วัน');
  const p = { values: {}, stdCalendar: { days: [1, 2, 3, 4, 5, 6], start: '08:00', end: '17:00', breakStart: '12:00', breakEnd: '13:00' }, reason: 'เปลี่ยนเวลางาน', requestId: 'RQ-CAL-1' };
  C.__mock.failWrites({ sheet: C.SH.CAL, method: 'setValues', skip: 2, count: 1 });
  const r1 = C.sfgSaveSettings(JSON.parse(JSON.stringify(p)));
  C.__mock.clearFaults();
  ok(!r1.ok, 'ครั้งแรกแจ้งว่าบันทึกไม่ครบ: ' + (r1.message || ''));
  ok(cal().length >= 5, 'ระหว่างค้าง ปฏิทินยังมีครบทุกวันทำงานเดิม (ไม่ว่าง): ' + cal().length + ' วัน');
  const r2 = C.sfgSaveSettings(JSON.parse(JSON.stringify(p)));
  ok(r2.ok, 'ลองใหม่ด้วยคำขอเดิมสำเร็จ: ' + (r2.message || ''));
  eq(cal(), [1, 2, 3, 4, 5, 6].map((d) => d + ' 08:00-17:00 พัก 12:00-13:00'), 'ปฏิทินใหม่ จันทร์–เสาร์ 08:00–17:00 ครบ ไม่มีแถวซ้ำ');
  const m = M(C);
  eq(C.ivTotal_(C.dayProfile_(m, C.__R.sewA, C.dayOf_(C.toLM_(localDate(2026, 11, 28)))).windows), 480, 'วันเสาร์ 28/11 มีเวลาทำงาน 8 ชม.');
});

test('K3', 'P2', '(ทดสอบเพิ่ม) คำขอใหญ่เกิน 1 เซลล์ (ใบสั่งผลิต 120 รายการ): เก็บเป็นหลายส่วน · ล้มกลางทางแล้วลองใหม่ครบไม่ซ้ำ · ล้างข้อมูลชั่วคราวเมื่อเสร็จ', () => {
  const C = fresh();
  const lines = [];
  for (let i = 0; i < 120; i++) lines.push({ product: 'Big Napkin ' + i, productType: 'Napkin', fabricType: 'Cotton 100%', qty: 10 + i, unit: 'ผืน', material: 'Ready', notes: 'ทดสอบความยาวข้อมูล '.repeat(4) });
  const payload = { customer: 'Big Hotel', dueDate: '2026-12-20', lines, requestId: 'RQ-BIG-1' };
  C.__mock.failWrites({ sheet: C.SH.BATCHES, method: 'setValues', count: 1 });
  const r1 = C.sfgCreateOrder(JSON.parse(JSON.stringify(payload)));
  C.__mock.clearFaults();
  ok(!r1.ok, 'ครั้งแรกแจ้งว่าบันทึกไม่ครบ: ' + (r1.message || ''));
  const parts = rowsOf(C, 'requests').filter((r) => r.requestId === 'RQ-BIG-1').length;
  ok(parts > 1, 'ข้อมูลที่จะเขียนถูกเก็บเป็นหลายส่วน (' + parts + ' แถว)');
  const r2 = C.sfgCreateOrder(JSON.parse(JSON.stringify(payload)));
  ok(r2.ok, 'ลองใหม่ด้วยคำขอเดิมสำเร็จ: ' + (r2.message || ''));
  eq(rowsOf(C, 'orders').filter((o) => o.customer === 'Big Hotel').length, 1, 'ใบสั่งผลิตใบเดียว');
  eq(rowsOf(C, 'lines').filter((l) => l.pdnId === r2.pdnId).length, 120, 'รายการสินค้าครบ 120 รายการ ไม่ซ้ำ');
  eq(rowsOf(C, 'batches').filter((b) => b.pdnId === r2.pdnId).length, 120, 'ล็อตครบ 120 ล็อต ไม่ซ้ำ');
  const req = rowsOf(C, 'requests').filter((r) => r.requestId === 'RQ-BIG-1');
  eq([req.length, String(req[0] && req[0].status), String(req[0] && req[0].payload)], [1, 'DONE', ''], 'เสร็จแล้วเหลือแถวหลักแถวเดียว สถานะ DONE และล้างข้อมูลชั่วคราว');
});

test('K4', 'P2', '(ทดสอบเพิ่ม) วางโค้ด v1.2 แล้วยังไม่ได้รัน Setup (ยังไม่มีแท็บ SYS_Requests): บันทึกได้ตามปกติ และระบบสร้างแท็บให้เอง', () => {
  const C = fresh();
  const o = newOrder(C, 50);
  const c = cutJob(C, o.batch, 50);
  const ss = C.__mock.ss;
  ss.deleteSheet(ss.getSheetByName(C.SH.REQ));
  const r = C.sfgRecordOutput({ jobId: c, goodQty: 5, requestId: 'RQ-UPG-1' });
  ok(r.ok, 'บันทึกผลได้: ' + (r.message || ''));
  const sh = ss.getSheetByName(C.SH.REQ);
  ok(sh && sh.isSheetHidden(), 'สร้างแท็บ SYS_Requests (ซ่อนไว้) ให้อัตโนมัติ');
  eq(J(C, c).out.good, 5, 'ยอดทำได้ 5');
  const r2 = C.sfgRecordOutput({ jobId: c, goodQty: 5, requestId: 'RQ-UPG-1' });
  ok(r2.ok && r2.duplicate === true && J(C, c).out.good === 5, 'คำขอซ้ำไม่บันทึกซ้ำ');
});

test('DOC1', 'P3', 'คู่มือและข้อความในฟอร์ม: ปรับยอดส่งติดลบใช้เฉพาะชิ้นงานที่คืนกลับมาจริง หรือแก้ตัวเลขที่บันทึกผิดโดยมีหลักฐาน', () => {
  const guide = fs.readFileSync(path.join(SRC, '..', 'USER_GUIDE_TH.md'), 'utf8');
  const side = fs.readFileSync(path.join(SRC, 'Sidebar.html'), 'utf8');
  ok(!/ถ้าชิ้นงานไม่ได้กลับมาเย็บจริง ให้ \*\*ปรับยอดส่ง/.test(guide), 'คู่มือไม่แนะนำให้ปรับยอดส่งสำหรับชิ้นงานที่ยังไม่คืน');
  ok(/ปรับยอดส่ง[^\n]*เฉพาะ[^\n]*คืน[^\n]*จริง/.test(guide), 'คู่มือระบุว่าปรับยอดส่ง (−) ใช้เฉพาะชิ้นงานที่คืนกลับมาจริง');
  ok(/สูญหาย/.test(guide), 'คู่มือบอกวิธีปฏิบัติเมื่อชิ้นงานสูญหาย/ยังไม่คืน');
  ok(!/ชิ้นที่ไม่ได้เย็บให้บันทึก ปรับยอดส่ง/.test(side), 'คำแนะนำในฟอร์มรับคืนไม่ชวนให้ปรับยอดส่งเพื่อปิดงาน');
});

K.finish(LABEL, path.join(OUT, `regressions-r2-${LABEL}.json`), 'รอบ 2');
