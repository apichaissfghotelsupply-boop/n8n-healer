/**
 * run-ui-tests.js — ทดสอบฟอร์ม Sidebar ในเบราว์เซอร์จริง (Chromium + Playwright) ด้วย google.script.run จำลอง
 * R1: เลือกงาน A แล้วเปลี่ยนเป็น B ระหว่างโหลด — คำตอบของ A กลับมาทีหลัง ต้องไม่ทำให้การ์ด/คำสั่งบันทึกผิดงาน
 * R5u: งานที่ยกเลิกแล้วแต่ยังมีของค้าง — ฟอร์มต้องมีทางสะสาง (รับคืน / ปรับยอดส่ง −) แต่ส่งเพิ่มหรือปิดงานไม่ได้
 * รัน:  node tests/run-ui-tests.js [label]      (SFG_SRC=/path/to/src เพื่อทดสอบโค้ดชุดอื่น)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = process.env.SFG_SRC || path.join(__dirname, '..', 'src');
const LABEL = process.argv[2] || 'run';
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

function jobInfo(id, cust) {
  return {
    ok: true, id, label: id + ' · เย็บ · ' + cust, process: 'SEW', processTh: 'เย็บ', status: 'In Progress', statusTh: '▶ กำลังทำ', sewStatus: 'ส่งเย็บแล้ว',
    pdnId: 'PDN-' + id, customer: cust, product: 'Napkin', spec: '', size: '', unit: 'ผืน', batchId: 'B-' + id, batchQty: 100, step: '', resId: 'SEW-01', resName: 'ช่าง', external: false,
    predId: '', plannedStart: '2026-11-24T08:30', plannedEnd: '2026-11-24T12:00', baseline: '', revision: 0, actualStart: '', actualEnd: '', plannedQty: 100, completedQty: 0, rejectedQty: 0,
    sq: { sent: 100, received: 0, reworkSent: 0, reworkReceived: 0, qcPass: 0, qcFail: 0, scrap: 0, pendingSew: 100, inRework: 0, awaitingQC: 0, awaitingRework: 0, withSewer: 100, remainingToSend: 0, receipts: [] },
    availableInput: 0, isFinal: true, expectedReturn: '', confirmedReturn: '', installments: [], qcTargets: [], flags: [], blockedReason: '', issueOwner: '', corrective: '', revised: '', entries: []
  };
}
const ctx = {
  mode: 'receive', now: '2026-11-24T10:00', today: '2026-11-24', user: 'tester', slot: 30, leadDays: 7, selectedJobId: '',
  lists: { customers: [], productTypes: [], fabricTypes: [], units: ['ผืน'], steps: [], blockReasons: [], resourceTypes: [] },
  resources: [], orders: [], calendars: ['STD'], settings: {}, stdCalendar: null,
  jobs: [
    { id: 'JOB-A', label: 'JOB-A · เย็บ · ลูกค้า A', process: 'SEW', status: 'In Progress', batchId: 'B-A', resId: 'SEW-01', external: false, active: true },
    { id: 'JOB-B', label: 'JOB-B · เย็บ · ลูกค้า B', process: 'SEW', status: 'In Progress', batchId: 'B-B', resId: 'SEW-01', external: false, active: true },
    { id: 'JOB-C', label: 'JOB-C · เย็บ · ลูกค้า C · ยกเลิก', process: 'SEW', status: 'Cancelled', batchId: 'B-C', resId: 'SEW-01', external: false, active: false, open: 30 }
  ]
};
const infos = { 'JOB-A': jobInfo('JOB-A', 'ลูกค้า A'), 'JOB-B': jobInfo('JOB-B', 'ลูกค้า B'), 'JOB-C': jobInfo('JOB-C', 'ลูกค้า C') };
// JOB-C: ถูกยกเลิกไปแล้ว (ข้อมูลเดิม) ทั้งที่ยังมีของอยู่กับช่าง 30 ชิ้น
Object.assign(infos['JOB-C'], { status: 'Cancelled', statusTh: '✕ ยกเลิก' });
Object.assign(infos['JOB-C'].sq, { received: 70, pendingSew: 30, withSewer: 30 });

function page(mode) {
  const stub = `<script>
  window.__sent = []; window.__delay = { 'JOB-A': 700, 'JOB-B': 60, 'JOB-C': 30 };
  window.google = { script: { host: { close: function () {} } } };
  Object.defineProperty(window.google.script, 'run', { get: function () {
    var h = {}; var api = { withSuccessHandler: function (f) { h.s = f; return api; }, withFailureHandler: function (f) { h.f = f; return api; } };
    var reply = function (v, ms) { setTimeout(function () { h.s && h.s(v); }, ms || 5); };
    api.sfgGetContext = function () { reply(${JSON.stringify(ctx)}); };
    api.sfgGetJobInfo = function (id) { reply(${JSON.stringify(infos)}[id], window.__delay[id]); };
    api.sfgGetSelectedJobId = function () { reply(''); };
    api.sfgRecordSewingTx = function (p) { window.__sent.push(p); reply({ ok: true, message: 'saved', warnings: [] }); };
    api.sfgRecordOutput = function (p) { window.__sent.push(p); reply({ ok: true, message: 'saved', warnings: [] }); };
    api.sfgRefreshAfterAction = function () { reply({ ok: true, text: 'x' }); };
    return api; } });
  </script>`;
  const src = fs.readFileSync(path.join(SRC, 'Sidebar.html'), 'utf8');
  return src.replace('<?!= boot ?>', JSON.stringify({ mode, jobId: '', dialog: false })).replace('<head>', '<head>' + stub);
}

const results = [];
(async () => {
  let browser;
  try { browser = await require('playwright').chromium.launch(); } catch (e) {
    // v1.2.1: ไม่มี Playwright/Chromium = NOT RUN (exit 3 + เขียนผล NOT RUN ทับไฟล์เดิม) — เดิม return เงียบ ๆ ด้วย exit 0 ทำให้ run-all อ่าน JSON เก่าเป็นผ่าน
    const res = { label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: { PASS: 0, FAIL: 0, 'NOT RUN': 3 }, notRun: 'Playwright/Chromium ใช้ไม่ได้: ' + String(e && e.message || e).split('\n')[0], results: [] };
    fs.writeFileSync(path.join(OUT, `ui-${LABEL}.json`), JSON.stringify(res, null, 2));
    console.log('⏭ NOT RUN — ' + res.notRun);
    process.exitCode = 3;
    return;
  }
  const files = {};
  ['receive', 'console', 'send'].forEach((mode) => { files[mode] = path.join(OUT, 'ui-' + mode + '.html'); fs.writeFileSync(files[mode], page(mode)); });

  async function run(id, name, fn, mode) {
    const r = { id, prio: 'P1', name, checks: [], status: 'PASS' };
    const pg = await browser.newPage({ viewport: { width: 320, height: 900 } });
    try { await pg.goto('file://' + files[mode || 'receive']); await pg.waitForSelector('#jsel'); await fn(pg, r); } catch (e) { r.status = 'FAIL'; r.error = String(e && e.message || e); }
    if (r.checks.some((c) => !c.ok)) r.status = 'FAIL';
    await pg.close();
    results.push(r);
    console.log(`${r.status === 'PASS' ? '✅' : '❌'} ${id} [P1] ${name}`);
    r.checks.filter((c) => !c.ok).forEach((c) => console.log('     ✗ ' + c.msg));
    if (r.error) console.log('     ! ' + r.error);
  }
  const chk = (r, cond, msg) => r.checks.push({ ok: !!cond, msg });

  await run('R1a', 'เปลี่ยนงาน A→B ระหว่างโหลด: การ์ดและคำสั่งบันทึกต้องเป็นงานเดียวกัน (B)', async (pg, r) => {
    await pg.selectOption('#jsel', 'JOB-A');
    await pg.waitForTimeout(20);
    await pg.selectOption('#jsel', 'JOB-B');
    await pg.waitForTimeout(1000); // คำตอบของ A (700ms) กลับมาหลังคำตอบของ B (60ms)
    const card = await pg.textContent('#jobcard');
    chk(r, /JOB-B/.test(card) && !/JOB-A/.test(card), 'การ์ดแสดง JOB-B (ไม่ถูกคำตอบของ JOB-A ทับ) · การ์ด: ' + card.slice(0, 40));
    const qty = await pg.$('#rc_qty');
    if (qty) await qty.fill('5');
    await pg.click('#submitBtn');
    await pg.waitForTimeout(300);
    const sent = await pg.evaluate(() => window.__sent);
    chk(r, sent.length === 1, 'ส่งคำสั่งบันทึก 1 ครั้ง (ได้ ' + sent.length + ')');
    chk(r, sent[0] && sent[0].jobId === 'JOB-B', 'คำสั่งบันทึกส่งไปที่ JOB-B ตรงกับการ์ด (ได้ ' + (sent[0] && sent[0].jobId) + ')');
    chk(r, sent[0] && (sent[0].cardJobId === undefined || sent[0].cardJobId === sent[0].jobId), 'Job บนการ์ด = Job ที่บันทึก');
  });

  await run('R1b', 'กดบันทึกขณะงานยังโหลดไม่เสร็จ ต้องไม่ส่งคำสั่ง', async (pg, r) => {
    await pg.selectOption('#jsel', 'JOB-A'); // ใช้เวลาโหลด 700ms
    await pg.waitForTimeout(50);
    const btn = await pg.$('#submitBtn');
    if (btn && await btn.isEnabled()) await btn.click();
    await pg.waitForTimeout(200);
    const sent = await pg.evaluate(() => window.__sent);
    chk(r, sent.length === 0, 'ไม่มีคำสั่งบันทึกถูกส่งระหว่างโหลด (ได้ ' + sent.length + ')');
    await pg.waitForTimeout(800);
    const card = await pg.textContent('#jobcard');
    chk(r, /JOB-A/.test(card), 'โหลดเสร็จแล้วการ์ดแสดง JOB-A');
  });

  await run('R5u', 'งานที่ยกเลิกแล้วแต่ยังมีของค้าง: ฟอร์มต้องมีทางสะสาง (รับคืน / ปรับยอดส่ง −) แต่ส่งเพิ่มหรือปิดงานไม่ได้', async (pg, r) => {
    const opts = await pg.$$eval('#jsel option', (os) => os.map((o) => o.value));
    chk(r, opts.indexOf('JOB-C') >= 0, 'แผงคำสั่งเลือกงานที่ยกเลิกแล้วแต่ยังมีของค้างได้');
    await pg.selectOption('#jsel', 'JOB-C');
    await pg.waitForTimeout(250);
    const acts = await pg.$$eval('[data-go]', (bs) => bs.map((b) => b.getAttribute('data-go')));
    chk(r, acts.indexOf('receive') >= 0 && acts.indexOf('send') >= 0, 'มีปุ่มรับคืน และปรับยอดส่ง (ได้ ' + acts.join(',') + ')');
    chk(r, acts.indexOf('cancel') < 0 && acts.indexOf('reschedule') < 0, 'ไม่มีปุ่มยกเลิก/เลื่อนแผนสำหรับงานที่ยกเลิกแล้ว');
    const form = await pg.textContent('#form');
    chk(r, /ยังมีของค้าง 30/.test(form), 'แจ้งยอดค้าง 30 ชิ้นบนแผงคำสั่ง');
    await pg.click('[data-go="send"]');
    await pg.waitForTimeout(250);
    const tabs = await pg.$$eval('.tabs button', (bs) => bs.map((b) => b.getAttribute('data-tab')));
    chk(r, tabs.length === 1 && tabs[0] === 'ADJUST_SEND', 'ฟอร์มส่งเย็บของงานยกเลิกมีเฉพาะแท็บปรับยอดส่ง (ได้ ' + tabs.join(',') + ')');
    await pg.fill('#sd_qty', '-30');
    await pg.fill('#sd_reason', 'คืนผ้าที่ไม่ได้เย็บ');
    await pg.click('#submitBtn');
    await pg.waitForTimeout(300);
    const sent = await pg.evaluate(() => window.__sent);
    chk(r, sent.length === 1 && sent[0].jobId === 'JOB-C' && sent[0].type === 'ADJUST_SEND' && sent[0].qty === -30, 'ส่งคำสั่งปรับยอดส่ง −30 ของ JOB-C (ได้ ' + JSON.stringify(sent.map((x) => [x.jobId, x.type, x.qty])) + ')');
    await pg.goto('file://' + files.receive);
    await pg.waitForSelector('#jsel');
    await pg.selectOption('#jsel', 'JOB-C');
    await pg.waitForTimeout(250);
    chk(r, !!(await pg.$('#rc_qty')), 'ฟอร์มรับคืนเปิดให้บันทึกรับคืนงานที่ยกเลิกได้');
    chk(r, !(await pg.$('#rc_close')), 'ไม่มีช่องติ๊กปิดงานสำหรับงานที่ยกเลิกแล้ว');
  }, 'console');

  await browser.close();
  const sum = { PASS: results.filter((x) => x.status === 'PASS').length, FAIL: results.filter((x) => x.status === 'FAIL').length };
  console.log(`\nสรุป UI (${LABEL}): ผ่าน ${sum.PASS} · ไม่ผ่าน ${sum.FAIL}`);
  fs.writeFileSync(path.join(OUT, `ui-${LABEL}.json`), JSON.stringify({ label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: sum, results }, null, 2));
  if (sum.FAIL) process.exitCode = 1;
})();
