/**
 * ViewCommon.gs — เครื่องมือวาดหน้าจอ (Canvas) + รีเฟรช
 *  - เตรียมค่าและรูปแบบทั้งหน้าจอในหน่วยความจำ แล้วเขียนลงชีตด้วยคำสั่งชุดเดียว (Batch Write)
 *  - ไม่ใช้ Merge Cell: บล็อกงานต่อเนื่องใช้สีเดียวกันหลายช่อง + กระจายข้อความทีละบรรทัด
 *  - รีเฟรชเกิดจาก: (1) บันทึกผ่านฟอร์ม (2) เปลี่ยนตัวกรองในแถว 3 (onEdit) (3) เมนูรีเฟรช (4) Trigger ตามเวลา (ถ้าติดตั้ง)
 */

var OPTIONS_SHEET = 'SYS_Options';
var WRAP_MAP = null;

function wrapEnum_(k) {
  if (!WRAP_MAP) WRAP_MAP = { WRAP: SpreadsheetApp.WrapStrategy.WRAP, CLIP: SpreadsheetApp.WrapStrategy.CLIP, OVERFLOW: SpreadsheetApp.WrapStrategy.OVERFLOW };
  return WRAP_MAP[k] || WRAP_MAP.CLIP;
}

/* ---------------- Canvas ---------------- */

function Canvas_() { this.cells = []; this.maxC = 0; this.widths = {}; this.heights = {}; this.borders = []; this.freezeRows = 0; this.freezeCols = 0; }

Canvas_.prototype.cell = function (r, c) {
  var row = this.cells[r - 1];
  if (!row) { row = []; this.cells[r - 1] = row; }
  var o = row[c - 1];
  if (!o) { o = {}; row[c - 1] = o; }
  if (c > this.maxC) this.maxC = c;
  return o;
};

Canvas_.prototype.set = function (r, c, v, st) {
  var o = this.cell(r, c);
  o.v = v;
  if (st) for (var k in st) o[k] = st[k];
  return this;
};

Canvas_.prototype.style = function (r1, c1, r2, c2, st) {
  for (var r = r1; r <= r2; r++) for (var c = c1; c <= c2; c++) { var o = this.cell(r, c); for (var k in st) o[k] = st[k]; }
  return this;
};

/** เขียนหลายค่าในแถวเดียว */
Canvas_.prototype.row = function (r, c, values, st) {
  for (var i = 0; i < values.length; i++) this.set(r, c + i, values[i], st);
  return this;
};

Canvas_.prototype.border = function (r1, c1, r2, c2, color) { this.borders.push([r1, c1, r2, c2, color || C.LINE]); return this; };

Canvas_.prototype.rowCount = function () { return this.cells.length; };

/** เขียนลงชีต: ล้างพื้นที่เดิมด้วยการเขียนทับ (ไม่ต้อง clear แยก) */
Canvas_.prototype.flush = function (sh) {
  var props = PropertiesService.getDocumentProperties();
  var key = 'SIZE_' + sh.getName();
  var prev = String(props.getProperty(key) || '0,0').split(',');
  var R = Math.max(this.cells.length, sh.getLastRow(), num_(prev[0]), 1);
  var Cn = Math.max(this.maxC, sh.getLastColumn(), num_(prev[1]), 1);
  if (R > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), R - sh.getMaxRows());
  if (Cn > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), Cn - sh.getMaxColumns());
  var V = [], BG = [], FC = [], FW = [], FS = [], HA = [], VA = [], WS = [], NF = [];
  for (var r = 0; r < R; r++) {
    var row = this.cells[r] || [];
    var v = [], bg = [], fc = [], fw = [], fs = [], ha = [], va = [], ws = [], nf = [];
    for (var c = 0; c < Cn; c++) {
      var o = row[c] || {};
      var val = o.v === undefined || o.v === null ? '' : o.v;
      v.push(val);
      bg.push(o.bg || C.WHITE); fc.push(o.fc || C.TEXT); fw.push(o.b ? 'bold' : 'normal'); fs.push(o.fs || 10);
      ha.push(o.ha || 'left'); va.push(o.va || 'middle'); ws.push(wrapEnum_(o.wrap || 'CLIP'));
      nf.push(o.nf || (isDate_(val) ? 'dd/mm/yyyy' : (typeof val === 'string' && val.charAt(0) === '=' ? '0' : (typeof val === 'number' ? (val % 1 === 0 ? '#,##0' : '#,##0.0#') : '@'))));
    }
    V.push(v); BG.push(bg); FC.push(fc); FW.push(fw); FS.push(fs); HA.push(ha); VA.push(va); WS.push(ws); NF.push(nf);
  }
  var rg = sh.getRange(1, 1, R, Cn);
  rg.setBorder(false, false, false, false, false, false);
  rg.setNumberFormats(NF);
  rg.setValues(V);
  rg.setBackgrounds(BG);
  rg.setFontColors(FC);
  rg.setFontWeights(FW);
  rg.setFontSizes(FS);
  rg.setHorizontalAlignments(HA);
  rg.setVerticalAlignments(VA);
  rg.setWrapStrategies(WS);
  for (var b = 0; b < this.borders.length; b++) {
    var x = this.borders[b];
    sh.getRange(x[0], x[1], x[2] - x[0] + 1, x[3] - x[1] + 1).setBorder(true, true, true, true, null, null, x[4], SpreadsheetApp.BorderStyle.SOLID);
  }
  props.setProperty(key, this.cells.length + ',' + this.maxC);
  this.applyLayout_(sh, R, Cn, props);
};

/** ขนาดคอลัมน์/แถว/Freeze — ตั้งเฉพาะเมื่อเปลี่ยน (ลดจำนวนคำสั่ง) */
Canvas_.prototype.applyLayout_ = function (sh, R, Cn, props) {
  var w = [], h = [];
  for (var c = 1; c <= Cn; c++) w.push(this.widths[c] || 100);
  for (var r = 1; r <= R; r++) h.push(this.heights[r] || 21);
  var sig = w.join('.') + '|' + h.join('.') + '|' + this.freezeRows + ',' + this.freezeCols;
  var key = 'LAYOUT_' + sh.getName();
  if (props.getProperty(key) === sig) return;
  var groups = function (arr) {
    var out = [], s = 0;
    for (var i = 1; i <= arr.length; i++) if (i === arr.length || arr[i] !== arr[s]) { out.push([s + 1, i - s, arr[s]]); s = i; }
    return out;
  };
  groups(w).forEach(function (g) { sh.setColumnWidths(g[0], g[1], g[2]); });
  groups(h).forEach(function (g) { sh.setRowHeights(g[0], g[1], g[2]); });
  sh.setFrozenRows(this.freezeRows);
  sh.setFrozenColumns(this.freezeCols);
  props.setProperty(key, sig);
};

/* ---------------- ส่วนหัวหน้าจอ ---------------- */

var ST = {
  title: { bg: C.NAVY, fc: C.WHITE, b: true, fs: 14, wrap: 'OVERFLOW' },
  titleR: { bg: C.NAVY, fc: '#CBD5E1', fs: 9, ha: 'right' },
  sub: { fc: C.MUTED, fs: 9, wrap: 'OVERFLOW' },
  label: { fc: C.MUTED, fs: 9, ha: 'right', b: true },
  ctrl: { bg: '#DBEAFE', fc: C.NAVY, b: true, fs: 10, ha: 'center' },
  sec: { bg: C.LIGHT, fc: C.NAVY, b: true, fs: 11, wrap: 'OVERFLOW' },
  th: { bg: C.NAVY_2, fc: C.WHITE, b: true, fs: 9, ha: 'center', wrap: 'WRAP' },
  td: { fs: 9 },
  tdc: { fs: 9, ha: 'center' },
  tdr: { fs: 9, ha: 'right' },
  muted: { fc: C.MUTED, fs: 9 },
  note: { fc: C.MUTED, fs: 8, wrap: 'OVERFLOW' }
};

function lastRefreshText_() {
  return 'อัปเดตล่าสุด ' + fmtLM_(nowLM_(), true) + ' น.';
}

/**
 * วาดแถว 1–4: ชื่อหน้าจอ / คำอธิบาย / ช่องตัวกรอง / คำอธิบายสี
 * @return {number} แถวแรกที่ใช้วาดเนื้อหาได้
 */
function drawHeader_(cv, name, title, subtitle, ctl, width, legend) {
  cv.style(1, 1, 1, width, ST.title);
  cv.set(1, 1, title, ST.title);
  cv.set(1, width, lastRefreshText_(), ST.titleR);
  cv.heights[1] = 34;
  cv.set(2, 1, subtitle, ST.sub);
  (VIEW_CONTROLS[name] || []).forEach(function (c) {
    var rc = a1ToRC_(c.cell);
    cv.set(3, rc.col - 1, c.label, ST.label);
    var v = ctl.raw[c.key];
    cv.set(3, rc.col, v === undefined || v === null ? '' : v, ST.ctrl);
    if (c.type === 'date') cv.cell(3, rc.col).nf = 'dd/mm/yyyy';
  });
  cv.heights[3] = 26;
  if (legend !== false) drawStatusLegend_(cv, 4, 1);
  return 6;
}

function drawStatusLegend_(cv, r, c) {
  var items = [
    ['○ วางแผน', STATUS_COLOR['Planned']], ['▶ กำลังทำ', STATUS_COLOR['In Progress']], ['✓ เสร็จ', STATUS_COLOR['Completed']],
    ['■ ติดปัญหา / ◷ รอวัตถุดิบ', STATUS_COLOR['Blocked']], ['⚠ เกินกำหนด / เวลาซ้อน', STATUS_COLOR['Conflict']]
  ];
  cv.set(r, c, 'สถานะ:', { fc: C.MUTED, fs: 8, b: true });
  for (var i = 0; i < items.length; i++) cv.set(r, c + 1 + i, items[i][0], { bg: items[i][1].body, fc: items[i][1].head === '#64748B' ? C.TEXT : items[i][1].head, fs: 8, b: true, ha: 'center' });
}

/* ---------------- ตัวกรอง ---------------- */

/** อ่านค่าตัวกรองแถว 3 (อ่านครั้งเดียว) */
function readControls_(sh, name, m) {
  var ctrls = VIEW_CONTROLS[name] || [];
  var vals = sh.getRange(3, 1, 1, 12).getValues()[0];
  var out = { raw: {} };
  ctrls.forEach(function (c) {
    var rc = a1ToRC_(c.cell), v = vals[rc.col - 1];
    out.raw[c.key] = v;
    if (c.type === 'date') {
      var lm = toLM_(v);
      out[c.key] = lm === null ? m.today : dayOf_(lm);   // ว่าง = วันนี้ (เลื่อนตามวันจริงอัตโนมัติ)
      out.raw[c.key] = lm === null ? '' : v;
    } else if (c.type === 'resource' || c.type === 'pdn' || c.type === 'customer') {
      var s = str_(v);
      out[c.key] = (!s || s === ALL_OPTION) ? '' : s.split(' · ')[0].trim();
      if (!s) out.raw[c.key] = ALL_OPTION;
    } else if (c.key === 'slot') {
      var n = num_(v);
      out.slot = [15, 30, 60].indexOf(n) >= 0 ? n : m.cfg.slot;
      out.raw.slot = String(out.slot);
    } else {
      out[c.key] = str_(v) || (c.values ? c.values[0] : '');
      if (!str_(v) && c.values) out.raw[c.key] = c.values[0];
    }
  });
  return out;
}

/** ชีตตัวเลือก Dropdown ที่เปลี่ยนตามข้อมูล (ทรัพยากร/PDN/ลูกค้า) */
function ensureOptionsSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(OPTIONS_SHEET);
  if (!sh) { sh = ss.insertSheet(OPTIONS_SHEET); sh.hideSheet(); }
  return sh;
}

function updateOptions_(m) {
  var sh = ensureOptionsSheet_();
  var fmt = function (r) { return r.id + ' · ' + r.name; };
  var act = m.resList.filter(function (r) { return r.active; });
  var cols = [
    ['CUT'].concat([ALL_OPTION], act.filter(function (r) { return !r.external && r.processes.indexOf('CUT') >= 0; }).map(fmt)),
    ['SEW'].concat([ALL_OPTION], act.filter(function (r) { return !r.external && r.processes.indexOf('SEW') >= 0; }).map(fmt)),
    ['SEW_ALL'].concat([ALL_OPTION], act.filter(function (r) { return r.processes.indexOf('SEW') >= 0; }).map(fmt)),
    ['ALL'].concat([ALL_OPTION], act.map(fmt)),
    ['PDN'].concat([ALL_OPTION], m.orderList.filter(function (o) { return o.active; }).map(function (o) { return o.id + ' · ' + o.customer; })),
    ['CUSTOMER'].concat([ALL_OPTION], uniq_(m.orderList.filter(function (o) { return o.active; }).map(function (o) { return o.customer; })).sort())
  ];
  var H = Math.max.apply(null, cols.map(function (c) { return c.length; }));
  var prevH = Math.max(sh.getLastRow(), 1);
  var rows = Math.max(H, prevH, 2);
  if (rows > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (cols.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), cols.length - sh.getMaxColumns());
  var grid = [];
  for (var r = 0; r < rows; r++) grid.push(cols.map(function (c) { return r < c.length ? c[r] : ''; }));
  sh.getRange(1, 1, rows, cols.length).setNumberFormat('@').setValues(grid);
}

function optionsColumnFor_(c) {
  if (c.type === 'pdn') return 5;
  if (c.type === 'customer') return 6;
  if (c.process === 'CUT') return 1;
  if (c.process === 'SEW') return c.includeExternal ? 3 : 2;
  return 4;
}

/** ตั้ง Data Validation ของช่องตัวกรอง (เรียกตอน Setup) */
function applyControlValidations_() {
  var ss = ss_(), opt = ensureOptionsSheet_();
  VIEW_SHEETS.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) return;
    (VIEW_CONTROLS[name] || []).forEach(function (c) {
      var rule = null;
      if (c.type === 'date') rule = SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText('เลือกวันที่ (ดับเบิลคลิกเพื่อเปิดปฏิทิน)').build();
      else if (c.type === 'list') rule = SpreadsheetApp.newDataValidation().requireValueInList(c.values, true).setAllowInvalid(false).build();
      else if (c.type === 'resource' || c.type === 'pdn' || c.type === 'customer') {
        rule = SpreadsheetApp.newDataValidation().requireValueInRange(opt.getRange(2, optionsColumnFor_(c), 500, 1), true).setAllowInvalid(true).build();
      }
      if (rule) sh.getRange(c.cell).setDataValidation(rule);
    });
  });
}

/* ---------------- รีเฟรช ---------------- */

var VIEW_RENDERERS = {};

function renderView_(name, m) {
  var sh = ss_().getSheetByName(name);
  if (!sh) return;
  var fn = VIEW_RENDERERS[name];
  if (!fn) {
    var map = {};
    map[SH.CUT] = renderCuttingView_; map[SH.SEW] = renderSewingView_; map[SH.WEEK] = renderWeeklyView_;
    map[SH.TRACK] = renderTrackerView_; map[SH.DASH] = renderDashboardView_; map[SH.JOBS] = renderJobsView_;
    fn = map[name];
  }
  fn(sh, m);
  setLastRefresh_(name);
}

/**
 * รีเฟรชทุกหน้าจอ (คำนวณ Model ครั้งเดียว) — ภายใต้ Document Lock เพราะเขียน DB_Jobs (ยอดที่คำนวณ), SYS_Options และหน้าจอ 01–06
 * ซึ่งใช้ร่วมกับคำสั่งบันทึกของผู้ใช้คนอื่น · ทำคำขอที่บันทึกค้างให้ครบก่อนวาดหน้าจอ
 */
function refreshAll_() {
  return withLock_(function () {
    var note = '';
    // v1.2.4: ทำคำขอค้าง (ข้อมูลธุรกิจ) ต่อเฉพาะเมื่อรูปแบบคอลัมน์ข้อความพร้อม — ไม่พร้อมให้เลื่อนไปรอบถัดไป (คำขอยังค้างใน Journal)
    if (columnFormatsReady_()) {
      try {
        var rec = recoverPendingRequests_();
        if (rec.length) note = ' · ทำรายการที่บันทึกค้างให้ครบ ' + rec.length + ' รายการ';
      } catch (e) { note = ' · ⚠ ' + e.message; }
    } else note = ' · ⚠ ยังเตรียมรูปแบบคอลัมน์ข้อความไม่สำเร็จ — เลื่อนการทำรายการค้างไปครั้งถัดไป';
    // ประวัติการแก้ไขตรงที่ค้างในคิว → LOG_Changes (ภายใต้ Lock เดียวกัน)
    // v1.2.5: ไม่ขึ้นกับผลปรับรูปแบบทั้งไฟล์ด้านบน — ตัวเขียนตั้งรูปแบบข้อความให้แถวที่จะเขียนเองก่อน ตั้งไม่ได้ = ไม่เขียนและไม่ลบออกจากคิว
    // v1.2.6: drain ซ่อมแถวที่ทางสำรองบันทึกแบบลดระดับก่อน (ช่อง Entity ID / Old / New กลับเป็นข้อความตรงตามต้นทาง)
    var aud = drainAuditQueueSafe_();
    if (__auditRepaired > 0) note += ' · ซ่อมค่าข้อความของประวัติที่บันทึกแบบลดระดับ ' + __auditRepaired + ' รายการ'; // v1.2.6
    if (aud >= 0 && __auditRepairPending > 0) note += ' · ยังรอซ่อม ' + __auditRepairPending + ' รายการ (ทำต่อเมื่อรีเฟรชหรือบันทึกครั้งถัดไป)'; // v1.2.7
    if (aud > 0) note += ' · บันทึกประวัติการแก้ไขตรงที่ค้าง ' + aud + ' รายการ';
    else if (aud < 0) note += ' · ⚠ ยังบันทึกประวัติการแก้ไขตรงที่ค้างไม่สำเร็จ (เก็บไว้ในคิว' + (__auditDrainErr ? ': ' + __auditDrainErr : '') + ')';
    clearTableCache_();
    var m = buildModel_(loadData_());
    updateOptions_(m);
    syncJobQtyCacheFromModel_(m);
    VIEW_SHEETS.forEach(function (name) { renderView_(name, m); });
    return lastRefreshText_() + note;
  });
}

/** วาดหน้าจอเดียวใหม่ (เปลี่ยนตัวกรอง) — รอ Lock สั้น ๆ เพราะเรียกจาก onEdit (Simple Trigger จำกัดเวลา 30 วินาที) */
function refreshView_(name) {
  return withLockWait_(8000, function () {
    clearTableCache_();
    var m = buildModel_(loadData_());
    renderView_(name, m);
  });
}

/** เขียนยอด Completed/Rejected Qty ที่คำนวณจาก Log กลับลง DB_Jobs (เป็นค่าที่ระบบดูแล) */
function syncJobQtyCacheFromModel_(m) {
  var tb = tableOf_('jobs'), rows = readRows_('jobs');
  if (!rows.length || tb.col.completedQty === undefined || tb.col.rejectedQty === undefined) return;
  var last = tb.sh.getLastRow(), cc = tb.col.completedQty + 1, rc = tb.col.rejectedQty + 1;
  var compl = tb.sh.getRange(2, cc, last - 1, 1).getValues(), rej = tb.sh.getRange(2, rc, last - 1, 1).getValues();
  var changed = false;
  rows.forEach(function (r) {
    var j = m.jobs[str_(r.jobId)];
    if (!j) return;
    var i = r._row - 2;
    if (compl[i][0] === '' || num_(compl[i][0]) !== j.completedQty) { compl[i][0] = j.completedQty; changed = true; }
    if (rej[i][0] === '' || num_(rej[i][0]) !== j.rejectedQty) { rej[i][0] = j.rejectedQty; changed = true; }
  });
  if (changed) {
    tb.sh.getRange(2, cc, last - 1, 1).setValues(compl);
    tb.sh.getRange(2, rc, last - 1, 1).setValues(rej);
  }
}

/* ---------------- ตัวช่วยแสดงผล ---------------- */

function flagText_(j, max) {
  if (!j.flags || !j.flags.length) return '';
  var list = j.flags.slice(0, max || 3).map(function (f) { return '⚠ ' + f.th; });
  if (j.flags.length > (max || 3)) list.push('+' + (j.flags.length - (max || 3)));
  return list.join(' · ');
}

function flagDetail_(j) {
  return (j.flags || []).map(function (f) { return '⚠ ' + f.th + (f.detail ? ': ' + f.detail : ''); }).join('\n');
}

function statusColor_(j) {
  return STATUS_COLOR[j.dispStatus] || STATUS_COLOR[j.status] || STATUS_COLOR['Planned'];
}

function hasRed_(j) { return hasFlag_(j, 'OVERDUE') || hasFlag_(j, 'CONFLICT'); }

function resLabel_(m, resId) {
  if (!resId) return 'ยังไม่กำหนด';
  var r = m.res[resId];
  return r ? r.name : resId;
}

function productText_(m, j) {
  var l = m.lines[j.lineId];
  return l ? l.product : '';
}

function customerText_(m, j) {
  var o = m.orders[j.pdnId];
  return o ? o.customer : '';
}

function unitText_(m, j) {
  var l = m.lines[j.lineId];
  return l ? l.unit : '';
}

/** แถบความคืบหน้าด้วย SPARKLINE (สูตรของ Google Sheets) */
function sparkBar_(ratio, color, max) {
  var v = isFinite(ratio) ? Math.max(0, Math.min(ratio, max || 1)) : (max || 1);
  return '=SPARKLINE(' + (Math.round(v * 1000) / 1000) + ',{"charttype","bar";"max",' + (max || 1) + ';"color1","' + color + '"})';
}

function sectionTitle_(cv, r, width, text) {
  cv.style(r, 1, r, width, ST.sec);
  cv.set(r, 1, text, ST.sec);
  cv.heights[r] = 26;
  return r + 1;
}

function tableHeader_(cv, r, c, headers) {
  cv.row(r, c, headers, ST.th);
  cv.heights[r] = 34;
  return r + 1;
}

/** แถวสลับสีอ่อนให้อ่านง่าย */
function zebra_(cv, r, c1, c2, i) {
  if (i % 2 === 1) cv.style(r, c1, r, c2, { bg: '#F8FAFC' });
}
