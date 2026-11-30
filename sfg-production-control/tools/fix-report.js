/**
 * fix-report.js — สร้าง FIX_REPORT.md ของ v1.2.6 จากผลรันจริงในรอบนี้เท่านั้น
 *   อ่าน: evidence/review-kit-run/  (ชุดตรวจของผู้ตรวจที่แตกใหม่: audit-fallback-recovery, audit-text-migration, migration-format,
 *                                     เลขเอกสาร 5 กรณี, baseline v1.2.1 — ก่อนแก้ v1.2.5 / หลังแก้ v1.2.6)
 *         evidence/project-tests/  (build --check, run-all, r7/r8 กับโค้ด v1.2.5) · tests/output/*.json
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
const BASE = 'e5906d6';
const rdj = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
const rdt = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch (e) { return null; } };
const c = (s) => '`' + s + '`';
const J = (x) => JSON.stringify(x);
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const ICON = { PASS: '✅ PASS', FAIL: '❌ FAIL', ERROR: '⛔ ERROR', 'NOT RUN': '⏭ NOT RUN' };
const KITS = rdj(path.join(R, 'kits.json')) || {};
const SIDES = ['before-v1.2.5', 'after-v' + ver];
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
function fallback(side, tgt) {
  const r = rdj(path.join(R, 'audit-fallback-recovery', side, tgt + '.json'));
  const e = rdt(path.join(R, 'audit-fallback-recovery', side, tgt + '.exit-code.txt'));
  if (!r) return { e, txt: '⏭ ไม่มีผล', n: '-' };
  const trip = (x) => J(x.entityId) + ' / ' + J(x.oldValue) + ' / ' + J(x.newValue);
  return {
    e, n: r.cases.filter((k) => k.pass).length + '/' + r.cases.length,
    txt: r.cases.map((k) => k.name + ': **' + (k.pass ? 'PASS' : 'FAIL') + '** · fault ' + J(k.fault) +
      ' · หลังรีเฟรช 2 ครั้ง ' + ((k.after[1] || { rows: [] }).rows.map(trip).join(', ') || '—') + ' แถว ' + (k.after[1] || { rows: [] }).rows.length + ' คิว ' + ((k.after[1] || { pending: [] }).pending.length)).join('<br>')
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
  r7: { src: T('regressions-r7-after.json'), dist: T('regressions-r7-dist.json'), before: T('regressions-r7-before-v1.2.5.json') },
  r8: { src: T('regressions-r8-after.json'), dist: T('regressions-r8-dist.json'), before: T('regressions-r8-before-v1.2.5.json') },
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

const fB = { src: fallback(SIDES[0], 'src'), dist: fallback(SIDES[0], 'dist') }, fA = { src: fallback(SIDES[1], 'src'), dist: fallback(SIDES[1], 'dist') };
const aB = { src: audit(SIDES[0], 'src'), dist: audit(SIDES[0], 'dist') }, aA = { src: audit(SIDES[1], 'src'), dist: audit(SIDES[1], 'dist') };
const mB = { src: migration(SIDES[0], 'src'), dist: migration(SIDES[0], 'dist') }, mA = { src: migration(SIDES[1], 'src'), dist: migration(SIDES[1], 'dist') };
const dB = { src: doc5(SIDES[0], 'src'), dist: doc5(SIDES[0], 'dist') }, dA = { src: doc5(SIDES[1], 'src'), dist: doc5(SIDES[1], 'dist') };
const bB = baseline(SIDES[0]), bA = baseline(SIDES[1]);
const k5 = KITS.reviewKitV125 || {}, k1 = KITS.baselineKitV121 || {}, bz = KITS.baseZipV125 || {};

let md = `# FIX REPORT — SFG Production Planning & Control v${ver}

> แก้ต่อจาก v1.2.5 (commit ${c(BASE)}) ตาม **ผลตรวจอิสระ v1.2.5 (30 พ.ย. 2026)** — 1 จุด (P2) · สร้างจากผลรันจริงในรอบนี้ด้วย ${c('node tools/fix-report.js')} · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: ${c('evidence/review-kit-run/kit-files.sha256')}):**
>   - ${c(k5.file || 'sfg-production-v1.2.5-review-20261130.zip')} · SHA256 ${c(k5.sha256 || '-')} → ${c('checks/audit-fallback-recovery.cjs')} (ใหม่) · ${c('checks/audit-text-migration.cjs')} · ${c('checks/migration-format.cjs')} · ${c('checks/check-text-order-reference.cjs')} (เลขเอกสาร 5 กรณี) — รันตาม README ของชุดนี้
>   - baseline: ${c(k1.file || 'sfg-production-v1.2.1-review-20261127.zip')} · SHA256 ${c(k1.sha256 || '-')} (ซ้อนใน ${c('baseline/')} ของชุด v1.2.4 → v1.2.3 → v1.2.2 → v1.2.1 ที่อยู่ใน ZIP ข้างบน) → ${c('run-review.js')}
> - **โค้ดก่อนแก้:** ${c(bz.file || 'sfg-production-control-v1.2.5-review.zip')} · SHA256 ${c(bz.sha256 || '-')} (= commit ${c(BASE)} ที่ส่งตรวจรอบก่อน) · Node.js ${KITS.node || '-'}

## 0. สรุป

| สิ่งที่รัน | v1.2.5 (ก่อนแก้) | v${ver} (หลังแก้) |
|---|---|---|
| **${c('audit-fallback-recovery.cjs')} — src** | ${exitTxt(fB.src.e)} (${fB.src.n}) | ${exitTxt(fA.src.e)} (${fA.src.n}) |
| **${c('audit-fallback-recovery.cjs')} — dist** | ${exitTxt(fB.dist.e)} (${fB.dist.n}) | ${exitTxt(fA.dist.e)} (${fA.dist.n}) |
| ${c('audit-text-migration.cjs')} — src / dist | ${exitTxt(aB.src.e)} (${aB.src.n}) / ${exitTxt(aB.dist.e)} (${aB.dist.n}) | ${exitTxt(aA.src.e)} (${aA.src.n}) / ${exitTxt(aA.dist.e)} (${aA.dist.n}) |
| ${c('migration-format.cjs')} — src / dist | ${exitTxt(mB.src.e)} / ${exitTxt(mB.dist.e)} | ${exitTxt(mA.src.e)} / ${exitTxt(mA.dist.e)} |
| เลขเอกสาร 5 กรณี — src / dist | ${exitTxt(dB.src.e)} / ${exitTxt(dB.dist.e)} | ${exitTxt(dA.src.e)} / ${exitTxt(dA.dist.e)} |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ${exitTxt(bB.e)} | ${exitTxt(bA.e)} |
| ชุดเพิ่มของ Claude ${c('run-regressions-r8.js')} (ใหม่) | ${ps(P.r8.before)} | ${ps(P.r8.src)} |
| ชุดเพิ่มของ Claude ${c('run-regressions-r7.js')} (G5/G7 ตรวจช่องหลักหลังซ่อม) | ${ps(P.r7.before)} | ${ps(P.r7.src)} |
| ชุดทดสอบของโครงการ src + dist (${c('node tests/run-all.js')} รวม Chromium) | — | ${runAllExit === null ? '⏭ ไม่มีผล' : exitTxt(runAllExit) + ' · ' + ((/รวม: [^\n]+/.exec(runAllLog) || [''])[0])} |
| dist/ ตรงกับ src/ (${c('node tools/build.js --check')}) | — | ${parity ? (/✓ ตรงกับ src: dist\/appsscript.json/.test(parity) && !/✗/.test(parity) ? '✅ ตรงทั้ง 3 ไฟล์' : '❌ ' + parity) : '⏭ ไม่มีผล'} |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 ${c('audit-fallback-recovery.cjs')} รายกรณี (ค่าดิบ Entity ID / Old / New หลังคืนบริการและรีเฟรช 2 ครั้ง: ${c('"004567"')} = ข้อความ · ${c('4567')} = ตัวเลข)
| เป้าหมาย | v1.2.5 | v${ver} |
|---|---|---|
| src | ${fB.src.txt} | ${fA.src.txt} |
| dist | ${fB.dist.txt} | ${fA.dist.txt} |

### 0.2 ชุดเดิมของผู้ตรวจ
| ชุด | v1.2.5 | v${ver} |
|---|---|---|
| audit-text-migration src | ${aB.src.txt} | ${aA.src.txt} |
| audit-text-migration dist | ${aB.dist.txt} | ${aA.dist.txt} |
| migration-format src | ${mB.src.txt} | ${mA.src.txt} |
| migration-format dist | ${mB.dist.txt} | ${mA.dist.txt} |
| เลขเอกสาร src | ${dB.src.txt} | ${dA.src.txt} |
| เลขเอกสาร dist | ${dB.dist.txt} | ${dA.dist.txt} |
| baseline v1.2.1 | ${bB.txt} | ${bA.txt} |

## 1. P2 — ทางสำรองของประวัติ: ช่องหลักไม่ถูกซ่อมหลังบริการกลับมา

**สาเหตุ:** เมื่อคิวใช้ไม่ได้ (หรือบันทึกแล้วยืนยันไม่ได้) **พร้อมกับ** ตั้งรูปแบบ LOG_Changes ไม่ได้ ${c('writeAuditFallback_')} (v1.2.5) บันทึกแถวด้วย ${c('unformatted')} และเก็บค่าตามต้นทางเป็นข้อความใน Reason เท่านั้น — ไม่มีขั้นใดนำค่านั้นกลับไปใส่ช่อง Entity ID / Old / New · กรณีคิวบันทึกจริงแต่ยืนยันไม่ได้ ${c('appendAuditEventsOnce_')} ข้ามรหัสที่มีแถวแล้ว ${c('drainAuditQueue_')} จึงลบสำเนาในคิวทั้งที่ช่องหลักยังเป็นตัวเลข · R7-G5/G7 เดิมตรวจแค่ Reason กับจำนวนแถว จึงผ่าน

**ที่แก้ (หลักการ: แถวลดระดับเป็นที่เก็บถาวรของข้อมูลกู้คืน และถูกซ่อมเมื่อบริการกลับมา):**
- ${c('src/Journal.gs')} ${c('writeAuditFallback_')}: ต่อท้าย Reason ด้วย ${c('[[SFG-RAW]]')} + JSON ค่าตามต้นทาง ${c('{id, r, e, f, o, n}')} (รหัส LOG-M · Reason เดิม · รหัส · ฟิลด์ · ค่าเดิม · ค่าใหม่) — ข้อความผสม Sheets ไม่แปลง และอยู่ในแถวเดียวกับเหตุการณ์ (ไม่พึ่งคิวที่ใช้ไม่ได้)
- ${c('src/Journal.gs')} ${c('repairDegradedAuditRows_')} / ${c('degradedAuditRows_')} / ${c('auditRawOf_')} (ใหม่): ค้นช่วงท้าย ${c('AUDIT_REPAIR_TAIL')} = 500 แถว (อ่านเฉพาะคอลัมน์ Reason) → ต่อแถว: ตั้งรูปแบบแถว (ล้ม = throw auditFormat — ข้อมูลกู้คืนยังอยู่) → เขียน Entity ID / Field / Old / New ตามต้นทาง → **อ่านกลับเทียบทุกตัวอักษร** → ตรงแล้วจึงคืน Reason เดิม + หมายเหตุว่าซ่อมแล้ว (ทิ้งข้อมูลกู้คืน) · ยังไม่ตรง = เก็บไว้ลองรอบหน้า · ข้อมูลกู้คืนเสีย/รหัสไม่ตรงแถว = ไม่แตะ · ค่าของผู้ใช้ที่มีข้อความเหมือน tag ก็ยังอ่านถูก (ลองทุกตำแหน่งจนได้ JSON สมบูรณ์)
- ${c('drainAuditQueue_')}: ซ่อมก่อนเสมอ แล้วจึงเขียน/ลบคิว — ซ่อมไม่ได้ = throw ก่อนลบคิว (สำเนาในคิวของเหตุการณ์เดียวกันยังอยู่) · ครอบคลุมทุกเส้นทางที่ drain: รีเฟรช · คำสั่งจากฟอร์ม · แก้ไขตรงครั้งถัดไป
- ${c('src/ViewCommon.gs')} ข้อความรีเฟรชแจ้ง “ซ่อมค่าข้อความของประวัติที่บันทึกแบบลดระดับ … รายการ” · ${c('src/Code.gs')} ข้อความแจ้งตอนบันทึกแบบลดระดับบอกว่าจะซ่อมให้เอง · เมนูตรวจความถูกต้องแสดงแถวที่ยังรอซ่อม
- ไม่เปลี่ยน: ทางปกติ / ทางคิว / ทางสำรองที่ตั้งรูปแบบได้ · รหัส LOG-M · จำนวนแถว · เวลา/ผู้แก้ของแถว

**จุดจำลองความผิดพลาด:** ไม่เปลี่ยน — ชุดตรวจของผู้ตรวจยังทำให้คิวและการตั้งรูปแบบล้มจริงในช่วงรับเหตุการณ์ (ข้อ 0.1 แสดงตัวนับ fault ทุกกรณี) และตรวจค่าดิบสามช่องหลังรีเฟรชสองครั้งตามเดิม

## 2. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- ${c('tests/run-regressions-r7.js')}: R7-G5 / G7 ตรวจเพิ่ม (เข้มขึ้น ไม่ได้ผ่อนเกณฑ์) — หลังรีเฟรช Entity ID / Old / New ต้องเป็นข้อความตรงทุกหลัก และไม่เหลือข้อมูลกู้คืน
- ไฟล์ใหม่: ${c('tests/run-regressions-r8.js')} — 9 กรณี: ซ่อมไม่ได้ต้องเก็บข้อมูลกู้คืน · สำเนาในคิวไม่ถูกลบก่อนซ่อมได้ · ซ่อมผ่านคำสั่งจากฟอร์ม / แก้ไขตรงครั้งถัดไป · หลายแถว · ข้อมูลกู้คืนเสีย · เมนูตรวจ · control · ค่าที่มีข้อความเหมือน tag
- ${c('tests/run-all.js')}: เพิ่มชุด ${c('run-regressions-r8.js')} (ตรรกะตัดสินผลเหมือนเดิม)

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.5</summary>

${'```'}diff
${testDiff}
${'```'}
</details>

## 3. ชุด r8 และ r7 บน v1.2.5 → v${ver}
| กรณี | v1.2.5 | v${ver} |
|---|---|---|
`;
for (const key of ['r8', 'r7']) {
  if (!P[key].src) continue;
  P[key].src.results.forEach((x) => {
    const y = P[key].before ? P[key].before.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.name} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
}
md += '\nR8-H6 (ข้อมูลกู้คืนเสีย → ไม่แตะ) และ R8-H8 (control) ผ่านกับ v1.2.5 โดยตั้งใจ เพราะ v1.2.5 ไม่มีขั้นซ่อมจึงไม่แตะแถวใด · R7 ข้ออื่นผ่านทั้งสองรุ่น\n';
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
| รอบ 8 ${c('run-regressions-r8.js')} | ${ps(P.r8.src)} | ${ps(P.r8.dist)} |
| ฟอร์ม Chromium ${c('run-ui-tests.js')} | ${ps(P.ui.src)} | ${ps(P.ui.dist)} |
| ฟอร์ม Chromium รอบ 3 ${c('run-ui-tests-r3.js')} | ${ps(P.ui3.src)} | ${ps(P.ui3.dist)} |
| ฟอร์ม Chromium รอบ 4 ${c('run-ui-tests-r4.js')} | ${ps(P.ui4.src)} | ${ps(P.ui4.dist)} |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง) · ตัวเลขรวม PASS ของ run-all นับเป็น “รายชุด”
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.5 = commit ${BASE})

ไม่รวม ${c('tests/output/')} และ ${c('evidence/')} · หลักฐานของ v1.2.5 ย้ายไป ${c('evidence/history/v1.2.5/')}

${'```'}
${gitStat}
${'```'}

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M41) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — M40 (สร้างใบสั่ง) และ M41 (ประวัติการแก้ไขตรง) ทำบนสำเนา DEMO ที่ผู้ตรวจเตรียมได้ |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (บังคับให้บริการ Google ผิดพลาดจริงไม่ได้) |
| แถวที่ v1.2.5 บันทึกแบบลดระดับ | ซ่อมเองไม่ได้ | ไม่มีข้อมูลกู้คืนแบบ JSON (ค่าจริงยังอ่านได้จากข้อความใน Reason) · v1.2.5 ใช้เฉพาะ DEMO |
| ช่วงค้นแถวรอซ่อม | 500 แถวท้าย LOG_Changes | แถวลดระดับเกิดได้เฉพาะช่วงที่ตั้งรูปแบบ LOG_Changes ไม่ได้ (คำสั่งจากฟอร์มก็บันทึกไม่ได้ในช่วงนั้น) และทุกเส้นทางที่เขียน LOG_Changes ซ่อมก่อนเขียนแถวของตัวเอง → แถวรอซ่อมอยู่ท้ายตารางเสมอ |
| เขียนซ่อมแล้วอ่านกลับไม่ตรง | เก็บข้อมูลกู้คืนไว้ | ไม่ทิ้งข้อมูลกู้คืนจนกว่าจะอ่านกลับได้ตรงทุกตัวอักษร (ลองใหม่ทุกครั้งที่ drain) |

## 7. วิธีรันซ้ำ

${'```'}bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
for t in src dist; do
  node <review-kit-v1.2.5>/checks/audit-fallback-recovery.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/audit-text-migration.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/migration-format.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/check-text-order-reference.cjs "$PWD" $t
done
node <review-kit-v1.2.1>/run-review.js "$PWD"
${'```'}
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
`;
fs.writeFileSync(path.join(ROOT, 'FIX_REPORT.md'), md);
console.log('✓ FIX_REPORT.md (' + md.split('\n').length + ' บรรทัด)');
