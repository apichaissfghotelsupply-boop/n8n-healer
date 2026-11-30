/**
 * run-all.js — รันทุกชุดทดสอบ ทั้งกับโค้ดต้นฉบับ (src/) และไฟล์ติดตั้ง (dist/)
 *   1) ชุดเดิม 27 กรณี (run-tests.js)
 *   2) ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 1 (run-regressions.js)
 *   3) ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2 (run-regressions-r2.js)
 *   4) ชุดเพิ่มของ Claude รอบ 3 — Request ID/ลายนิ้วมือ และคิวประวัติการแก้ไขตรง (run-regressions-r3.js)
 *   5) ชุดเพิ่มของ Claude รอบ 4 — ลายนิ้วมือ v2 และรหัสคงที่ของประวัติการแก้ไขตรง (run-regressions-r4.js)
 *   5b) ชุดเพิ่มของ Claude รอบ 5 — เลขเอกสารที่หน้าตาเป็นตัวเลข และเลขอ้างอิงเป็นข้อความ (run-regressions-r5.js)
 *   5c) ชุดเพิ่มของ Claude รอบ 6 — ปรับรูปแบบคอลัมน์ตอนอัปเกรดเมื่อบริการผิดพลาด (run-regressions-r6.js)
 *   5d) ชุดเพิ่มของ Claude รอบ 7 — ประวัติการแก้ไขตรงเก็บค่าข้อความครบเมื่อตั้งรูปแบบ LOG_Changes ไม่สำเร็จ (run-regressions-r7.js)
 *   5e) ชุดเพิ่มของ Claude รอบ 8 — ซ่อมแถวประวัติที่ทางสำรองบันทึกแบบลดระดับหลังบริการกลับมา (run-regressions-r8.js)
 *   5f) ชุดเพิ่มของ Claude รอบ 9 — ค้นพบแถวรอซ่อมแบบไม่จำกัดขอบเขต และเก็บสำเนาในคิวจนยืนยันค่าได้ (run-regressions-r9.js)
 *   6) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js, run-ui-tests-r3.js, run-ui-tests-r4.js — ต้องมี Playwright/Chromium)
 *
 * v1.2.1: ตัดสินผลจาก “การรันครั้งนี้” เท่านั้น
 *   - ลบไฟล์ JSON ผลลัพธ์ของชุดนั้นก่อนรันทุกครั้ง แล้วอ่านเฉพาะไฟล์ที่ถูกเขียนใหม่ (runAt หลังเวลาเริ่ม)
 *   - exit 3 หรือผลมีแต่ NOT RUN → NOT RUN · exit 0 แต่ไม่มีผลใหม่ → NOT RUN (ไม่อ่าน JSON เก่าเป็นผ่าน)
 *   - exit 1 หรือสรุปมี FAIL → FAIL · ถูก kill/timeout/exit อื่น → ERROR
 *   exit code ของสคริปต์นี้: 0 = ผ่านทุกชุด · 1 = มี FAIL · 2 = มี ERROR (ไม่มี FAIL) · 3 = มีชุดที่ไม่ได้รัน (ไม่มี FAIL/ERROR)
 * รัน: node tests/run-all.js
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

const targets = [
  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', r7: 'after', r8: 'after', r9: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', r7: 'dist', r8: 'dist', r9: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
];
const suites = [
  { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
  { key: 'reg', file: 'run-regressions.js', json: (l) => 'regressions-' + l + '.json' },
  { key: 'r2', file: 'run-regressions-r2.js', json: (l) => 'regressions-r2-' + l + '.json' },
  { key: 'r3', file: 'run-regressions-r3.js', json: (l) => 'regressions-r3-' + l + '.json' },
  { key: 'r4', file: 'run-regressions-r4.js', json: (l) => 'regressions-r4-' + l + '.json' },
  { key: 'r5', file: 'run-regressions-r5.js', json: (l) => 'regressions-r5-' + l + '.json' },
  { key: 'r6', file: 'run-regressions-r6.js', json: (l) => 'regressions-r6-' + l + '.json' },
  { key: 'r7', file: 'run-regressions-r7.js', json: (l) => 'regressions-r7-' + l + '.json' },
  { key: 'r8', file: 'run-regressions-r8.js', json: (l) => 'regressions-r8-' + l + '.json' },
  { key: 'r9', file: 'run-regressions-r9.js', json: (l) => 'regressions-r9-' + l + '.json' },
  { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' },
  { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' },
  { key: 'ui4', file: 'run-ui-tests-r4.js', json: (l) => 'ui-r4-' + l + '.json' }
];

function verdict(r, sum, fresh) {
  if (r.error || r.status === null) return 'ERROR';            // spawn ล้ม / ถูก kill / timeout
  if (r.status === 3) return 'NOT RUN';
  if (r.status === 1 || (sum && sum.FAIL > 0)) return 'FAIL';
  if (r.status !== 0) return 'ERROR';
  if (!fresh || !sum) return 'NOT RUN';                         // exit 0 แต่ไม่มีผลจากการรันครั้งนี้
  if (!sum.PASS && sum['NOT RUN']) return 'NOT RUN';
  return 'PASS';
}

const rows = [];
const count = { PASS: 0, FAIL: 0, ERROR: 0, 'NOT RUN': 0 };
for (const t of targets) {
  for (const s of suites) {
    const label = t.labels[s.key];
    const jf = path.join(OUT, s.json(label));
    try { fs.unlinkSync(jf); } catch (e) { /* ไม่มีไฟล์เดิม */ }
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [path.join(__dirname, s.file)].concat(label ? [label] : []),
      { env: Object.assign({}, process.env, { SFG_SRC: t.dir }), encoding: 'utf8', timeout: 600000 });
    let sum = null, fresh = false;
    try {
      const j = JSON.parse(fs.readFileSync(jf, 'utf8'));
      sum = j.summary || null;
      fresh = !j.runAt || Date.parse(j.runAt) >= t0 - 1000;
    } catch (e) { sum = null; }
    const v = verdict(r, sum, fresh);
    count[v]++;
    rows.push([t.name, s.file, v, 'exit=' + (r.status === null ? (r.signal || 'null') : r.status), sum ? JSON.stringify(sum) : '-']);
    if (v === 'FAIL' || v === 'ERROR') {
      const lines = String(r.stdout || '').split('\n').filter((x) => /❌|✗|!/.test(x));
      process.stdout.write('[' + t.name + ' · ' + s.file + '] ' + v + '\n' + lines.join('\n') + (r.stderr ? '\n' + String(r.stderr).split('\n').slice(0, 8).join('\n') : '') + '\n');
    }
    if (v === 'NOT RUN') process.stdout.write('[' + t.name + ' · ' + s.file + '] NOT RUN ' + String(r.stdout || '').split('\n').filter((x) => /NOT RUN|ไม่มี Playwright/.test(x)).join(' ') + '\n');
  }
}
console.log('\nเป้าหมาย | ชุดทดสอบ | ผล | exit | สรุปจากการรันครั้งนี้');
rows.forEach((x) => console.log(x.join(' | ')));
console.log('\nรวม: PASS ' + count.PASS + ' · FAIL ' + count.FAIL + ' · ERROR ' + count.ERROR + ' · NOT RUN ' + count['NOT RUN']);
if (count.FAIL) console.log('❌ มีชุดทดสอบไม่ผ่าน ' + count.FAIL + ' ชุด');
else if (count.ERROR) console.log('❌ มีชุดที่รันผิดพลาด ' + count.ERROR + ' ชุด');
else if (count['NOT RUN']) console.log('⚠ ไม่มีชุดที่ไม่ผ่าน แต่มีชุดที่ไม่ได้รัน ' + count['NOT RUN'] + ' ชุด (ไม่นับเป็นผ่าน)');
else console.log('✅ ผ่านทุกชุดทั้ง src และ dist (ผลจากการรันครั้งนี้)');
process.exitCode = count.FAIL ? 1 : count.ERROR ? 2 : count['NOT RUN'] ? 3 : 0;
