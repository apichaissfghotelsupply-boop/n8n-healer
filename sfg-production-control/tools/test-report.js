/**
 * test-report.js — สร้าง TEST_RESULTS.md จาก tests/output/test-results.json (ผลรันจริงของ node tests/run-tests.js)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'output', 'test-results.json'), 'utf8'));
const rd = (f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'output', f), 'utf8')); } catch (e) { return null; } };
const REG = rd('regressions-after.json'), REGD = rd('regressions-dist.json'), UI = rd('ui-after.json'), UID = rd('ui-dist.json'), TD = rd('test-results-dist.json');
const R2 = rd('regressions-r2-after.json'), R2D = rd('regressions-r2-dist.json');
const R3 = rd('regressions-r3-after.json'), R3D = rd('regressions-r3-dist.json'), UI3 = rd('ui-r3-after.json'), UI3D = rd('ui-r3-dist.json');
const R4 = rd('regressions-r4-after.json'), R4D = rd('regressions-r4-dist.json'), UI4 = rd('ui-r4-after.json'), UI4D = rd('ui-r4-dist.json');
const R5 = rd('regressions-r5-after.json'), R5D = rd('regressions-r5-dist.json');
const R6 = rd('regressions-r6-after.json'), R6D = rd('regressions-r6-dist.json');
const R7 = rd('regressions-r7-after.json'), R7D = rd('regressions-r7-dist.json');
const R8 = rd('regressions-r8-after.json'), R8D = rd('regressions-r8-dist.json');
const R9 = rd('regressions-r9-after.json'), R9D = rd('regressions-r9-dist.json');
const AFTER = 'after-v' + /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const exf = (p) => { try { return fs.readFileSync(path.join(ROOT, 'evidence', 'review-kit-run', p), 'utf8').trim(); } catch (e) { return null; } };
const exTxt = (e) => e === null ? '⏭ ไม่มีผล (NOT RUN)' : (e === '0' ? '✅ exit 0' : '❌ exit ' + e);
let KIT = null, KITX = null;
try { KIT = JSON.parse(fs.readFileSync(path.join(ROOT, 'evidence', 'review-kit-run', 'baseline-v1.2.1', AFTER, 'latest-review-results.json'), 'utf8')); KITX = fs.readFileSync(path.join(ROOT, 'evidence', 'review-kit-run', 'baseline-v1.2.1', AFTER, 'exit-code.txt'), 'utf8').trim(); } catch (e) { KIT = null; }
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const s2 = (x) => !x ? 'ไม่มีผล (NOT RUN)' : (!x.summary.PASS && x.summary['NOT RUN']) ? '⏭ NOT RUN' : x.summary.PASS + ' ผ่าน · ' + (x.summary.FAIL || 0) + ' ไม่ผ่าน' + (x.checks ? ' · จุดตรวจ ' + x.passed + '/' + x.checks : '');
const kitRow = KIT ? (KITX === '0' ? '✅ ' : '❌ ') + 'exit ' + KITX + ' · ' + KIT.suites.map((x) => x.name + ' ' + (x.status || (x.exitCode === 0 ? 'PASS' : 'FAIL'))).join(' · ') + ' · รันเมื่อ ' + KIT.runAt + ' (รายละเอียดก่อน–หลังใน FIX_REPORT.md)' : '⏭ ไม่มีผล (NOT RUN)';

const icon = { PASS: '✅ ผ่าน', FAIL: '❌ ไม่ผ่าน', 'NOT RUN': '⏭ ไม่ได้รัน' };
const req = R.results.filter((r) => /^T\d+$/.test(r.id));
const extra = R.results.filter((r) => !/^T\d+$/.test(r.id));
const checks = R.results.reduce((a, r) => a + r.checks.length, 0);
const failedChecks = R.results.reduce((a, r) => a + r.checks.filter((c) => !c.ok).length, 0);
const perf = (R.results.find((r) => r.id === 'S0') || { checks: [] }).checks.find((c) => /refreshAll_/.test(c.msg));

let md = `# TEST RESULTS — SFG Production Planning & Control v${ver}

> สร้างจากผลรันจริง (\`node tests/run-tests.js\` → \`tests/output/test-results.json\`) ด้วย \`node tools/test-report.js\`
> รันเมื่อ ${R.runAt} · Node.js ${R.node} · เวลาอ้างอิงของระบบในการทดสอบ ${R.referenceNow}

## สรุป

| ประเภทการทดสอบ | ผล |
|---|---|
| **Logic + การทำงานครบวงจรในเครื่อง** (Node.js + Mock ของ Apps Script) | ${R.summary.PASS} กรณีผ่าน · ${R.summary.FAIL || 0} ไม่ผ่าน · จุดตรวจ ${checks - failedChecks}/${checks} ผ่าน |
| **15 กรณีตามข้อกำหนด** | ${req.filter((r) => r.status === 'PASS').length}/15 ผ่าน · ${req.filter((r) => r.status === 'NOT RUN').length} ไม่ได้รัน (T15 ต้องใช้ Google Sheets จริง) |
| **ชุดตรวจของผู้ตรวจรอบ v1.2.6** (\`checks/audit-repair-coverage.cjs\` — ค้นพบ/ซ่อมแถวรอซ่อมเกิน 500 แถว และอายุสำเนาในคิว) | src: ${exTxt(exf('audit-repair-coverage/' + AFTER + '/src.exit-code.txt'))} · dist: ${exTxt(exf('audit-repair-coverage/' + AFTER + '/dist.exit-code.txt'))} (ก่อนแก้ v1.2.6: src ${exTxt(exf('audit-repair-coverage/before-v1.2.6/src.exit-code.txt'))} · dist ${exTxt(exf('audit-repair-coverage/before-v1.2.6/dist.exit-code.txt'))}) |
| **ชุดตรวจของผู้ตรวจ** \`checks/audit-fallback-recovery.cjs\` (ทางสำรองของประวัติ: ซ่อมช่องหลักหลังบริการกลับมา) | src: ${exTxt(exf('audit-fallback-recovery/' + AFTER + '/src.exit-code.txt'))} · dist: ${exTxt(exf('audit-fallback-recovery/' + AFTER + '/dist.exit-code.txt'))} |
| **ชุดตรวจของผู้ตรวจ** \`checks/audit-text-migration.cjs\` (ประวัติเมื่อตั้งรูปแบบ LOG_Changes ล้มครั้งเดียว) | src: ${exTxt(exf('audit-text-migration/' + AFTER + '/src.exit-code.txt'))} · dist: ${exTxt(exf('audit-text-migration/' + AFTER + '/dist.exit-code.txt'))} |
| **ชุดตรวจของผู้ตรวจ** \`checks/migration-format.cjs\` (อัปเกรดไฟล์เดิมเมื่ออ่าน flag ล้ม) | src: ${exTxt(exf('migration-format/' + AFTER + '/src.exit-code.txt'))} · dist: ${exTxt(exf('migration-format/' + AFTER + '/dist.exit-code.txt'))} |
| **ชุดเลขเอกสาร 5 กรณีของผู้ตรวจ** (\`checks/check-text-order-reference.cjs\`) | src: ${exTxt(exf('doc-number-5/' + AFTER + '/src.exit-code.txt'))} · dist: ${exTxt(exf('doc-number-5/' + AFTER + '/dist.exit-code.txt'))} |
| **baseline ชุดตรวจ v1.2.1 ของผู้ตรวจ** (ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ${kitRow} |
| **ชุดเพิ่มของ Claude รอบ 9** (\`run-regressions-r9.js\` — ค้นพบไม่จำกัดขอบเขต / จุดที่จำไว้ / ข้อมูล v1.2.6 / เก็บสำเนาในคิวจนยืนยันได้ / ซ่อมหลายรอบ · ไม่ใช้แทนชุดตรวจ) | src: ${s2(R9)} · dist: ${s2(R9D)} |
| **ชุดเพิ่มของ Claude รอบ 8** (\`run-regressions-r8.js\` — ซ่อมแถวลดระดับ: ซ่อมไม่ได้ต้องเก็บข้อมูลกู้คืน / ทุกเส้นทางที่ drain / หลายแถว / ข้อมูลเสีย · ไม่ใช้แทนชุดตรวจ) | src: ${s2(R8)} · dist: ${s2(R8D)} |
| **ชุดเพิ่มของ Claude รอบ 7** (\`run-regressions-r7.js\` — ตั้งรูปแบบ LOG_Changes ล้มต่อเนื่อง / ทางสำรอง / หลายเหตุการณ์ · ไม่ใช้แทนชุดตรวจ) | src: ${s2(R7)} · dist: ${s2(R7D)} |
| **ชุดเพิ่มของ Claude รอบ 6** (\`run-regressions-r6.js\` — ปรับรูปแบบไม่สำเร็จ / Properties / รีเฟรช · ไม่ใช้แทนชุดตรวจ) | src: ${s2(R6)} · dist: ${s2(R6D)} |
| **ชุดเลขเอกสารของ Claude รอบ 5** (\`run-regressions-r5.js\`) | src: ${s2(R5)} · dist: ${s2(R5D)} |
| **ชุดเพิ่มของ Claude รอบ 4** (\`run-regressions-r4.js\` — ลายนิ้วมือ v2 / รหัสคงที่ของประวัติการแก้ไขตรง · ไม่ใช้แทนชุดตรวจ) | src: ${s2(R4)} · dist: ${s2(R4D)} |
| **ฟอร์ม Chromium รอบ 4** (\`run-ui-tests-r4.js\` — คำขอไม่แน่นอนหลายงาน + แถบเตือนรายการค้าง) | src: ${s2(UI4)} · dist: ${s2(UI4D)} |
| **ชุดเพิ่มของ Claude รอบ 3** (\`run-regressions-r3.js\` — legacy / normalize / คิวประวัติ / flush · ไม่ใช้แทนชุดตรวจ) | src: ${s2(R3)} · dist: ${s2(R3D)} |
| **ฟอร์ม Chromium รอบ 3** (\`run-ui-tests-r3.js\` — ลองรายการเดิมซ้ำ / conflict / บันทึกเป็นรายการใหม่) | src: ${s2(UI3)} · dist: ${s2(UI3D)} |
| **ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2** (\`run-regressions-r2.js\` — เขียนจากคำอธิบายในรายงาน ไม่ใช่ชุดตรวจต้นฉบับ) | src: ${s2(R2)} · dist: ${s2(R2D)} |
| **ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 1** (\`run-regressions.js\`) | src: ${s2(REG)} · dist: ${s2(REGD)} |
| **ฟอร์มในเบราว์เซอร์ Chromium** (\`run-ui-tests.js\` — R1a, R1b, R5u) | src: ${s2(UI)} · dist: ${s2(UID)} |
| **ชุดเดิมกับไฟล์ติดตั้ง dist/** | ${TD ? TD.summary.PASS + ' ผ่าน · ' + (TD.summary.FAIL || 0) + ' ไม่ผ่าน · ' + (TD.summary['NOT RUN'] || 0) + ' ไม่ได้รัน' : 'ไม่มีผล'} |
| **บน Google Sheets จริง** | ⏭ **ยังไม่ได้ทดสอบ** — เซสชันพัฒนาไม่มีสิทธิ์ Google Sheets / Apps Script API จึง **ไม่ได้สร้างไฟล์หรือติดตั้งจริง** ผู้ติดตั้งต้องทำเช็กลิสต์ส่วน C ใน TEST_CASES.md |
| **ตรวจหน้าตา (ภาพจำลองจาก Mock)** | ✅ ทำแล้ว 12 ภาพ (6 หน้าจอ + 6 ฟอร์ม) ใน \`docs/previews/\` (ไม่รวมใน ZIP ฉบับย่อสำหรับผู้ตรวจ) — เป็นภาพที่วาดจากค่า/สี/ขนาดที่ระบบเขียนลงชีต ไม่ใช่ภาพจาก Google Sheets · ไม่ได้ถ่ายภาพใหม่ในรอบนี้ (v1.2.1 ไม่ได้เปลี่ยนหน้าจอ 01–06 · กรอบข้อความใหม่ของฟอร์มตรวจด้วย Chromium ในชุด ui-r3) |
${perf ? `| **ปริมาณคำสั่ง Spreadsheet ต่อการรีเฟรช 6 หน้าจอ** | ${perf.msg.replace('refreshAll_ ใช้คำสั่ง Spreadsheet ', '').replace(' (6 หน้าจอ)', '')} (นับจาก Mock รวมการอ่านข้อมูล — เวลาจริงขึ้นกับ Google ต้องวัดในส่วน C ข้อ M7) |\n` : ''}
### สิ่งที่การทดสอบในเครื่อง “พิสูจน์ได้” และ “พิสูจน์ไม่ได้”

| พิสูจน์ได้ ✅ | พิสูจน์ไม่ได้ (ต้องทดสอบบน Google Sheets) ⏭ |
|---|---|
| สูตรคำนวณทั้งหมด: ปฏิทิน พัก วันหยุด วันลา OT งานข้ามวัน เวลาซ้อน ยอดจาก Log ส่งแก้ QC Pipeline ความเสี่ยง | การแสดงผลจริง (ฟอนต์ไทย สี Freeze การล้นข้อความ SPARKLINE) |
| กฎความถูกต้อง: ห้ามติดลบ กันส่งเกินชิ้นพร้อมจริง กันรับคืนเกิน กันบันทึกซ้ำ VOID การจัดสรรเกิน | สิทธิ์ OAuth และหน้าจออนุญาตสิทธิ์ · ข้อจำกัดของ Simple Trigger (onEdit) ในบัญชีของบริษัท |
| ลำดับการทำงานของเมนู/ฟอร์มฝั่งเซิร์ฟเวอร์ (สร้าง PDN → งาน → เริ่ม → บันทึกผล → ส่ง/รับคืน → QC → ปิดงาน) | ความเร็วจริง/Quota/การใช้งานพร้อมกันหลายคน (Lock จริง) |
| Setup รันซ้ำไม่ทำข้อมูลหาย · DEMO ไม่เติมซ้ำ · ลบ DEMO เฉพาะแถว DEMO | ฟอร์ม Sidebar ใน iframe ของ Google (ทดสอบแล้วเฉพาะบน Chromium ด้วยข้อมูลจำลอง) |
| ทุกเมธอด Apps Script ที่โค้ดเรียกมีอยู่จริงใน Mock แบบเข้มงวด และขนาดข้อมูลตรงกับช่วงเซลล์ทุกครั้ง | พฤติกรรมเฉพาะของ Google ที่ Mock จำลองไม่ได้ (เช่น การแปลงค่าตาม Locale) |

## ผลรายกรณี — 15 กรณีตามข้อกำหนด

`;
function block(list) {
  let s = '';
  list.forEach((r) => {
    s += `### ${r.id} — ${r.name}  \n**ผล: ${icon[r.status] || r.status}**\n\n`;
    r.checks.forEach((c) => { s += `- ${c.ok ? '✓' : '✗'} ${c.msg}\n`; });
    if (r.error) s += `- ⚠ ข้อผิดพลาด: \`${r.error}\`\n`;
    s += '\n';
  });
  return s;
}
md += block(req) + '## ผลรายกรณี — กรณีเสริม\n\n' + block(extra);
if (R9) md += '## ผลรายกรณี — ชุดเพิ่มของ Claude รอบ 9 (src)\n\nประกอบ checks/audit-repair-coverage.cjs ของผู้ตรวจ (ไม่ใช้แทน) · ผลบน v1.2.6 อยู่ใน [FIX_REPORT.md](FIX_REPORT.md) ข้อ 3.1\n\n' + block(R9.results);
if (R8) md += '## ผลรายกรณี — ชุดเพิ่มของ Claude รอบ 8 (src)\n\nประกอบ checks/audit-fallback-recovery.cjs ของผู้ตรวจ (ไม่ใช้แทน) · ผลบน v1.2.5 อยู่ใน evidence/history/v1.2.6/FIX_REPORT_v1.2.6.md ข้อ 3\n\n' + block(R8.results);
if (R7) md += '## ผลรายกรณี — ชุดเพิ่มของ Claude รอบ 7 (src)\n\nประกอบ checks/audit-text-migration.cjs ของผู้ตรวจ (ไม่ใช้แทน) · v1.2.6: G5/G7 ตรวจช่องหลักหลังซ่อม · ผลบน v1.2.5 อยู่ใน evidence/history/v1.2.6/FIX_REPORT_v1.2.6.md · ผลบน v1.2.4 อยู่ใน evidence/history/v1.2.5/FIX_REPORT_v1.2.5.md\n\n' + block(R7.results);
if (R6) md += '## ผลรายกรณี — ชุดเพิ่มของ Claude รอบ 6 (src)\n\nประกอบ checks/migration-format.cjs ของผู้ตรวจ (ไม่ใช้แทน) · ผลบน v1.2.3 อยู่ใน evidence/history/v1.2.4/FIX_REPORT_v1.2.4.md ข้อ 3\n\n' + block(R6.results);
if (R5) md += '## ผลรายกรณี — ชุดเลขเอกสารของ Claude รอบ 5 (src)\n\nเขียนจากคำอธิบายในผลตรวจ v1.2.2 · ชุดของผู้ตรวจ check-text-order-reference.cjs ผ่าน 5/5 · ผลบน v1.2.2 อยู่ใน evidence/history/v1.2.3/FIX_REPORT_v1.2.3.md ข้อ 3\n\n' + block(R5.results);
if (R4) md += '## ผลรายกรณี — ชุดเพิ่มของ Claude รอบ 4 (src)\n\nประกอบชุดตรวจ v1.2.1 ของผู้ตรวจ (ไม่ใช้แทน) · ผลของชุดเดียวกันบน v1.2.1 อยู่ใน evidence/history/v1.2.2/FIX_REPORT_v1.2.2.md ข้อ 6.1\n\n' + block(R4.results);
if (UI4) md += '## ผลรายกรณี — ฟอร์ม Chromium รอบ 4 (src)\n\n' + block(UI4.results);
if (R3) md += '## ผลรายกรณี — ชุดเพิ่มของ Claude รอบ 3 (src)\n\nประกอบชุดตรวจจริงของผู้ตรวจ (ไม่ใช้แทน) · ผลของชุดเดียวกันบน v1.2.0 อยู่ใน evidence/history/v1.2.1/FIX_REPORT_v1.2.1.md ข้อ 6.1\n\n' + block(R3.results);
if (UI3) md += '## ผลรายกรณี — ฟอร์ม Chromium รอบ 3 (src)\n\n' + block(UI3.results);
if (R2) md += '## ผลรายกรณี — ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2 (src)\n\nเขียนจากคำอธิบายในรายงานรอบ 2 (ชุดตรวจต้นฉบับรอบ 2 ไม่ได้มาถึงในตอนนั้น) · RISK1b ปรับตามข้อกำหนดรอบ 3 (ดู FIX_REPORT.md ข้อ 5)\n\n' + block(R2.results);
if (REG) md += '## ผลรายกรณี — ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 1 (หลังแก้, src)\n\n' + block(REG.results);
if (UI) md += '## ผลรายกรณี — ฟอร์มในเบราว์เซอร์ (หลังแก้, src)\n\n' + block(UI.results);

md += `## การตรวจหน้าตาและความง่ายในการใช้งาน (จากภาพจำลอง)

ภาพใน [docs/previews/](docs/previews/): \`view-01\` … \`view-06\` (หน้าจอหลัก) และ \`form-*\` (ฟอร์ม)
ภาพเหล่านี้ถ่ายจาก Chromium โดยแปลงค่าและรูปแบบที่สคริปต์เขียนลงชีตเป็น HTML — การล้นข้อความ (Overflow) ของหัวข้อในภาพอาจถูกตัด ซึ่งใน Google Sheets จริงจะล้นไปช่องว่างข้างเคียงได้

**ปัญหาที่พบจากการตรวจภาพ และแก้แล้วในรอบนี้**
1. หัวข้อหน้าจอ/หัวข้อส่วนถูกตัด → ตั้ง Wrap แบบ Overflow
2. บล็อกงานสั้นรวมข้อความจนหัวบล็อกยาวเกิน → จัดลำดับบรรทัด (งาน · ลูกค้า · สินค้า · ธงเตือน · เวลา) และรวมเฉพาะบรรทัดท้าย
3. ฟอร์ม: ป้ายชื่อกับช่องกรอกถูกแยกคนละช่องของ Grid → ห่อฟิลด์เป็นกล่องเดียว
4. Dashboard: รายละเอียดใน Attention Required แคบเกิน → ให้ล้นได้กว้าง 5 คอลัมน์
5. แท็บ 06: “สร้างงาน QC” ขึ้นทุกล็อตทั้งที่ QC เป็นงานทางเลือก → ตัดออกจากรายการวางแผนไม่ครบ
6. แผนตั้งต้นของงานภายนอกแสดง 00:00 → แสดงเป็นวันที่
7. คลิกกลางบล็อกงานในตารางแล้วระบบเลือก Job ผิดคอลัมน์ → ไล่หาหัวบล็อกในคอลัมน์เดียวกัน (มีกรณีทดสอบ X5)
8. ช่องวันที่ของตาราง → เว้นว่าง = วันนี้อัตโนมัติ (เปิดไฟล์ทุกเช้าเห็นวันปัจจุบัน)

## ข้อจำกัดที่ทราบ (V1)
- ยังไม่ได้วัดเวลารีเฟรชจริงบน Google Sheets (ประเมินจากจำนวนคำสั่ง ~110 ครั้งต่อรอบ)
- ถ้าบัญชี Google Workspace ของบริษัทจำกัด Simple Trigger การเปลี่ยนตัวกรองจะไม่วาดใหม่อัตโนมัติ → ใช้เมนูรีเฟรช
- ฟอร์ม Sidebar/Dialog ใช้ได้บนเว็บเบราว์เซอร์ (แอปมือถือของ Google Sheets ไม่รองรับฟอร์มของ Apps Script)
`;
fs.writeFileSync(path.join(ROOT, 'TEST_RESULTS.md'), md);
console.log('✓ TEST_RESULTS.md');
