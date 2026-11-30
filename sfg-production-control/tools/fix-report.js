/**
 * fix-report.js — สร้าง FIX_REPORT.md ของ v1.2.7 จากผลรันจริงในรอบนี้เท่านั้น
 *   อ่าน: evidence/review-kit-run/  (ชุดตรวจของผู้ตรวจที่แตกใหม่: audit-repair-coverage, audit-fallback-recovery, audit-text-migration,
 *                                     migration-format, เลขเอกสาร 5 กรณี, baseline v1.2.1 — ก่อนแก้ v1.2.6 / หลังแก้ v1.2.7)
 *         evidence/project-tests/  (build --check, run-all, r9 กับโค้ด v1.2.6) · tests/output/*.json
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
const BASE = '4705bcb';
const rdj = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } };
const rdt = (p) => { try { return fs.readFileSync(p, 'utf8').trim(); } catch (e) { return null; } };
const c = (s) => '`' + s + '`';
const J = (x) => JSON.stringify(x);
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];
const ICON = { PASS: '✅ PASS', FAIL: '❌ FAIL', ERROR: '⛔ ERROR', 'NOT RUN': '⏭ NOT RUN' };
const KITS = rdj(path.join(R, 'kits.json')) || {};
const SIDES = ['before-v1.2.6', 'after-v' + ver];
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
function coverage(side, tgt) {
  const r = rdj(path.join(R, 'audit-repair-coverage', side, tgt + '.json'));
  const e = rdt(path.join(R, 'audit-repair-coverage', side, tgt + '.exit-code.txt'));
  if (!r) return { e, txt: '⏭ ไม่มีผล', n: '-' };
  return {
    e, n: r.cases.filter((k) => k.pass).length + '/' + r.cases.length,
    txt: r.cases.map((k) => {
      if (k.case === 'tail') {
        const a = k.after[k.after.length - 1] || {};
        return 'tail ' + k.count + ': **' + (k.pass ? 'PASS' : 'FAIL') + '** · fault ' + J(k.counters) + ' · ก่อนซ่อม แถวแรกในรายการรอซ่อม=' + k.before.firstVisible +
          ' · หลังรีเฟรช 4 ครั้ง ผิด ' + a.incorrect + ' · ข้อมูลกู้คืนเหลือ ' + a.rawMarkers + ' · คิว ' + a.queue + ' · แถวแรก ' + J(a.first && a.first.slice(1)) + ' · ผิดรายรอบ ' + k.after.map((x) => x.incorrect).join('/');
      }
      return 'อ่านค่ากลับไม่ตรง: **' + (k.pass ? 'PASS' : 'FAIL') + '** · fault ' + J(k.counters) + ' · changed=' + k.changed + ' · ระหว่างนั้น ข้อมูลกู้คืน ' + k.during.rawMarkers + ' · คิว ' + k.during.queue +
        ' · รอบถัดไป ผิด ' + k.after.incorrect + ' · ข้อมูลกู้คืน ' + k.after.rawMarkers + ' · คิว ' + k.after.queue;
    }).join('<br>')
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
  r7: { src: T('regressions-r7-after.json'), dist: T('regressions-r7-dist.json') },
  r8: { src: T('regressions-r8-after.json'), dist: T('regressions-r8-dist.json') },
  r9: { src: T('regressions-r9-after.json'), dist: T('regressions-r9-dist.json'), before: T('regressions-r9-before-v1.2.6.json') },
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

const cB = { src: coverage(SIDES[0], 'src'), dist: coverage(SIDES[0], 'dist') }, cA = { src: coverage(SIDES[1], 'src'), dist: coverage(SIDES[1], 'dist') };
const fB = { src: fallback(SIDES[0], 'src'), dist: fallback(SIDES[0], 'dist') }, fA = { src: fallback(SIDES[1], 'src'), dist: fallback(SIDES[1], 'dist') };
const aB = { src: audit(SIDES[0], 'src'), dist: audit(SIDES[0], 'dist') }, aA = { src: audit(SIDES[1], 'src'), dist: audit(SIDES[1], 'dist') };
const mB = { src: migration(SIDES[0], 'src'), dist: migration(SIDES[0], 'dist') }, mA = { src: migration(SIDES[1], 'src'), dist: migration(SIDES[1], 'dist') };
const dB = { src: doc5(SIDES[0], 'src'), dist: doc5(SIDES[0], 'dist') }, dA = { src: doc5(SIDES[1], 'src'), dist: doc5(SIDES[1], 'dist') };
const bB = baseline(SIDES[0]), bA = baseline(SIDES[1]);
const k6 = KITS.reviewKitV126 || {}, k5 = KITS.nestedKitV125 || {}, k1 = KITS.baselineKitV121 || {}, bz = KITS.baseZipV126 || {};

let md = `# FIX REPORT — SFG Production Planning & Control v${ver}

> แก้ต่อจาก v1.2.6 (commit ${c(BASE)}) ตาม **ผลตรวจอิสระ v1.2.6 (30 พ.ย. 2026)** — 2 จุด (P2 + P3) · สร้างจากผลรันจริงในรอบนี้ด้วย ${c('node tools/fix-report.js')} · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: ${c('evidence/review-kit-run/kit-files.sha256')}):**
>   - ${c(k6.file || 'sfg-production-v1.2.6-review-20261130.zip')} · SHA256 ${c(k6.sha256 || '-')} → ${c('checks/audit-repair-coverage.cjs')} (ใหม่)
>   - ${c(k5.file || 'sfg-production-v1.2.5-review-20261130.zip')} (ซ้อนใน ${c('baseline/')} ของชุดข้างบน) · SHA256 ${c(k5.sha256 || '-')} → ${c('audit-fallback-recovery.cjs')} · ${c('audit-text-migration.cjs')} · ${c('migration-format.cjs')} · ${c('check-text-order-reference.cjs')}
>   - baseline: ${c(k1.file || 'sfg-production-v1.2.1-review-20261127.zip')} · SHA256 ${c(k1.sha256 || '-')} (ซ้อนต่อกันใน ${c('baseline/')} v1.2.5 → v1.2.4 → v1.2.3 → v1.2.2 → v1.2.1) → ${c('run-review.js')}
> - **โค้ดก่อนแก้:** ${c(bz.file || 'sfg-production-control-v1.2.6-review.zip')} · SHA256 ${c(bz.sha256 || '-')} (= commit ${c(BASE)} ที่ส่งตรวจรอบก่อน) · Node.js ${KITS.node || '-'}

## 0. สรุป

| สิ่งที่รัน | v1.2.6 (ก่อนแก้) | v${ver} (หลังแก้) |
|---|---|---|
| **${c('audit-repair-coverage.cjs')} — src** | ${exitTxt(cB.src.e)} (${cB.src.n}) | ${exitTxt(cA.src.e)} (${cA.src.n}) |
| **${c('audit-repair-coverage.cjs')} — dist** | ${exitTxt(cB.dist.e)} (${cB.dist.n}) | ${exitTxt(cA.dist.e)} (${cA.dist.n}) |
| ${c('audit-fallback-recovery.cjs')} — src / dist | ${exitTxt(fB.src.e)} (${fB.src.n}) / ${exitTxt(fB.dist.e)} (${fB.dist.n}) | ${exitTxt(fA.src.e)} (${fA.src.n}) / ${exitTxt(fA.dist.e)} (${fA.dist.n}) |
| ${c('audit-text-migration.cjs')} — src / dist | ${exitTxt(aB.src.e)} (${aB.src.n}) / ${exitTxt(aB.dist.e)} (${aB.dist.n}) | ${exitTxt(aA.src.e)} (${aA.src.n}) / ${exitTxt(aA.dist.e)} (${aA.dist.n}) |
| ${c('migration-format.cjs')} — src / dist | ${exitTxt(mB.src.e)} / ${exitTxt(mB.dist.e)} | ${exitTxt(mA.src.e)} / ${exitTxt(mA.dist.e)} |
| เลขเอกสาร 5 กรณี — src / dist | ${exitTxt(dB.src.e)} / ${exitTxt(dB.dist.e)} | ${exitTxt(dA.src.e)} / ${exitTxt(dA.dist.e)} |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ${exitTxt(bB.e)} | ${exitTxt(bA.e)} |
| ชุดเพิ่มของ Claude ${c('run-regressions-r9.js')} (ใหม่) | ${ps(P.r9.before)} | ${ps(P.r9.src)} |
| ชุดทดสอบของโครงการ src + dist (${c('node tests/run-all.js')} รวม Chromium) | — | ${runAllExit === null ? '⏭ ไม่มีผล' : exitTxt(runAllExit) + ' · ' + ((/รวม: [^\n]+/.exec(runAllLog) || [''])[0])} |
| dist/ ตรงกับ src/ (${c('node tools/build.js --check')}) | — | ${parity ? (/✓ ตรงกับ src: dist\/appsscript.json/.test(parity) && !/✗/.test(parity) ? '✅ ตรงทั้ง 3 ไฟล์' : '❌ ' + parity) : '⏭ ไม่มีผล'} |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 ${c('audit-repair-coverage.cjs')} รายกรณี
| เป้าหมาย | v1.2.6 | v${ver} |
|---|---|---|
| src | ${cB.src.txt} | ${cA.src.txt} |
| dist | ${cB.dist.txt} | ${cA.dist.txt} |

### 0.2 ชุดเดิมของผู้ตรวจ
| ชุด | v1.2.6 | v${ver} |
|---|---|---|
| audit-fallback-recovery src | ${fB.src.txt} | ${fA.src.txt} |
| audit-fallback-recovery dist | ${fB.dist.txt} | ${fA.dist.txt} |
| audit-text-migration src | ${aB.src.txt} | ${aA.src.txt} |
| audit-text-migration dist | ${aB.dist.txt} | ${aA.dist.txt} |
| migration-format src | ${mB.src.txt} | ${mA.src.txt} |
| migration-format dist | ${mB.dist.txt} | ${mA.dist.txt} |
| เลขเอกสาร src | ${dB.src.txt} | ${dA.src.txt} |
| เลขเอกสาร dist | ${dB.dist.txt} | ${dA.dist.txt} |
| baseline v1.2.1 | ${bB.txt} | ${bA.txt} |

## 1. P2 — แถวรอซ่อมที่เก่ากว่า 500 แถวล่าสุดหลุดทั้งจากการซ่อมและจากรายงาน

**สาเหตุ:** ${c('degradedAuditRows_')} (v1.2.6) อ่านเฉพาะ 500 แถวท้ายของคอลัมน์ Reason และทั้งการซ่อมกับเมนูตรวจใช้ฟังก์ชันเดียวกัน — ระหว่างบริการมีปัญหา การแก้ตรงแต่ละครั้งเพิ่มแถวลดระดับหนึ่งแถว เมื่อถึง 501 แถว แถวแรกจึงพ้นช่วงค้น

**ที่แก้ (${c('src/Journal.gs')}) — การค้นพบไม่มีขอบเขตตายตัว:**
- **ไล่ย้อนจากท้ายตาราง** ทีละ ${c('AUDIT_SCAN_CHUNK')} = 500 แถว *ตราบที่ช่วงนั้นยังพบข้อมูลกู้คืน* — แถวลดระดับของช่วงที่บริการมีปัญหาเกิดต่อกันที่ท้ายตาราง (ระหว่างนั้นคำสั่งจากฟอร์มบันทึกไม่ได้ และหลังบริการกลับมาทุกเส้นทางที่เขียน LOG_Changes ซ่อมก่อนเขียนแถวของตัวเอง) จึงพบครบไม่ว่ากี่แถว ไม่ใช่การขยายช่วงท้ายให้ใหญ่ขึ้น
- **จุดที่จำไว้** (Document Property ${c('SFG_AUDIT_RAW_FROM')} = แถวแรกที่ยังรอซ่อม): บันทึกตอนเขียนแบบลดระดับ ก่อนเริ่มซ่อมทุกรอบ และหลังรอบที่ยังเหลือแถว (เช่น ตรวจค่ากลับไม่ผ่านแล้วมีแถวใหม่ต่อท้าย) → รอบถัดไปค้นตั้งแต่จุดนั้น (เผื่อ 500 แถว) · ไม่มีแถวรอซ่อมแล้ว = ล้าง
- **ค้นทั้งตารางครั้งแรกหลังอัปเกรด** (${c('SFG_AUDIT_RAW_SCANNED')}) — รองรับข้อมูลกู้คืนที่ v1.2.6 เขียนไว้ที่ใดก็ได้ในตาราง (รูปแบบข้อมูลกู้คืนเดิม) · อ่าน Properties ไม่ได้ = ค้นทั้งตารางทุกครั้ง (ถูกต้องไว้ก่อน)
- **เมนูตรวจความถูกต้อง** ค้นทั้งตารางทุกครั้ง แสดงทุกแถวที่รอซ่อม และตั้งจุดที่จำไว้คืนถ้าหาย
- ซ่อมเป็นช่วงแถว: ตั้งรูปแบบครั้งเดียวทั้งช่วง · เขียน/อ่านกลับครั้งเดียวต่อช่วงแถวติดกัน · ตรวจค่าและชนิดทุกช่องของทุกเหตุการณ์ · สูงสุด ${c('AUDIT_REPAIR_BATCH')} = 2,000 แถวต่อรอบ ที่เหลือทำต่อรอบถัดไป (ข้อความรีเฟรชแจ้ง “ยังรอซ่อม … รายการ”)

## 2. P3 — สำเนาในคิวถูกลบแม้รอบนั้นยังยืนยันค่าที่เขียนไม่ได้

**สาเหตุ:** (v1.2.6) แถวที่ตรวจค่ากลับไม่ผ่านถูกข้ามโดยไม่ส่งสถานะค้างกลับ แล้ว ${c('drainAuditQueue_')} ลบรายการในคิวของรหัสที่มีแถวอยู่แล้วทุกรายการ

**ที่แก้:** ${c('repairDegradedAuditRows_')} คืน ${c('pending')} (รหัสที่ยังรอซ่อม/ยืนยันไม่ได้) · ${c('appendAuditCore_')} คืน ${c('unconfirmed')} (รหัสที่อยู่ใน pending หรือมีแถวอยู่แล้วแต่แถวยังมีข้อมูลกู้คืน) · ${c('drainAuditQueue_')} ลบสำเนาในคิว **เฉพาะรหัสที่แถวยืนยันค่าได้ครบแล้ว** — รหัสอื่นเก็บไว้ทั้งข้อมูลกู้คืนในแถวและสำเนาในคิว

**จุดจำลองความผิดพลาด:** วิธีอ่านค่ากลับยังเป็นช่วง Entity ID → New Value ของแถว (แถวเดียว = 1 × 4 เหมือน v1.2.6) ชุดตรวจของผู้ตรวจจึงจำลองที่จุดเดิมได้ — ข้อ 0.1 แสดง ${c('changed=1')} (ค่าที่อ่านกลับผิดจริงและไปถึงการตรวจยืนยัน)

## 3. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- ไฟล์ใหม่: ${c('tests/run-regressions-r9.js')} — 7 กรณี: ไล่ย้อนข้ามหลายช่วงอ่าน · จุดที่จำไว้ · ข้อมูลของ v1.2.6 ที่อยู่ลึก (ค้นทั้งตารางครั้งแรก) · เก็บสำเนาในคิวเมื่ออ่านค่ากลับไม่ตรง · เมนูตรวจค้นทั้งตาราง · ซ่อมหลายรอบ · control (ใช้ช่วงอ่าน/ขนาดรอบที่เล็กลงเพื่อข้ามขอบเขตด้วยข้อมูลน้อย — ตรรกะเดียวกับค่าจริง)
- ${c('tests/run-all.js')}: เพิ่มชุด ${c('run-regressions-r9.js')} (ตรรกะตัดสินผลเหมือนเดิม)

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.6</summary>

${'```'}diff
${testDiff}
${'```'}
</details>

## 3.1 ชุด r9 บน v1.2.6 → v${ver}
| กรณี | v1.2.6 | v${ver} |
|---|---|---|
`;
for (const key of ['r9']) {
  if (!P[key].src) continue;
  P[key].src.results.forEach((x) => {
    const y = P[key].before ? P[key].before.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.name} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
}
md += '\nR9-J1 ผ่านกับ v1.2.6 ด้วย เพราะ v1.2.6 ไม่มีพารามิเตอร์ช่วงอ่าน (13 แถวอยู่ในกรอบ 500 แถวของมัน) — ขอบเขตจริงที่ 501 แถวพิสูจน์ด้วยชุดของผู้ตรวจ (ข้อ 0.1) · R9-J7 ตรวจกลไกใหม่ของ v' + ver + ' จึงไม่ผ่านกับ v1.2.6\n';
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
| รอบ 9 ${c('run-regressions-r9.js')} | ${ps(P.r9.src)} | ${ps(P.r9.dist)} |
| ฟอร์ม Chromium ${c('run-ui-tests.js')} | ${ps(P.ui.src)} | ${ps(P.ui.dist)} |
| ฟอร์ม Chromium รอบ 3 ${c('run-ui-tests-r3.js')} | ${ps(P.ui3.src)} | ${ps(P.ui3.dist)} |
| ฟอร์ม Chromium รอบ 4 ${c('run-ui-tests-r4.js')} | ${ps(P.ui4.src)} | ${ps(P.ui4.dist)} |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง) · ตัวเลขรวม PASS ของ run-all นับเป็น “รายชุด”
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.6 = commit ${BASE})

ไม่รวม ${c('tests/output/')} และ ${c('evidence/')} · หลักฐานของ v1.2.6 ย้ายไป ${c('evidence/history/v1.2.6/')}

${'```'}
${gitStat}
${'```'}

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M41) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — M40 / M41 ทำบนสำเนา DEMO A / B ที่ผู้ตรวจเตรียมได้ (ใช้ dist รุ่นนี้) |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น |
| ความเร็วของการซ่อมจำนวนมากบน Google จริง | ยังไม่ได้วัด | ใน mock 501 แถวซ่อมในรอบเดียว (ตั้งรูปแบบ 1 ชุด + เขียน/อ่าน 1 ครั้งต่อช่วงแถวติดกัน) · บน Google จริงจำกัด 2,000 แถวต่อรอบเพื่อไม่ชนเวลาสูงสุดของสคริปต์ |
| แถวรอซ่อมที่ถูกแยกจากท้ายตารางโดยแถวปกติ ≥ 500 แถว **และ** บันทึกจุดที่จำไว้ไม่ได้ (Properties เขียนไม่ได้แต่อ่านได้) | ครอบคลุมด้วยเมนูตรวจ | เมนูตรวจความถูกต้องค้นทั้งตารางเสมอและตั้งจุดที่จำไว้คืน · ถ้า Properties อ่านไม่ได้ การซ่อมค้นทั้งตารางทุกครั้งอยู่แล้ว |

## 7. วิธีรันซ้ำ

${'```'}bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
for t in src dist; do
  node <review-kit-v1.2.6>/checks/audit-repair-coverage.cjs "$PWD" $t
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
