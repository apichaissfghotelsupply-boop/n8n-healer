/**
 * fix-report.js — สร้าง FIX_REPORT.md ของ v1.2.3 จากผลรันจริงในรอบนี้เท่านั้น
 *   อ่าน: evidence/review-kit-run/{before-v1.2.2,after-v1.2.3}/  (ชุดตรวจจริงล่าสุดที่มีในเซสชัน = v1.2.1 ของผู้ตรวจ — ใช้ตรวจว่าไม่ถอยหลัง)
 *         evidence/project-tests/                               (log ของ build --check, run-all, r5 กับโค้ด v1.2.2)
 *         tests/output/*.json                                    (ผลชุดทดสอบของโครงการจากการรันครั้งนี้)
 *   ชุดตรวจของผู้ตรวจรอบนี้ (แนบกับผลตรวจ v1.2.2) ยังไม่ได้รับไฟล์ → รายงานเป็น NOT RUN
 * ขั้นตอนเก็บหลักฐานอยู่ใน evidence/README.md · รายงานรอบก่อนอยู่ที่ evidence/history/
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const EV = path.join(ROOT, 'evidence');
const OUT = path.join(ROOT, 'tests', 'output');
const rdj = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
const rdt = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch (e) { return null; } };
const c = (s) => '`' + s + '`';
const J = (x) => JSON.stringify(x);
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const ICON = { PASS: '✅ PASS', FAIL: '❌ FAIL', ERROR: '⛔ ERROR', 'NOT RUN': '⏭ NOT RUN' };

const KR = path.join(EV, 'review-kit-run');
const KIT = {
  before: { res: rdj(path.join(KR, 'before-v1.2.2', 'latest-review-results.json')), exit: rdt(path.join(KR, 'before-v1.2.2', 'exit-code.txt')) },
  after: { res: rdj(path.join(KR, 'after-v1.2.3', 'latest-review-results.json')), exit: rdt(path.join(KR, 'after-v1.2.3', 'exit-code.txt')) }
};
const KINFO = rdj(path.join(KR, 'kit-info.json')) || {};
const A = KIT.after.res, B = KIT.before.res;
const exitTxt = (e) => (e === null || e === undefined ? '⏭ NOT RUN' : (String(e) === '0' ? '✅ ' : '❌ ') + 'exit ' + e);
function kitDetail(res) {
  if (!res || !res.suites) return '-';
  return res.suites.map((x) => {
    const r = x.results || {};
    let d = '';
    if (x.name === 'baseline-review-kit') d = ' (' + (r.suites || []).filter((z) => z.exitCode === 0).length + '/' + (r.suites || []).length + ' ชุดย่อย)';
    if (x.name === 'request-identity-followup') d = ' (' + (r.results || []).map((z) => z.id + ' ' + z.status).join(', ') + ')';
    if (x.name === 'audit-queue-ack-followup') d = ' (' + (r.cases || []).map((z) => z.mode + ' ' + z.status).join(', ') + ')';
    return c(x.name) + ' ' + x.status + d;
  }).join('<br>');
}

const T = (f) => rdj(path.join(OUT, f));
const P = {
  tests: { src: T('test-results.json'), dist: T('test-results-dist.json') },
  r1: { src: T('regressions-after.json'), dist: T('regressions-dist.json') },
  r2: { src: T('regressions-r2-after.json'), dist: T('regressions-r2-dist.json') },
  r3: { src: T('regressions-r3-after.json'), dist: T('regressions-r3-dist.json') },
  r4: { src: T('regressions-r4-after.json'), dist: T('regressions-r4-dist.json') },
  r5: { src: T('regressions-r5-after.json'), dist: T('regressions-r5-dist.json'), before: T('regressions-r5-before-v1.2.2.json') },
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
try { gitStat = execSync("git diff --stat -M 22907e7 -- src dist tests tools USER_GUIDE_TH.md README.md TEST_CASES.md DATA_DICTIONARY.md ':(exclude)tests/output'", { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { gitStat = '(อ่าน git ไม่ได้: ' + e.message + ')'; }
try { testDiff = execSync('git diff 22907e7 -- tests/run-regressions-r3.js tests/run-regressions-r4.js tests/run-all.js', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { testDiff = '(อ่าน git ไม่ได้: ' + e.message + ')'; }

let md = `# FIX REPORT — SFG Production Planning & Control v${ver}

> แก้ต่อจาก v1.2.2 ตาม **ผลตรวจ v1.2.2** (2 จุดเรื่องเลขเอกสาร) · สร้างจากผลรันจริงในรอบนี้ด้วย ${c('node tools/fix-report.js')} · รายงานรอบก่อน: [evidence/history/](evidence/history/)

## ⚠ สถานะชุดตรวจของผู้ตรวจรอบนี้ — NOT RUN

ZIP ชุดตรวจและรายงานที่แนบกับผลตรวจ v1.2.2 **ยังไม่มาถึงเซสชันพัฒนา** (ลิงก์เป็นคลังไฟล์ของ chatgpt.com ซึ่งต้องล็อกอิน และไฟล์ยังไม่ได้ขึ้นโฟลเดอร์ 2 ใน Drive — ตรวจล่าสุดก่อนสร้างรายงานนี้)
- การแก้ทั้งสองจุดทำจาก **คำอธิบายในผลตรวจ** และพิสูจน์ด้วย ${c('tests/run-regressions-r5.js')} ที่ Claude เขียนจากคำอธิบายนั้น — **ไม่ใช่ชุดตรวจของผู้ตรวจ และไม่ใช้แทน**
- เมื่อได้รับไฟล์ จะรันชุดตรวจของผู้ตรวจกับ v${ver} และรายงานผลตามจริง (รวมกรณีที่ยังไม่ผ่าน)
- ชุดตรวจจริงล่าสุดที่มีในเซสชัน (${c(KINFO.kitZip || 'sfg-production-v1.2.1-review-20261127.zip')} · SHA256 ${c(KINFO.kitSha256 || '-')}) รันกับทั้ง v1.2.2 และ v${ver} เพื่อยืนยันว่า **ไม่มีอะไรถอยหลัง**

## 0. สรุป

| รายการ | ก่อนแก้ (v1.2.2) | หลังแก้ (v${ver}) |
|---|---|---|
| **ชุดตรวจของผู้ตรวจรอบนี้** (แนบกับผลตรวจ v1.2.2) | ⏭ NOT RUN (ไม่ได้รับไฟล์) | ⏭ **NOT RUN** (ไม่ได้รับไฟล์) |
| ชุดตรวจจริง v1.2.1 ${c('run-review.js')} (ตรวจว่าไม่ถอยหลัง) | ${exitTxt(KIT.before.exit)}${B && B.summary ? ' · ' + J(B.summary) : ''} | ${exitTxt(KIT.after.exit)}${A && A.summary ? ' · ' + J(A.summary) : ''} |
| ชุดเลขเอกสารของ Claude ${c('run-regressions-r5.js')} (จากคำอธิบาย) | ${ps(P.r5.before)} | ${ps(P.r5.src)} |
| ชุดทดสอบของโครงการ src + dist (${c('node tests/run-all.js')}) | — | ${runAllExit === null ? '⏭ ไม่มีผล' : exitTxt(runAllExit) + ' · ' + ((/รวม: [^\n]+/.exec(runAllLog) || [''])[0])} |
| dist/ ตรงกับ src/ (${c('node tools/build.js --check')}) | — | ${parity ? (/✓ ตรงกับ src: dist\/appsscript.json/.test(parity) && !/✗/.test(parity) ? '✅ ตรงทั้ง 3 ไฟล์' : '❌ ' + parity) : '⏭ ไม่มีผล'} |
| **Google Sheets จริง** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

รายละเอียดชุดตรวจจริง v1.2.1 · ก่อน: ${kitDetail(B)}<br>หลัง: ${kitDetail(A)}

## 1. จุดที่ 1 (ควรแก้ก่อน pilot) — ตอบว่าบันทึกสำเร็จทั้งที่ใบสั่งที่สองยังไม่ได้แก้

**สาเหตุ:** ลายนิ้วมือคำขอ (v2) แปลงข้อความที่หน้าตาเป็นตัวเลขทุกแบบเป็นตัวเลข — PDN ${c('"12345.10"')} และ ${c('"12345.1"')} กลายเป็น ${c('12345.1')} เท่ากัน → คำขอแก้หมายเหตุสองใบด้วยรหัสเดิมได้ลายนิ้วมือเดียวกัน → ระบบตอบ “บันทึกครบแล้ว (กันบันทึกซ้ำ)” ให้ใบที่สองที่ยังไม่ได้แก้

**ที่แก้ (${c('src/Journal.gs')}):** ลายนิ้วมือรูปแบบ **${c('v3:')}**
- ข้อความตัวเลขเปลี่ยนเป็นตัวเลขเฉพาะเมื่อเป็น **รูปแบบมาตรฐาน** ของตัวเลขนั้น (${c('String(Number(s)) === s')}) เช่น ${c('"100"')} = ${c('100')}, ${c('"12.5"')} = ${c('12.5')} — รูปแบบอื่นคงเป็นข้อความ: ${c('"12345.10"')} ≠ ${c('"12345.1"')}, ${c('"1.0"')} ≠ ${c('"1"')} (เลขเอกสารคนละเลขจึงไม่ถูกรวม)
- กติกาอื่นคงเดิม: trim · null = ค่าว่าง · ไม่ส่งฟิลด์ ≠ ส่งค่าว่าง/false · เรียงชื่อฟิลด์ · ไม่นับ requestId / cardJobId
- **ลายนิ้วมือรุ่นก่อน** (${c('v1:')} ของ v1.2.1 และ ${c('v2:')} ของ v1.2.2 ใน Journal หรือ cache) = legacy → ไม่บันทึก ไม่ตอบสำเร็จ (เกิดได้เฉพาะคำขอที่ส่งซ้ำข้ามการอัปเกรด)

**หลักฐาน:** R5-ID1 (รหัสเดิมกับใบที่สอง → conflict ใบที่สองไม่ถูกแก้ · รหัสใหม่บันทึกได้) · R5-ID2 (เทียบลายนิ้วมือ) · ชุดตรวจจริง v1.2.1 ยังผ่าน (FP-OMITTED-VS-CLEAR, B1/B2/B3 ใน baseline)

## 2. จุดที่ 2 — เลข SO เสียศูนย์นำหน้า

**สาเหตุ:** Setup ใส่รูปแบบข้อความล้วน ${c('@')} ให้เฉพาะคอลัมน์ชนิด id / ref / time / json แต่ ${c('Sales Order Ref')} เป็นชนิด ${c('text')} → Google Sheets (และตัวจำลอง) แปลง ${c('"001234"')} เป็นตัวเลข ${c('1234')}

**ที่แก้:**
- ${c('src/Setup.gs')}: คอลัมน์ชนิด **text** เป็นรูปแบบ ${c('@')} ด้วย (เลขอ้างอิง ชื่อ หมายเหตุ เหตุผล ฯลฯ ไม่ถูกแปลงเป็นตัวเลข/วันที่/TRUE) · รวมเป็นตัวช่วยเดียว ${c('columnFormat_')} / ${c('applyColumnFormats_')}
- ${c('src/Repo.gs')}: แถวที่ระบบเพิ่มใหม่เมื่อแถวว่างหมด (${c('growRows_')}) ได้รูปแบบคอลัมน์เดียวกัน
- ${c('src/ActionsCore.gs')} + ${c('src/Setup.gs')}: ไฟล์ที่อัปเกรดแล้ว **ยังไม่รัน Setup** → ${c('ensureColumnFormats_()')} ปรับรูปแบบทุกตารางครั้งเดียวก่อนคำสั่งแรกเขียนข้อมูล (ภายใต้ Lock · Document Property ${c('COLUMN_FORMAT_VERSION')}) — เปลี่ยนเฉพาะรูปแบบ ไม่แก้ค่าเดิม
- ข้อจำกัด: เลขที่บันทึกไว้ก่อนอัปเกรดและเสียศูนย์ไปแล้ว ระบบกู้คืนเองไม่ได้ (คู่มือให้แก้ผ่านเมนูแก้ไขใบสั่งผลิต) · ต้องทวนบนชีต DEMO จริง (M38)

**หลักฐาน:** R5-TXT1 (หลัง Setup: 001234 / 000777 เป็นข้อความ) · R5-TXT2 (ไฟล์อัปเกรดที่ยังไม่รัน Setup) · R5-TXT3 (แถวที่เพิ่มใหม่) · R5-TXT4 (control: PDN 00123)

## 3. ชุด r5 บน v1.2.2 → v${ver} (เขียนจากคำอธิบายของผู้ตรวจ — พิสูจน์ว่าทำซ้ำปัญหาได้และแก้แล้ว)
| กรณี | v1.2.2 | v${ver} |
|---|---|---|
`;
if (P.r5.src) {
  P.r5.src.results.forEach((x) => {
    const y = P.r5.before ? P.r5.before.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.name} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
  md += '\nR5-TXT4 ผ่านทั้งสองรุ่นโดยตั้งใจ (control: PDN เป็นชนิด id ซึ่งมีรูปแบบข้อความอยู่แล้ว) · ข้อ “001234 ≠ 1234” ใน R5-ID2 ผ่านอยู่แล้วบน v1.2.2 เพราะรูปแบบมีศูนย์นำหน้าไม่ถูกแปลง\n';
}
md += `
## 4. การเปลี่ยนไฟล์ทดสอบ (พร้อมเหตุผล)
- ${c('tests/run-regressions-r3.js')} R3-L3 และ ${c('tests/run-regressions-r4.js')} R4-F2: เดิมตรวจรูปแบบ ${c('^v2:')} ตายตัว → ตรวจกับ ${c('FP_VERSION')} ของระบบ (รุ่นปัจจุบัน = ${c('v3')}) เพราะ **ตั้งใจเปลี่ยนรุ่นรูปแบบ** · ผลทางธุรกิจที่คาดหวังเหมือนเดิม
- ${c('tests/run-all.js')}: เพิ่มชุด ${c('run-regressions-r5.js')}
- ไฟล์ใหม่: ${c('tests/run-regressions-r5.js')} (6 กรณี — เขียนจากคำอธิบายในผลตรวจ v1.2.2)
- ชุดตรวจของผู้ตรวจ: ไม่ได้แก้ไฟล์ใด (SHA256 ทุกไฟล์ก่อนรัน: ${c('evidence/review-kit-run/kit-files.sha256')})

<details><summary>diff ของไฟล์ทดสอบเดิมที่เปลี่ยน เทียบ v1.2.2 (commit 22907e7)</summary>

${'```'}diff
${testDiff}
${'```'}
</details>

## 5. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี ${c('run-tests.js')} | ${ps(P.tests.src)} | ${ps(P.tests.dist)} |
| ทำซ้ำปัญหารอบ 1 ${c('run-regressions.js')} | ${ps(P.r1.src)} | ${ps(P.r1.dist)} |
| ทำซ้ำปัญหารอบ 2 ${c('run-regressions-r2.js')} | ${ps(P.r2.src)} | ${ps(P.r2.dist)} |
| ชุดเพิ่มรอบ 3 ${c('run-regressions-r3.js')} | ${ps(P.r3.src)} | ${ps(P.r3.dist)} |
| ชุดเพิ่มรอบ 4 ${c('run-regressions-r4.js')} | ${ps(P.r4.src)} | ${ps(P.r4.dist)} |
| ชุดเลขเอกสารรอบ 5 ${c('run-regressions-r5.js')} | ${ps(P.r5.src)} | ${ps(P.r5.dist)} |
| ฟอร์ม Chromium ${c('run-ui-tests.js')} | ${ps(P.ui.src)} | ${ps(P.ui.dist)} |
| ฟอร์ม Chromium รอบ 3 ${c('run-ui-tests-r3.js')} | ${ps(P.ui3.src)} | ${ps(P.ui3.dist)} |
| ฟอร์ม Chromium รอบ 4 ${c('run-ui-tests-r4.js')} | ${ps(P.ui4.src)} | ${ps(P.ui4.dist)} |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด r3–r5 / ui-r3 / ui-r4 เป็นชุดที่ Claude เขียนเพิ่ม — **ไม่ใช้แทนชุดตรวจของผู้ตรวจ**

## 6. ไฟล์ที่เปลี่ยน (เทียบ v1.2.2 = commit 22907e7)

ไม่รวม ${c('tests/output/')} และ ${c('evidence/')} · หลักฐานและรายงานของ v1.2.2 ย้ายไป ${c('evidence/history/v1.2.2/')}

${'```'}
${gitStat}
${'```'}

## 7. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| **ชุดตรวจของผู้ตรวจที่แนบกับผลตรวจ v1.2.2** | ⏭ **NOT RUN** | ยังไม่ได้รับไฟล์ — วาง ZIP ในโฟลเดอร์ 2 หรือแนบในแชท แล้วจะรันและรายงานผลตามจริง |
| ติดตั้งและทดสอบบน Google Sheets จริง | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ · DEMO ตาม TEST_CASES.md ส่วน C (M30–M39) และ DEMO_CHECKLIST ของผู้ตรวจ |
| SO ${c('001234')} บนชีตจริง (M38) | ⏭ live NOT RUN | ตัวจำลองแปลงค่าตามกติกาของ Google Sheets · ต้องยืนยันบนชีต DEMO ทั้งไฟล์ใหม่และไฟล์อัปเกรด |
| เลขที่เสียศูนย์ไปก่อน v1.2.3 | ข้อจำกัด | ระบบกู้คืนเองไม่ได้ — แก้ผ่านเมนูแก้ไขใบสั่งผลิต |
| สองบัญชีพร้อมกันจริง | ⏭ live NOT RUN | ทดสอบด้วย interleaving ที่กำหนดลำดับและ mock lock เท่านั้น |

## 8. วิธีรันซ้ำ

${'```'}bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js                                   # exit 0/1/2/3 = ผ่าน/FAIL/ERROR/NOT RUN
node /path/to/review-kit/run-review.js "$PWD"           # ชุดตรวจของผู้ตรวจ
node tools/fix-report.js && node tools/test-report.js
${'```'}
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
`;
fs.writeFileSync(path.join(ROOT, 'FIX_REPORT.md'), md);
console.log('✓ FIX_REPORT.md (' + md.split('\n').length + ' บรรทัด) · kit(v1.2.1) after exit=' + KIT.after.exit + ' · before exit=' + KIT.before.exit);
