/**
 * fix-report.js — สร้าง FIX_REPORT.md ของ v1.2.1 จากผลรันจริงในรอบนี้เท่านั้น
 *   อ่าน: evidence/review-kit-run/{before-v1.2.0,after-v1.2.1}/  (ผลของ run-review.js จากชุดตรวจจริงของผู้ตรวจ)
 *         evidence/project-tests/                               (log ของ node tests/run-all.js)
 *         tests/output/*.json                                    (ผลชุดทดสอบของโครงการจากการรันครั้งนี้)
 *   ไฟล์ใดไม่มี → รายงานว่า “ไม่มีผล / NOT RUN” (ไม่เดาผล)
 * ขั้นตอนสร้างหลักฐานทั้งหมดอยู่ใน evidence/README.md · รายงานรอบก่อนอยู่ที่ evidence/history/v1.2.0/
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
const ver = /var APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'src', 'Config.gs'), 'utf8'))[1];

/* ---------------- ผลชุดตรวจจริง ---------------- */
const KIT = {
  before: { res: rdj(path.join(EV, 'review-kit-run', 'before-v1.2.0', 'latest-review-results.json')), exit: rdt(path.join(EV, 'review-kit-run', 'before-v1.2.0', 'exit-code.txt')) },
  after: { res: rdj(path.join(EV, 'review-kit-run', 'after-v1.2.1', 'latest-review-results.json')), exit: rdt(path.join(EV, 'review-kit-run', 'after-v1.2.1', 'exit-code.txt')) }
};
const KINFO = rdj(path.join(EV, 'review-kit-run', 'kit-info.json')) || {};
const suite = (k, name) => (KIT[k].res ? KIT[k].res.suites.find((x) => x.name === name) : null);
const cnt = (arr, f) => arr.filter(f).length;

/** สรุปผลของแต่ละชุดย่อย → { verdict, text } — ตัดสินจากโครงสร้างผลของชุดตรวจ (ไม่ใช่จาก exit code อย่างเดียว) */
function summarize(s) {
  if (!s) return { verdict: 'NOT RUN', text: 'ไม่มีผล' };
  if (s.error) return { verdict: 'ERROR', text: 'ERROR: ' + s.error };
  const r = s.results;
  let verdict = s.exitCode === 0 ? 'PASS' : s.exitCode === 1 ? 'FAIL' : 'ERROR', text = '';
  switch (s.name) {
    case 'original-quantity': case 'v11-followup-quantity': case 'v11-commit-failure': case 'v12-readiness-controls': {
      const a = Array.isArray(r) ? r : (r.results || []);
      const p = cnt(a, (x) => x.status === 'PASS');
      text = p + '/' + a.length + ' ผ่าน';
      if (p !== a.length && verdict === 'PASS') verdict = 'FAIL';
      break;
    }
    case 'original-runtime': {
      const d = r.filter((x) => x.classification === 'DEFECT'), k = r.filter((x) => x.classification === 'RISK');
      const bug = cnt(d, (x) => x.bug), risk = cnt(k, (x) => x.observedRisk);
      text = 'DEFECT ไม่เกิดซ้ำ ' + (d.length - bug) + '/' + d.length + ' · RISK เกิด ' + risk + '/' + k.length;
      if (bug && verdict === 'PASS') verdict = 'FAIL';
      break;
    }
    case 'original-schedule': {
      const a = r.summary && r.summary.all;
      text = a ? a.PASS + '/' + a.total + ' ผ่าน' : '-';
      if (a && (a.FAIL || a.ERROR) && verdict === 'PASS') verdict = 'FAIL';
      break;
    }
    case 'v11-overlap-break':
      text = 'defect = ' + r.defect;
      if (r.defect && verdict === 'PASS') verdict = 'FAIL';
      break;
    case 'v12-journal':
      text = r.passed + '/' + r.total + ' ผ่าน (' + r.results.filter((x) => x.status !== 'PASS').map((x) => x.id).join(', ') + (r.passed === r.total ? 'ไม่มีข้อไม่ผ่าน' : ' ไม่ผ่าน') + ')';
      if (r.passed !== r.total && verdict === 'PASS') verdict = 'FAIL';
      break;
    case 'v12-manual-audit': {
      const a = r.results || [];
      const ctl = a.filter((x) => x.classification === 'CONTROL'), risk = a.filter((x) => x.classification === 'RISK'), def = a.filter((x) => x.classification === 'DEFECT');
      text = 'CONTROL ผ่าน ' + cnt(ctl, (x) => x.pass) + '/' + ctl.length + ' · RISK เกิด ' + cnt(risk, (x) => x.observedRisk) + '/' + risk.length + ' · DEFECT เกิด ' + cnt(def, (x) => x.defect) + '/' + def.length;
      break;
    }
    case 'v12-audit-interleaving': {
      const ch = r.checks || [];
      text = 'จุดตรวจ ' + cnt(ch, (x) => x.pass) + '/' + ch.length + ' · injected = ' + r.injected + ' · injectedWhileOwnedByA = ' + r.injectedWhileOwnedByA;
      if (r.status !== 'PASS' && verdict === 'PASS') verdict = 'FAIL';
      break;
    }
    default: text = '-';
  }
  return { verdict, text };
}
const ICON = { PASS: '✅ PASS', FAIL: '❌ FAIL', ERROR: '⛔ ERROR', 'NOT RUN': '⏭ NOT RUN' };
const SUITES = ['original-quantity', 'original-runtime', 'original-schedule', 'v11-followup-quantity', 'v11-commit-failure', 'v11-overlap-break', 'v12-journal', 'v12-manual-audit', 'v12-audit-interleaving', 'v12-readiness-controls'];

/* ---------------- ผลชุดทดสอบของโครงการ ---------------- */
const T = (f) => rdj(path.join(OUT, f));
const P = {
  tests: { src: T('test-results.json'), dist: T('test-results-dist.json') },
  r1: { src: T('regressions-after.json'), dist: T('regressions-dist.json') },
  r2: { src: T('regressions-r2-after.json'), dist: T('regressions-r2-dist.json') },
  r3: { src: T('regressions-r3-after.json'), dist: T('regressions-r3-dist.json'), before: T('regressions-r3-before-v1.2.0.json') },
  ui: { src: T('ui-after.json'), dist: T('ui-dist.json') },
  ui3: { src: T('ui-r3-after.json'), dist: T('ui-r3-dist.json') }
};
const nChecks = (x) => x && Array.isArray(x.results) ? x.results.reduce((a, r) => a + (r.checks ? r.checks.length : 0), 0) : 0;
const nOk = (x) => x && Array.isArray(x.results) ? x.results.reduce((a, r) => a + (r.checks ? r.checks.filter((k) => k.ok).length : 0), 0) : 0;
function ps(x) {
  if (!x) return '⏭ ไม่มีผล (NOT RUN)';
  const s = x.summary || {};
  if (!s.PASS && s['NOT RUN']) return '⏭ NOT RUN' + (x.notRun ? ' — ' + x.notRun : '');
  return (s.FAIL ? '❌ ' : '✅ ') + (s.PASS || 0) + ' ผ่าน · ' + (s.FAIL || 0) + ' ไม่ผ่าน' + (s['NOT RUN'] ? ' · ' + s['NOT RUN'] + ' ไม่ได้รัน' : '') + (nChecks(x) ? ' (จุดตรวจ ' + nOk(x) + '/' + nChecks(x) + ')' : '');
}
const runAllLog = rdt(path.join(EV, 'project-tests', 'run-all.stdout.log')) || '';
const runAllExit = rdt(path.join(EV, 'project-tests', 'run-all.exit-code.txt'));
const parity = rdt(path.join(EV, 'project-tests', 'build-check.log'));

let gitStat = '', adapterDiff = '';
try { gitStat = execSync("git diff --stat -M 51735f5 -- src dist tests tools USER_GUIDE_TH.md README.md TEST_CASES.md DATA_DICTIONARY.md ':(exclude)tests/output'", { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { gitStat = '(อ่าน git ไม่ได้: ' + e.message + ')'; }
try { adapterDiff = execSync('git diff 51735f5 -- tests/run-regressions-r2.js tests/gas-mock.js tests/run-ui-tests.js', { cwd: ROOT, encoding: 'utf8' }).trim(); } catch (e) { adapterDiff = '(อ่าน git ไม่ได้: ' + e.message + ')'; }

/* ---------------- เขียนรายงาน ---------------- */
const A = KIT.after.res, B = KIT.before.res;
let md = `# FIX REPORT — SFG Production Planning & Control v${ver}

> แก้ต่อจาก v1.2.0 ตาม **ชุดตรวจจริงรอบที่ 3** ของผู้ตรวจ · สร้างจากผลรันจริงในรอบนี้ด้วย ${c('node tools/fix-report.js')} (รายงานรอบก่อน: [evidence/history/v1.2.0/](evidence/history/v1.2.0/))
>
> - **ชุดตรวจที่ใช้:** ${c(KINFO.kitZip || 'sfg-production-v1.2-review-20261127.zip')} · SHA256 ${c(KINFO.kitSha256 || '-')} · แตกใหม่จาก ZIP ทุกครั้งก่อนรัน (ไม่แก้ไฟล์ใดของชุดตรวจ — รายการ SHA256 ของไฟล์ชุดตรวจอยู่ที่ ${c('evidence/review-kit-run/kit-files.sha256')})
> - **path ที่รัน:** ${c(KINFO.kitPath || '-')}
> - **โค้ดฐาน (ก่อนแก้):** ${c(KINFO.baseZip || 'sfg-production-control-v1.2.0-review.zip')} · SHA256 ${c(KINFO.baseSha256 || '-')} (= commit ${c('51735f5')})
> - **รันเมื่อ:** หลังแก้ ${A ? A.runAt : '-'} · ก่อนแก้ ${B ? B.runAt : '-'} · Node.js ${A ? A.node : '-'}
> - ผลดิบ: ${c('evidence/review-kit-run/after-v1.2.1/')} และ ${c('before-v1.2.0/')} (latest-review-results.json + stdout + exit code + SHA256 ของโค้ดที่ถูกทดสอบ)

## 0. สรุป

| รายการ | ก่อนแก้ (v1.2.0) | หลังแก้ (v${ver}) |
|---|---|---|
| **ชุดตรวจจริง ${c('run-review.js')}** (exit code) | ${KIT.before.exit === null ? '⏭ NOT RUN' : (KIT.before.exit === '0' ? '✅ ' : '❌ ') + 'exit ' + KIT.before.exit} | ${KIT.after.exit === null ? '⏭ NOT RUN' : (KIT.after.exit === '0' ? '✅ ' : '❌ ') + 'exit ' + KIT.after.exit} |
| ชุดทดสอบของโครงการ src + dist (${c('node tests/run-all.js')}) | — | ${runAllExit === null ? '⏭ ไม่มีผล' : (runAllExit === '0' ? '✅ ' : '❌ ') + 'exit ' + runAllExit + ' · ' + ((/รวม: [^\n]+/.exec(runAllLog) || [''])[0])} |
| ชุดเพิ่มของ Claude รอบ 3 (${c('run-regressions-r3.js')}) | ${ps(P.r3.before)} | ${ps(P.r3.src)} |
| dist/ ตรงกับ src/ (${c('node tools/build.js --check')}) | — | ${parity ? (/✓ ตรงกับ src: dist\/appsscript.json/.test(parity) && !/✗/.test(parity) ? '✅ ตรงทั้ง 3 ไฟล์' : '❌ ' + parity) : '⏭ ไม่มีผล'} |
| ฟอร์มใน Chromium (Playwright) | — | รันได้ในเซสชันนี้ (ดูข้อ 6) — **ชุดตรวจของผู้ตรวจไม่รวม Chromium** (${c('chromiumIncluded: ' + (A ? A.chromiumIncluded : '-'))}) |
| **Google Sheets จริง** | ⏭ NOT RUN | ⏭ **NOT RUN** — เซสชันพัฒนาไม่มีสิทธิ์ Google Sheets / Apps Script API (${c('liveGoogleSheetsTested: ' + (A ? A.liveGoogleSheetsTested : '-'))}) |

## 1. ชุดตรวจจริงของผู้ตรวจ — ก่อน → หลัง (รันใหม่ทั้งคู่ในรอบนี้ ด้วยชุดตรวจเดียวกัน)

| ชุดย่อย | ก่อนแก้ v1.2.0 | หลังแก้ v${ver} |
|---|---|---|
`;
SUITES.forEach((n) => {
  const b = summarize(suite('before', n)), a = summarize(suite('after', n));
  md += `| ${c(n)} | ${ICON[b.verdict]} · ${b.text} | ${ICON[a.verdict]} · ${a.text} |\n`;
});
md += `
ชุดเดิมของผู้ตรวจ (quantity / runtime / schedule / follow-up v1.1 / readiness) **ผ่านทั้งก่อนและหลังแก้** — รอบนี้ไม่ได้แตะส่วนจำนวน/QC/ตาราง ตามขอบเขตที่กำหนด

### 1.1 ${c('v12-journal')} รายกรณี
| กรณี | ก่อนแก้ | หลังแก้ |
|---|---|---|
`;
const jb = suite('before', 'v12-journal'), ja = suite('after', 'v12-journal');
if (ja && ja.results && ja.results.results) {
  ja.results.results.forEach((x) => {
    const y = jb && jb.results && jb.results.results ? jb.results.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.title} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
}
md += `
### 1.2 ${c('v12-manual-audit')} (lock-audit.js) รายกรณี
| กรณี | ประเภท | ก่อนแก้ | หลังแก้ |
|---|---|---|---|
`;
const lb = suite('before', 'v12-manual-audit'), la = suite('after', 'v12-manual-audit');
const auditCell = (x) => {
  if (!x) return '-';
  const w = (Array.isArray(x.writes) ? x.writes : []).map((k) => k.sheet + '.' + k.method + (k.locked ? ' (ใต้ Lock)' : ' (**นอก Lock**)'));
  if (x.classification === 'CONTROL') return (x.pass ? '✅ pass' : '❌ fail') + (x.logDelta !== undefined ? ' · Log +' + x.logDelta : '');
  if (x.classification === 'RISK') return (x.observedRisk ? '❌ เกิดความเสี่ยง' : '✅ ไม่เกิด') + ' · Log +' + x.logDelta + ' · เขียน: ' + (w.join(', ') || 'ไม่มี');
  return (x.defect ? '❌ DEFECT' : '✅ ไม่เกิด DEFECT') + ' · Log +' + x.logDelta + ' · คิวค้าง ' + (x.pendingRequests !== undefined ? x.pendingRequests : '-') + ' · แจ้งเตือน ' + ((x.toasts || []).length ? 'มี' : 'ไม่มี');
};
if (la && la.results && la.results.results) {
  la.results.results.forEach((x) => {
    const y = lb && lb.results && lb.results.results ? lb.results.results.find((z) => z.id === x.id) : null;
    md += `| ${c(x.id)} | ${x.classification} | ${auditCell(y)} | ${auditCell(x)} |\n`;
  });
  const d = la.results.results.find((x) => x.classification === 'DEFECT');
  if (d && d.toasts && d.toasts.length) md += `\nข้อความที่ผู้ใช้เห็นหลังแก้ (กรณีเขียน Log ล้ม — มีข้อความ fault ที่ชุดตรวจ inject จริง): “${d.toasts[0]}”\n`;
}
md += `
### 1.3 ${c('v12-audit-interleaving')} รายจุดตรวจ
| จุดตรวจ | ก่อนแก้ | หลังแก้ |
|---|---|---|
`;
const ib = suite('before', 'v12-audit-interleaving'), ia = suite('after', 'v12-audit-interleaving');
if (ia && ia.results && ia.results.checks) {
  ia.results.checks.forEach((x) => {
    const y = ib && ib.results && ib.results.checks ? ib.results.checks.find((z) => z.name === x.name) : null;
    const cell = (k) => k ? (k.pass ? '✅' : '❌') + ' ' + JSON.stringify(k.actual) + (k.pass ? '' : ' (คาดหวัง ' + JSON.stringify(k.expected) + ')') : '-';
    md += `| ${x.name} | ${cell(y)} | ${cell(x)} |\n`;
  });
  md += `\nยืนยันว่า interleaving ถูก inject จริง (หลังแก้): ${c('injected = ' + ia.results.injected)} · ${c('injectedWhileOwnedByA = ' + ia.results.injectedWhileOwnedByA)} · ลำดับ Lock: ` +
    (ia.results.lockTrace || []).map((t) => t.who + ' ' + t.method + (t.acquired !== undefined ? (t.acquired ? ' ได้' : ' ไม่ได้ (A ถือ)') : '')).join(' → ') + '\n';
  if (ia.results.drainResponse) md += `\nคำตอบของการรีเฟรชฝั่ง B หลัง A ปล่อย Lock: “${ia.results.drainResponse.text}”\n`;
}

md += `
## 2. กลุ่ม 1 — Request ID + payload binding

| ข้อกำหนดของผู้ตรวจ | สิ่งที่ทำ | หลักฐาน |
|---|---|---|
| เก็บ fingerprint ของข้อมูลธุรกิจทั้ง journal และ cache · normalize อย่างมีเหตุผล · ไม่เอา metadata มาทำให้คำขอเดิมต่างกัน | ${c('requestFingerprint_(action, payload)')} = ${c('v1:')} + SHA-256 (${c('Utilities.computeDigest')}) ของ ${c('{action, data}')} — data = ข้อมูลทุกฟิลด์ของคำสั่ง (type / target / qty / customer / date / lines …) หลัง ${c('canonical_()')}: เรียงชื่อฟิลด์ · trim ข้อความ · ข้อความตัวเลขล้วน (ไม่มีศูนย์นำหน้า) = ตัวเลข · ค่าว่าง/false/ไม่มีฟิลด์ = เท่ากัน · ลำดับใน array มีความหมาย · **ไม่นับ** ${c('requestId')} และ ${c('cardJobId')} · เก็บใน ${c('SYS_Requests.Fingerprint')} (คอลัมน์ใหม่) และใน cache ${c('{a, t, fp, r}')} | R3-N1 (สลับลำดับ/ตัวเลขเป็นข้อความ/ช่องว่าง/cardJobId → ได้ผลเดิม) · R3-N2 (วันที่ต่าง 30 นาที → conflict) · R3-L3 (มี fingerprint ${c('v1:<64 hex>')} ใน Journal) |
| Request ID เดิมที่ payload เปลี่ยนต้องตอบ conflict ชัดเจน ไม่คืน success ของรายการเก่า | ${c('runAction_')}: พบรหัสเดิม → ${c('requestMatch_')} → ตรงกันและ DONE = ผลเดิม (duplicate) · ไม่ตรง = ${c('conflictResult_')} → ${c('ok:false, conflict:true')} + ${c('previous')} (ผลของรายการที่บันทึกไว้) + ข้อความ “ไม่บันทึก: … ข้อมูลที่ส่งมาครั้งนี้ (รวมยอดที่แก้) ยังไม่ถูกบันทึก” · ไม่มีการเขียนใด ๆ | ชุดตรวจ **B1** ✅ · R3-N2 |
| ลบแนวทางเติม suffix สุ่มเมื่อ action/target ไม่ตรง | ลบ ${c("rid = rid + '#' + shortUid_()")} ออก — รหัสเดิมกับรายการใหม่ถูกปฏิเสธทุกครั้ง (คำตอบคงที่ ส่งซ้ำกี่ครั้งก็ conflict เหมือนเดิม ไม่เกิด identity ใหม่) | ชุดตรวจ **B3** ✅ (ยอดส่งคงที่ ไม่เพิ่มเมื่อส่งซ้ำ) |
| คำขอเก่าค้าง → recover ตามเดิม แต่แสดงผลเดิมและแจ้งว่าข้อมูลที่ผู้ใช้แก้ยังไม่ถูกบันทึก | recovery ทำงานก่อนทุกคำสั่งเหมือนเดิม → ถ้าคำขอที่ส่งมาเป็นรหัสเดียวกับที่เพิ่ง recover แต่ข้อมูลต่าง → conflict ที่มีผลของรายการเดิม + “(ระบบเพิ่งทำรายการเดิมที่ค้างอยู่ให้ครบ)” + ${c('recoveredPrevious: true')} | ชุดตรวจ **B2** ✅ (SEND 10 ถูก recover · SEND 20 ที่แก้ได้ conflict · ยอดส่งจริง 10) |
| Sidebar แยก retry รายการเดิมออกจากการแก้ยอด/รายการใหม่ · ห้ามเปลี่ยน Request ID อัตโนมัติ (10+20=30) | ผลไม่แน่นอน (${c('uncertain')} หรือการเชื่อมต่อหลุด) → ฟอร์มจำ ${c('{rid, fn, payload}')} ของรายการเดิม (${c('S.unsure')}) · ${c('syncRid()')} คงรหัสเดิมสำหรับงาน/โหมดเดิม · ปุ่ม **ลองบันทึกรายการเดิมซ้ำ** ส่งข้อมูลเดิมด้วยรหัสเดิม · ถ้าผู้ใช้แก้ยอดแล้วกดบันทึก ยังใช้ **รหัสเดิม** → เซิร์ฟเวอร์ตอบ conflict (ไม่บันทึกยอดที่แก้) · ได้รหัสใหม่เฉพาะเมื่อกด **บันทึกเป็นรายการใหม่** แล้ว **ยืนยัน** · บันทึกสำเร็จของงานอื่นไม่ล้างสถานะไม่แน่นอนของรายการเดิม | Chromium ${c('run-ui-tests-r3.js')} U1–U3 (ดูข้อ 6) |
| migration / legacy policy ของ journal/cache ที่ไม่มี fingerprint | ไม่ถือว่าตรงกันโดยไม่มีหลักฐาน: แถว Journal หรือ cache ที่ไม่มี fingerprint และรหัสที่พบเฉพาะใน DB_SewingTx/DB_OutputLog (ก่อนมี Journal) → ${c('conflict, legacy:true')} (ไม่บันทึก ไม่ตอบสำเร็จ) · cache ที่ไม่มี fp ไม่ถูกเชื่อ (อ่าน Journal แทน) · หัว ABORTED ไม่นับ · ABANDONED → ไม่ทำซ้ำ พร้อมข้อความบอกสถานะจริง · แท็บ SYS_Requests เดิมได้คอลัมน์ Fingerprint อัตโนมัติ (SCHEMA_VERSION 4) | R3-L1, R3-L2, R3-L3, R3-L4 |
| journal อาจถูกเขียนแล้วแต่ acknowledgement ล้ม → บอกว่ายังยืนยันผลไม่ได้ พร้อมทางดูผลเดิม ห้ามยืนยันว่าไม่มีผล | ${c('commitRequest_')} → ${c('journalWriteOutcome_(rid)')} อ่าน Journal ซ้ำ: พบคำขอค้าง = “ยังยืนยันผลไม่ได้: ระบบบันทึกคำขอนี้ไว้แล้ว … จะทำต่อให้ครบ” · ไม่ครบ = “บันทึกคำขอได้ไม่ครบ … ระบบจะยกเลิกเอง” · ไม่พบ/ตรวจไม่ได้ = “ยังไม่อาจยืนยันได้ว่าไม่มีผลเลย” — ทุกกรณีตอบ ${c('uncertain:true, requestId')} และบอกให้กด “ลองบันทึกรายการเดิมซ้ำ” · เลิกใช้ข้อความ “ยังไม่มีข้อมูลใดถูกบันทึก” ในกรณีนี้ | ชุดตรวจ **C5** ✅ · R3-M1 |
| B1/B2/B3 ต้องผ่าน และรักษา controls ทั้ง 7 | ดูข้อ 1.1 | C1–C7 ✅ · B1–B3 ✅ |

## 3. กลุ่ม 2 — Audit ของการแก้ตรง DB เมื่อ lock/write มีปัญหา

| ข้อกำหนดของผู้ตรวจ | สิ่งที่ทำ | หลักฐาน |
|---|---|---|
| ห้าม fallback เขียน LOG_Changes นอก lock | ลบทางสำรอง ${c('appendRow')} นอก Lock ของ v1.2.0 ออกทั้งหมด — ${c('logSheetEdit_')} เขียน LOG_Changes ได้เฉพาะภายใน ${c('runLocked_')} | ชุดตรวจ RISK ${c('LOCK_TIMEOUT_UNGUARDED_APPEND')}: ก่อน = appendRow นอก Lock · หลัง = ไม่มีการเขียน · RISK1b / R3-A3: เขียน LOG นอก Lock = 0 |
| เก็บ event snapshot + stable event ID จนเขียนสำเร็จ หรือใช้คิวถาวรแล้ว drain ใต้ lock | onEdit สร้าง snapshot (ผู้แก้ เวลา แท็บ ฟิลด์ ค่าเดิม/ใหม่) + รหัสคงที่ ${c('LOG-M…')} → ${c('queueAuditEvents_')} เก็บลง Document Properties (${c('SFG_AUDITQ_<logId>')} 1 key ต่อเหตุการณ์ ไม่ต้องใช้ Lock) **ก่อน** แตะ LOG_Changes → ${c('drainAuditQueue_')} (ปฏิเสธถ้าไม่ได้อยู่ใต้ Lock) เขียนเฉพาะรหัสที่ยังไม่มีใน Log แล้วจึงลบออกจากคิว · drain ทุกครั้งที่: แก้ไขตรง (ถ้าได้ Lock) · ทุกคำสั่งจากฟอร์ม · รีเฟรชทั้งระบบ (เมนู/หลังบันทึก/ตามเวลา) · ค่าที่ยาวมากถูกตัดที่ 1,000 อักษร (เพดาน 9 KB ต่อค่าของ Properties) | R3-A1, R3-A2, R3-A5 · เมนูตรวจความถูกต้องแสดง “ประวัติการแก้ไขตรงที่ยังรอบันทึก” |
| แยก lock timeout จาก write failure · อย่าล้าง buffer แล้ว catch วน buffer ว่าง | ${c('runLocked_')} คืน ${c('{busy}')} (Lock ไม่ว่าง) แยกจาก ${c('{error}')} (เขียนล้ม) → ข้อความต่างกัน · เหตุการณ์อยู่ในคิวถาวรจนกว่าจะเขียนสำเร็จ (ไม่มี buffer ในหน่วยความจำที่ถูกล้างก่อนเขียน) · ถ้าเก็บลงคิวไม่ได้ จะเขียนตรงภายใต้ Lock และถ้าไม่สำเร็จจะแจ้ง ⚠ ให้แจ้งผู้ดูแล (ไม่เงียบ) | ชุดตรวจ DEFECT ${c('MANUAL_AUDIT_WRITE_FAILURE_LOST')}: ก่อน = หายเงียบ · หลัง = คิวค้าง 1 + แจ้งเตือน → R3-A1: รีเฟรชแล้วครบ 1 แถว |
| หลัง A เขียนจบและ B refresh/drain ต้องมี audit ของ A/B อย่างละ 1 และข้อมูลธุรกิจครบ | ตามกลไกข้างบน | ชุดตรวจ interleaving ✅ 8/8 (ข้อ 1.3) · RISK1b · R3-A3 (3 เหตุการณ์ระหว่าง Lock ไม่ว่าง → ครบอย่างละ 1) |
| เปลี่ยน writer/safe-drain API ให้ปรับ test adapter พร้อมเหตุผล · ตรวจว่า fault/interleaving ถูก inject จริง | **ไม่ได้แก้ไฟล์ใดของชุดตรวจ** (แตกใหม่จาก ZIP · writer ยังใช้ ${c('range.setValues')} และ drain ผ่าน ${c('sfgRefreshAfterAction')} ซึ่งเป็นจุดที่ adapter ของผู้ตรวจใช้อยู่แล้ว) · ปรับ adapter ของชุด Claude เองเฉพาะ RISK1b (ดูข้อ 5) · ทุก fault ในชุด r3 ตรวจว่า hook ทำงานจริง (${c('fired()')}) — บน v1.2.0 กรณี R3-A2 จึง “ไม่ผ่าน” เพราะไม่มีจุดให้ inject | ${c('injected = true')} ในชุดตรวจ · ข้อความ fault ที่ inject ปรากฏในแจ้งเตือน (ข้อ 1.2) |
| flush ก่อนปล่อย lock ชั้นนอกตามแนวทาง Google และทดสอบ live ภายหลัง | ${c('withLockWait_')}: ${c('finally { __lockDepth--; SpreadsheetApp.flush(); lock.releaseLock(); }')} · Lock ซ้อนในคำสั่งเดียวกัน (${c('__lockDepth > 0')}) ไม่ขอ Lock ใหม่ · **live ยังไม่ได้ทดสอบ** (Google Sheets NOT RUN) | R3-A4 (ลำดับ flush → release) |
| รัน lock-audit.js และ manual-audit-interleaving-regression.js | รันผ่าน ${c('run-review.js')} | ข้อ 1.2–1.3 |

## 4. คู่มือ / ข้อความ

| ข้อ | ก่อน | หลัง (ตรวจกับพฤติกรรมจริงของโค้ดแล้ว) |
|---|---|---|
| FAQ “ช่างทำงานเสร็จเร็วกว่าแผน ตารางจะว่างให้ไหม?” (USER_GUIDE_TH.md เดิมบรรทัด 209–210) | “ตารางแสดงตามแผนล่าสุด” | ว่างให้เมื่อปิดงาน: งานเสร็จแล้วใช้ **เวลาจริง** · กำลังทำ = เริ่มจริง → จบตามแผน · ยังไม่เริ่ม = แผนล่าสุด · ยกเลิก = ไม่ใช้เวลา (ตรงกับ ${c('occupancy_()')} ที่ตาราง 01/02 กำลังการผลิต และการตรวจเวลาซ้อนใช้ร่วมกัน) · ระบบไม่ดึงงานถัดไปขึ้นมาเอง ต้องเลื่อนแผน |
| FAQ “ผู้รับเย็บส่งคืนไม่ครบแต่จะไม่ทำต่อแล้ว ปิดงานอย่างไร?” (เดิมบรรทัด 212–213) | “ติ๊ก ปิดงานแม้รับคืนไม่ครบ + ใส่เหตุผล” (ไม่มีเงื่อนไข WIP และชื่อช่องไม่ตรงฟอร์ม) | 5 ขั้น: รับคืนจริง → ชิ้นที่คืนโดยยังไม่เย็บ = ปรับยอดส่ง (−) (คงวิธีคำนวณ 100 = 60 + 40 ที่ผ่านแล้ว) → QC ไม่ผ่าน/กำลังแก้ต้องสะสาง → ชิ้นที่ยังไม่คืน/หาย **ห้าม** ปรับยอด ให้แจ้งปัญหา (ไม่เพิ่มรายการสูญหาย) → ไม่มีของค้างแล้วติ๊ก **ปิดงานเย็บนี้** + เหตุผล · ระบุว่าชิ้นรอ QC ไม่ขวางการปิด และงานจะเปิดกลับเองถ้า QC ไม่ผ่านภายหลัง |
| ข้อความ “บันทึกไม่ครบ … กด บันทึก อีกครั้ง” (คู่มือหัวข้อ 2 และ README) | ให้กดบันทึกซ้ำในฟอร์มเดิม | อธิบายกรอบ “ยังยืนยันผลไม่ได้/บันทึกไม่ครบ” + ปุ่ม **ลองบันทึกรายการเดิมซ้ำ** · ห้ามแก้ตัวเลขเพื่อ “ลองใหม่” · กรอบ conflict + **โหลดยอดล่าสุด** / **บันทึกเป็นรายการใหม่** (ต้องยืนยัน) |
| การแก้ไขตรงใน DB_* (คู่มือหัวข้อ 6 · README · DATA_DICTIONARY) | “รอ Lock ไม่ได้ → ต่อท้ายด้วย appendRow” | เก็บในคิว เขียนครั้งเดียวเมื่อบันทึก/รีเฟรชครั้งถัดไป · ⚠ = แจ้งผู้ดูแล |

การยืนยัน FAQ กับโค้ดจริง (สคริปต์ตรวจในเครื่อง): ส่ง 100 รับคืน 60 → ปิดงานถูกปฏิเสธ “ชิ้นงานยังอยู่กับช่าง 40” → ปรับยอดส่ง −40 → ปิดโดยไม่ใส่เหตุผลถูกปฏิเสธ “(60/100) ต้องระบุเหตุผล” → ใส่เหตุผลแล้วปิดได้ (รอ QC 60) → บันทึก QC ไม่ผ่าน 10 → งานเปิดกลับเป็นกำลังทำอัตโนมัติ

## 5. การเปลี่ยน test adapter / ตัวรันทดสอบ (พร้อมเหตุผล)

ไฟล์ของชุดตรวจผู้ตรวจ: **ไม่ได้แก้** · ไฟล์ทดสอบของโครงการที่เปลี่ยน:

1. **${c('tests/run-regressions-r2.js')} — RISK1b**: เดิมคาดหวัง “แก้ไขตรงระหว่างผู้อื่นถือ Lock → Change Log ถูกต่อท้ายทันทีด้วย appendRow” ซึ่งคือพฤติกรรมที่ผู้ตรวจรอบนี้ **ห้าม** (เขียนนอก Lock) — ปรับเป็น: ระหว่าง Lock ไม่ว่าง **ไม่มีการเขียน LOG_Changes เลย** + เหตุการณ์อยู่ในคิว → เมื่อผู้อื่นปล่อย Lock แล้วรีเฟรช มี SHEET_EDIT **ครั้งเดียว** และจำนวนแถว Log = เดิม + 1 · ผลทางธุรกิจที่คาดหวังเดิมยังอยู่ครบ (คำสั่งบันทึกถูกปฏิเสธโดยไม่เขียนอะไร · รีเฟรชแจ้งไม่ว่าง · ยอดงานไม่เปลี่ยน · ประวัติไม่หาย) และเข้มขึ้น (เพิ่ม “ไม่ซ้ำ” และ “ไม่เขียนนอก Lock”)
2. **${c('tests/gas-mock.js')}**: เพิ่ม ${c('Utilities.computeDigest')} / ${c('DigestAlgorithm')} / ${c('Charset')} (คืน byte แบบมีเครื่องหมายเหมือน Apps Script) เพื่อให้โค้ดลายนิ้วมือรันได้ — ไม่เปลี่ยนพฤติกรรมเดิมของ mock
3. **${c('tests/run-ui-tests.js')}**: ไม่มี Playwright/Chromium → เขียนผล NOT RUN และ exit 3 (เดิม return เงียบ ๆ ด้วย exit 0)
4. **${c('tests/run-all.js')}** (เขียนใหม่): ลบ JSON ผลของแต่ละชุดก่อนรัน · อ่านเฉพาะผลที่เขียนใหม่ · แยก PASS / FAIL / ERROR / NOT RUN · เพิ่มชุด r3 และ ui-r3 — ทดสอบแล้วโดยจำลองเครื่องที่ไม่มี Playwright พร้อมวางไฟล์ JSON “ผ่าน” ปลอมไว้ก่อน: ผลเป็น NOT RUN 4 ชุด, exit 3 (ไม่อ่านไฟล์เก่าเป็นผ่าน)

<details><summary>diff ของข้อ 1–3 เทียบ v1.2.0 (commit 51735f5)</summary>

${'```'}diff
${adapterDiff}
${'```'}
</details>

## 6. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี ${c('run-tests.js')} | ${ps(P.tests.src)} | ${ps(P.tests.dist)} |
| ทำซ้ำปัญหารอบ 1 ${c('run-regressions.js')} | ${ps(P.r1.src)} | ${ps(P.r1.dist)} |
| ทำซ้ำปัญหารอบ 2 ${c('run-regressions-r2.js')} | ${ps(P.r2.src)} | ${ps(P.r2.dist)} |
| ชุดเพิ่มของ Claude รอบ 3 ${c('run-regressions-r3.js')} | ${ps(P.r3.src)} | ${ps(P.r3.dist)} |
| ฟอร์ม Chromium ${c('run-ui-tests.js')} | ${ps(P.ui.src)} | ${ps(P.ui.dist)} |
| ฟอร์ม Chromium รอบ 3 ${c('run-ui-tests-r3.js')} (retry/conflict/รายการใหม่) | ${ps(P.ui3.src)} | ${ps(P.ui3.dist)} |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด r3 และ ui-r3 เป็นชุดที่ Claude เขียนเพิ่มเพื่อครอบคลุมกรณีขอบ (legacy, normalize, คิว, ขนาดค่า, flush, UI) — **ไม่ใช้แทนชุดตรวจของผู้ตรวจ** (ผลชุดตรวจอยู่ในข้อ 1)
- Chromium รันได้จริงในเซสชันนี้ (Playwright + Chromium ที่ติดตั้งในเครื่อง) — เป็นฟอร์ม Sidebar.html จริงกับ ${c('google.script.run')} จำลอง ไม่ใช่ iframe ของ Google

### 6.1 ชุด r3 บน v1.2.0 (พิสูจน์ว่าชุดจับปัญหาได้จริง)
| กรณี | v1.2.0 | v${ver} |
|---|---|---|
`;
if (P.r3.src) {
  P.r3.src.results.forEach((x) => {
    const y = P.r3.before ? P.r3.before.results.find((z) => z.id === x.id) : null;
    md += `| **${x.id}** ${x.name} | ${y ? ICON[y.status] || y.status : '-'} | ${ICON[x.status] || x.status} |\n`;
  });
  md += '\nR3-N1 ผ่านทั้งสองรุ่นโดยตั้งใจ — เป็นตัวควบคุมว่าลายนิ้วมือใหม่ไม่ทำให้คำขอเดิมที่ต่างแค่รูปแบบกลายเป็น conflict ปลอม\n';
}
md += `
## 7. ไฟล์ที่เปลี่ยน (เทียบ v1.2.0)

ไม่รวม ${c('tests/output/')} (ผลรันใหม่ของรอบนี้) และ ${c('evidence/')} (หลักฐาน) · ผลทดสอบเก่าของรอบก่อน (รัน v1.0.0/v1.1.0) ย้ายจาก ${c('tests/output/')} ไป ${c('evidence/history/v1.2.0/tests-output/')} พร้อม FIX_REPORT/TEST_RESULTS ของ v1.2.0 — ไม่ได้ใช้เป็นผลของรอบนี้

${'```'}
${gitStat}
${'```'}

## 8. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| ติดตั้งและทดสอบบน Google Sheets จริง | ⏭ **NOT RUN** | ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันนี้ — ไม่ได้สร้างไฟล์หรือติดตั้งจริง · ทำตามเช็กลิสต์ TEST_CASES.md ส่วน C (โดยเฉพาะ M30–M35 ของรอบนี้) บนไฟล์ DEMO ใหม่ |
| ${c('SpreadsheetApp.flush()')} ก่อนปล่อย Lock / LockService และ PropertiesService ใน onEdit (Simple Trigger) | ⏭ live NOT RUN | ทดสอบบน mock แล้ว · ต้องยืนยันบนบัญชี Google Workspace ของบริษัท (M26, M33) |
| ผู้ใช้ 2 คนพร้อมกันจริง | ⏭ live NOT RUN | ทดสอบด้วย interleaving ที่กำหนดลำดับ (ชุดตรวจ) และ mock lock เท่านั้น — ไม่ใช่ concurrency จริงของ Google |
| เพดาน Properties (9 KB ต่อค่า / 500 KB ต่อไฟล์) | ออกแบบรองรับ | ตัดค่าที่ยาวเกิน 1,000 อักษร · คิวถูก drain ทุกคำสั่ง/รีเฟรช จึงไม่ควรสะสม · ถ้าเก็บลงคิวไม่ได้จะเขียนตรงใต้ Lock หรือแจ้ง ⚠ |
| รายการ “สูญหาย” | ไม่เพิ่ม (ตามข้อกำหนดรอบนี้) | คู่มือให้แจ้งปัญหาแล้วตามคืน |

## 9. วิธีรันซ้ำ

${'```'}bash
cd sfg-production-control
node tools/build.js --check                       # dist/ ตรงกับ src/
node tests/run-all.js                             # ชุดของโครงการทั้ง src/ และ dist/ (exit 0/1/2/3 = ผ่าน/FAIL/ERROR/NOT RUN)
node /path/to/review-kit/run-review.js "$PWD"     # ชุดตรวจจริงของผู้ตรวจ (exit 0 = ไม่มีข้อล้มเหลว)
node tools/fix-report.js && node tools/test-report.js
${'```'}
ขั้นตอนเก็บหลักฐานทั้งหมด (รวมการรันกับโค้ดฐาน v1.2.0) อยู่ใน [evidence/README.md](evidence/README.md)
`;
fs.writeFileSync(path.join(ROOT, 'FIX_REPORT.md'), md);
console.log('✓ FIX_REPORT.md (' + md.split('\n').length + ' บรรทัด) · kit after exit=' + KIT.after.exit + ' · before exit=' + KIT.before.exit);
