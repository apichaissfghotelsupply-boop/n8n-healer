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
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const s2 = (x) => x ? x.summary.PASS + ' ผ่าน · ' + (x.summary.FAIL || 0) + ' ไม่ผ่าน' + (x.checks ? ' · จุดตรวจ ' + x.passed + '/' + x.checks : '') : 'ไม่มีผล';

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
| **ชุดตรวจต้นฉบับของผู้ตรวจรอบ 2** (\`run-review.js\`) | ⏭ **NOT RUN** — ไม่ได้รับไฟล์ชุดตรวจ (ดู FIX_REPORT.md) |
| **ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2** (\`run-regressions-r2.js\` — เขียนจากคำอธิบายในรายงาน ไม่ใช่ชุดตรวจต้นฉบับ) | src: ${s2(R2)} · dist: ${s2(R2D)} |
| **ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 1** (\`run-regressions.js\`) | src: ${s2(REG)} · dist: ${s2(REGD)} |
| **ฟอร์มในเบราว์เซอร์ Chromium** (\`run-ui-tests.js\` — R1a, R1b, R5u) | src: ${s2(UI)} · dist: ${s2(UID)} |
| **ชุดเดิมกับไฟล์ติดตั้ง dist/** | ${TD ? TD.summary.PASS + ' ผ่าน · ' + (TD.summary.FAIL || 0) + ' ไม่ผ่าน · ' + (TD.summary['NOT RUN'] || 0) + ' ไม่ได้รัน' : 'ไม่มีผล'} |
| **บน Google Sheets จริง** | ⏭ **ยังไม่ได้ทดสอบ** — เซสชันพัฒนาไม่มีสิทธิ์ Google Sheets / Apps Script API จึง **ไม่ได้สร้างไฟล์หรือติดตั้งจริง** ผู้ติดตั้งต้องทำเช็กลิสต์ส่วน C ใน TEST_CASES.md |
| **ตรวจหน้าตา (ภาพจำลองจาก Mock)** | ✅ ทำแล้ว 12 ภาพ (6 หน้าจอ + 6 ฟอร์ม) ใน \`docs/previews/\` — เป็นภาพที่วาดจากค่า/สี/ขนาดที่ระบบเขียนลงชีต ไม่ใช่ภาพจาก Google Sheets |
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
if (R2) md += '## ผลรายกรณี — ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2 (หลังแก้, src)\n\nเขียนจากคำอธิบายในรายงาน (ชุดตรวจต้นฉบับไม่ได้มาถึง) · ผลก่อน–หลังแก้เทียบกันอยู่ใน [FIX_REPORT.md](FIX_REPORT.md)\n\n' + block(R2.results);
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
