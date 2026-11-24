/**
 * render-previews.js — วาดหน้าจอจาก mock เป็น HTML แล้วถ่ายภาพด้วย Playwright (ตรวจหน้าตาแบบออฟไลน์)
 * รัน: node tests/render-previews.js
 * หมายเหตุ: เป็นภาพจำลองจากค่าและรูปแบบที่ระบบเขียนลงชีต ไม่ใช่ภาพจาก Google Sheets จริง
 */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { createGlobals, localDate } = require('./gas-mock');

const SRC = path.join(__dirname, '..', 'src');
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

const G = createGlobals({ srcDir: SRC });
const C = vm.createContext(G);
vm.runInContext(fs.readdirSync(SRC).filter((f) => f.endsWith('.gs')).sort().map((f) => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n;\n'), C);
C.SFG_NOW_OVERRIDE = localDate(2026, 11, 24, 10, 0).getTime();
C.setupSystem();
C.loadDemoData();
C.refreshAll_();
const ss = C.__mock.ss;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function sheetHtml(sh, maxRows) {
  const R = Math.min(sh.getLastRow(), maxRows || 400), Cn = sh.getLastColumn();
  let w = 0, cols = '';
  for (let c = 1; c <= Cn; c++) { const cw = sh._colW[c] || 100; w += cw; cols += `<col style="width:${cw}px">`; }
  let rows = '';
  for (let r = 1; r <= R; r++) {
    const h = sh._rowH[r] || 21;
    let tds = '';
    for (let c = 1; c <= Cn; c++) {
      const cell = sh._cell(r, c, false) || {};
      let v = cell.f ? '' : cell.v;
      if (Object.prototype.toString.call(v) === '[object Date]') v = G.Utilities.formatDate(v, 'Asia/Bangkok', 'dd/MM/yyyy');
      let inner = esc(v === undefined || v === null ? '' : v).replace(/\n/g, '<br>');
      if (cell.f && /SPARKLINE/.test(cell.f)) {
        const m = /SPARKLINE\(([\d.]+),.*"max",([\d.]+);"color1","(#[0-9A-Fa-f]{6})"/.exec(cell.f);
        if (m) inner = `<div style="background:#E5E7EB;height:10px;border-radius:2px"><div style="width:${Math.min(100, (+m[1] / +m[2]) * 100)}%;height:10px;background:${m[3]};border-radius:2px"></div></div>`;
      }
      const ws = cell.ws || 'CLIP';
      const style = [`background:${cell.bg || '#fff'}`, `color:${cell.fc || '#0F172A'}`, `font-weight:${cell.fw || 'normal'}`, `font-size:${(cell.fs || 10) + 1}px`,
        `text-align:${cell.ha || 'left'}`, `vertical-align:${cell.va === 'top' ? 'top' : cell.va === 'bottom' ? 'bottom' : 'middle'}`, `height:${h}px`,
        ws === 'WRAP' ? 'white-space:normal;word-break:break-word' : 'white-space:nowrap', ws === 'OVERFLOW' ? 'overflow:visible;position:relative;z-index:1' : 'overflow:hidden'].join(';');
      const div = ws === 'OVERFLOW' ? `position:relative;z-index:2;width:max-content;max-width:${w}px;max-height:${h}px` : `max-height:${h}px;overflow:hidden`;
      tds += `<td style="${style}"><div style="${div}">${inner}</div></td>`;
    }
    rows += `<tr>${tds}</tr>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(sh.getName())}</title><style>
    body{margin:0;font-family:'Loma','Garuda','Noto Sans Thai',Arial,sans-serif;background:#fff}
    table{border-collapse:collapse;table-layout:fixed;width:${w}px} td{border:1px solid #F1F5F9;padding:1px 4px;line-height:1.25;overflow:hidden}
    .tag{position:fixed;right:8px;top:8px;background:#FEF3C7;color:#78350F;font:12px Arial;padding:4px 8px;border-radius:6px;z-index:9}
  </style></head><body><div class="tag">ภาพจำลองจาก mock (ไม่ใช่ Google Sheets จริง)</div><table>${cols}${rows}</table></body></html>`;
}

const views = ['01 ตารางตัด', '02 ตารางเย็บ', '03 แผนสัปดาห์', '04 ติดตามงานเย็บ', '05 Dashboard', '06 จัดการงาน'];
const files = [];
views.forEach((v, i) => {
  const f = path.join(OUT, `view-0${i + 1}.html`);
  fs.writeFileSync(f, sheetHtml(ss.getSheetByName(v)));
  files.push({ f, name: `view-0${i + 1}`, width: 1600 });
});

// ฟอร์ม Sidebar: stub google.script.run ด้วยข้อมูลจริงจาก Model
const sidebarSrc = fs.readFileSync(path.join(SRC, 'Sidebar.html'), 'utf8');
function formPage(mode, jobId, dialog, extra) {
  const ctx = C.sfgGetContext(mode);
  const jobs = {};
  ctx.jobs.forEach((j) => { jobs[j.id] = C.sfgGetJobInfo(j.id); });
  const fixtures = { ctx, jobs, selected: jobId };
  const stub = `<script>window.FIX=${JSON.stringify(fixtures)};
  window.google={script:{host:{close:function(){}}}};
  Object.defineProperty(window.google.script,'run',{get:function(){var h={};var api={withSuccessHandler:function(f){h.s=f;return api;},withFailureHandler:function(f){h.f=f;return api;}};
    var reply=function(v){setTimeout(function(){h.s&&h.s(v);},5);};
    api.sfgGetContext=function(){reply(FIX.ctx);}; api.sfgGetJobInfo=function(id){reply(FIX.jobs[id]);}; api.sfgGetSelectedJobId=function(){reply(FIX.selected);};
    api.sfgSuggestEnd=function(){reply({ok:true,minutes:105,end:'2026-11-25T14:15',isEstimate:true,source:'เวลามาตรฐาน STD-001 (ค่าประมาณ)'});};
    return api;}});</script>`;
  const boot = JSON.stringify({ mode, jobId: jobId || '', dialog: !!dialog });
  return sidebarSrc.replace('<?!= boot ?>', boot).replace('<head>', '<head>' + stub + (extra || ''));
}
const m = C.buildModel_(C.loadData_());
const sewOut = m.jobList.find((j) => j.pdnId === 'DEMO-PDN-02' && j.process === 'SEW').id;
const cutJob = m.jobList.find((j) => j.pdnId === 'DEMO-PDN-01' && j.process === 'CUT' && j.status === 'In Progress').id;
[['form-console', 'console', cutJob, false], ['form-receive', 'receive', sewOut, false], ['form-output-cut', 'output', cutJob, false],
  ['form-job', 'job', '', true], ['form-order', 'order', '', true], ['form-settings', 'settings', '', true]].forEach((x) => {
  const f = path.join(OUT, x[0] + '.html');
  fs.writeFileSync(f, formPage(x[1], x[2], x[3]));
  files.push({ f, name: x[0], width: x[3] ? 860 : 300, form: true });
});

(async () => {
  let chromium;
  try { chromium = require('playwright').chromium; } catch (e) { console.log('ไม่มี Playwright — สร้างเฉพาะไฟล์ HTML ใน tests/output'); return; }
  const browser = await chromium.launch();
  for (const x of files) {
    const page = await browser.newPage({ viewport: { width: x.width, height: x.form ? 900 : 1000 }, deviceScaleFactor: 1 });
    await page.goto('file://' + x.f);
    await page.waitForTimeout(x.form ? 400 : 100);
    await page.screenshot({ path: path.join(OUT, x.name + '.png'), fullPage: true });
    await page.close();
    console.log('📸 ' + x.name + '.png');
  }
  await browser.close();
})();
