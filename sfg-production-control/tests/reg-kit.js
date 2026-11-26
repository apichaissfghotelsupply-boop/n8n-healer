/**
 * reg-kit.js — ตัวช่วยร่วมของชุดทดสอบทำซ้ำปัญหา (โหลดโค้ด .gs ลง Mock + สร้างสถานการณ์ผ่าน API สาธารณะ)
 * ใช้กับ run-regressions-r2.js (ชุดรอบที่ 2) — เวลาอ้างอิง: อังคาร 24/11/2026 10:00 (Asia/Bangkok)
 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { createGlobals, localDate } = require('./gas-mock');

function makeKit(SRC) {
  const results = [];
  let cur = null;

  function boot() {
    const G = createGlobals({ srcDir: SRC });
    const ctx = vm.createContext(G);
    const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.gs')).sort();
    vm.runInContext(files.map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n;\n'), ctx, { filename: 'bundle.gs' });
    ctx.SFG_NOW_OVERRIDE = localDate(2026, 11, 24, 10, 0).getTime();
    return ctx;
  }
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
  function orderPayload(qty, extra) {
    return Object.assign({ customer: 'Reg Hotel', dueDate: '2026-12-10', lines: [{ product: 'Reg Napkin', productType: 'Napkin', fabricType: 'Cotton 100%', qty, unit: 'ผืน', material: 'Ready' }] }, extra || {});
  }
  function newOrder(C, qty) {
    const r = must(C.sfgCreateOrder(orderPayload(qty)), 'order');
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
  const tx = (C, p) => C.sfgRecordSewingTx(p);
  function M(C) { C.clearTableCache_(); return C.buildModel_(C.loadData_()); }
  const J = (C, id) => M(C).jobs[id];
  function rows(C, t) { C.clearTableCache_(); return C.readRows_(t).length; }
  function rowsOf(C, t) { C.clearTableCache_(); return C.readRows_(t); }
  function setField(C, t, id, changes) { C.clearTableCache_(); const r = C.findRow_(t, id); C.updateRow_(t, r, changes); C.clearTableCache_(); }
  function grid(C, name) { const sh = C.__mock.ss.getSheetByName(name); return sh.getRange(1, 1, Math.max(1, sh.getLastRow()), Math.max(1, sh.getLastColumn())).getValues(); }
  function setDate(C, name, a1, d) { const sh = C.__mock.ss.getSheetByName(name); sh.getRange(a1).setValue(d); C.onEdit({ range: sh.getRange(a1), source: C.__mock.ss }); }
  function colOf(g, row, re) { const r = g[row - 1] || []; for (let j = 0; j < r.length; j++) if (re.test(String(r[j]))) return j + 1; return -1; }
  function rowOf(g, hhmm, from) { for (let i = (from || 1) - 1; i < g.length; i++) if (String(g[i][0]) === hhmm) return i + 1; return -1; }
  const mentions = (j, re) => (j.flags || []).some((f) => re.test(f.th + ' ' + (f.detail || '')));

  function finish(label, outFile, title) {
    const sum = { PASS: 0, FAIL: 0 };
    results.forEach((r) => { sum[r.status]++; });
    const checks = results.reduce((a, r) => a + r.checks.length, 0), passed = results.reduce((a, r) => a + r.checks.filter((c) => c.ok).length, 0);
    console.log(`\nสรุป ${title} (${label}): ผ่าน ${sum.PASS} · ไม่ผ่าน ${sum.FAIL} · จุดตรวจผ่าน ${passed}/${checks}`);
    fs.writeFileSync(outFile, JSON.stringify({ label, src: SRC, runAt: new Date().toISOString(), summary: sum, checks, passed, results }, null, 2));
    if (sum.FAIL) process.exitCode = 1;
  }

  return { results, boot, test, ok, eq, fresh, must, orderPayload, newOrder, cutJob, cutDone, sewJob, tx, M, J, rows, rowsOf, setField, grid, setDate, colOf, rowOf, mentions, finish, localDate };
}

module.exports = { makeKit, localDate };
