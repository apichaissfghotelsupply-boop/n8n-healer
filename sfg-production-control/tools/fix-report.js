/**
 * fix-report.js — สร้าง FIX_REPORT.md ของ v1.2.5 จากผลรันจริงในรอบนี้เท่านั้น
 *   อ่าน: evidence/review-kit-run/  (ชุดตรวจของผู้ตรวจที่แตกใหม่: audit-text-migration, migration-format, เลขเอกสาร 5 กรณี, baseline v1.2.1
 *                                     — ก่อนแก้ v1.2.4 / หลังแก้ v1.2.5)
 *         evidence/project-tests/  (build --check, run-all, r7 กับโค้ด v1.2.4) · tests/output/*.json
 *   ไฟล์ใดไม่มี → รายงาน “ไม่มีผล / NOT RUN” (ไม่เดาผล) · ขั้นตอนเก็บหลักฐานอยู่ใน evidence/README.md
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const EV = path.join(ROOT, 'evidence');
const R = path.join(EV, 'review-kit-run');
const OUT = path.join(ROOT, 'tests', 'output');
const BASE = 'c8927b3';
const rdj = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
const rdt = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch (e) { return null; } };
const c = (s) => '`' + s + '`';
const J = (x) => JSON.stringify(x);
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const ICON = { PASS: '✅ PASS', FAIL: '❌ FAIL', ERROR: '⛔ ERROR', 'NOT RUN': '⏭ NOT RUN' };
const KITS = rdj(path.join(R, 'kits.json')) || {};
const SIDES = ['before-v1.2.4', 'after-v' + ver];
const exitTxt = (e) => (e === null || e === undefined ? '⏭ NOT RUN' : (String(e) === '0' ? '✅ ' : '❌ ') + 'exit ' + e);

const pair = (v) => (v ? J(v.old) + ' → ' + J(v.value) : '-');
function audit(side, tgt) {
  const r = rdj(path.join(R, 'audit-text-migration', side, tgt + '.json'));
  const e = rdt(path.join(R, 'audit-text-migration', side, tgt + '.exit-code.txt'));
  if (!r) return { e, txt: '⏭ ไม่มีผล', n: '-' };
  const pass = r.cases.filter((k) => k.pass).length;
  return {
    e, n: pass + '/' + r.cases.length,
    txt: r.cases.map((k) => (k.entry === 'onEdit' ? 'onEdit' : 'คิว→รีเฟรช') + ' ' + (k.inject ? 'ล้ม 1 ครั้ง' : 'ควบคุม') + ': **' + (k.pass ? 'PASS' : 'FAIL') + '** fired=' + k.fired +
      ' · หลังคำสั่ง แถว ' + (k.afterAction.changes.map(pair).join(', ') || '—') + ' คิว ' + k.afterAction.queue.length +
      ' · หลังรีเฟรช แถว ' + (k.afterRecovery.changes.map(pair).join(', ') || '—') + ' คิว ' + k.afterRecovery.queue.length).join('<br>')
  };
}
function migration(side, tgt) {
  const r = rdj(path.join(R, 'migration-format', side, tgt + '.json'));
  const e = rdt(path.join(R, 'migration-format', side, tgt + '.exit-code.txt'));
  if (!r) return { e, txt: '⏭ ไม่มีผล' };
  return { e, txt: r.cases.map((k) => (k.inject ? 'อ่าน flag ล้ม' : 'ควบคุม') + ': ' + (k.pass ? 'PASS' : 'FAIL') + ' (' + J(k.afterFirst) + ' → ลองซ้ำ ' + J(k.afterRetry) + ', fired=' + k.fired + ')').join('<br>') };
}
function doc5(side, tgt) {
  const r = rdj(path.join(R, 'doc-number-5', side, tgt + '.json'));
  const e = rdt(path.join(R, 'doc-number-5', side, tgt + '.exit-code.txt'));
  if (!r) return { e, txt: '⏭ ไม่มีผล' };
  const p = r.cases.filter((k) => k.status === 'PASS').length;
  return { e, txt: p + '/' + r.cases.length + ' ผ่าน (' + r.cases.map((k) => k.id + ' ' + k.status).join(', ') + ')' };
}
function baseline(side) {
  const s = rdj(path.join(R, 'baseline-v1.2.1', side, 'latest-review-results.json'));
  const e = rdt(path.join(R, 'baseline-v1.2.1', side, 'exit-code.txt'));
  if (!s) return { e, txt: '⏭ ไม่มีผล' };
  return { e, txt: s.suites.map((x) => {
    const r = x.results || {};
    let d = '';
    if (x.name === 'baseline-review-kit') d = ' ' + (r.suites || []).filter((z) => z.exitCode === 0).length + '/' + (r.suites || []).length;
    if (x.name === 'request-identity-followup') d = ' ' + (r.results || []).filter((z) => z.status === 'PASS').length + '/' + (r.results || []).length;
    if (x.name === 'audit-queue-ack-followup') d = ' ' + (r.cases || []).filter((z) => z.status === 'PASS').length + '/' + (r.cases || []).length;
    return x.name + ' ' + x.status + d;
  }).join(' · ') };
}

const T = (f) => rdj(path.join(OUT, f));
const P = {
  tests: { src: T('test-results.json'), dist: T('test-results-dist.json') },
  r1: { src: T('regressions-after.json'), dist: T('regressions-dist.json') },
  r2: { src: T('regressions-r2-after.json'), dist: T('regressions-r2-dist.json') },
  r3: { src: T('regressions-r3-after.json'), dist: T('regressions-r3-dist.json') },
  r4: { src: T('regressions-r4-after.json'), dist: T('regressions-r4-dist.json') },
  r5: { src: T('regressions-r5-after.json'), dist: T('regressions-r5-dist.json') },
  r6: { src: T('regressions-r6-after.json'), dist: T('regressions-r6-dist.json') },
  r7: { src: T('regressions-r7-after.json'), dist: T('regressions-r7-dist.json'), before: T('regressions-r7-before-v1.2.4.json') },
  ui: { src: T('ui-after.json'), dist: T('ui-dist.json') },
  ui3: { src: T('ui-r3-after.json'), dist: T('ui-r3-dist.json') },
  ui4: { src: T('ui-r4-after.json'), dist: T('ui-r4-dist.json') }
};
const nChecks = (x) => x && Array.isArray(x.results) ? x.results.reduce((a, r) => a + (r.checks ? r.checks.length : 0), 0) : 0;
const nOk = (x) => x && Array.isArray(x.results) ? x.results.reduce((a, r) => a + (r.checks ? r.checks.filter((k) => k.ok).length : 0), 0) : 0;
function ps(x) {
  if (!x) return '⏭ ไม่มีผล (NOT RUN)';
  const s = x.summary || {};
  if (!s.PASS && s['NOT RUN']) return '⏭ NOT RUN' + (x.notRun ? ' — ' + x.notRun : '');
  return (s.FAIL ? '❌ ' : '✅ ') + (s.PASS || 0) + ' ผ่าน · ' + (s.FAIL || 0) + ' ไม่ผ่าน' + (s['NOT RUN'] ? ' · ' + s['NOT RUN'] + ' ไม่ได้รัน' : '') + (nChecks(x) ? ' (จุดตรวจ ' + nOk(x) + '/' + nChecks(x) + ')' : '');
}
const PT = path.join(EV, 'project-tests');
const runAllLog = rdt(path.join(PT, 'run-all.stdout.log')) || '';
const runAllExit = rdt(path.join(PT, 'run-all.exit-code.txt'));
const parity = rdt(path.join(PT, 'build-check.log'));
let gitStat = '', testDiff = '';
try { gitStat = execSync("git diff --stat -M " + BASE + " -- src dist tests tools USER_GUIDE_TH.md README.md TEST_CASES.md DATA_DICTIONARY.md ':(exclude)tests/output'", { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { gitStat = '(อ่าน git ไม่ได้: ' + e.message + ')'; }
try { testDiff = execSync('git diff ' + BASE + ' -- tests/run-all.js', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { testDiff = '(อ่าน git ไม่ได้: ' + e.message + ')'; }

const aB = { src: audit(SIDES[0], 'src'), dist: audit(SIDES[0], 'dist') }, aA = { src: audit(SIDES[1], 'src'), dist: audit(SIDES[1], 'dist') };
const mB = { src: migration(SIDES[0], 'src'), dist: migration(SIDES[0], 'dist') }, mA = { src: migration(SIDES[1], 'src'), dist: migration(SIDES[1], 'dist') };
const dB = { src: doc5(SIDES[0], 'src'), dist: doc5(SIDES[0], 'dist') }, dA = { src: doc5(SIDES[1], 'src'), dist: doc5(SIDES[1], 'dist') };
const bB = baseline(SIDES[0]), bA = baseline(SIDES[1]);
const k4 = KITS.reviewKitV124 || {}, k1 = KITS.baselineKitV121 || {}, bz = KITS.baseZipV124 || {};

let md = `# FIX REPORT — SFG Production Planning & Control v${ver}

> แก้ต่อจาก v1.2.4 (commit ${c(BASE)}) ตาม **ผลตรวจอิสระ v1.2.4 (30 พ.ย. 2026)** — 1 จุด (P2) · สร้างจากผลรันจริงในรอบนี้ด้วย ${c('node tools/fix-report.js')} · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: ${c('evidence/review-kit-run/kit-files.sha256')}):**
>   - ${c(k4.file || 'sfg-production-v1.2.4-review-20261130.zip')} · SHA256 ${c(k4.sha256 || '-')} → ${c('checks/audit-text-migration.cjs')} (ใหม่) · ${c('checks/migration-format.cjs')} · ${c('checks/check-text-order-reference.cjs')} (เลขเอกสาร 5 กรณี) — รันตาม README ของชุดนี้
>   - baseline: ${c(k1.file || 'sfg-production-v1.2.1-review-20261127.zip')} · SHA256 ${c(k1.sha256 || '-')} (ซ้อนใน ${c('baseline/')} ของชุด v1.2.3 → v1.2.2 → v1.2.1 ที่อยู่ใน ZIP ข้างบน) → ${c('run-review.js')}
> - **โค้ดก่อนแก้:** ${c(bz.file || 'sfg-production-control-v1.2.4-review.zip')} · SHA256 ${c(bz.sha256 || '-')} (= commit ${c(BASE)} ที่ส่งตรวจรอบก่อน) · Node.js ${KITS.node || '-'}

## 0. สรุป

| สิ่งที่รัน | v1.2.4 (ก่อนแก้) | v${ver} (หลังแก้) |
|---|---|---|
| **${c('audit-text-migration.cjs')} — src** | ${exitTxt(aB.src.e)} (${aB.src.n}) | ${exitTxt(aA.src.e)} (${aA.src.n}) |
| **${c('audit-text-migration.cjs')} — dist** | ${exitTxt(aB.dist.e)} (${aB.dist.n}) | ${exitTxt(aA.dist.e)} (${aA.dist.n}) |
| ${c('migration-format.cjs')} — src / dist | ${exitTxt(mB.src.e)} / ${exitTxt(mB.dist.e)} | ${exitTxt(mA.src.e)} / ${exitTxt(mA.dist.e)} |
| เลขเอกสาร 5 กรณี — src / dist | ${exitTxt(dB.src.e)} / ${exitTxt(dB.dist.e)} | ${exitTxt(dA.src.e)} / ${exitTxt(dA.dist.e)} |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ${exitTxt(bB.e)} | ${exitTxt(bA.e)} |
| ชุดเพิ่มของ Claude ${c('run-regressions-r7.js')} | ${ps(P.r7.before)} | ${ps(P.r7.src)} |
| ชุดทดสอบของโครงการ src + dist (${c('node tests/run-all.js')} รวม Chromium) | — | ${runAllExit === null ? '⏭ ไม่มีผล' : exitTxt(runAllExit) + ' · ' + ((/รวม: [^\n]+/.exec(runAllLog) || [''])[0])} |
| dist/ ตรงกับ src/ (${c('node tools/build.js --check')}) | — | ${parity ? (/✓ ตรงกับ src: dist\/appsscript.json/.test(parity) && !/✗/.test(parity) ? '✅ ตรงทั้ง 3 ไฟล์' : '❌ ' + parity) : '⏭ ไม่มีผล'} |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 ${c('audit-text-migration.cjs')} รายกรณี (ค่าในประวัติ: ${c('"000777"')} = ข้อความ · ${c('777')} = ตัวเลข)
| เป้าหมาย | v1.2.4 | v${ver} |
|---|---|---|
| src | ${aB.src.txt} | ${aA.src.txt} |
| dist | ${aB.dist.txt} | ${aA.dist.txt} |

### 0.2 ชุดเดิมของผู้ตรวจ
| ชุด | v1.2.4 | v${ver} |
|---|---|---|
| migration-format src | ${mB.src.txt} | ${mA.src.txt} |
| migration-format dist | ${mB.dist.txt} | ${mA.dist.txt} |
| เลขเอกสาร src | ${dB.src.txt} | ${dA.src.txt} |
| เลขเอกสาร dist | ${dB.dist.txt} | ${dA.dist.txt} |
| baseline v1.2.1 | ${bB.txt} | ${bA.txt} |

## 1. P2 — ค่าในประวัติการแก้ไขตรงเสียศูนย์นำหน้าเมื่อตั้งรูปแบบ LOG_Changes ไม่สำเร็จ

**สาเหตุ:** บนไฟล์อัปเกรดที่คอลัมน์ข้อความของ ${c('LOG_Changes')} ยังเป็น General
- ${c('src/Code.gs')} ${c('logSheetEdit_')} เรียก ${c('columnFormatsReady_()')} แล้วเขียนต่อแม้ได้ ${c('false')}
- ${c('src/ViewCommon.gs')} ${c('refreshAll_')} เรียก ${c('drainAuditQueueSafe_()')} ต่อหลังตรวจรูปแบบไม่ผ่านเช่นกัน
- ${c('src/Journal.gs')} ${c('drainAuditQueue_')} ลบเหตุการณ์ออกจากคิวทันทีหลังเขียนแถว — แม้ Sheets แปลง ${c('"000777"')} → ${c('777')} ไปแล้ว ค่าข้อความต้นฉบับในคิวจึงหายถาวร (รีเฟรชภายหลังกู้ไม่ได้)

**ที่แก้ (หลักการ: “เขียนสำเร็จ” = เขียนลงแถวที่ตั้งรูปแบบข้อความแล้วเท่านั้น):**
- ${c('src/Journal.gs')} ${c('appendAuditEventsOnce_')} + ${c('prepareAuditRows_')} (ใหม่): ก่อนเขียนทุกครั้ง ตั้งรูปแบบคอลัมน์ตามชนิดข้อมูลให้ **แถวที่จะเขียน** (ไม่พึ่ง flag ปรับรูปแบบทั้งไฟล์) — ตั้งไม่ได้ = throw ${c('err.auditFormat')} **ก่อนเขียนสิ่งใด** → ${c('drainAuditQueue_')} จึงไม่ลบออกจากคิว และเหตุการณ์รอเขียนรอบถัดไปด้วยรหัส LOG-M เดิม · ครอบคลุมทุกคอลัมน์ข้อความ (รวม Entity ID เช่นใบสั่ง ${c('"004567"')})
- ${c('src/Journal.gs')} ${c('writeAuditFallback_')} (ใหม่) — ทางสำรองเมื่อคิวใช้ไม่ได้จริง: เขียนทันทีด้วยรหัสเดิมตามพฤติกรรม v1.2.2 · ถ้าตั้งรูปแบบไม่ได้ด้วย (ไม่มีคิวให้รอ) **ไม่ทิ้งเหตุการณ์**: บันทึกแถว และเก็บรหัส/ค่าเดิม/ค่าใหม่ตามต้นทางครบทุกหลักในช่อง Reason (ข้อความผสม Sheets ไม่แปลง) แล้วแจ้งผู้ใช้
- ${c('src/Code.gs')} ${c('logSheetEdit_')}: ทางสำรองใช้ ${c('writeAuditFallback_')} · หลังทางสำรองเขียนแล้ว การ drain เหตุการณ์อื่นใช้แบบไม่ล้ม (ไม่แจ้งว่า “ไม่สำเร็จ” ทั้งที่เหตุการณ์นี้ถูกบันทึกแล้ว) · เพิ่มข้อความแจ้งกรณีทางสำรองลดระดับ · ข้อความเดิม (Lock ไม่ว่าง / เขียนล้ม) คงเดิม
- ${c('src/ViewCommon.gs')} ${c('refreshAll_')}: drain ไม่ขึ้นกับผลปรับรูปแบบทั้งไฟล์อีกต่อไป (ตัวเขียนรับประกันแถวของตัวเอง) · ข้อความรีเฟรชบอกสาเหตุที่ยังค้าง (${c('__auditDrainErr')})
- ไม่เปลี่ยน: การอ่านคิวกลับเมื่อเขียนคิวแล้วได้ error (v1.2.2) · รหัส LOG-M เดิม + ข้ามรหัสที่มีแล้ว · Log ปกติจากฟอร์ม (คำสั่งจากฟอร์มรับประกันรูปแบบทั้งไฟล์ก่อนเขียนอยู่แล้วตั้งแต่ v1.2.4) · ไฟล์ติดตั้งใหม่

**ตรวจครบทุกทาง:** เขียนทันที (onEdit) · ทางสำรอง (คิวใช้ไม่ได้ / เขียนคิวแล้วได้ error) · ทางรีเฟรช · ทางคำสั่งจากฟอร์ม — ข้อ 0.1 และ R7-G1…G10 (ข้อ 3)

## 2. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- ${c('tests/run-all.js')}: เพิ่มชุด ${c('run-regressions-r7.js')} (ตรรกะตัดสินผลเหมือนเดิม)
- ไฟล์ใหม่: ${c('tests/run-regressions-r7.js')} — 10 กรณีที่สคริปต์ของผู้ตรวจไม่บังคับ: ตั้งรูปแบบล้มต่อเนื่อง (onEdit / รีเฟรช / คำสั่งจากฟอร์ม) · ทางสำรอง 3 แบบ · หลายเหตุการณ์ · Entity ID ขึ้นต้นด้วย 0 · control · ทุก fault ตรวจว่าเกิดจริง · สภาพไฟล์เข้มกว่าชุดตรวจ (คอลัมน์ข้อความทุกคอลัมน์ของ LOG_Changes เป็น General)

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.4</summary>

${'```'}diff
${testDiff}
${'```'}
</details>

## 3. ชุด r7 บน v1.2.4 → v${ver}
| กรณี | v1.2.4 | v${ver} |
|---|---|---|
`;
if (P.r7.src) {
  P.r7.src.results.forEach((x) => {
    const y = P.r7.before ? P.r7.before.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.name} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
  md += '\nR7-G10 (control) ผ่านทั้งสองรุ่นโดยตั้งใจ · R7-G3: จุดที่ฉีดความผิดพลาด (ตั้งรูปแบบ “แถวที่จะเขียน”) มีเฉพาะ v' + ver + ' — กับ v1.2.4 fault จึงไม่ถูกฉีด (นับเป็น FAIL ไม่ใช่ PASS) และในสถานการณ์นี้ v1.2.4 เขียนแถวได้ถูกต้องเพราะปรับรูปแบบทั้งไฟล์สำเร็จก่อน\n';
}
md += `
## 4. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี ${c('run-tests.js')} | ${ps(P.tests.src)} | ${ps(P.tests.dist)} |
| รอบ 1 ${c('run-regressions.js')} | ${ps(P.r1.src)} | ${ps(P.r1.dist)} |
| รอบ 2 ${c('run-regressions-r2.js')} | ${ps(P.r2.src)} | ${ps(P.r2.dist)} |
| รอบ 3 ${c('run-regressions-r3.js')} | ${ps(P.r3.src)} | ${ps(P.r3.dist)} |
| รอบ 4 ${c('run-regressions-r4.js')} | ${ps(P.r4.src)} | ${ps(P.r4.dist)} |
| รอบ 5 ${c('run-regressions-r5.js')} | ${ps(P.r5.src)} | ${ps(P.r5.dist)} |
| รอบ 6 ${c('run-regressions-r6.js')} | ${ps(P.r6.src)} | ${ps(P.r6.dist)} |
| รอบ 7 ${c('run-regressions-r7.js')} | ${ps(P.r7.src)} | ${ps(P.r7.dist)} |
| ฟอร์ม Chromium ${c('run-ui-tests.js')} | ${ps(P.ui.src)} | ${ps(P.ui.dist)} |
| ฟอร์ม Chromium รอบ 3 ${c('run-ui-tests-r3.js')} | ${ps(P.ui3.src)} | ${ps(P.ui3.dist)} |
| ฟอร์ม Chromium รอบ 4 ${c('run-ui-tests-r4.js')} | ${ps(P.ui4.src)} | ${ps(P.ui4.dist)} |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง) · ตัวเลขรวม PASS ของ run-all นับเป็น “รายชุด”
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.4 = commit ${BASE})

ไม่รวม ${c('tests/output/')} และ ${c('evidence/')} · หลักฐานของ v1.2.4 ย้ายไป ${c('evidence/history/v1.2.4/')}

${'```'}
${gitStat}
${'```'}

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M41) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — M40 (สร้างใบสั่ง) และ M41 (ประวัติการแก้ไขตรง) ทำบนสำเนา DEMO ที่ผู้ตรวจเตรียมได้ |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (บังคับให้บริการ Google ผิดพลาดจริงไม่ได้) |
| คิวถาวรใช้ไม่ได้ **และ** ตั้งรูปแบบไม่ได้พร้อมกัน | ออกแบบรองรับแบบลดระดับ | ไม่มีที่เก็บถาวรให้รอเขียนทีหลัง → บันทึกแถว (ไม่ทิ้งเหตุการณ์) แต่ช่อง Old/New อาจเสียศูนย์นำหน้า · ค่าตามต้นทางครบทุกหลักอยู่ในช่อง Reason และผู้ใช้ได้รับแจ้ง (R7-G5, R7-G7) |
| ประวัติที่ v1.2.4 เขียนเสียศูนย์ไปแล้ว | กู้คืนเองไม่ได้ | คิวถูกลบไปตั้งแต่ตอนเขียน · v1.2.4 ใช้เฉพาะ DEMO (ยังไม่อนุมัติใช้งานจริง) |

## 7. วิธีรันซ้ำ

${'```'}bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
for t in src dist; do
  node <review-kit-v1.2.4>/checks/audit-text-migration.cjs "$PWD" $t
  node <review-kit-v1.2.4>/checks/migration-format.cjs "$PWD" $t
  node <review-kit-v1.2.4>/checks/check-text-order-reference.cjs "$PWD" $t
done
node <review-kit-v1.2.1>/run-review.js "$PWD"
${'```'}
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
`;
fs.writeFileSync(path.join(ROOT, 'FIX_REPORT.md'), md);
console.log('✓ FIX_REPORT.md (' + md.split('\n').length + ' บรรทัด)');
