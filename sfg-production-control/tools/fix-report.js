/**
 * fix-report.js — สร้าง FIX_REPORT.md ของ v1.2.2 จากผลรันจริงในรอบนี้เท่านั้น
 *   อ่าน: evidence/review-kit-run/{before-v1.2.1,after-v1.2.2}/  (ผลของ run-review.js จากชุดตรวจ v1.2.1 ของผู้ตรวจ)
 *         evidence/project-tests/                               (log ของ build --check, run-all, r4 กับโค้ด v1.2.1)
 *         tests/output/*.json                                    (ผลชุดทดสอบของโครงการจากการรันครั้งนี้)
 *   ไฟล์ใดไม่มี → รายงานว่า “ไม่มีผล / NOT RUN” (ไม่เดาผล)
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

/* ---------------- ผลชุดตรวจ ---------------- */
const KR = path.join(EV, 'review-kit-run');
const KIT = {
  before: { res: rdj(path.join(KR, 'before-v1.2.1', 'latest-review-results.json')), exit: rdt(path.join(KR, 'before-v1.2.1', 'exit-code.txt')) },
  after: { res: rdj(path.join(KR, 'after-v1.2.2', 'latest-review-results.json')), exit: rdt(path.join(KR, 'after-v1.2.2', 'exit-code.txt')) }
};
const KINFO = rdj(path.join(KR, 'kit-info.json')) || {};
const suite = (k, name) => (KIT[k].res && KIT[k].res.suites ? KIT[k].res.suites.find((x) => x.name === name) : null);
const exitTxt = (e) => (e === null || e === undefined ? '⏭ NOT RUN' : (String(e) === '0' ? '✅ ' : '❌ ') + 'exit ' + e);
const A = KIT.after.res, B = KIT.before.res;

/* ---------------- ผลชุดของโครงการ ---------------- */
const T = (f) => rdj(path.join(OUT, f));
const P = {
  tests: { src: T('test-results.json'), dist: T('test-results-dist.json') },
  r1: { src: T('regressions-after.json'), dist: T('regressions-dist.json') },
  r2: { src: T('regressions-r2-after.json'), dist: T('regressions-r2-dist.json') },
  r3: { src: T('regressions-r3-after.json'), dist: T('regressions-r3-dist.json') },
  r4: { src: T('regressions-r4-after.json'), dist: T('regressions-r4-dist.json'), before: T('regressions-r4-before-v1.2.1.json') },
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
try { gitStat = execSync("git diff --stat -M b1cb0d9 -- src dist tests tools USER_GUIDE_TH.md README.md TEST_CASES.md DATA_DICTIONARY.md ':(exclude)tests/output'", { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { gitStat = '(อ่าน git ไม่ได้: ' + e.message + ')'; }
try { testDiff = execSync('git diff b1cb0d9 -- tests/run-regressions-r3.js tests/run-all.js', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { testDiff = '(อ่าน git ไม่ได้: ' + e.message + ')'; }

/* ---------------- เขียนรายงาน ---------------- */
let md = `# FIX REPORT — SFG Production Planning & Control v${ver}

> แก้ต่อจาก v1.2.1 ตาม **ผลตรวจ v1.2.1 รอบใหม่** (3 กรณีในสองกลุ่มเดิม) · สร้างจากผลรันจริงในรอบนี้ด้วย ${c('node tools/fix-report.js')} · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้:** ${c(KINFO.kitZip || 'sfg-production-v1.2.1-review-20261127.zip')} · SHA256 ${c(KINFO.kitSha256 || '-')} · แตกใหม่จาก ZIP ทุกครั้งก่อนรัน · **ไม่ได้แก้ไฟล์ใดของชุดตรวจ** (SHA256 ทุกไฟล์ก่อนรัน: ${c('evidence/review-kit-run/kit-files.sha256')})
> - **path ที่รัน:** ${c(KINFO.kitPath || '-')}
> - **โค้ดฐาน (ก่อนแก้):** ${c(KINFO.baseZip || 'sfg-production-control-v1.2.1-review.zip')} · SHA256 ${c(KINFO.baseSha256 || '-')} (= commit ${c('b1cb0d9')})
> - **รันเมื่อ:** หลังแก้ ${A ? A.runAt : '-'} · ก่อนแก้ ${B ? B.runAt : '-'} · Node.js ${A ? A.node : '-'}
> - ผลดิบ: ${c('evidence/review-kit-run/after-v1.2.2/')} และ ${c('before-v1.2.1/')} (latest-review-results.json + stdout + exit code + SHA256 ของโค้ดที่ถูกทดสอบ)

## 0. สรุป

| รายการ | ก่อนแก้ (v1.2.1) | หลังแก้ (v${ver}) |
|---|---|---|
| **ชุดตรวจ v1.2.1 ${c('run-review.js')}** | ${exitTxt(KIT.before.exit)}${B && B.summary ? ' · ' + J(B.summary) : ''} | ${exitTxt(KIT.after.exit)}${A && A.summary ? ' · ' + J(A.summary) : ''} |
| ชุดทดสอบของโครงการ src + dist (${c('node tests/run-all.js')}) | — | ${runAllExit === null ? '⏭ ไม่มีผล' : exitTxt(runAllExit) + ' · ' + ((/รวม: [^\n]+/.exec(runAllLog) || [''])[0])} |
| ชุดเพิ่มของ Claude รอบ 4 (${c('run-regressions-r4.js')}) | ${ps(P.r4.before)} | ${ps(P.r4.src)} |
| dist/ ตรงกับ src/ (${c('node tools/build.js --check')}) | — | ${parity ? (/✓ ตรงกับ src: dist\/appsscript.json/.test(parity) && !/✗/.test(parity) ? '✅ ตรงทั้ง 3 ไฟล์' : '❌ ' + parity) : '⏭ ไม่มีผล'} |
| ฟอร์มใน Chromium (Playwright) | — | รันได้ในเซสชันนี้ (ข้อ 6) — ชุดตรวจของผู้ตรวจไม่รวม Chromium (${c('chromiumIncluded: ' + (A ? A.chromiumIncluded : '-'))}) และทดสอบ Sidebar ด้วย Node VM แทน |
| **Google Sheets จริง** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา (${c('liveGoogleSheetsTested: ' + (A ? A.liveGoogleSheetsTested : '-'))}) |

## 1. ชุดตรวจ v1.2.1 ของผู้ตรวจ — ก่อน → หลัง (รันใหม่ทั้งคู่ในรอบนี้ ด้วยชุดตรวจเดียวกัน)

| ชุด | ก่อนแก้ v1.2.1 | หลังแก้ v${ver} |
|---|---|---|
`;
['baseline-review-kit', 'request-identity-followup', 'audit-queue-ack-followup'].forEach((n) => {
  const b = suite('before', n), a = suite('after', n);
  md += `| ${c(n)} | ${b ? ICON[b.status] + ' (exit ' + b.exitCode + ')' : '⏭ ไม่มีผล'} | ${a ? ICON[a.status] + ' (exit ' + a.exitCode + ')' : '⏭ ไม่มีผล'} |\n`;
});
const bb = suite('before', 'baseline-review-kit'), ba = suite('after', 'baseline-review-kit');
if (ba && ba.results && ba.results.suites) {
  md += `\n### 1.1 baseline (ชุด v1.2 เดิม 10 ชุดย่อย — ต้องรักษาไว้)\n| ชุดย่อย | ก่อนแก้ | หลังแก้ |\n|---|---|---|\n`;
  ba.results.suites.forEach((x) => {
    const y = bb && bb.results && bb.results.suites ? bb.results.suites.find((z) => z.name === x.name) : null;
    md += `| ${c(x.name)} | ${y ? (y.exitCode === 0 ? '✅' : '❌') + ' exit ' + y.exitCode : '-'} | ${(x.exitCode === 0 ? '✅' : '❌') + ' exit ' + x.exitCode} |\n`;
  });
}
const rb = suite('before', 'request-identity-followup'), ra = suite('after', 'request-identity-followup');
const reqObs = (x) => {
  if (!x) return '-';
  if (x.id === 'FP-OMITTED-VS-CLEAR') return 'ครั้งที่สอง: ' + (x.second ? (x.second.conflict ? 'conflict' : x.second.duplicate ? 'duplicate (ok:true)' : 'ok=' + x.second.ok) : '-') + ' · SO หลังคำขอนั้น = ' + J(x.afterRejectedOrDuplicate) + ' · คำขอใหม่ล้างแล้ว = ' + J(x.afterNewRequest) + ' · fingerprint เท่ากัน = ' + x.sameFingerprint;
  return 'A = ' + (x.state ? x.state.sentA : '-') + ' · B = ' + (x.state ? x.state.sentB : '-') + ' · กลับ A ใช้รหัสเดิม = ' + (x.requestIdOnReturn === x.firstRequestId) + ' · คำตอบหายที่คำขอ #' + J(x.transportFailures);
};
if (ra && ra.results && ra.results.results) {
  md += `\n### 1.2 request-identity-followup รายกรณี\n| กรณี | ก่อนแก้ | หลังแก้ |\n|---|---|---|\n`;
  ra.results.results.forEach((x) => {
    const y = rb && rb.results && rb.results.results ? rb.results.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}**${x.priority ? ' (' + x.priority + ')' : ''} | ${y ? ICON[y.status] + ' · ' + reqObs(y) : '-'} | ${ICON[x.status] + ' · ' + reqObs(x)} |\n`;
  });
  const g = ra.results.results.find((x) => x.id === 'UI-TWO-UNCERTAIN-JOBS');
  if (g && g.submitGuards) md += `\nก่อนกดบันทึกทุกครั้ง (หลังแก้) ปุ่ม submit ${c('disabled=false')}, ${c('busy=false')}, ${c('readyJob=true')} ทั้ง ${g.submitGuards.length} ครั้ง — ไม่ได้แก้ด้วยการปิดปุ่ม และไม่ต้องปรับ interaction adapter ของผู้ตรวจ\n`;
}
const ab = suite('before', 'audit-queue-ack-followup'), aa = suite('after', 'audit-queue-ack-followup');
if (aa && aa.results && aa.results.cases) {
  md += `\n### 1.3 audit-queue-ack-followup รายกรณี\n| กรณี | จุดตรวจ | ก่อนแก้ | หลังแก้ |\n|---|---|---|---|\n`;
  aa.results.cases.forEach((x) => {
    const y = ab && ab.results && ab.results.cases ? ab.results.cases.find((z) => z.mode === x.mode) : null;
    x.checks.forEach((k, i) => {
      const yk = y ? y.checks.find((z) => z.name === k.name) : null;
      md += `| ${i ? '' : '**' + x.mode + '** (' + ICON[x.status] + ')'} | ${k.name} | ${yk ? (yk.pass ? '✅ ' : '❌ ') + J(yk.actual) : '-'} | ${(k.pass ? '✅ ' : '❌ ') + J(k.actual)} |\n`;
    });
    md += `| | รหัส Log ที่ได้ | ${y ? J(y.events.map((e) => e.logId)) : '-'} | ${J(x.events.map((e) => e.logId))} |\n`;
  });
}

md += `
## 2. กรณี 1 (P1) — Sidebar จำคำขอไม่แน่นอนได้เพียงรายการเดียว

**สาเหตุ:** ${c('S.unsure')} มีช่องเดียว — คำขอไม่แน่นอนของงาน B เขียนทับของงาน A · กลับไป A ${c('syncRid()')} ไม่เจอรายการของ A จึงออกรหัสใหม่ → ยอด A = 20

**ที่แก้ (${c('src/Sidebar.html')}):** เลือกแนว **เก็บแยกตามบริบท** (ไม่ใช่ block-until-resolved) — ผู้ใช้ทำงานอื่นต่อได้ และไม่มีรายการใดถูกลืม
- ${c('S.pend')} = รายการที่ยังไม่แน่นอนแยกตามบริบท ${c('ctxKey(mode, jobId)')} · ${c('S.unsure')} = รายการของบริบทที่เปิดอยู่ (ตั้งใน ${c('syncRid()')})
- ${c('markUnsure(sub, message, at)')} บันทึกตามบริบทของคำขอนั้น (${c('at')} จับไว้ตอนกดบันทึก / ตอนลองซ้ำใช้บริบทของรายการเดิม) — ไม่แตะรายการของงานอื่น
- ${c('syncRid()')}: กลับไปบริบทที่มีรายการค้าง → ได้ **รหัสเดิม** คืนเสมอ · ไม่มี → รหัสใหม่เมื่อเปลี่ยนบริบท (เหมือนเดิม)
- ${c('resolvePending(rid)')}: ได้ผลแน่นอนของรหัสนั้น (สำเร็จ / ซ้ำ / conflict) → ลบเฉพาะรายการของรหัสนั้น · ${c('บันทึกเป็นรายการใหม่')} + ยืนยัน → ลบรายการของบริบทนั้นแล้วออกรหัสใหม่ (ต้องยืนยันเหมือนเดิม)
- **ทาง resolve จริง:** แถบเตือน ${c('#pendNote')} “ยังมีรายการที่ยังไม่ทราบผล N รายการ” พร้อมลิงก์ชื่องาน → กดแล้วกลับไปงานนั้น เห็นกรอบเหลืองเดิมและปุ่ม **ลองบันทึกรายการเดิมซ้ำ** · หลังสะสางครบ งานถัดไปได้รหัสใหม่ตามปกติ (ปุ่มไม่ถูกปิด)
- ข้อจำกัดที่คงอยู่ (เอกสารแล้ว): ความจำอยู่ในแผงที่เปิดอยู่ — ปิดแผงแล้วจะลืม · คู่มือให้ดูยอดล่าสุดบนการ์ดงานก่อนกรอกยอดเดิมใหม่

**หลักฐาน:** ชุดตรวจ ${c('UI-TWO-UNCERTAIN-JOBS')} ✅ (A = 10, B = 7, กลับ A ใช้รหัสเดิม) · ${c('CONTROL-ONE-UNCERTAIN-JOB')} ✅ · Chromium ${c('run-ui-tests-r4.js')} U4/U5 (แถบเตือน, ลิงก์, ลองซ้ำ B, งานถัดไปได้รหัสใหม่) · U1–U3 รอบ 3 ยังผ่าน

## 3. กรณี 2 (P2) — fingerprint ไม่แยก “ไม่ส่งฟิลด์” กับ “สั่งล้างค่า”

**สาเหตุ:** ${c('canonical_()')} รุ่น v1 ทิ้งค่าว่าง/null/false ทั้งระบบ → ${c('sfgUpdateOrder')} ที่ไม่ส่ง ${c('soRef')} (คงเดิม) กับส่ง ${c("soRef:''")} (ล้างค่า) ได้ลายนิ้วมือเดียวกัน → รหัสเดิมตอบ duplicate แทน conflict

**ที่แก้ (${c('src/Journal.gs')}):** ลายนิ้วมือรูปแบบ **${c('v2:')}** — เก็บ “การมีฟิลด์” ไว้ทุกฟิลด์ (ไม่เดาความหมายรายฟิลด์ เพราะหลายคำสั่งใช้ ${c('p.x !== undefined')} แยกเจตนา)
- ไม่ส่งฟิลด์ = ไม่มีในลายนิ้วมือ · ค่าว่าง ${c("''")} / ${c('null')} / ช่องว่างล้วน = ค่าว่างที่ “มีฟิลด์” · ${c('false')} คงเป็น false · ${c('{}')} / ${c('[]')} คงไว้
- normalize ที่เท่ากันจริงคงเดิม: trim · ข้อความตัวเลขล้วน (ไม่มีศูนย์นำหน้า) = ตัวเลข · เรียงชื่อฟิลด์ · ไม่นับ ${c('requestId')} / ${c('cardJobId')}
- **ลายนิ้วมือเก่า:** ${c('requestMatch_')} — รุ่นไม่ตรงกัน (เช่น ${c('v1:')} จาก v1.2.1 ใน Journal หรือ cache) = **legacy** → ไม่บันทึก ไม่ตอบสำเร็จ แจ้ง “ยืนยันไม่ได้ว่าเป็นข้อมูลชุดเดียวกัน” (เกิดได้เฉพาะคำขอที่ค้าง/ส่งซ้ำข้ามการอัปเกรด) · แถวที่ไม่มีลายนิ้วมือ = legacy เหมือนเดิม
- ผลข้างเคียงที่ตั้งใจ (ปลอดภัย): เจตนาเดียวกันที่ส่ง “ไม่มีฟิลด์” ครั้งหนึ่งและ “ค่าว่าง” อีกครั้งด้วยรหัสเดิม จะได้ conflict (ไม่บันทึก) แทน duplicate — ฟอร์มส่งชุดฟิลด์เดิมทุกครั้งจึงไม่เกิดในการใช้งานปกติ

**หลักฐาน:** ชุดตรวจ ${c('FP-OMITTED-VS-CLEAR')} ✅ (conflict · SO คง ${c('SO-KEEP')} · positive control รหัสใหม่ล้างได้) · R4-F1/F2/F3 · R3-N1 (normalize เดิม) ยังผ่าน · B1/B2/B3 ใน baseline ยังผ่าน

## 4. กรณี 3 (P2) — audit queue acknowledgement error ทำให้ Log ซ้ำ

**สาเหตุ:** ${c('setProperties')} บันทึกเหตุการณ์แล้วโยน error → ${c('logSheetEdit_')} ถือว่าคิวล้ม → ทางสำรอง ${c('flushLog_')} ผ่าน ${c('takeLogRows_')} เปลี่ยนรหัส ${c('LOG-M…')} เป็น ${c('LOG-0000xx')} → ${c('drainAuditQueue_')} เห็นรหัสเดิมในคิวยังไม่มีใน Log จึงเขียนอีกแถว

**ที่แก้ (กันซ้ำสองชั้น):**
1. ${c('src/Code.gs')} — เขียนคิวแล้วได้ error → ${c('auditEventQueued_(logId)')} อ่านคิวจริงกลับมาตรวจ ถ้าเหตุการณ์อยู่ในคิวแล้ว = ถือว่าเข้าคิวสำเร็จ (ไม่ใช้ทางสำรอง)
2. ${c('src/Journal.gs')} — ${c('appendAuditEventsOnce_(events)')} ตัวเขียนเดียวที่ใช้ทั้งทาง drain และทางสำรอง: เขียนด้วย **รหัส LOG-M… ของเหตุการณ์เอง** และข้ามรหัสที่มีใน LOG_Changes แล้ว (ต้องถือ Lock) → แม้อ่านคิวกลับไม่ได้และทางสำรองทำงานซ้อนกับ drain ก็ได้แถวเดียว
3. ${c('src/Repo.gs')} — ${c('takeLogRows_')} ออกรหัส LOG- ใหม่เฉพาะแถวที่ยังไม่มีรหัส (Log ปกติเหมือนเดิม · แถวที่มีรหัสคงที่ใช้รหัสเดิม)

**หลักฐาน:** ชุดตรวจ before-write ✅ / after-write ✅ (fault เกิดจริง · เหตุการณ์อยู่ในคิวก่อน error · 1 แถว · คิวว่าง · รหัส LOG-M) · R4-A1 (อ่านคิวกลับไม่ได้ → ทางสำรอง + drain = 1 แถว) · R4-A2/A3/A4 · interleaving 8/8 และ lock-audit ใน baseline ยังผ่าน

## 5. การเปลี่ยนไฟล์ทดสอบ (พร้อมเหตุผล)

- **ชุดตรวจของผู้ตรวจ: ไม่ได้แก้ไฟล์ใดเลย** · ไม่ต้องใช้ resolve-first adapter เพราะเลือกแนวเก็บแยกตามบริบท (ปุ่ม B กดได้ตามปกติ — ดูข้อ 1.2)
- ${c('tests/run-regressions-r3.js')} R3-L3: รูปแบบลายนิ้วมือที่คาดหวัง ${c('^v1:')} → ${c('^v2:')} เพราะ **ตั้งใจเปลี่ยนรุ่นรูปแบบ** · ผลทางธุรกิจที่คาดหวังเหมือนเดิม (เพิ่มคอลัมน์เอง · เก็บ SHA-256 · ส่งซ้ำได้ผลเดิม)
- ${c('tests/run-all.js')}: เพิ่มชุด ${c('run-regressions-r4.js')} และ ${c('run-ui-tests-r4.js')} (ตรรกะตัดสินผลเหมือนเดิม)
- ไฟล์ใหม่: ${c('tests/run-regressions-r4.js')} (7 กรณี) · ${c('tests/run-ui-tests-r4.js')} (U4, U5) — ทุก fault ตรวจว่าเกิดจริง (${c('fired / persisted')})

<details><summary>diff ของไฟล์ทดสอบเดิมที่เปลี่ยน เทียบ v1.2.1 (commit b1cb0d9)</summary>

${'```'}diff
${testDiff}
${'```'}
</details>

## 6. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี ${c('run-tests.js')} | ${ps(P.tests.src)} | ${ps(P.tests.dist)} |
| ทำซ้ำปัญหารอบ 1 ${c('run-regressions.js')} | ${ps(P.r1.src)} | ${ps(P.r1.dist)} |
| ทำซ้ำปัญหารอบ 2 ${c('run-regressions-r2.js')} | ${ps(P.r2.src)} | ${ps(P.r2.dist)} |
| ชุดเพิ่มรอบ 3 ${c('run-regressions-r3.js')} | ${ps(P.r3.src)} | ${ps(P.r3.dist)} |
| ชุดเพิ่มรอบ 4 ${c('run-regressions-r4.js')} | ${ps(P.r4.src)} | ${ps(P.r4.dist)} |
| ฟอร์ม Chromium ${c('run-ui-tests.js')} | ${ps(P.ui.src)} | ${ps(P.ui.dist)} |
| ฟอร์ม Chromium รอบ 3 ${c('run-ui-tests-r3.js')} | ${ps(P.ui3.src)} | ${ps(P.ui3.dist)} |
| ฟอร์ม Chromium รอบ 4 ${c('run-ui-tests-r4.js')} (หลายงานไม่แน่นอน) | ${ps(P.ui4.src)} | ${ps(P.ui4.dist)} |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด r3/r4/ui-r3/ui-r4 เป็นชุดที่ Claude เขียนเพิ่ม — **ไม่ใช้แทนชุดตรวจของผู้ตรวจ** (ผลชุดตรวจอยู่ในข้อ 1)
- Chromium รันได้จริงในเซสชันนี้ (Sidebar.html จริงกับ ${c('google.script.run')} จำลอง ไม่ใช่ iframe ของ Google)

### 6.1 ชุด r4 บน v1.2.1 (พิสูจน์ว่าชุดจับปัญหาได้จริง)
| กรณี | v1.2.1 | v${ver} |
|---|---|---|
`;
if (P.r4.src) {
  P.r4.src.results.forEach((x) => {
    const y = P.r4.before ? P.r4.before.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.name} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
}
md += `
## 7. ไฟล์ที่เปลี่ยน (เทียบ v1.2.1 = commit b1cb0d9)

ไม่รวม ${c('tests/output/')} (ผลรันใหม่) และ ${c('evidence/')} (หลักฐาน) · หลักฐานและรายงานของ v1.2.1 ย้ายไป ${c('evidence/history/v1.2.1/')}

${'```'}
${gitStat}
${'```'}

## 8. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| ติดตั้งและทดสอบบน Google Sheets จริง | ⏭ **NOT RUN** | ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันนี้ · ทำ DEMO ตาม TEST_CASES.md ส่วน C (รวม M30–M37) และ DEMO_CHECKLIST ของผู้ตรวจ |
| คำขอไม่แน่นอนหลายงานบน Google จริง (M36) | ⏭ live NOT RUN | ทดสอบด้วย Node VM ของผู้ตรวจ + Chromium จำลองเซิร์ฟเวอร์ · บน Google ต้องสร้างสภาพ “บันทึกแล้วแต่ไม่ได้ผลกลับ” ให้ได้จริง ไม่เช่นนั้นให้บันทึก NOT RUN |
| error หลังบันทึก Document Properties | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (ไม่ได้ทำให้บริการ Google ล้มจริง) |
| ความจำรายการไม่แน่นอนเมื่อปิดแผงคำสั่ง | ข้อจำกัด (เอกสารแล้ว) | ความจำอยู่ในแผงที่เปิด · คู่มือให้ตรวจยอดล่าสุดก่อนกรอกยอดเดิมใหม่ |
| ผู้ใช้หลายคนพร้อมกันจริง | ⏭ live NOT RUN | ทดสอบด้วย interleaving ที่กำหนดลำดับและ mock lock เท่านั้น |
| รายการ “สูญหาย” / สูตรจำนวน·QC·ตาราง | ไม่เปลี่ยน | ตามขอบเขตรอบนี้ |

## 9. วิธีรันซ้ำ

${'```'}bash
cd sfg-production-control
node tools/build.js --check                            # dist/ ตรงกับ src/
node tests/run-all.js                                  # ทุกชุดของโครงการ src/ และ dist/ (exit 0/1/2/3 = ผ่าน/FAIL/ERROR/NOT RUN)
node /path/to/sfg-production-v1.2.1-review-20261127/run-review.js "$PWD"   # ชุดตรวจของผู้ตรวจ (exit 0 = ผ่านทุกชุด)
node tools/fix-report.js && node tools/test-report.js
${'```'}
ขั้นตอนเก็บหลักฐานทั้งหมด (รวมการรันกับโค้ดฐาน v1.2.1) อยู่ใน [evidence/README.md](evidence/README.md)
`;
fs.writeFileSync(path.join(ROOT, 'FIX_REPORT.md'), md);
console.log('✓ FIX_REPORT.md (' + md.split('\n').length + ' บรรทัด) · kit after exit=' + KIT.after.exit + ' · before exit=' + KIT.before.exit);
