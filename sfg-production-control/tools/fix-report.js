/**
 * fix-report.js — สร้าง FIX_REPORT.md ของ v1.2.4 จากผลรันจริงในรอบนี้เท่านั้น
 *   อ่าน: evidence/review-kit-run/  (ชุดตรวจของผู้ตรวจที่แตกใหม่: migration-format, เลขเอกสาร 5 กรณี, baseline v1.2.1 — ก่อน v1.2.3 / หลัง v1.2.4)
 *         evidence/project-tests/  (build --check, run-all, r6 กับโค้ด v1.2.3) · tests/output/*.json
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
const rdj = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
const rdt = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch (e) { return null; } };
const c = (s) => '`' + s + '`';
const J = (x) => JSON.stringify(x);
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const ICON = { PASS: '✅ PASS', FAIL: '❌ FAIL', ERROR: '⛔ ERROR', 'NOT RUN': '⏭ NOT RUN' };
const KITS = rdj(path.join(R, 'kits.json')) || {};
const SIDES = ['before-v1.2.3', 'after-v1.2.4'];
const ex = (p) => rdt(p);
const exitTxt = (e) => (e === null || e === undefined ? '⏭ NOT RUN' : (String(e) === '0' ? '✅ ' : '❌ ') + 'exit ' + e);

function migration(side, tgt) {
  const r = rdj(path.join(R, 'migration-format', side, tgt + '.json'));
  const e = ex(path.join(R, 'migration-format', side, tgt + '.exit-code.txt'));
  if (!r) return { e, txt: '⏭ ไม่มีผล', cases: [] };
  return { e, cases: r.cases, txt: r.cases.map((k) => (k.inject ? 'อ่าน flag ล้ม' : 'ควบคุม') + ': ' + (k.pass ? 'PASS' : 'FAIL') + ' (ครั้งแรก ' + (k.first.ok ? 'สำเร็จ' : 'ไม่สำเร็จ') + ' ' + J(k.afterFirst) + ' → ลองซ้ำ ' + J(k.afterRetry) + ', fired=' + k.fired + ')').join('<br>') };
}
function doc5(side, tgt) {
  const r = rdj(path.join(R, 'doc-number-5', side, tgt + '.json'));
  const e = ex(path.join(R, 'doc-number-5', side, tgt + '.exit-code.txt'));
  if (!r) return { e, txt: '⏭ ไม่มีผล' };
  const p = r.cases.filter((k) => k.status === 'PASS').length;
  return { e, txt: p + '/' + r.cases.length + ' ผ่าน (' + r.cases.map((k) => k.id + ' ' + k.status).join(', ') + ')' };
}
function baseline(side) {
  const s = rdj(path.join(R, 'baseline-v1.2.1', side, 'latest-review-results.json'));
  const e = ex(path.join(R, 'baseline-v1.2.1', side, 'exit-code.txt'));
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
  r6: { src: T('regressions-r6-after.json'), dist: T('regressions-r6-dist.json'), before: T('regressions-r6-before-v1.2.3.json') },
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
try { gitStat = execSync("git diff --stat -M bf713ad -- src dist tests tools USER_GUIDE_TH.md README.md TEST_CASES.md DATA_DICTIONARY.md ':(exclude)tests/output'", { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { gitStat = '(อ่าน git ไม่ได้: ' + e.message + ')'; }
try { testDiff = execSync('git diff bf713ad -- tests/run-all.js', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { testDiff = '(อ่าน git ไม่ได้: ' + e.message + ')'; }

const mB = { src: migration(SIDES[0], 'src'), dist: migration(SIDES[0], 'dist') }, mA = { src: migration(SIDES[1], 'src'), dist: migration(SIDES[1], 'dist') };
const dB = { src: doc5(SIDES[0], 'src'), dist: doc5(SIDES[0], 'dist') }, dA = { src: doc5(SIDES[1], 'src'), dist: doc5(SIDES[1], 'dist') };
const bB = baseline(SIDES[0]), bA = baseline(SIDES[1]);
const k3 = KITS.reviewKitV123 || {}, k2 = KITS.docNumberKitV122 || {}, k1 = KITS.baselineKitV121 || {}, bz = KITS.baseZipV123 || {};

let md = `# FIX REPORT — SFG Production Planning & Control v${ver}

> แก้ต่อจาก v1.2.3 (commit ${c('bf713ad')}) ตาม **ผลตรวจอิสระ v1.2.3 (28 พ.ย. 2026)** — 1 จุด (P2) · สร้างจากผลรันจริงในรอบนี้ด้วย ${c('node tools/fix-report.js')} · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: ${c('evidence/review-kit-run/kit-files.sha256')}):**
>   - ${c(k3.file || 'sfg-production-v1.2.3-review-20261128.zip')} · SHA256 ${c(k3.sha256 || '-')} → ${c('checks/migration-format.cjs')}
>   - ${c(k2.file || 'sfg-production-v1.2.2-review-20261127.zip')} (อยู่ใน ${c('baseline/')} ของ ZIP ข้างบน) · SHA256 ${c(k2.sha256 || '-')} → เลขเอกสาร 5 กรณี ${c('checks/check-text-order-reference.cjs')}
>   - ${c(k1.file || 'sfg-production-v1.2.1-review-20261127.zip')} (อยู่ใน ${c('baseline/')} ของชุด v1.2.2) · SHA256 ${c(k1.sha256 || '-')} → baseline ${c('run-review.js')}
> - **โค้ดก่อนแก้:** ${c(bz.file || 'sfg-production-control-v1.2.3-review.zip')} · SHA256 ${c(bz.sha256 || '-')} (= commit ${c('bf713ad')}) · Node.js ${KITS.node || '-'}

## 0. สรุป

| สิ่งที่รัน | v1.2.3 (ก่อนแก้) | v${ver} (หลังแก้) |
|---|---|---|
| **${c('migration-format.cjs')} — src** | ${exitTxt(mB.src.e)} | ${exitTxt(mA.src.e)} |
| **${c('migration-format.cjs')} — dist** | ${exitTxt(mB.dist.e)} | ${exitTxt(mA.dist.e)} |
| ชุดเลขเอกสาร 5 กรณี (v1.2.2) — src / dist | ${exitTxt(dB.src.e)} / ${exitTxt(dB.dist.e)} | ${exitTxt(dA.src.e)} / ${exitTxt(dA.dist.e)} |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ${exitTxt(bB.e)} | ${exitTxt(bA.e)} |
| ชุดเพิ่มของ Claude ${c('run-regressions-r6.js')} | ${ps(P.r6.before)} | ${ps(P.r6.src)} |
| ชุดทดสอบของโครงการ src + dist (${c('node tests/run-all.js')}) | — | ${runAllExit === null ? '⏭ ไม่มีผล' : exitTxt(runAllExit) + ' · ' + ((/รวม: [^\n]+/.exec(runAllLog) || [''])[0])} |
| dist/ ตรงกับ src/ (${c('node tools/build.js --check')}) | — | ${parity ? (/✓ ตรงกับ src: dist\/appsscript.json/.test(parity) && !/✗/.test(parity) ? '✅ ตรงทั้ง 3 ไฟล์' : '❌ ' + parity) : '⏭ ไม่มีผล'} |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 ${c('migration-format.cjs')} รายกรณี
| เป้าหมาย | v1.2.3 | v${ver} |
|---|---|---|
| src | ${mB.src.txt} | ${mA.src.txt} |
| dist | ${mB.dist.txt} | ${mA.dist.txt} |

### 0.2 ชุดเลขเอกสาร 5 กรณี และ baseline
| ชุด | v1.2.3 | v${ver} |
|---|---|---|
| เลขเอกสาร src | ${dB.src.txt} | ${dA.src.txt} |
| เลขเอกสาร dist | ${dB.dist.txt} | ${dA.dist.txt} |
| baseline v1.2.1 | ${bB.txt} | ${bA.txt} |

## 1. ข้อค้าง P2 — อัปเกรดไฟล์เดิมแล้วคำสั่งแรกอ่าน ${c('COLUMN_FORMAT_VERSION')} ไม่สำเร็จ

**สาเหตุ:** ${c('runAction_')} เรียก ${c('ensureColumnFormats_()')} ใน ${c('try { … } catch { /* ลองใหม่ครั้งถัดไป */ }')} — เมื่ออ่าน flag ล้ม การปรับรูปแบบถูกข้ามไปทั้งหมด แต่คำสั่งยังเขียนต่อ คอลัมน์ SO ที่ยังเป็น General จึงรับ ${c('"001234"')} เป็นตัวเลข ${c('1234')} และตอบว่าสร้างสำเร็จ · การปรับรูปแบบครั้งถัดไปกู้ศูนย์ที่หายไปไม่ได้ และลองซ้ำด้วยรหัสเดิมได้ผลเดิม (1234)

**ที่แก้:**
- ${c('src/Setup.gs')} ${c('ensureColumnFormats_()')}: อ่าน flag (หรือเปิด DocumentProperties) ไม่ได้ = **ไม่รู้สถานะ → ปรับรูปแบบซ้ำ** (ทำซ้ำได้ปลอดภัย) แทนการข้าม · ปรับรูปแบบไม่สำเร็จ = throw · บันทึก flag ไม่สำเร็จไม่ถือเป็นความผิดพลาด (ครั้งถัดไปปรับซ้ำ) · เพิ่ม ${c('columnFormatsReady_()')} สำหรับเส้นทางที่ไม่ใช่คำสั่งจากฟอร์ม
- ${c('src/ActionsCore.gs')} ${c('runAction_')}: ถ้ายังรับประกันรูปแบบไม่ได้ → **หยุดก่อนเขียนข้อมูลใด ๆ** (ก่อนทำคำขอค้าง ก่อน Journal ก่อนรายการธุรกิจ) และตอบ ${c('ok:false')} “ยังบันทึกไม่ได้: ระบบเตรียมรูปแบบคอลัมน์ข้อความไม่สำเร็จ … ยังไม่มีข้อมูลใดถูกบันทึก · กดบันทึกอีกครั้งได้ (ใช้รายการเดิม ไม่เกิดรายการซ้ำ)” — ลองใหม่ด้วยรหัสเดิมจึงสร้างครั้งแรกจริง ได้ใบเดียว
- ${c('src/ViewCommon.gs')} ${c('refreshAll_')}: ทำคำขอค้าง (ข้อมูลธุรกิจ) ต่อเฉพาะเมื่อรูปแบบพร้อม — ไม่พร้อมให้เลื่อนไปครั้งถัดไป (คำขอยังค้างใน Journal) พร้อมแจ้งในข้อความรีเฟรช
- ${c('src/Code.gs')} การแก้ไขตรงในชีต: เตรียมรูปแบบก่อนเขียน Log แบบ best-effort (ไม่ทิ้งประวัติเพราะรูปแบบ)
- กรณีติดตั้งใหม่ (flag มีแล้ว) ไม่ปรับรูปแบบซ้ำ · อัปเกรดปกติ (อ่าน flag ได้) ปรับครั้งเดียวเหมือนเดิม

**หลักฐาน:** ${c('migration-format.cjs')} src/dist (ข้อ 0.1) · R6-F1…F6 (ข้อ 3) · เลขเอกสาร 5 กรณีและ baseline ยังผ่าน (ข้อ 0.2)

## 2. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- ${c('tests/run-all.js')}: เพิ่มชุด ${c('run-regressions-r6.js')} (ตรรกะตัดสินผลเหมือนเดิม)
- ไฟล์ใหม่: ${c('tests/run-regressions-r6.js')} — 6 กรณีที่สคริปต์ของผู้ตรวจไม่บังคับ: ปรับรูปแบบไม่สำเร็จ, เปิด Properties ไม่ได้, บันทึก flag ไม่ได้, รีเฟรชระหว่างรูปแบบไม่พร้อม, ไฟล์ใหม่ไม่ปรับซ้ำ · ทุก fault ตรวจว่าเกิดจริง

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.3</summary>

${'```'}diff
${testDiff}
${'```'}
</details>

## 3. ชุด r6 บน v1.2.3 → v${ver}
| กรณี | v1.2.3 | v${ver} |
|---|---|---|
`;
if (P.r6.src) {
  P.r6.src.results.forEach((x) => {
    const y = P.r6.before ? P.r6.before.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.name} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
  md += '\nR6-F4 และ R6-F6 ผ่านทั้งสองรุ่นโดยตั้งใจ (F4: v1.2.3 ปรับรูปแบบเสร็จก่อนบันทึก flag ล้ม · F6: control ไฟล์ติดตั้งใหม่)\n';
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
| ฟอร์ม Chromium ${c('run-ui-tests.js')} | ${ps(P.ui.src)} | ${ps(P.ui.dist)} |
| ฟอร์ม Chromium รอบ 3 ${c('run-ui-tests-r3.js')} | ${ps(P.ui3.src)} | ${ps(P.ui3.dist)} |
| ฟอร์ม Chromium รอบ 4 ${c('run-ui-tests-r4.js')} | ${ps(P.ui4.src)} | ${ps(P.ui4.dist)} |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.3 = commit bf713ad)

ไม่รวม ${c('tests/output/')} และ ${c('evidence/')} · หลักฐานของ v1.2.3 ย้ายไป ${c('evidence/history/v1.2.3/')}

${'```'}
${gitStat}
${'```'}

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M40) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — ชีต DEMO ที่ผู้ตรวจเตรียมไว้ใช้ทดสอบได้ |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (บังคับให้บริการ Google ผิดพลาดจริงไม่ได้) |
| ไฟล์อัปเกรดที่คอลัมน์ข้อความยังไม่เป็น ${c('@')} | ออกแบบรองรับ | คำสั่งแรกปรับรูปแบบ (หรือหยุดก่อนเขียน) · ค่าที่เสียศูนย์ไปก่อนอัปเกรดต้องแก้เอง |

## 7. วิธีรันซ้ำ

${'```'}bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
node <review-kit-v1.2.3>/checks/migration-format.cjs "$PWD" src && node <review-kit-v1.2.3>/checks/migration-format.cjs "$PWD" dist
node <review-kit-v1.2.2>/checks/check-text-order-reference.cjs "$PWD" src && node <review-kit-v1.2.2>/checks/check-text-order-reference.cjs "$PWD" dist
node <review-kit-v1.2.1>/run-review.js "$PWD"
${'```'}
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
`;
fs.writeFileSync(path.join(ROOT, 'FIX_REPORT.md'), md);
console.log('✓ FIX_REPORT.md (' + md.split('\n').length + ' บรรทัด)');
