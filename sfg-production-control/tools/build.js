/**
 * build.js — สร้างไฟล์สำหรับติดตั้งแบบคัดลอกวาง (dist/) และสร้าง DATA_DICTIONARY.md จากโครงสร้างตารางในโค้ด
 * รัน: node tools/build.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
fs.mkdirSync(DIST, { recursive: true });

const ORDER = ['Code.gs', 'Config.gs', 'Utils.gs', 'LogicCalendar.gs', 'LogicModel.gs', 'Repo.gs', 'Setup.gs', 'ActionsCore.gs', 'ActionsQty.gs', 'ActionsAdmin.gs',
  'ViewCommon.gs', 'ViewSchedule.gs', 'ViewPlanning.gs', 'ViewTracker.gs', 'ViewDashboard.gs', 'ViewJobs.gs', 'Demo.gs'];
const all = fs.readdirSync(SRC).filter((f) => f.endsWith('.gs'));
const missing = all.filter((f) => ORDER.indexOf(f) < 0);
if (missing.length) throw new Error('ไฟล์ยังไม่อยู่ในลำดับ bundle: ' + missing.join(', '));

const version = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(SRC, 'Config.gs'), 'utf8'))[1];
const header = `/**
 * SFG Production Planning & Control V1 — ไฟล์รวม (All-in-one) v${version}
 * วิธีใช้: วางไฟล์นี้ทั้งหมดในไฟล์ Code.gs ของ Apps Script (ลบโค้ดเดิมในไฟล์ก่อน)
 *         และสร้างไฟล์ HTML ชื่อ "Sidebar" จาก dist/Sidebar.html
 * แหล่งโค้ดแยกไฟล์อยู่ที่โฟลเดอร์ src/ — ไฟล์นี้สร้างอัตโนมัติด้วย node tools/build.js (อย่าแก้ไฟล์นี้โดยตรง)
 */
`;
const body = ORDER.map((f) => `\n/* ===================== ${f} ===================== */\n` + fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
fs.writeFileSync(path.join(DIST, 'Code.gs'), header + body);
fs.copyFileSync(path.join(SRC, 'Sidebar.html'), path.join(DIST, 'Sidebar.html'));
fs.copyFileSync(path.join(SRC, 'appsscript.json'), path.join(DIST, 'appsscript.json'));
new vm.Script(header + body, { filename: 'dist/Code.gs' }); // ตรวจ syntax
console.log('✓ dist/Code.gs (' + (header + body).split('\n').length + ' บรรทัด), dist/Sidebar.html, dist/appsscript.json');

/* ---------------- Data Dictionary ---------------- */
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(SRC, 'Config.gs'), 'utf8') + '\n;this.__S = SCHEMA; this.__L = LIST_COLUMNS; this.__D = DEFAULT_SETTINGS; this.__CL = COLUMN_LISTS;', ctx);
const S = ctx.__S, L = ctx.__L, DS = ctx.__D;
const OWNER = { USER: 'ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า)', SYS: 'ระบบบันทึกให้', CALC: 'ระบบคำนวณจาก Log' };
const TYPE = { id: 'รหัส (ข้อความ)', ref: 'อ้างอิงรหัส', text: 'ข้อความ', date: 'วันที่', datetime: 'วันเวลา', time: 'เวลา HH:MM (ข้อความ)', number: 'ตัวเลข', bool: 'TRUE/FALSE', list: 'รายการ (Dropdown)' };
const key = (h) => h.replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').map((p, i) => (i ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : p.toLowerCase())).join('');

let md = `# DATA DICTIONARY — SFG Production Planning & Control V1

> สร้างอัตโนมัติจาก \`src/Config.gs\` ด้วย \`node tools/build.js\` (ฉบับ v${version}) — โครงสร้างในเอกสารนี้ตรงกับโค้ดเสมอ

## 1. ภาพรวมความสัมพันธ์ของข้อมูล

\`\`\`
DB_Orders (PDN ID) 1 ──< DB_OrderLines (Order Line ID) 1 ──< DB_Batches (Batch ID) 1 ──< DB_Jobs (Job ID)
                                                                                      │
      CFG_Resources (Resource ID) 1 ──< DB_Jobs.Assigned Resource                     ├──< DB_OutputLog (งานตัด: ทำได้/เสีย)
      CFG_Calendars (Calendar ID) 1 ──< CFG_Resources.Working Calendar               ├──< DB_SewingTx (งานเย็บ: ส่ง/รับคืน/QC/ส่งแก้)
      CFG_Availability ──> Resource ID หรือ ALL                                       ├──< DB_ReturnPlans (แผนรับคืนรายงวด)
      CFG_Standards ──> Product Type + Fabric Type + Process                          └──< DB_PlanHistory (ประวัติเลื่อนแผน)
DB_Jobs.Predecessor Job ID ──> DB_Jobs.Job ID (เชื่อมงานเย็บหลายขั้นตอน / งาน QC)
LOG_Changes ──> ทุกตาราง (Entity + Entity ID)
\`\`\`

**หลักการสำคัญ**
- รหัสทุกตัวเป็นค่าคงที่ (ไม่ใช่สูตร) จึงไม่เปลี่ยนเมื่อเรียงลำดับหรือแทรกแถว ระบบออกรหัสใต้ Document Lock และตรวจซ้ำกับรหัสที่มีอยู่จริง
- ระบบจับคู่คอลัมน์ด้วย **ชื่อหัวคอลัมน์** (ย้ายลำดับคอลัมน์ได้ แต่ห้ามเปลี่ยนชื่อหัวคอลัมน์)
- **ยอดสะสมทั้งหมดคำนวณจาก Log** (DB_OutputLog, DB_SewingTx) — ช่อง Completed Qty / Rejected Qty ใน DB_Jobs เป็นสำเนาที่ระบบเขียนให้ตอนรีเฟรช ห้ามแก้เอง
- แก้รายการที่บันทึกผิดด้วยรายการ **VOID** (ไม่ลบแถว) เพื่อเก็บประวัติ
- **แผนตั้งต้น** (Baseline) / **แผนล่าสุด** (Planned) / **ผลจริง** (Actual) แยกคอลัมน์กัน และการเลื่อนแผนเก็บใน DB_PlanHistory
- เวลาทั้งหมดเป็นเขตเวลา Asia/Bangkok

**เจ้าของข้อมูล:** ผู้ใช้ = Production Lead กรอกผ่านฟอร์มเมนู SFG Production หรือแท็บ CFG_* · ระบบบันทึกให้ = ห้ามแก้ · ระบบคำนวณ = ได้จาก Log

`;
let n = 2;
for (const t in S) {
  const sc = S[t];
  md += `## ${n++}. ${sc.sheet} — ${sc.title}\n\n` + (sc.id ? `คีย์หลัก: **${sc.id}**\n\n` : 'ไม่มีคีย์หลัก (1 แถว = 1 วันทำงานของปฏิทิน)\n\n');
  md += '| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |\n|---|---|---|---|---|\n';
  sc.fields.forEach((f) => { md += `| ${f[0]} | \`${key(f[0])}\` | ${TYPE[f[1]] || f[1]} | ${f[2]} | ${OWNER[f[3]]} |\n`; });
  const dv = ctx.__CL.filter((x) => x[0] === t);
  if (dv.length) md += '\nDropdown: ' + dv.map((x) => `${x[1]} ← CFG_Lists[${x[2]}]`).join(' · ') + '\n';
  md += '\n';
}

md += `## ${n++}. CFG_Lists — รายการ Dropdown

| คอลัมน์ | เจ้าของ | ค่าเริ่มต้น |
|---|---|---|
` + L.map((l) => `| ${l.name} | ${l.owner === 'SYS' ? 'ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้)' : 'ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง)'} | ${l.values.join(', ') || '(ว่าง — ระบบเพิ่มชื่อลูกค้าให้อัตโนมัติ)'} |`).join('\n') + `

## ${n++}. CFG_Settings — ค่าตั้งเริ่มต้น (แก้ได้)

| Key | ค่าเริ่มต้น | ความหมาย | หมวด |
|---|---|---|---|
` + DS.map((d) => `| ${d[0]} | ${d[1]} | ${d[2]} | ${d[3]} |`).join('\n') + `

## ${n++}. แท็บระบบ

| แท็บ | หน้าที่ |
|---|---|
| SYS_Options (ซ่อน) | ตัวเลือก Dropdown ของช่องตัวกรอง (ทรัพยากร/PDN/ลูกค้า) ระบบเขียนใหม่ทุกครั้งที่รีเฟรช |
| Document Properties | ตัวนับรหัส (SEQ_*), ขนาด/เลย์เอาต์หน้าจอล่าสุด (SIZE_*, LAYOUT_*), เวลารีเฟรชล่าสุด, เวอร์ชันโครงสร้าง |

## ${n}. นิยามการคำนวณ (Calculated Fields)

### ${n}.1 ยอดงานเย็บต่อ 1 งาน (จาก DB_SewingTx ที่ไม่ถูก VOID)

| ชื่อ | สูตร | ความหมาย |
|---|---|---|
| ส่งแล้ว (sent) | Σ SEND + Σ ADJUST_SEND | ชิ้นงานที่ส่งให้ช่าง/ผู้รับเย็บ |
| รับคืนแล้ว (received) | Σ RECEIVE + Σ ADJUST_RECEIVE | ชิ้นงานที่รับคืน (งานปกติ) |
| ค้างเย็บ (pendingSew) | ส่ง − รับคืน | งานปกติที่ยังอยู่กับช่าง |
| กำลังแก้ (inRework) | ส่งแก้ − รับงานแก้คืน | ชิ้นที่ส่งกลับไปแก้ |
| รอ QC (awaitingQC) | รับคืน + รับงานแก้คืน − ผ่าน − ไม่ผ่าน | รับคืนแล้วยังไม่ตรวจ |
| รอแก้ (awaitingRework) | ไม่ผ่าน − ส่งแก้ − ของเสีย | ไม่ผ่าน QC รอส่งแก้/ตัดสินใจ |
| ผ่าน QC (qcPass) | Σ QC_PASS | **ชิ้นที่นับเป็นงานเสร็จ** (ไม่นับซ้ำแม้ส่งแก้หลายรอบ) |
| อยู่กับช่างทั้งหมด (withSewer) | ค้างเย็บ + กำลังแก้ | ใช้ใน Capacity Overview ของผู้รับเย็บ |

สมดุลที่ระบบรักษา: **รับคืน = ผ่าน + ของเสีย + รอ QC + รอแก้ + กำลังแก้** → ชิ้นเดิมไม่ถูกนับเสร็จซ้ำ

### ${n}.2 ชิ้นงานพร้อมใช้ (Available Input)
- งานเย็บขั้นแรกของล็อต: ตัดได้ทั้งล็อต − ส่งให้งานเย็บขั้นแรกทุกงานของล็อต
- งานเย็บขั้นต่อไป (มี Predecessor เป็นงานเย็บ): รับคืนของงานก่อนหน้า − ส่งให้งานขั้นถัดไปทุกงาน
- ส่งเย็บได้ไม่เกินค่านี้ (ป้องกันส่งชิ้นที่ยังไม่มีจริง)

### ${n}.3 Pipeline (ต่อ 1 ล็อต — แต่ละชิ้นอยู่ได้ขั้นตอนเดียว)
| ขั้นตอน | สูตร |
|---|---|
| รอวัตถุดิบ / รอตัด | จำนวนล็อต − ตัดได้ (แยกตามความพร้อมวัตถุดิบของรายการ) |
| เย็บ | ตัดได้ − รับคืนจากเย็บขั้นสุดท้าย + กำลังแก้ |
| รอ QC / รอแก้ | รอ QC + รอแก้ |
| พร้อมส่ง | ผ่าน QC (ไม่เกินจำนวนล็อต) |

### ${n}.4 ความคืบหน้าและความเสี่ยงของใบสั่งผลิต
- **ความคืบหน้า = จำนวนผ่าน QC ÷ จำนวนที่ต้องส่ง** (ตัด % และ เย็บ % แสดงแยก ไม่บวกรวม)
- พร้อมส่ง = ทุกรายการผ่าน QC ครบ
- ความเสี่ยง: เกินกำหนดส่ง (วันนี้เลยกำหนด) > เสี่ยงสูง (แผนล่าสุดจบหลังกำหนดส่ง หรือเหลือ ≤ RISK_DUE_DAYS วันแต่ยังไม่พร้อม) > เฝ้าระวัง (มีงานเกินกำหนด/ติดปัญหา/วัตถุดิบไม่พร้อม/เวลาซ้อน/ผู้รับเย็บยังไม่ยืนยัน/วางแผนไม่ครบ) > ปกติ

### ${n}.5 กำลังการผลิต
- ชั่วโมงพร้อมทำงาน = เวลาตามปฏิทิน (CFG_Calendars) − พัก − วันหยุด/วันลา/ช่วงไม่พร้อม (CFG_Availability) + OT
- ชั่วโมงที่จอง = ส่วนของงานที่ทับช่วงพร้อมทำงานในแต่ละวัน (งานข้ามวันกระจายตามวันจริง ไม่นับเวลาพัก)
- Utilization = จอง ÷ พร้อมทำงาน · ระดับ Low/Normal/High/Over ตาม LOAD_*_MAX · ไม่นับงาน Cancelled
- ผู้รับเย็บภายนอก: ไม่คำนวณชั่วโมง (แสดงเฉพาะจำนวนชิ้นค้าง/กำหนดคืน)

### ${n}.6 ธงเตือน (คำนวณ ไม่ใช่สถานะ)
| ธง | เงื่อนไข |
|---|---|
| เกินกำหนด | งานภายใน: เวลาปัจจุบัน > จบตามแผนล่าสุด และยังไม่ปิด · งานภายนอก: วันนี้ > วันคืน (ยืนยัน > คาดการณ์ > แผน) และยังรับคืนไม่ครบ หรือเลยวันวางแผนส่งแต่ยังไม่ส่ง หรือมีงวดที่เลยวันนัดแต่ยังขาด |
| เวลาซ้อน | Resource เดียวกัน (ข้ามทุกขั้นตอน) มีช่วงเวลาทับกันจริง [เริ่ม, จบ) — งานที่จบตรงเวลาเริ่มงานถัดไปไม่ถือว่าซ้อน · ไม่ตรวจผู้รับเย็บภายนอก |
| นอกปฏิทินทำงาน | เวลาเริ่ม/จบอยู่นอกช่วงทำงาน หรือทับวันหยุด/วันลา/ช่วงไม่พร้อม |
| วัตถุดิบไม่พร้อม | งานตัดที่ยังไม่ครบ และ Material Readiness ≠ Ready (เริ่มภายใน MATERIAL_ALERT_DAYS วัน) |
| ยังไม่ได้รับชิ้นงานจากขั้นก่อน | งานเย็บ/QC ที่จะเริ่มภายใน INPUT_ALERT_DAYS วัน แต่ชิ้นงานพร้อมใช้ = 0 |
| งานต้นทางล่าช้า | งานก่อนหน้า (หรือการตัดของล็อต) คาดเสร็จหลังเวลาเริ่มของงานนี้ |
| ติดปัญหาแต่ยังไม่มีผู้แก้/แนวทาง | สถานะ Blocked และ Issue Owner หรือ Corrective Action ว่าง |
| จัดสรรเกินจำนวนล็อต | ผลรวม Planned Qty ของงานขั้นเดียวกัน > จำนวนล็อต |
| ครบกำหนดวันนี้ / รอยืนยันวันคืน / มีงานแก้ค้าง | ตามชื่อ |

**จำนวนวันเกินกำหนด**: นับแบบวันปฏิทินเป็นค่าเริ่มต้น (OVERDUE_DAYS_BASIS = CALENDAR) หรือวันทำงานตามปฏิทินเริ่มต้นและวันหยุด ALL (WORKING) — ใช้หลักเดียวกันทุกหน้าจอ
`;
fs.writeFileSync(path.join(ROOT, 'DATA_DICTIONARY.md'), md);
console.log('✓ DATA_DICTIONARY.md (' + md.split('\n').length + ' บรรทัด)');
