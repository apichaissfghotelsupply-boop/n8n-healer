/**
 * run-ui-tests-r3.js — ทดสอบฟอร์ม Sidebar ใน Chromium (รอบ 3: ผูก Request ID กับข้อมูลคำขอ)
 * เซิร์ฟเวอร์จำลองทำตัวเหมือน v1.2.1: ครั้งแรกตอบ “ยังยืนยันผลไม่ได้” (ถือว่าบันทึกไปแล้ว) · รหัสเดิมกับข้อมูลต่าง = conflict · ข้อมูลเดิม = ผลเดิม
 *  U1  ผลไม่แน่นอนแล้วแก้ยอด 10 → 20: ต้องส่งด้วยรหัสเดิม → แสดง conflict · ได้รหัสใหม่เฉพาะเมื่อผู้ใช้ยืนยัน “บันทึกเป็นรายการใหม่”
 *  U2  “ลองบันทึกรายการเดิมซ้ำ” ส่งข้อมูลชุดเดิม (10) ด้วยรหัสเดิม แม้ช่องบนฟอร์มถูกแก้เป็น 20 · สำเร็จแล้วรายการถัดไปได้รหัสใหม่
 *  U3  สลับไปงานอื่นระหว่างผลไม่แน่นอน แล้วกลับมา: งานอื่นได้รหัสใหม่ · กลับมางานเดิมได้รหัสเดิมและเห็นคำเตือนอีกครั้ง
 * รัน:  node tests/run-ui-tests-r3.js [label]      (SFG_SRC=/path/to/src เพื่อทดสอบโค้ดชุดอื่น)
 * ไม่มี Playwright/Chromium → เขียนผล NOT RUN และ exit 3 (ไม่นับเป็นผ่าน)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = process.env.SFG_SRC || path.join(__dirname, '..', 'src');
const LABEL = process.argv[2] || 'run';
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });
const outFile = path.join(OUT, `ui-r3-${LABEL}.json`);

function jobInfo(id, cust) {
  return {
    ok: true, id, label: id + ' · เย็บ · ' + cust, process: 'SEW', processTh: 'เย็บ', status: 'In Progress', statusTh: '▶ กำลังทำ', sewStatus: 'ส่งเย็บแล้ว',
    pdnId: 'PDN-' + id, customer: cust, product: 'Napkin', spec: '', size: '', unit: 'ผืน', batchId: 'B-' + id, batchQty: 100, step: '', resId: 'SEW-01', resName: 'ช่าง', external: false,
    predId: '', plannedStart: '2026-11-24T08:30', plannedEnd: '2026-11-24T12:00', baseline: '', revision: 0, actualStart: '', actualEnd: '', plannedQty: 100, completedQty: 0, rejectedQty: 0,
    sq: { sent: 0, received: 0, reworkSent: 0, reworkReceived: 0, qcPass: 0, qcFail: 0, scrap: 0, pendingSew: 0, inRework: 0, awaitingQC: 0, awaitingRework: 0, withSewer: 0, remainingToSend: 100, receipts: [] },
    availableInput: 100, isFinal: true, expectedReturn: '', confirmedReturn: '', installments: [], qcTargets: [], flags: [], blockedReason: '', issueOwner: '', corrective: '', revised: '', entries: []
  };
}
const ctx = {
  mode: 'send', now: '2026-11-24T10:00', today: '2026-11-24', user: 'tester', slot: 30, leadDays: 7, selectedJobId: '',
  lists: { customers: [], productTypes: [], fabricTypes: [], units: ['ผืน'], steps: [], blockReasons: [], resourceTypes: [] },
  resources: [], orders: [], calendars: ['STD'], settings: {}, stdCalendar: null,
  jobs: [
    { id: 'JOB-A', label: 'JOB-A · เย็บ · ลูกค้า A', process: 'SEW', status: 'In Progress', batchId: 'B-A', resId: 'SEW-01', external: false, active: true, open: 0 },
    { id: 'JOB-B', label: 'JOB-B · เย็บ · ลูกค้า B', process: 'SEW', status: 'In Progress', batchId: 'B-B', resId: 'SEW-01', external: false, active: true, open: 0 }
  ]
};
const infos = { 'JOB-A': jobInfo('JOB-A', 'ลูกค้า A'), 'JOB-B': jobInfo('JOB-B', 'ลูกค้า B') };

function page(mode) {
  const stub = `<script>
  window.__calls = []; window.__recorded = {};
  window.google = { script: { host: { close: function () {} } } };
  Object.defineProperty(window.google.script, 'run', { get: function () {
    var h = {}; var api = { withSuccessHandler: function (f) { h.s = f; return api; }, withFailureHandler: function (f) { h.f = f; return api; } };
    var reply = function (v, ms) { setTimeout(function () { h.s && h.s(v); }, ms || 5); };
    api.sfgGetContext = function () { reply(${JSON.stringify(ctx)}); };
    api.sfgGetJobInfo = function (id) { reply(${JSON.stringify(infos)}[id], 30); };
    api.sfgGetSelectedJobId = function () { reply(''); };
    api.sfgRefreshAfterAction = function () { reply({ ok: true, text: 'x' }); };
    // เซิร์ฟเวอร์จำลอง: ครั้งแรกบันทึกแล้วแต่ตอบไม่แน่นอน · รหัสเดิม + ข้อมูลต่าง = conflict · ข้อมูลเดิม = ผลเดิม
    api.sfgRecordSewingTx = function (p) {
      window.__calls.push(JSON.parse(JSON.stringify(p)));
      var key = p.jobId + '|' + p.type + '|' + p.qty, prev = window.__recorded[p.requestId];
      if (window.__calls.length === 1) { window.__recorded[p.requestId] = key; reply({ ok: false, uncertain: true, requestId: p.requestId, message: 'บันทึกไม่ครบ: ทดสอบ (คำขอค้าง)' }); return; }
      if (prev && prev !== key) { reply({ ok: false, conflict: true, requestId: p.requestId, previous: { message: 'บันทึกไว้: ' + prev }, message: 'ไม่บันทึก: รหัสคำขอนี้ถูกใช้บันทึกรายการที่ข้อมูลต่างจากครั้งนี้ไปแล้ว' }); return; }
      if (prev) { reply({ ok: true, duplicate: true, message: 'รายการนี้บันทึกครบแล้ว · ' + prev, warnings: [] }); return; }
      window.__recorded[p.requestId] = key; reply({ ok: true, message: 'บันทึก ' + key, warnings: [] });
    };
    return api; } });
  </script>`;
  const src = fs.readFileSync(path.join(SRC, 'Sidebar.html'), 'utf8');
  return src.replace('<?!= boot ?>', JSON.stringify({ mode, jobId: '', dialog: false })).replace('<head>', '<head>' + stub);
}

const results = [];
(async () => {
  let chromium, browser;
  try {
    chromium = require('playwright').chromium;
    browser = await chromium.launch();
  } catch (e) {
    const res = { label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: { PASS: 0, FAIL: 0, 'NOT RUN': 3 }, notRun: 'Playwright/Chromium ใช้ไม่ได้: ' + String(e && e.message || e).split('\n')[0], results: [] };
    fs.writeFileSync(outFile, JSON.stringify(res, null, 2));
    console.log('⏭ NOT RUN — ' + res.notRun);
    process.exitCode = 3;
    return;
  }
  const file = path.join(OUT, 'ui-r3-send.html');
  fs.writeFileSync(file, page('send'));
  async function run(id, name, fn) {
    const r = { id, prio: 'P1', name, checks: [], status: 'PASS' };
    const pg = await browser.newPage({ viewport: { width: 320, height: 1000 } });
    try { await pg.goto('file://' + file); await pg.waitForSelector('#jsel'); await fn(pg, r); } catch (e) { r.status = 'FAIL'; r.error = String(e && e.message || e); }
    if (r.checks.some((c) => !c.ok)) r.status = 'FAIL';
    await pg.close();
    results.push(r);
    console.log(`${r.status === 'PASS' ? '✅' : '❌'} ${id} [P1] ${name}`);
    r.checks.filter((c) => !c.ok).forEach((c) => console.log('     ✗ ' + c.msg));
    if (r.error) console.log('     ! ' + r.error);
  }
  const chk = (r, cond, msg) => r.checks.push({ ok: !!cond, msg });
  const calls = (pg) => pg.evaluate(() => window.__calls);
  async function pick(pg, id) { await pg.selectOption('#jsel', id); await pg.waitForSelector('#sd_qty'); await pg.waitForTimeout(120); }
  async function submitQty(pg, q) { await pg.fill('#sd_qty', String(q)); await pg.click('#submitBtn'); await pg.waitForTimeout(200); }

  await run('U1', 'ผลไม่แน่นอนแล้วแก้ยอด 10 → 20: ใช้รหัสเดิม → conflict · รหัสใหม่เฉพาะเมื่อผู้ใช้ยืนยันรายการใหม่', async (pg, r) => {
    await pick(pg, 'JOB-A');
    await submitQty(pg, 10);
    chk(r, !!(await pg.$('#unsureRetry')), 'ผลไม่แน่นอน → แสดงปุ่ม “ลองบันทึกรายการเดิมซ้ำ”');
    await submitQty(pg, 20);
    let c = await calls(pg);
    chk(r, c.length === 2 && c[1].requestId === c[0].requestId && c[1].qty === 20, 'แก้ยอดเป็น 20 แล้วกดบันทึก: ส่งด้วยรหัสเดิม (ไม่สร้างรหัสใหม่เอง) · ได้ ' + JSON.stringify(c.map((x) => [x.requestId === c[0].requestId ? 'เดิม' : 'ใหม่', x.qty])));
    chk(r, !!(await pg.$('#conflictBox')) && !!(await pg.$('#conflictNew')), 'แสดง conflict พร้อมรายการที่บันทึกไว้ และปุ่ม “บันทึกเป็นรายการใหม่”');
    await pg.click('#conflictNew');
    await pg.waitForTimeout(50);
    c = await calls(pg);
    chk(r, c.length === 2, 'กดปุ่มรายการใหม่ครั้งแรกยังไม่ส่ง (ต้องยืนยันอีกชั้น)');
    await pg.click('#conflictNewOk');
    await pg.waitForTimeout(250);
    c = await calls(pg);
    chk(r, c.length === 3 && c[2].requestId !== c[0].requestId && c[2].qty === 20, 'ยืนยันแล้วจึงส่งเป็นรายการใหม่ด้วยรหัสใหม่ (qty 20)');
  });

  await run('U2', '“ลองบันทึกรายการเดิมซ้ำ” ส่งข้อมูลชุดเดิมด้วยรหัสเดิม แม้ช่องบนฟอร์มถูกแก้ · สำเร็จแล้วรายการถัดไปได้รหัสใหม่', async (pg, r) => {
    await pick(pg, 'JOB-A');
    await submitQty(pg, 10);
    await pg.fill('#sd_qty', '20');
    await pg.click('#unsureRetry');
    await pg.waitForTimeout(250);
    let c = await calls(pg);
    chk(r, c.length === 2 && c[1].requestId === c[0].requestId && c[1].qty === 10, 'ลองซ้ำส่ง qty 10 (ข้อมูลชุดเดิม) ด้วยรหัสเดิม · ได้ ' + JSON.stringify(c.map((x) => x.qty)));
    chk(r, !(await pg.$('#unsureBox')), 'ได้ผลเดิมแล้ว คำเตือนผลไม่แน่นอนหายไป');
    await pg.waitForSelector('#sd_qty');
    await pg.waitForTimeout(150);
    await submitQty(pg, 5);
    c = await calls(pg);
    chk(r, c.length === 3 && c[2].requestId !== c[0].requestId, 'รายการถัดไปหลังผลแน่นอนแล้วใช้รหัสใหม่');
  });

  await run('U3', 'สลับงานระหว่างผลไม่แน่นอน แล้วกลับมา: งานอื่นได้รหัสใหม่ · งานเดิมได้รหัสเดิมและเห็นคำเตือนอีกครั้ง', async (pg, r) => {
    await pick(pg, 'JOB-A');
    await submitQty(pg, 10);
    await pick(pg, 'JOB-B');
    await submitQty(pg, 7);
    await pick(pg, 'JOB-A');
    chk(r, !!(await pg.$('#unsureBox')), 'กลับมางาน A แล้วเห็นคำเตือนรายการเดิมที่ยังไม่แน่นอน');
    await submitQty(pg, 10);
    const c = await calls(pg);
    chk(r, c.length === 3 && c[1].requestId !== c[0].requestId, 'งาน B ได้รหัสใหม่ของตัวเอง');
    chk(r, c[2].requestId === c[0].requestId && c[2].jobId === 'JOB-A', 'กลับมางาน A ใช้รหัสเดิม (ส่งซ้ำได้ผลเดิม ไม่เกิดรายการซ้ำ)');
  });

  await browser.close();
  const sum = { PASS: results.filter((x) => x.status === 'PASS').length, FAIL: results.filter((x) => x.status === 'FAIL').length };
  console.log(`\nสรุป UI รอบ 3 (${LABEL}): ผ่าน ${sum.PASS} · ไม่ผ่าน ${sum.FAIL}`);
  fs.writeFileSync(outFile, JSON.stringify({ label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: sum, results }, null, 2));
  if (sum.FAIL) process.exitCode = 1;
})();
