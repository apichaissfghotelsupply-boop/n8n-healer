/**
 * run-tests.js — ทดสอบ Logic และการทำงานครบวงจรในเครื่อง (Node.js + gas-mock)
 * รัน: node tests/run-tests.js
 * เวลาอ้างอิงของการทดสอบ: อังคาร 24/11/2026 10:00 (Asia/Bangkok)
 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { createGlobals, localDate } = require('./gas-mock');

const SRC = process.env.SFG_SRC || path.join(__dirname, '..', 'src');
const LABEL = process.argv[2] || '';
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

function boot(opts) {
  const G = createGlobals(Object.assign({ srcDir: SRC }, opts || {}));
  const ctx = vm.createContext(G);
  const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.gs')).sort();
  const code = files.map((f) => '//# ' + f + '\n' + fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n;\n');
  vm.runInContext(code, ctx, { filename: 'apps-script-bundle.gs' });
  ctx.SFG_NOW_OVERRIDE = localDate(2026, 11, 24, 10, 0).getTime();
  return ctx;
}

/* ---------------- mini test framework ---------------- */
const results = [];
let current = null;
function test(id, name, fn) {
  current = { id, name, checks: [], status: 'PASS', error: null };
  try { fn(); } catch (e) { current.status = 'FAIL'; current.error = e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : String(e); }
  if (current.checks.some((c) => !c.ok)) current.status = 'FAIL';
  results.push(current);
  const mark = current.status === 'PASS' ? '✅' : current.status === 'NOT RUN' ? '⏭ ' : '❌';
  console.log(`${mark} ${id} ${name}`);
  current.checks.filter((c) => !c.ok).forEach((c) => console.log('     ✗ ' + c.msg));
  if (current.error) console.log('     ! ' + current.error);
}
function ok(cond, msg) { current.checks.push({ ok: !!cond, msg }); return !!cond; }
function eq(a, b, msg) { const good = JSON.stringify(a) === JSON.stringify(b); current.checks.push({ ok: good, msg: msg + ` (ได้ ${JSON.stringify(a)} คาดหวัง ${JSON.stringify(b)})` }); return good; }
function note(msg) { current.checks.push({ ok: true, msg }); }

/* ---------------- helpers ---------------- */
const C = boot();
const ss = C.__mock.ss;
const D = (y, m, d) => C.dayOf_(C.toLM_(localDate(y, m, d)));
const LM = (y, m, d, hh, mi) => C.toLM_(localDate(y, m, d, hh, mi));
function model() { C.clearTableCache_(); return C.buildModel_(C.loadData_()); }
function sheet(name) { return ss.getSheetByName(name); }
function grid(name) {
  const sh = sheet(name);
  const R = Math.max(1, sh.getLastRow()), Cn = Math.max(1, sh.getLastColumn());
  return sh.getRange(1, 1, R, Cn).getValues();
}
function cellBg(name, r, c) { const cell = sheet(name)._cell(r, c, false); return cell ? cell.bg : undefined; }
function findCells(name, re) {
  const g = grid(name), out = [];
  g.forEach((row, i) => row.forEach((v, j) => { if (re.test(String(v))) out.push({ r: i + 1, c: j + 1, v: String(v) }); }));
  return out;
}
function rowOfTime(name, hhmm, fromRow) {
  const g = grid(name);
  for (let i = (fromRow || 1) - 1; i < g.length; i++) if (String(g[i][0]) === hhmm) return i + 1;
  return -1;
}
function colOfHeader(name, row, re) { const g = grid(name); const r = g[row - 1] || []; for (let j = 0; j < r.length; j++) if (re.test(String(r[j]))) return j + 1; return -1; }
function setControl(name, a1, value) {
  const sh = sheet(name);
  sh.getRange(a1).setValue(value);
  C.onEdit({ range: sh.getRange(a1), source: ss, value: String(value) });
}
function demoJob(m, pdnNo, process, resId, startDay) {
  return m.jobList.find((j) => j.pdnId === 'DEMO-PDN-' + String(pdnNo).padStart(2, '0') && j.process === process && (!resId || j.resId === resId) && (startDay === undefined || C.dayOf_(j.s) === startDay));
}
function countRows() {
  const out = {};
  ['orders', 'lines', 'batches', 'jobs', 'sewtx', 'outlog', 'retplan', 'planhist', 'resources', 'availability', 'calendars', 'standards', 'settings'].forEach((t) => { C.clearTableCache_(); out[t] = C.readRows_(t).length; });
  return out;
}
const callsBefore = () => ss._calls;

/* ======================================================================== */
console.log('SFG Production Control V1 — Local test run (mock Apps Script)\n');

let demoMsg = '';
test('S0', 'Setup ครั้งแรก + ใส่ DEMO + รีเฟรชทุกหน้าจอ', () => {
  const summary = C.setupSystem();
  ok(Array.isArray(summary) && summary.length > 0, 'Setup คืนสรุปการติดตั้ง');
  ['01 ตารางตัด', '02 ตารางเย็บ', '03 แผนสัปดาห์', '04 ติดตามงานเย็บ', '05 Dashboard', '06 จัดการงาน', 'DB_Jobs', 'DB_SewingTx', 'CFG_Resources', 'CFG_Settings', 'LOG_Changes', 'SYS_Options']
    .forEach((n) => ok(!!sheet(n), 'มีแท็บ ' + n));
  eq(ss.getSpreadsheetTimeZone(), 'Asia/Bangkok', 'ตั้งเขตเวลาไฟล์');
  eq(ss.getSheets().slice(0, 6).map((s) => s.getName()), ['01 ตารางตัด', '02 ตารางเย็บ', '03 แผนสัปดาห์', '04 ติดตามงานเย็บ', '05 Dashboard', '06 จัดการงาน'], 'ลำดับแท็บหลัก 6 แท็บ');
  ok(sheet('DB_Jobs').isSheetHidden(), 'ซ่อนแท็บฐานข้อมูลตอนติดตั้งครั้งแรก');
  ok(!sheet('Sheet1'), 'ลบแท็บว่างเริ่มต้น');
  demoMsg = C.loadDemoData();
  ok(/ใส่ข้อมูล DEMO แล้ว/.test(demoMsg), 'โหลด DEMO: ' + demoMsg.split('\n')[0]);
  const m = model();
  eq(m.orderList.length, 10, 'DEMO มี 10 Production Orders');
  ok(m.jobList.length >= 20, 'DEMO มีงานอย่างน้อย 20 งาน (' + m.jobList.length + ')');
  eq(m.resList.filter((r) => r.processes.indexOf('CUT') >= 0 && r.type === 'Cutter').length, 2, 'ช่างตัด 2 คน');
  eq(m.resList.filter((r) => !r.external && r.processes.indexOf('SEW') >= 0 && r.type !== 'Cutter').length, 4, 'ช่างเย็บภายใน 4 คน/ทีม');
  ok(m.resList.filter((r) => r.external).length >= 2, 'ผู้รับเย็บภายนอกอย่างน้อย 2 ราย');
  ok(m.orderList.every((o) => o.isDemo && /DEMO/.test(o.id) && /DEMO/.test(o.customer)), 'ข้อมูล DEMO ระบุชัดว่าเป็น DEMO');
  const flags = {};
  m.jobList.forEach((j) => j.flags.forEach((f) => { flags[f.code] = (flags[f.code] || 0) + 1; }));
  ['OVERDUE', 'CONFLICT', 'MATERIAL', 'REWORK', 'BLOCK_NO_ACTION', 'NO_RESOURCE', 'UNCONFIRMED'].forEach((k) => ok(flags[k] > 0, 'DEMO มีสถานการณ์ ' + k));
  const st = {};
  m.jobList.forEach((j) => { st[j.dispStatus] = 1; if (j.sewStatus) st['SEW:' + j.sewStatus] = 1; });
  ['Waiting Material', 'In Progress', 'Completed', 'Blocked', 'Cancelled', 'SEW:Partial Received', 'SEW:Fully Received'].forEach((k) => ok(st[k], 'DEMO มีสถานะ ' + k));
  ok(m.orderList.some((o) => o.ready), 'DEMO มีใบสั่งผลิตผ่าน QC ครบ (พร้อมส่ง)');
  const c0 = callsBefore();
  C.refreshAll_();
  note('refreshAll_ ใช้คำสั่ง Spreadsheet ' + (ss._calls - c0) + ' ครั้ง (6 หน้าจอ)');
  ok(/ตารางงานตัด/.test(grid('01 ตารางตัด')[0][0]), 'หน้าจอ 01 วาดสำเร็จ');
  ok(/Dashboard/.test(grid('05 Dashboard')[0][0]), 'หน้าจอ 05 วาดสำเร็จ');
});

let newCutJob = '';
test('T1', 'เพิ่มงานตัดแล้วปรากฏในตารางถูกวัน ถูกคน ถูกเวลา', () => {
  const m = model();
  const batch = Object.values(m.batches).find((b) => /DEMO-PDN-10-L02/.test(b.id));
  const res = C.sfgCreateJobs({ requestId: 'req-t1', batchId: batch.id, process: 'CUT', assignments: [{ resId: 'CUT-01', qty: 100, start: '2026-11-26T08:30', end: '2026-11-26T10:30' }], confirmOver: true, overReason: 'ทดสอบ' });
  ok(res.ok, 'สร้างงานสำเร็จ: ' + res.message);
  newCutJob = res.jobIds && res.jobIds[0];
  setControl('01 ตารางตัด', 'B3', localDate(2026, 11, 26));
  const head = 6, col = colOfHeader('01 ตารางตัด', head, /CUT-01/);
  ok(col > 1, 'พบคอลัมน์ช่าง CUT-01 ในตาราง');
  const r0830 = rowOfTime('01 ตารางตัด', '08:30', 12), r1000 = rowOfTime('01 ตารางตัด', '10:00', 12), r1030 = rowOfTime('01 ตารางตัด', '10:30', 12);
  ok(String(grid('01 ตารางตัด')[r0830 - 1][col - 1]).indexOf(newCutJob) >= 0, 'งาน ' + newCutJob + ' อยู่ช่อง 08:30 ของ CUT-01 วันที่ 26/11');
  eq(cellBg('01 ตารางตัด', r1000, col), '#E2E8F0', 'ช่อง 10:00 เป็นตัวบล็อกงานเดียวกัน (สีต่อเนื่อง)');
  ok(String(grid('01 ตารางตัด')[r1030 - 1][col - 1]).indexOf(newCutJob) < 0 && cellBg('01 ตารางตัด', r1030, col) !== '#E2E8F0', 'ช่อง 10:30 ไม่ใช่งานนี้แล้ว (จบ 10:30)');
  const otherCol = colOfHeader('01 ตารางตัด', head, /CUT-02/);
  ok(!grid('01 ตารางตัด').some((row) => String(row[otherCol - 1]).indexOf(newCutJob) >= 0), 'ไม่ไปปรากฏในคอลัมน์ช่างคนอื่น');
  ok(findCells('01 ตารางตัด', new RegExp(newCutJob)).some((x) => x.c === 2 && /08:30–10:30/.test(String(grid('01 ตารางตัด')[x.r - 1][0]))), 'อยู่ในรายการงานตัดของวันพร้อมเวลา 08:30–10:30');
});

let newSewJob = '';
test('T2', 'เพิ่มงานเย็บภายในแล้วปรากฏในตารางเย็บถูกต้อง', () => {
  const m = model();
  const batch = Object.values(m.batches).find((b) => /DEMO-PDN-06-L01/.test(b.id));
  const res = C.sfgCreateJobs({ batchId: batch.id, process: 'SEW', step: 'เย็บริม/พับขอบ', assignments: [{ resId: 'SEW-03', qty: 100, start: '2026-11-27T13:00', end: '2026-11-27T16:00' }], confirmOver: true, overReason: 'ทดสอบ' });
  ok(res.ok, 'สร้างงานเย็บสำเร็จ: ' + res.message);
  newSewJob = res.jobIds[0];
  setControl('02 ตารางเย็บ', 'B3', 'รายวัน');
  setControl('02 ตารางเย็บ', 'D3', localDate(2026, 11, 27));
  const head = colOfHeader('02 ตารางเย็บ', 7, /SEW-03/) > 0 ? 7 : 6;
  const col = colOfHeader('02 ตารางเย็บ', head, /SEW-03/);
  ok(col > 1, 'พบคอลัมน์ SEW-03 ในตารางเย็บรายวัน');
  const r13 = rowOfTime('02 ตารางเย็บ', '13:00', head + 6);
  ok(String(grid('02 ตารางเย็บ')[r13 - 1][col - 1]).indexOf(newSewJob) >= 0, 'งานเย็บอยู่ช่อง 13:00 วันที่ 27/11');
  ok(grid('02 ตารางเย็บ').some((row) => row.some((v) => /เย็บริม\/พับขอบ/.test(String(v)))), 'แสดงขั้นตอนเย็บ');
  setControl('02 ตารางเย็บ', 'B3', 'รายสัปดาห์');
  ok(findCells('02 ตารางเย็บ', new RegExp(newSewJob)).length > 0, 'ปรากฏในมุมมองรายสัปดาห์ด้วย');
  setControl('02 ตารางเย็บ', 'B3', 'รายวัน');
});

test('T3', 'เปลี่ยนวัน/เวลา/ช่าง แล้วตารางรายวัน รายสัปดาห์ และกำลังการผลิตตรงกัน', () => {
  let m = model();
  const before26 = C.capacityDay_(m, 'CUT-01', D(2026, 11, 26)).planned;
  const res = C.sfgReschedule({ jobId: newCutJob, newStart: '2026-11-27T09:00', newEnd: '2026-11-27T11:00', newResId: 'CUT-02', reason: 'ทดสอบย้ายช่าง' });
  ok(res.ok, 'เลื่อนแผนสำเร็จ: ' + res.message);
  m = model();
  const j = m.jobs[newCutJob];
  eq([j.resId, C.fmtLM_(j.s), C.fmtLM_(j.e)], ['CUT-02', '27/11 09:00', '27/11 11:00'], 'แผนล่าสุดถูกอัปเดต');
  eq([C.fmtLM_(j.bs), C.fmtLM_(j.be), j.bRes], ['26/11 08:30', '26/11 10:30', 'CUT-01'], 'แผนตั้งต้น (Baseline) ไม่ถูกเขียนทับ');
  eq(j.rev, 1, 'นับครั้งที่เลื่อนแผน');
  ok(m.planhist.some((h) => h.jobId === newCutJob && /ทดสอบย้ายช่าง/.test(h.reason)), 'บันทึกประวัติแผนใน DB_PlanHistory');
  eq(C.capacityDay_(m, 'CUT-01', D(2026, 11, 26)).planned, before26 - 120, 'ชั่วโมงจองของ CUT-01 วันที่ 26/11 ลดลง 2 ชม.');
  const cap27 = C.capacityDay_(m, 'CUT-02', D(2026, 11, 27));
  ok(cap27.jobs.some((x) => x.id === newCutJob), 'กำลังการผลิต CUT-02 วันที่ 27/11 นับงานนี้');
  setControl('01 ตารางตัด', 'B3', localDate(2026, 11, 26));
  const g26 = grid('01 ตารางตัด');
  const nextSec = g26.findIndex((row) => /งานตัดวันทำงานถัดไป/.test(String(row[0])));
  const inDay = findCells('01 ตารางตัด', new RegExp(newCutJob)).filter((x) => x.r < nextSec + 1);
  eq(inDay.length, 0, 'ตารางเวลาและรายการงานของวันที่ 26/11 ไม่มีงานนี้แล้ว');
  ok(findCells('01 ตารางตัด', new RegExp(newCutJob)).some((x) => x.r > nextSec), 'งานย้ายไปอยู่ในรายการ "งานวันทำงานถัดไป (27/11)"');
  setControl('01 ตารางตัด', 'B3', localDate(2026, 11, 27));
  const col = colOfHeader('01 ตารางตัด', 6, /CUT-02/), r9 = rowOfTime('01 ตารางตัด', '09:00', 12);
  ok(String(grid('01 ตารางตัด')[r9 - 1][col - 1]).indexOf(newCutJob) >= 0, 'ตารางตัดวันที่ 27/11 แสดงงานที่ CUT-02 เวลา 09:00');
  setControl('03 แผนสัปดาห์', 'B3', localDate(2026, 11, 27));
  setControl('03 แผนสัปดาห์', 'D3', 'ตัด');
  const g = grid('03 แผนสัปดาห์');
  const row = g.findIndex((r) => r[1] === 'CUT-02');
  const hdr = g.findIndex((r) => /ทรัพยากร/.test(String(r[0])) && /27\/11/.test(r.join('|')));
  const colDay = g[hdr].findIndex((v) => /27\/11/.test(String(v)));
  const expect = C.fmtHours_(cap27.planned) + '/' + C.fmtHours_(cap27.avail);
  ok(row >= 0 && String(g[row][colDay]).indexOf(expect) === 0, 'แผนสัปดาห์ CUT-02 วันที่ 27/11 แสดง ' + expect + ' ตรงกับการคำนวณ (' + (row >= 0 ? g[row][colDay] : '-') + ')');
  setControl('03 แผนสัปดาห์', 'D3', 'ทั้งหมด');
});

test('T4', 'ตรวจเวลาซ้อนของ Resource เดียวกัน รวมข้ามงานตัดและเย็บ', () => {
  const m = model();
  const cut = demoJob(m, 6, 'CUT', 'CUT-02'), sew = demoJob(m, 7, 'SEW', 'CUT-02');
  ok(C.hasFlag_(cut, 'CONFLICT') && C.hasFlag_(sew, 'CONFLICT'), `งานตัด ${cut.id} (08:30–11:30) กับงานเย็บ ${sew.id} (10:30–12:00) ของวิภา ถูกตั้งธงเวลาซ้อน`);
  ok(m.conflictPairs.some((p) => [p.a, p.b].sort().join() === [cut.id, sew.id].sort().join() && C.fmtHHMM_(C.minOfDay_(p.s)) === '10:30' && C.fmtHHMM_(C.minOfDay_(p.e)) === '11:30'), 'ช่วงที่ซ้อนคือ 10:30–11:30');
  const s1 = demoJob(m, 6, 'SEW', 'SEW-02');
  ok(s1 && C.hasFlag_(s1, 'CONFLICT'), 'งานเย็บ 2 งานของสุดาซ้อนกัน 15:00–16:00');
  setControl('01 ตารางตัด', 'B3', localDate(2026, 11, 24));
  ok(findCells('01 ตารางตัด', /⚠ ซ้อน:/).length >= 2, 'ตารางตัดแสดงช่อง "⚠ ซ้อน" สีแดง');
  const cell = findCells('01 ตารางตัด', /⚠ ซ้อน:/)[0];
  eq(cellBg('01 ตารางตัด', cell.r, cell.c), '#FECACA', 'ช่องซ้อนเป็นสีแดง');
  const r = C.sfgCreateJobs({ batchId: s1.batchId, process: 'SEW', assignments: [{ resId: 'SEW-02', qty: 10, start: '2026-11-24T15:30', end: '2026-11-24T16:30' }], confirmOver: true, overReason: 'ทดสอบ' });
  ok(r.ok && r.warnings.some((w) => /เวลาซ้อน/.test(w)), 'ฟอร์มสร้างงานเตือนเวลาซ้อนทันที');
  C.sfgCancelJob({ jobId: r.jobIds[0], reason: 'ลบงานทดสอบซ้อน' });
});

test('T5', 'งานต่อกันพอดีต้องไม่แจ้งเวลาซ้อนผิด', () => {
  const m = model();
  const list = m.jobList.filter((j) => j.pdnId === 'DEMO-PDN-07' && j.resId === 'SEW-01').sort((a, b) => a.s - b.s);
  eq(list.map((j) => C.fmtHHMM_(C.minOfDay_(j.s)) + '–' + C.fmtHHMM_(C.minOfDay_(j.e))), ['13:00–15:00', '15:00–17:00'], 'งานของมาลีต่อกันพอดี 15:00');
  ok(list.every((j) => !C.hasFlag_(j, 'CONFLICT')), 'ไม่มีธงเวลาซ้อน');
  ok(C.overlaps_(0, 10, 10, 20) === false && C.overlaps_(0, 11, 10, 20) === true, 'ฟังก์ชันตรวจซ้อนใช้ช่วงครึ่งเปิด [เริ่ม, จบ)');
  const slot = C.dayProfile_(m, 'SEW-01', D(2026, 11, 24));
  ok(slot.windows.length > 0, 'มีช่วงเวลาทำงานของ SEW-01');
  const j1 = m.jobs[list[0].id];
  ok(C.capacityDay_(m, 'SEW-01', D(2026, 11, 24)).conflicts === 0, 'กำลังการผลิตวันนี้ของมาลี: ไม่มีเวลาซ้อน');
  note('ตรวจด้วยเวลาที่บันทึกจริงระดับนาที ไม่ใช้ช่อง 30 นาที: ' + j1.id);
});

test('T6', 'รับคืนงานเย็บบางส่วนหลายครั้ง จำนวนค้างถูกต้อง', () => {
  let m = model();
  const j = demoJob(m, 2, 'SEW', 'OUT-01');
  eq([j.sq.sent, j.sq.received, j.sq.pendingSew], [400, 250, 150], 'ก่อนทดสอบ: ส่ง 400 รับคืน 250 ค้าง 150');
  let r = C.sfgRecordSewingTx({ requestId: 't6-a', jobId: j.id, type: 'RECEIVE', qty: 100, date: '2026-11-24T11:00' });
  ok(r.ok, r.message);
  r = C.sfgRecordSewingTx({ requestId: 't6-b', jobId: j.id, type: 'RECEIVE', qty: 30, date: '2026-11-24T15:00' });
  ok(r.ok, r.message);
  m = model();
  let k = m.jobs[j.id];
  eq([k.sq.received, k.sq.pendingSew, k.sewStatus], [380, 20, 'Partial Received'], 'รับ 2 งวด: รับคืน 380 ค้าง 20 สถานะรับคืนบางส่วน');
  r = C.sfgRecordSewingTx({ requestId: 't6-c', jobId: j.id, type: 'RECEIVE', qty: 25 });
  ok(!r.ok && /รับคืนเกินจำนวนที่ส่ง/.test(r.message), 'กันรับคืนเกินจำนวนที่ส่ง: ' + r.message);
  r = C.sfgRecordSewingTx({ requestId: 't6-d', jobId: j.id, type: 'RECEIVE', qty: 20 });
  m = model(); k = m.jobs[j.id];
  eq([k.sq.received, k.sq.pendingSew, k.sewStatus, k.status], [400, 0, 'Fully Received', 'Completed'], 'รับครบ 400 → รับคืนครบ และปิดงานอัตโนมัติ');
  C.refreshAll_();
  const tr = grid('04 ติดตามงานเย็บ');
  ok(tr.some((row) => row.indexOf(j.id) >= 0), 'Sewing Tracker แสดงงานนี้ (ตัวกรองค่าเริ่มต้น)' );
});

let t7 = {};
test('T7', 'ส่งแก้และรับงานแก้คืน ไม่เกิดการนับผลผลิตซ้ำ', () => {
  let r = C.sfgCreateOrder({ requestId: 't7-o', customer: 'Test Hotel (TEST)', dueDate: '2026-12-04', priority: 'High', lines: [{ product: 'Test Napkin', productType: 'Napkin', fabricType: 'Cotton 100%', qty: 100, unit: 'ผืน', material: 'Ready' }] });
  ok(r.ok, r.message);
  t7.pdn = r.pdnId; const batchId = r.pdnId + '-L01-B01';
  ok(/^PDN-6911-\d{3}$/.test(r.pdnId), 'เลข PDN อัตโนมัติรูปแบบ PDN-ปีเดือน-ลำดับ (' + r.pdnId + ')');
  r = C.sfgCreateJobs({ batchId, process: 'CUT', assignments: [{ resId: 'CUT-01', qty: 100, start: '2026-11-27T13:00', end: '2026-11-27T14:00' }] });
  const cut = r.jobIds[0];
  ok(C.sfgRecordOutput({ requestId: 't7-c', jobId: cut, goodQty: 100, close: true }).ok, 'ตัดได้ 100 และปิดงาน');
  r = C.sfgCreateJobs({ batchId, process: 'SEW', assignments: [{ resId: 'SEW-03', qty: 100, start: '2026-11-30T08:30', end: '2026-11-30T12:00' }] });
  const sew = t7.sew = r.jobIds[0];
  ok(C.sfgRecordSewingTx({ requestId: 't7-1', jobId: sew, type: 'SEND', qty: 100 }).ok, 'ส่งเย็บ 100');
  ok(C.sfgRecordSewingTx({ requestId: 't7-2', jobId: sew, type: 'RECEIVE', qty: 100, qcPass: 90, qcFail: 10 }).ok, 'รับคืน 100 ตรวจผ่าน 90 ไม่ผ่าน 10');
  let m = model();
  eq([m.jobs[sew].status, m.jobs[sew].sq.awaitingRework, m.jobs[sew].sq.qcPass], ['In Progress', 10, 90], 'รับคืนครบแต่มีไม่ผ่าน QC 10 → ยังไม่ปิดงาน (รอแก้ 10)');
  ok(C.sfgRecordSewingTx({ requestId: 't7-3', jobId: sew, type: 'REWORK_SEND', qty: 10 }).ok, 'ส่งแก้ 10');
  m = model();
  eq([m.jobs[sew].status, m.jobs[sew].sq.inRework, m.jobs[sew].sq.awaitingRework, m.jobs[sew].sq.withSewer], ['In Progress', 10, 0, 10], 'ส่งแก้แล้ว: กำลังแก้ 10 อยู่กับช่าง 10 ไม่มีรอแก้');
  ok(C.sfgRecordSewingTx({ requestId: 't7-4', jobId: sew, type: 'REWORK_RECEIVE', qty: 10 }).ok, 'รับงานแก้คืน 10');
  ok(C.sfgRecordSewingTx({ requestId: 't7-5', jobId: sew, type: 'QC', qcPass: 10, qcFail: 0 }).ok, 'ตรวจงานแก้ ผ่าน 10');
  m = model();
  const j = m.jobs[sew], b = m.batches[batchId], o = m.orders[t7.pdn];
  eq([j.sq.qcPass, j.sq.awaitingQC, j.sq.awaitingRework, j.sq.inRework], [100, 0, 0, 0], 'ผ่าน QC รวม 100 (ไม่ใช่ 110) ไม่มีค้าง');
  eq(j.status, 'Completed', 'งานเย็บกลับเป็นเสร็จ');
  eq([o.qcPass, Math.round(o.progress * 100), o.ready, o.risk.code], [100, 100, true, 'READY'], 'PDN ผ่าน QC 100/100 = 100% พร้อมส่ง');
  const stageSum = Object.values(b.stage).reduce((a, x) => a + x, 0);
  eq([b.stage.ready, stageSum], [100, 100], 'Pipeline นับชิ้นละครั้ง: พร้อมส่ง 100 รวมทุกขั้น 100');
  ok(m.jobs[cut].completedQty + j.sq.received + j.sq.qcPass !== o.qcPass, 'ไม่ใช้ผลรวม ตัด+เย็บ+QC เป็นยอดผลิต');
});

test('T8', 'งานเกินกำหนดปรากฏใน Attention Required', () => {
  const m = model();
  const att = C.attentionItems_(m);
  const cutLate = demoJob(m, 4, 'CUT', 'CUT-02');
  ok(C.hasFlag_(cutLate, 'OVERDUE'), cutLate.id + ' (แผนจบ 23/11 17:00 ยังทำไม่เสร็จ) ถูกตั้งธงเกินกำหนด');
  eq(cutLate.status, 'In Progress', 'สถานะยังเป็น In Progress (Overdue เป็นธง ไม่ใช่สถานะ)');
  ok(att.some((a) => a.cat === 'OVERDUE' && a.jobId === cutLate.id), 'Attention มีงานภายในเกินกำหนด');
  const outLate = demoJob(m, 9, 'SEW', 'OUT-02');
  ok(att.some((a) => a.cat === 'OUTSOURCE_OVERDUE' && a.jobId === outLate.id), 'Attention มีงานเย็บภายนอกเกินกำหนด ' + outLate.id + ' (' + outLate.overdueDays + ' วัน)');
  ok(att.some((a) => a.cat === 'ORDER_OVERDUE' && a.pdnId === 'DEMO-PDN-09'), 'Attention มีใบสั่งผลิตเลยกำหนดส่งลูกค้า');
  ok(att.some((a) => a.cat === 'DUE_SOON'), 'Attention มีงานใกล้กำหนดส่งแต่ยังไม่พร้อม');
  ok(att.some((a) => a.cat === 'MATERIAL') && att.some((a) => a.cat === 'NO_RESOURCE') && att.some((a) => a.cat === 'CONFLICT') && att.some((a) => a.cat === 'BLOCK_NO_ACTION'), 'Attention มีวัตถุดิบไม่พร้อม / ไม่มีผู้รับผิดชอบ / เวลาซ้อน / ติดปัญหาไม่มีผู้แก้');
  ok(att.every((a) => a.condition && a.condition.length > 10), 'ทุกรายการอธิบายเงื่อนไขที่ทำให้เตือน');
  C.refreshAll_();
  const dash = grid('05 Dashboard');
  ok(dash.some((row) => row.indexOf(cutLate.id) >= 0), 'Dashboard แสดง ' + cutLate.id + ' ใน Attention Required');
});

test('T9', 'เพิ่ม Resource ใหม่แล้วตารางรองรับ', () => {
  const r = C.sfgAddResource({ name: 'ช่างตัดใหม่ (TEST)', internalExternal: 'Internal', processes: ['CUT'] });
  ok(r.ok && r.resourceId === 'CUT-03', 'เพิ่มทรัพยากร ' + r.resourceId);
  C.refreshAll_();
  ok(colOfHeader('01 ตารางตัด', 6, /ช่างตัดใหม่ \(TEST\)/) > 1, 'ตารางตัดเพิ่มคอลัมน์ช่างใหม่อัตโนมัติ');
  ok(grid('03 แผนสัปดาห์').some((row) => /ช่างตัดใหม่ \(TEST\)/.test(String(row[0]))), 'แผนสัปดาห์มีช่างใหม่');
  ok(grid('SYS_Options').some((row) => /CUT-03 · ช่างตัดใหม่/.test(String(row[0]))), 'Dropdown ตัวกรองมีช่างใหม่');
  const m = model();
  eq(C.fmtHours_(C.capacityDay_(m, 'CUT-03', D(2026, 11, 25)).avail), '8', 'ช่างใหม่ใช้ปฏิทินมาตรฐาน 8 ชม./วัน');
});

test('T10', 'ยกเลิกงานแล้วไม่ถูกนับใน Active Workload', () => {
  let m = model();
  const j17 = m.jobList.find((j) => j.pdnId === 'DEMO-PDN-06' && j.resId === 'SEW-02' && C.fmtHHMM_(C.minOfDay_(j.s)) === '13:00');
  const j18 = m.jobList.find((j) => j.pdnId === 'DEMO-PDN-06' && j.resId === 'SEW-02' && C.fmtHHMM_(C.minOfDay_(j.s)) === '15:00');
  const before = C.capacityDay_(m, 'SEW-02', D(2026, 11, 24)).planned;
  const r = C.sfgCancelJob({ jobId: j17.id, reason: 'ทดสอบยกเลิก' });
  ok(r.ok, r.message);
  m = model();
  eq(C.capacityDay_(m, 'SEW-02', D(2026, 11, 24)).planned, before - 180, 'ชั่วโมงจองของสุดาลดลง 3 ชม.');
  ok(!C.hasFlag_(m.jobs[j18.id], 'CONFLICT'), 'งานที่เคยซ้อนไม่ถูกเตือนซ้อนแล้ว');
  ok(!m.jobs[j17.id].active && m.jobs[j17.id].flags.length === 0, 'งานยกเลิกไม่มีธงเตือน/ไม่อยู่ในงานค้าง');
  ok(!C.attentionItems_(m).some((a) => a.jobId === j17.id), 'ไม่อยู่ใน Attention Required');
  setControl('06 จัดการงาน', 'B3', 'ทั้งหมด');
  ok(grid('06 จัดการงาน').some((row) => row[0] === j17.id && /ยกเลิก/.test(row.join('|'))), 'ยังดูประวัติได้ในแท็บจัดการงาน (สถานะยกเลิก)');
  setControl('06 จัดการงาน', 'B3', 'งานที่ยังไม่ปิด');
  ok(!grid('06 จัดการงาน').some((row) => row[0] === j17.id), 'ไม่แสดงในรายการงานที่ยังไม่ปิด');
});

test('T11', 'หนึ่ง PDN มีหลายรายการและหลายงาน แต่ Dashboard ไม่นับ PDN ซ้ำ', () => {
  const m = model();
  const o1 = m.orders['DEMO-PDN-01'];
  ok(o1.lines.length === 2 && o1.jobs.length >= 5, 'DEMO-PDN-01 มี ' + o1.lines.length + ' รายการ ' + o1.jobs.length + ' งาน');
  const expected = m.orderList.filter((o) => o.active).length;
  C.refreshAll_();
  const g = grid('05 Dashboard');
  const r = g.findIndex((row) => /Active Production Orders/.test(String(row[0])));
  eq(String(g[r + 1][0]), String(expected), 'KPI ใบสั่งผลิตที่ยังเปิด = จำนวน PDN ไม่ซ้ำ');
  eq(String(g[r + 1][2]), 'PDN', 'ระบุหน่วยนับเป็น PDN');
  ok(m.jobList.filter((j) => j.active).length > expected, 'จำนวนงาน (Jobs) มากกว่าจำนวน PDN — แยกหน่วยนับชัดเจน');
  const pipe = C.pipelineSummary_(m);
  ok(pipe.filter((p) => p.pdns['DEMO-PDN-01']).length >= 2, 'PDN เดียวอยู่หลายขั้นตอนพร้อมกันใน Pipeline');
});

test('T12', 'งานข้ามวัน พักกลางวัน วันหยุด วันลา คำนวณถูกต้อง', () => {
  const m = model();
  const j28 = m.jobList.find((j) => j.pdnId === 'DEMO-PDN-10' && j.process === 'CUT' && j.resId === 'CUT-01' && j.status === 'Planned');
  eq([C.fmtLM_(j28.s), C.fmtLM_(j28.e)], ['26/11 13:00', '27/11 11:30'], 'งานข้ามวันของ CUT-01');
  eq([C.bookedMinutesOnDay_(m, 'CUT-01', j28.s, j28.e, D(2026, 11, 26)), C.bookedMinutesOnDay_(m, 'CUT-01', j28.s, j28.e, D(2026, 11, 27))], [270, 180], 'กระจายชั่วโมง: 26/11 = 4.5 ชม. / 27/11 = 3 ชม. (ไม่ใช่นับทั้งหมดในวันแรก)');
  eq(C.bookedMinutesOnDay_(m, 'CUT-01', LM(2026, 11, 25, 11, 0), LM(2026, 11, 25, 14, 0), D(2026, 11, 25)), 120, 'งาน 11:00–14:00 หักพักกลางวัน = 2 ชม.');
  eq(C.ivTotal_(C.dayProfile_(m, 'CUT-01', D(2026, 11, 25)).windows), 480, 'วันทำงานปกติ 8 ชม. (08:30–17:30 พัก 1 ชม.)');
  eq(C.ivTotal_(C.dayProfile_(m, 'CUT-01', D(2026, 12, 1)).windows), 0, 'วันหยุดบริษัท (DEMO) 1/12 = 0 ชม.');
  eq(C.ivTotal_(C.dayProfile_(m, 'SEW-03', D(2026, 11, 25)).windows), 0, 'วันลาของประไพ 25/11 = 0 ชม.');
  eq(C.ivTotal_(C.dayProfile_(m, 'SEW-01', D(2026, 11, 24)).windows), 570, 'OT ของมาลีวันนี้ +1.5 ชม. = 9.5 ชม.');
  eq(C.ivTotal_(C.dayProfile_(m, 'CUT-02', D(2026, 11, 27)).windows), 360, 'ช่วงไม่พร้อม (อบรม 13:00–15:00) หักเหลือ 6 ชม.');
  eq(C.ivTotal_(C.dayProfile_(m, 'CUT-01', D(2026, 11, 28)).windows), 0, 'วันเสาร์ไม่มีเวลาทำงาน (ปฏิทินจ.–ศ.)');
  const r = C.sfgCreateJobs({ batchId: j28.batchId, process: 'SEW', confirmOver: true, overReason: 'ทดสอบ', assignments: [{ resId: 'SEW-03', qty: 10, start: '2026-11-25T09:00', end: '2026-11-25T10:00' }] });
  ok(r.ok && r.warnings.some((w) => /ลา/.test(w)), 'สร้างงานในวันลา → เตือนทันที');
  let m2 = model();
  ok(C.hasFlag_(m2.jobs[r.jobIds[0]], 'OFF_CAL'), 'งานในวันลาได้ธง "นอกปฏิทินทำงาน"');
  C.sfgCancelJob({ jobId: r.jobIds[0], reason: 'ลบงานทดสอบวันลา' });
  eq(C.addWorkingMinutes_(m2, 'CUT-01', LM(2026, 11, 25, 11, 30), 105), LM(2026, 11, 25, 14, 15), 'คำนวณเวลาจบข้ามพัก: 11:30 + 105 นาที = 14:15');
  eq(C.addWorkingMinutes_(m2, 'CUT-01', LM(2026, 11, 27, 16, 30), 120), LM(2026, 11, 30, 9, 30), 'คำนวณเวลาจบข้ามสุดสัปดาห์: ศ. 16:30 + 2 ชม. = จ. 09:30');
  eq(C.overdueDays_(m2, D(2026, 11, 20), D(2026, 11, 24)), 4, 'เกินกำหนดแบบวันปฏิทิน 20/11→24/11 = 4 วัน');
  m2.cfg.overdueBasis = 'WORKING';
  eq(C.overdueDays_(m2, D(2026, 11, 20), D(2026, 11, 24)), 2, 'เกินกำหนดแบบวันทำงาน 20/11(ศ.)→24/11(อ.) = 2 วัน');
});

test('T13', 'ส่งเย็บบาง Batch ได้เมื่อมีจำนวนพร้อมจริง', () => {
  let m = model();
  const j4 = m.jobList.find((j) => j.pdnId === 'DEMO-PDN-01' && j.process === 'SEW' && j.resId === 'SEW-04');
  eq([m.batches[j4.batchId].cutGood, j4.availableInput], [180, 180], 'ล็อต B02 ตัดได้จริง 180 จาก 300 → พร้อมส่ง 180');
  let r = C.sfgRecordSewingTx({ requestId: 't13-a', jobId: j4.id, type: 'SEND', qty: 200 });
  ok(!r.ok && /ส่งได้สูงสุด 180/.test(r.message), 'ส่ง 200 ไม่ได้: ' + r.message);
  r = C.sfgRecordSewingTx({ requestId: 't13-b', jobId: j4.id, type: 'SEND', qty: 150 });
  ok(r.ok, 'ส่งบางส่วน 150 ได้');
  m = model();
  eq([m.jobs[j4.id].sq.sent, m.jobs[j4.id].availableInput, m.jobs[j4.id].status], [150, 30, 'In Progress'], 'ส่งแล้ว 150 เหลือพร้อมส่ง 30 และงานเปลี่ยนเป็นกำลังทำ');
  const cut = m.jobList.find((j) => j.batchId === j4.batchId && j.process === 'CUT');
  ok(C.sfgRecordOutput({ requestId: 't13-c', jobId: cut.id, goodQty: 120, close: true }).ok, 'ตัดเพิ่ม 120 (ทยอยตัด)');
  m = model();
  eq(m.jobs[j4.id].availableInput, 150, 'พร้อมส่งเพิ่มเป็น 150 โดยไม่ต้องรอทั้ง PDN');
});

test('T14', 'รัน Setup ซ้ำแล้วข้อมูลเดิมไม่สูญหาย', () => {
  ok(C.sfgSaveSettings({ values: { SLOT_MINUTES: '15', RISK_DUE_DAYS: '4' }, reason: 'ทดสอบ' }).ok, 'ผู้ใช้แก้ค่าตั้ง SLOT_MINUTES=15, RISK_DUE_DAYS=4');
  const lists = sheet('CFG_Lists');
  const hdr = lists.getRange(1, 1, 1, lists.getLastColumn()).getValues()[0];
  const pc = hdr.indexOf('Product Types') + 1;
  const lastP = lists.getRange(2, pc, lists.getLastRow(), 1).getValues().filter((r) => r[0] !== '').length;
  lists.getRange(lastP + 2, pc).setValue('Bathrobe (TEST)');
  const before = countRows();
  const s = C.setupSystem();
  const after = countRows();
  eq(after, before, 'จำนวนแถวทุกตารางเท่าเดิม');
  C.clearTableCache_();
  const st = C.readSettings_();
  eq([st.SLOT_MINUTES, st.RISK_DUE_DAYS], ['15', '4'], 'ค่าตั้งที่ผู้ใช้แก้ไม่ถูกเขียนทับ');
  ok(lists.getRange(2, pc, lists.getLastRow(), 1).getValues().some((r) => r[0] === 'Bathrobe (TEST)'), 'รายการ Dropdown ที่ผู้ใช้เพิ่มยังอยู่');
  const msg = C.loadDemoData();
  ok(/มีข้อมูล DEMO อยู่แล้ว/.test(msg), 'รัน DEMO ซ้ำ → ไม่เติมซ้ำ');
  eq(countRows(), before, 'จำนวนแถวไม่เพิ่มหลังกด DEMO ซ้ำ');
  C.sfgSaveSettings({ values: { SLOT_MINUTES: '30', RISK_DUE_DAYS: '3' }, reason: 'คืนค่า' });
});

test('T15', 'ตรวจการแสดงผลบน Google Sheets จริง', () => {
  note('ไม่ได้รัน: เซสชันนี้ไม่มีสิทธิ์ Google Sheets / Apps Script API — ตรวจแทนด้วยภาพจำลองจาก mock (tests/output/*.png)');
  current.status = 'NOT RUN';
});

/* ---------------- ทดสอบเพิ่มเติม ---------------- */

test('X1', 'กันบันทึกธุรกรรมซ้ำ (Request ID เดิม)', () => {
  const m = model();
  const j = m.jobs[t7.sew] ? m.jobList.find((x) => x.pdnId === 'DEMO-PDN-01' && x.process === 'SEW' && x.resId === 'SEW-01') : null;
  const n0 = (C.clearTableCache_(), C.readRows_('sewtx').length);
  const p = { requestId: 'dup-1', jobId: j.id, type: 'RECEIVE', qty: 10 };
  const a = C.sfgRecordSewingTx(p), b = C.sfgRecordSewingTx(p);
  ok(a.ok && !a.duplicate, 'ครั้งแรกบันทึก');
  ok(b.ok && b.duplicate, 'ครั้งที่สองถูกตรวจว่าซ้ำ');
  C.clearTableCache_();
  eq(C.readRows_('sewtx').length, n0 + 1, 'มีธุรกรรมเพิ่มเพียง 1 รายการ');
});

test('X2', 'ยกเลิกรายการที่บันทึกผิด (VOID) และกันยอดติดลบ', () => {
  let m = model();
  const j = m.jobList.find((x) => x.pdnId === 'DEMO-PDN-01' && x.process === 'SEW' && x.resId === 'SEW-01');
  const lastRec = j.txs.filter((t) => t.type === 'RECEIVE').sort((a, b) => b.lm - a.lm)[0];
  const rec0 = j.sq.received;
  let r = C.sfgVoidEntry({ entryId: lastRec.id, reason: 'บันทึกซ้ำ' });
  ok(r.ok, r.message);
  m = model();
  eq(m.jobs[j.id].sq.received, rec0 - lastRec.qty, 'ยอดรับคืนคำนวณใหม่หลัง VOID');
  const t7job = m.jobs[t7.sew];
  const send = t7job.txs.find((t) => t.type === 'SEND');
  r = C.sfgVoidEntry({ entryId: send.id, reason: 'ทดสอบ' });
  ok(!r.ok && /ยกเลิกไม่ได้/.test(r.message), 'ไม่ยอมให้ VOID การส่งที่มีการรับคืนแล้ว: ' + r.message);
});

test('X3', 'ตรวจความถูกต้องของข้อมูล (ID ไม่ซ้ำ การอ้างอิงครบ ไม่มียอดติดลบ)', () => {
  const issues = C.integrityReport_();
  eq(issues, [], 'ไม่พบปัญหา');
});

test('X4', 'เปลี่ยนตัวกรองแถว 3 แล้วหน้าจอวาดใหม่ (onEdit)', () => {
  setControl('01 ตารางตัด', 'B3', localDate(2026, 11, 25));
  ok(/25 พ\.ย\. 69/.test(grid('01 ตารางตัด')[0][0]), 'หัวตารางเปลี่ยนเป็นวันที่ 25/11: ' + grid('01 ตารางตัด')[0][0]);
  setControl('01 ตารางตัด', 'D3', '60');
  ok(rowOfTime('01 ตารางตัด', '08:30', 12) === -1 && rowOfTime('01 ตารางตัด', '09:00', 12) > 0, 'ช่วงเวลา 60 นาทีแสดงทีละชั่วโมง');
  setControl('01 ตารางตัด', 'D3', '30');
  setControl('01 ตารางตัด', 'F3', 'CUT-02 · วิภา (DEMO)');
  eq(colOfHeader('01 ตารางตัด', 6, /CUT-01/), -1, 'กรองเฉพาะ CUT-02 แล้วไม่มีคอลัมน์ CUT-01');
  setControl('01 ตารางตัด', 'F3', 'ทั้งหมด');
  setControl('01 ตารางตัด', 'B3', '');
  ok(/24 พ\.ย\. 69 \(วันนี้\)/.test(grid('01 ตารางตัด')[0][0]) && grid('01 ตารางตัด')[2][1] === '', 'ช่องวันที่ว่าง = แสดงวันนี้อัตโนมัติ และไม่เขียนวันที่ทับช่องว่าง');
});

test('X5', 'ฟอร์ม (Sidebar): template, ข้อมูลตั้งต้น, การ์ดงาน, คำนวณเวลาจบ', () => {
  const sh = sheet('06 จัดการงาน');
  const g = grid('06 จัดการงาน');
  const r = g.findIndex((row) => /^JOB-\d+$/.test(String(row[0])));
  ss.setActiveSheet(sh);
  sh.setActiveRange(sh.getRange(r + 1, 5));
  C.menuStartJob();
  const html = C.__mock.sidebars[C.__mock.sidebars.length - 1].getContent();
  ok(/var BOOT = \{"mode":"start","jobId":"JOB-\d+"/.test(html), 'ฟอร์มรับ Job ID จากแถวที่เลือก');
  // คลิกช่องตัวบล็อกงาน (ไม่ใช่หัวบล็อก) ในตารางตัด → ต้องได้งานของบล็อกนั้น ไม่ใช่งานของช่างคนอื่นในแถวเดียวกัน
  setControl('01 ตารางตัด', 'B3', localDate(2026, 11, 24));
  // หมายเหตุ v1.1: งานนี้ถูกปิดงานใน T13 เวลา 10:00 → บล็อกแสดงตามเวลาจริง 08:40–10:00 จึงคลิกช่อง 09:30 ซึ่งอยู่ในบล็อก
  const cs = sheet('01 ตารางตัด'), col1 = colOfHeader('01 ตารางตัด', 6, /CUT-01/), r10 = rowOfTime('01 ตารางตัด', '09:30', 12);
  const headId = /JOB-\d+/.exec(String(grid('01 ตารางตัด')[rowOfTime('01 ตารางตัด', '08:30', 12) - 1][col1 - 1]))[0];
  ss.setActiveSheet(cs); cs.setActiveRange(cs.getRange(r10, col1));
  eq(C.selectedJobId_(), headId, 'คลิกกลางบล็อกงานในตารางตัด → ได้ Job ID ของบล็อกนั้น');
  cs.setActiveRange(cs.getRange(rowOfTime('01 ตารางตัด', '13:00', 12), col1));
  eq(C.selectedJobId_(), '', 'คลิกช่องว่าง → ไม่เลือกงานใด');
  eq(String(grid('01 ตารางตัด')[rowOfTime('01 ตารางตัด', '10:30', 12) - 1][col1 - 1]), 'ว่าง', 'งานที่ปิดแล้ว 10:00 คืนเวลาที่เหลือเป็น "ว่าง" (ตารางใช้เวลาจริง)');
  const ctx = C.sfgGetContext('job');
  ok(ctx.resources.length >= 10 && ctx.lists.productTypes.length > 0 && ctx.orders.length > 0, 'ข้อมูลตั้งต้นของฟอร์มครบ');
  const m = model();
  const sew = m.jobList.find((x) => x.pdnId === 'DEMO-PDN-02' && x.process === 'SEW');
  const info = C.sfgGetJobInfo(sew.id);
  ok(info.ok && info.sq && info.installments.length === 3, 'การ์ดงานเย็บภายนอกมียอดและแผนรับคืน 3 งวด');
  const batch = Object.values(m.batches).find((b) => /DEMO-PDN-06/.test(b.id));
  const s = C.sfgSuggestEnd({ resId: 'CUT-01', start: '2026-11-25T11:30', qty: 300, batchId: batch.id, process: 'CUT' });
  eq([s.ok, s.minutes, s.end], [true, 105, '2026-11-25T14:15'], 'เวลามาตรฐาน Napkin ตัด 300 ผืน = 105 นาที ข้ามพัก → 14:15');
});

test('X6', 'งานเย็บหลายขั้นตอนส่งต่อคนละคน (Linked Jobs)', () => {
  let r = C.sfgCreateOrder({ customer: 'Multi Step (TEST)', dueDate: '2026-12-10', lines: [{ product: 'Duvet Test', productType: 'ปลอกผ้านวม (Duvet Cover)', qty: 50, unit: 'ผืน', material: 'Ready' }] });
  const b = r.pdnId + '-L01-B01';
  const cut = C.sfgCreateJobs({ batchId: b, process: 'CUT', assignments: [{ resId: 'CUT-03', qty: 50, start: '2026-11-25T08:30', end: '2026-11-25T10:00' }] }).jobIds[0];
  C.sfgRecordOutput({ jobId: cut, goodQty: 50, close: true });
  const s1 = C.sfgCreateJobs({ batchId: b, process: 'SEW', step: 'เย็บต่อผืน', assignments: [{ resId: 'SEW-01', qty: 50, start: '2026-11-26T08:30', end: '2026-11-26T12:00' }] }).jobIds[0];
  const s2 = C.sfgCreateJobs({ batchId: b, process: 'SEW', step: 'ติดป้าย/ปัก', predId: s1, assignments: [{ resId: 'SEW-02', qty: 50, start: '2026-11-26T13:00', end: '2026-11-26T16:00' }] }).jobIds[0];
  C.sfgRecordSewingTx({ jobId: s1, type: 'SEND', qty: 50 });
  C.sfgRecordSewingTx({ jobId: s1, type: 'RECEIVE', qty: 30 });
  let m = model();
  eq([m.jobs[s1].isFinal, m.jobs[s2].isFinal, m.jobs[s2].availableInput], [false, true, 30], 'ขั้นที่ 2 รับชิ้นงานได้เท่าที่ขั้นที่ 1 คืนมา (30)');
  r = C.sfgRecordSewingTx({ jobId: s1, type: 'QC', qcPass: 10 });
  ok(!r.ok && /กลางทาง/.test(r.message), 'ขั้นกลางทางบันทึก QC ไม่ได้');
  ok(C.sfgRecordSewingTx({ jobId: s2, type: 'SEND', qty: 30 }).ok, 'ส่งต่อขั้นที่ 2 จำนวน 30');
  m = model();
  eq(m.batches[b].finalReceived, 0, 'ยังไม่นับว่าเย็บเสร็จจนกว่าขั้นสุดท้ายรับคืน');
});

test('X7', 'ติดปัญหาโดยยังไม่มีผู้แก้ → Attention; ระบุผู้แก้และปลดสถานะได้', () => {
  let m = model();
  const j = m.jobList.find((x) => x.pdnId === 'DEMO-PDN-05' && x.process === 'CUT');
  let r = C.sfgReportIssue({ jobId: j.id, mode: 'block', category: 'วัตถุดิบไม่พร้อม', reason: 'ผ้ายังไม่เข้า' });
  ok(r.ok && r.warnings.length > 0, 'แจ้งปัญหาแล้วเตือนว่ายังไม่มีผู้แก้');
  m = model();
  ok(C.attentionItems_(m).some((a) => a.cat === 'BLOCK_NO_ACTION' && a.jobId === j.id), 'อยู่ใน Attention: ติดปัญหาแต่ยังไม่มีผู้แก้/แนวทาง');
  C.sfgReportIssue({ jobId: j.id, mode: 'block', category: 'วัตถุดิบไม่พร้อม', reason: 'ผ้ายังไม่เข้า', owner: 'ฝ่ายจัดซื้อ', action: 'ตามซัพพลายเออร์', eta: '2026-11-27T12:00' });
  m = model();
  ok(!C.hasFlag_(m.jobs[j.id], 'BLOCK_NO_ACTION') && m.jobs[j.id].status === 'Blocked', 'ระบุผู้แก้+แนวทางแล้ว ธงหายแต่ยังติดปัญหา');
  r = C.sfgReportIssue({ jobId: j.id, mode: 'resolve', note: 'ผ้าเข้าแล้ว' });
  m = model();
  eq(m.jobs[j.id].status, 'Planned', 'ปลดสถานะกลับเป็น Planned');
});

test('X8', 'จัดสรรเกินจำนวนล็อตต้องยืนยันพร้อมเหตุผล', () => {
  const m = model();
  const b = Object.values(m.batches).find((x) => /DEMO-PDN-05/.test(x.id));
  let r = C.sfgCreateJobs({ batchId: b.id, process: 'CUT', assignments: [{ resId: 'CUT-03', qty: 20, start: '2026-11-30T08:30', end: '2026-11-30T09:30' }] });
  ok(!r.ok && r.needConfirm, 'ระบบถามยืนยันเมื่อเกินจำนวนล็อต: ' + r.message);
  r = C.sfgCreateJobs({ batchId: b.id, process: 'CUT', confirmOver: true, overReason: 'ผลิตเผื่อของเสีย', assignments: [{ resId: 'CUT-03', qty: 20, start: '2026-11-30T08:30', end: '2026-11-30T09:30' }] });
  ok(r.ok, 'ยืนยันพร้อมเหตุผลแล้วสร้างได้');
  const m2 = model();
  ok(C.hasFlag_(m2.jobs[r.jobIds[0]], 'OVER_ALLOC'), 'งานได้ธงจัดสรรเกินจำนวนล็อต');
  C.sfgCancelJob({ jobId: r.jobIds[0], reason: 'ลบงานทดสอบ' });
});

test('X9', 'งานเย็บภายนอก: แยกวันคาดการณ์กับวันที่ยืนยัน และแสดง "รอยืนยัน"', () => {
  const m = model();
  const j = m.jobList.find((x) => x.pdnId === 'DEMO-PDN-10' && x.process === 'SEW' && x.external);
  ok(C.hasFlag_(j, 'UNCONFIRMED') && j.confRetDay === null && j.expRetDay !== null, 'มีวันคาดการณ์ แต่ยังไม่มีวันยืนยัน → ธงรอยืนยัน');
  setControl('02 ตารางเย็บ', 'B3', 'รายวัน');
  setControl('02 ตารางเย็บ', 'D3', localDate(2026, 11, 24));
  const g = grid('02 ตารางเย็บ');
  const row = g.find((r) => r[1] === j.id);
  ok(row && row.indexOf('รอยืนยัน') >= 0, 'ตารางเย็บภายนอกแสดง "รอยืนยัน"');
  const r = C.sfgSetReturnPlan({ jobId: j.id, expectedReturn: '2026-12-08', confirmedReturn: '2026-12-09', installments: [{ date: '2026-12-07', qty: 40, confirmed: true }, { date: '2026-12-09', qty: 40, confirmed: true }], reason: 'ผู้รับเย็บยืนยันทางโทรศัพท์' });
  ok(r.ok, r.message);
  const m2 = model();
  ok(!C.hasFlag_(m2.jobs[j.id], 'UNCONFIRMED') && C.installments_(m2, m2.jobs[j.id]).length === 2, 'ยืนยันแล้ว: ธงหาย และมีแผนรับคืน 2 งวด');
});

test('X10', 'ลบข้อมูล DEMO เฉพาะแถว DEMO (ข้อมูลจริงยังอยู่)', () => {
  const m0 = model();
  const real = m0.orderList.filter((o) => !o.isDemo).map((o) => o.id);
  C.removeDemoData();
  const m = model();
  eq(m.orderList.map((o) => o.id).sort(), real.sort(), 'เหลือเฉพาะใบสั่งผลิตที่ไม่ใช่ DEMO');
  ok(m.jobList.every((j) => !j.isDemo) && m.resList.every((r) => !r.isDemo || false), 'ไม่มีงาน/ทรัพยากร DEMO เหลือ');
  ok(m.jobList.length > 0, 'งานที่สร้างระหว่างทดสอบยังอยู่ (' + m.jobList.length + ' งาน)');
  const msg = C.loadDemoData();
  ok(/ใส่ข้อมูล DEMO แล้ว/.test(msg), 'โหลด DEMO ใหม่ได้หลังลบ');
});

test('X11', 'เมนู SFG Production มีคำสั่งครบตามข้อกำหนด', () => {
  C.onOpen();
  const menu = C.__mock.menus[C.__mock.menus.length - 1];
  const labels = JSON.stringify(menu);
  ['เพิ่มใบสั่งผลิต', 'เพิ่มงานผลิต', 'เริ่มงาน', 'บันทึกผล / ปิดงาน', 'แจ้งปัญหา', 'บันทึกส่งเย็บ', 'บันทึกรับคืนงานเย็บ', 'เลื่อนแผนงาน', 'รีเฟรชตารางและ Dashboard', 'ตั้งค่าระบบ']
    .forEach((x) => ok(labels.indexOf(x) >= 0, 'มีเมนู ' + x));
  eq(menu.name, 'SFG Production', 'ชื่อเมนู');
  const fns = [];
  (function walk(items) { items.forEach((i) => { if (typeof i !== 'object') return; if (i.fn) fns.push(i.fn); if (i.sub) walk(i.sub.items); }); })(menu.items);
  ok(fns.every((f) => typeof C[f] === 'function'), 'ทุกเมนูเรียกฟังก์ชันที่มีอยู่จริง (' + fns.length + ' รายการ)');
  C.installAutoRefresh();
  eq(C.__mock.triggers.filter((t) => t.fn === 'scheduledRefresh').length, 1, 'ติดตั้ง Trigger รีเฟรชอัตโนมัติ 1 ตัว (ไม่ซ้ำ)');
  C.installAutoRefresh();
  eq(C.__mock.triggers.filter((t) => t.fn === 'scheduledRefresh').length, 1, 'กดซ้ำไม่สร้าง Trigger ซ้ำ');
});

test('X12', 'Timestamp/Change Log บันทึกค่าเดิม ค่าใหม่ ผู้เปลี่ยน และเหตุผล', () => {
  C.clearTableCache_();
  const log = C.readRows_('changelog');
  const rs = log.filter((r) => r.action === 'RESCHEDULE');
  ok(rs.length > 0 && rs.some((r) => r.field === 'plannedStart' && r.oldValue && r.newValue && r.reason), 'Change Log การเลื่อนแผนมีค่าเดิม/ค่าใหม่/เหตุผล');
  ok(log.every((r) => Object.prototype.toString.call(r.timestamp) === '[object Date]'), 'Timestamp เป็นค่าวันเวลาที่บันทึกจริง (ไม่ใช่สูตร NOW)');
  ok(log.every((r) => r.user), 'บันทึกผู้เปลี่ยนทุกครั้ง');
  const ids = log.map((r) => r.logId);
  eq(new Set(ids).size, ids.length, 'Log ID ไม่ซ้ำ');
});

/* ---------------- สรุป ---------------- */
C.refreshAll_();
const summary = { PASS: 0, FAIL: 0, 'NOT RUN': 0 };
results.forEach((r) => { summary[r.status] = (summary[r.status] || 0) + 1; });
const checks = results.reduce((a, r) => a + r.checks.length, 0);
console.log(`\nสรุป: ผ่าน ${summary.PASS} · ไม่ผ่าน ${summary.FAIL} · ไม่ได้รัน ${summary['NOT RUN']} · ตรวจย่อยทั้งหมด ${checks} ข้อ`);
fs.writeFileSync(path.join(OUT, 'test-results' + (LABEL ? '-' + LABEL : '') + '.json'), JSON.stringify({ runAt: new Date().toISOString(), referenceNow: '2026-11-24T10:00+07:00', node: process.version, src: SRC, summary, results }, null, 2));
module.exports = { C };
if (summary.FAIL) process.exitCode = 1;
