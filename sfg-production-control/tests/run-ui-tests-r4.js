/**
 * run-ui-tests-r4.js — ทดสอบฟอร์ม Sidebar ใน Chromium (รอบ 4 / v1.2.2: คำขอไม่แน่นอนหลายงานพร้อมกัน)
 * เซิร์ฟเวอร์จำลอง: การส่งครั้งแรกของแต่ละงาน “บันทึกแล้วแต่คำตอบหาย” · รหัสเดิมกับข้อมูลต่าง = conflict · ข้อมูลเดิม = ผลเดิม
 *  U4  A ส่ง 10 ไม่แน่นอน → B ส่ง 7 ไม่แน่นอน → แถบเตือนแสดงรายการค้างของงานอื่น → กดกลับไป A → รหัสเดิม → ได้ผลเดิม (ไม่เป็น 20)
 *      → แถบเตือนเหลือ B → กดไป B → “ลองบันทึกรายการเดิมซ้ำ” ได้ผลเดิม → ไม่มีรายการค้าง
 *  U5  หลังสะสางครบ งานถัดไปได้รหัสใหม่ตามปกติ (ไม่ติดค้าง ไม่ปิดปุ่ม) และยอดรวมที่บันทึกจริง A = 10+5, B = 7
 * รัน:  node tests/run-ui-tests-r4.js [label]      (SFG_SRC=/path/to/src เพื่อทดสอบโค้ดชุดอื่น)
 * ไม่มี Playwright/Chromium → เขียนผล NOT RUN และ exit 3 (ไม่นับเป็นผ่าน)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = process.env.SFG_SRC || path.join(__dirname, '..', 'src');
const LABEL = process.argv[2] || 'run';
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });
const outFile = path.join(OUT, 'ui-r4-' + LABEL + '.json');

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

/** โค้ดฝั่งเบราว์เซอร์ของเซิร์ฟเวอร์จำลอง (ฉีดเข้า <head> ก่อน Sidebar) */
function stubScript() {
  return [
    '<script>',
    'window.__calls = []; window.__recorded = {}; window.__first = {}; window.__sent = {};',
    'window.google = { script: { host: { close: function () {} } } };',
    'var CTX = ' + JSON.stringify(ctx) + ', INFOS = ' + JSON.stringify(infos) + ';',
    "Object.defineProperty(window.google.script, 'run', { get: function () {",
    '  var h = {}; var api = { withSuccessHandler: function (f) { h.s = f; return api; }, withFailureHandler: function (f) { h.f = f; return api; } };',
    '  var reply = function (v, ms) { setTimeout(function () { if (h.s) h.s(v); }, ms || 5); };',
    '  var fail = function (msg, ms) { setTimeout(function () { if (h.f) h.f(new Error(msg)); }, ms || 5); };',
    '  api.sfgGetContext = function () { reply(CTX); };',
    '  api.sfgGetJobInfo = function (id) { reply(INFOS[id], 30); };',
    "  api.sfgGetSelectedJobId = function () { reply(''); };",
    "  api.sfgRefreshAfterAction = function () { reply({ ok: true, text: 'x' }); };",
    '  api.sfgRecordSewingTx = function (p) {',
    '    window.__calls.push(JSON.parse(JSON.stringify(p)));',
    "    var key = p.jobId + '|' + p.type + '|' + p.qty, prev = window.__recorded[p.requestId];",
    '    var commit = function () { window.__recorded[p.requestId] = key; window.__sent[p.jobId] = (window.__sent[p.jobId] || 0) + Number(p.qty); };',
    "    if (!window.__first[p.jobId]) { window.__first[p.jobId] = true; commit(); fail('reply lost after commit (' + p.jobId + ')'); return; }",
    "    if (prev && prev !== key) { reply({ ok: false, conflict: true, requestId: p.requestId, previous: { message: 'บันทึกไว้: ' + prev }, message: 'ไม่บันทึก: รหัสคำขอนี้ถูกใช้บันทึกรายการที่ข้อมูลต่างจากครั้งนี้ไปแล้ว' }); return; }",
    "    if (prev) { reply({ ok: true, duplicate: true, message: 'รายการนี้บันทึกครบแล้ว · ' + prev, warnings: [] }); return; }",
    "    commit(); reply({ ok: true, message: 'บันทึก ' + key, warnings: [] });",
    '  };',
    '  return api; } });',
    '</script>'
  ].join('\n');
}
function page(mode) {
  const src = fs.readFileSync(path.join(SRC, 'Sidebar.html'), 'utf8');
  return src.replace('<?!= boot ?>', JSON.stringify({ mode, jobId: '', dialog: false })).replace('<head>', '<head>' + stubScript());
}

const results = [];
(async () => {
  let browser;
  try { browser = await require('playwright').chromium.launch(); } catch (e) {
    const res = { label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: { PASS: 0, FAIL: 0, 'NOT RUN': 2 }, notRun: 'Playwright/Chromium ใช้ไม่ได้: ' + String(e && e.message || e).split('\n')[0], results: [] };
    fs.writeFileSync(outFile, JSON.stringify(res, null, 2));
    console.log('⏭ NOT RUN — ' + res.notRun);
    process.exitCode = 3;
    return;
  }
  const file = path.join(OUT, 'ui-r4-send.html');
  fs.writeFileSync(file, page('send'));
  const chk = (r, cond, msg) => r.checks.push({ ok: !!cond, msg });
  const calls = (pg) => pg.evaluate(() => window.__calls);
  const sent = (pg) => pg.evaluate(() => window.__sent);
  async function pick(pg, id) { await pg.selectOption('#jsel', id); await pg.waitForSelector('#sd_qty'); await pg.waitForTimeout(120); }
  async function submitQty(pg, q) { await pg.fill('#sd_qty', String(q)); await pg.click('#submitBtn'); await pg.waitForTimeout(220); }
  async function pendLinks(pg) { return pg.$$eval('#pendNote [data-pend]', (as) => as.map((a) => a.textContent)); }
  async function clickPend(pg, job) {
    const links = await pg.$$('#pendNote [data-pend]');
    for (const a of links) { if ((await a.textContent()).indexOf(job) >= 0) { await a.click(); await pg.waitForSelector('#sd_qty'); await pg.waitForTimeout(150); return true; } }
    return false;
  }

  const pg = await browser.newPage({ viewport: { width: 320, height: 1100 } });
  await pg.goto('file://' + file);
  await pg.waitForSelector('#jsel');
  async function step(id, name, fn) {
    const r = { id, prio: 'P1', name, checks: [], status: 'PASS' };
    try { await fn(r); } catch (e) { r.status = 'FAIL'; r.error = String(e && e.message || e); }
    if (r.checks.some((c) => !c.ok)) r.status = 'FAIL';
    results.push(r);
    console.log((r.status === 'PASS' ? '✅ ' : '❌ ') + id + ' [P1] ' + name);
    r.checks.filter((c) => !c.ok).forEach((c) => console.log('     ✗ ' + c.msg));
    if (r.error) console.log('     ! ' + r.error);
  }

  await step('U4', 'สองงานผลไม่แน่นอน: แถบเตือนรายการค้าง · กลับไปงาน A ได้รหัสเดิม (A ไม่เป็น 20) · สะสาง B ด้วยลองรายการเดิมซ้ำ', async (r) => {
    await pick(pg, 'JOB-A');
    await submitQty(pg, 10);
    chk(r, !!(await pg.$('#unsureBox')), 'A: ผลไม่แน่นอน → กรอบเหลือง + ปุ่มลองรายการเดิมซ้ำ');
    await pick(pg, 'JOB-B');
    let links = await pendLinks(pg);
    chk(r, links.length === 1 && links[0].indexOf('JOB-A') >= 0, 'อยู่ที่ B: แถบเตือนแสดงรายการค้างของ A · ' + JSON.stringify(links));
    await submitQty(pg, 7);
    chk(r, !!(await pg.$('#unsureBox')), 'B: ผลไม่แน่นอน → กรอบเหลือง');
    chk(r, (await pendLinks(pg)).some((t) => t.indexOf('JOB-A') >= 0), 'รายการค้างของ A ยังอยู่ (ไม่ถูก B เขียนทับ)');
    chk(r, await clickPend(pg, 'JOB-A'), 'กดลิงก์ในแถบเตือนเพื่อกลับไปงาน A');
    chk(r, !!(await pg.$('#unsureBox')), 'กลับมา A แล้วเห็นกรอบเหลืองของรายการเดิม');
    await submitQty(pg, 10);
    let c = await calls(pg);
    chk(r, c.length === 3 && c[2].jobId === 'JOB-A' && c[2].requestId === c[0].requestId && c[2].qty === 10, 'A กดบันทึก 10 อีกครั้ง → ใช้รหัสเดิมของ A · ' + JSON.stringify(c.map((x) => [x.jobId, x.qty, x.requestId === c[0].requestId ? 'A-เดิม' : x.requestId === (c[1] && c[1].requestId) ? 'B-เดิม' : 'ใหม่'])));
    const s = await sent(pg);
    chk(r, s['JOB-A'] === 10 && s['JOB-B'] === 7, 'ยอดที่บันทึกจริง A = 10 (ไม่เป็น 20) · B = 7 · ' + JSON.stringify(s));
    links = await pendLinks(pg);
    chk(r, links.length === 1 && links[0].indexOf('JOB-B') >= 0, 'A สะสางแล้ว แถบเตือนเหลือรายการค้างของ B · ' + JSON.stringify(links));
    chk(r, await clickPend(pg, 'JOB-B'), 'กดลิงก์ไปงาน B');
    await pg.click('#unsureRetry');
    await pg.waitForTimeout(250);
    c = await calls(pg);
    chk(r, c.length === 4 && c[3].jobId === 'JOB-B' && c[3].requestId === c[1].requestId && c[3].qty === 7, 'B ลองรายการเดิมซ้ำ → รหัสเดิมของ B, qty 7');
    chk(r, !(await pg.$('#unsureBox')) && (await pendLinks(pg)).length === 0, 'สะสางครบ: ไม่มีกรอบเหลือง ไม่มีรายการค้าง');
  });

  await step('U5', 'หลังสะสางครบ งานถัดไปได้รหัสใหม่และบันทึกได้ตามปกติ (ปุ่มไม่ถูกปิดค้าง)', async (r) => {
    await pick(pg, 'JOB-A');
    chk(r, !(await pg.$eval('#submitBtn', (b) => b.disabled)), 'ปุ่มบันทึกกดได้');
    await submitQty(pg, 5);
    const c = await calls(pg);
    const last = c[c.length - 1];
    chk(r, last.jobId === 'JOB-A' && last.qty === 5 && last.requestId !== c[0].requestId && last.requestId !== c[1].requestId, 'ส่ง A 5 ด้วยรหัสใหม่');
    const s = await sent(pg);
    chk(r, s['JOB-A'] === 15 && s['JOB-B'] === 7, 'ยอดรวมที่บันทึกจริง A = 15 (10+5) · B = 7 · ' + JSON.stringify(s));
  });

  await pg.close();
  await browser.close();
  const sum = { PASS: results.filter((x) => x.status === 'PASS').length, FAIL: results.filter((x) => x.status === 'FAIL').length };
  console.log('\nสรุป UI รอบ 4 (' + LABEL + '): ผ่าน ' + sum.PASS + ' · ไม่ผ่าน ' + sum.FAIL);
  fs.writeFileSync(outFile, JSON.stringify({ label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: sum, results }, null, 2));
  if (sum.FAIL) process.exitCode = 1;
})();
