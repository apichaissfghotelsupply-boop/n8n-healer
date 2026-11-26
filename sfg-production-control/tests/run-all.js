/**
 * run-all.js — รันทุกชุดทดสอบ ทั้งกับโค้ดต้นฉบับ (src/) และไฟล์ติดตั้ง (dist/)
 *   1) ชุดเดิม 27 กรณี (run-tests.js)
 *   2) ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 1 (run-regressions.js)
 *   3) ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2 (run-regressions-r2.js)
 *   4) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js — ต้องมี Playwright)
 * รัน: node tests/run-all.js
 */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'output');

const targets = [
  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', ui: 'after' } },
  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', ui: 'dist' } }
];
const suites = [
  { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
  { key: 'reg', file: 'run-regressions.js', json: (l) => 'regressions-' + l + '.json' },
  { key: 'r2', file: 'run-regressions-r2.js', json: (l) => 'regressions-r2-' + l + '.json' },
  { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' }
];
let failed = 0;
const rows = [];
for (const t of targets) {
  for (const s of suites) {
    const label = t.labels[s.key];
    const r = spawnSync(process.execPath, [path.join(__dirname, s.file)].concat(label ? [label] : []), { env: Object.assign({}, process.env, { SFG_SRC: t.dir }), encoding: 'utf8', timeout: 600000 });
    const jf = path.join(OUT, s.json(label));
    let sum = null;
    try { sum = JSON.parse(fs.readFileSync(jf, 'utf8')).summary; } catch (e) { sum = null; }
    const ok = r.status === 0;
    if (!ok) failed++;
    rows.push([t.name, s.file, ok ? 'PASS' : 'FAIL', sum ? JSON.stringify(sum) : '-']);
    if (!ok) process.stdout.write(r.stdout.split('\n').filter((x) => /❌|✗|!/.test(x)).join('\n') + '\n');
  }
}
console.log('\nเป้าหมาย | ชุดทดสอบ | ผล | สรุป');
rows.forEach((x) => console.log(x.join(' | ')));
console.log(failed ? '\n❌ มีชุดทดสอบไม่ผ่าน ' + failed + ' ชุด' : '\n✅ ผ่านทุกชุดทั้ง src และ dist');
process.exitCode = failed ? 1 : 0;
