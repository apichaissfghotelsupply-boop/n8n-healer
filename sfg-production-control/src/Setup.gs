/**
 * Setup.gs — ติดตั้ง/ซ่อมโครงสร้าง (รันซ้ำได้ ไม่ลบหรือเขียนทับข้อมูลจริงและค่าที่ผู้ใช้ตั้งไว้)
 *  - สร้างแท็บที่ยังไม่มี และเพิ่มเฉพาะคอลัมน์ที่ขาด
 *  - ค่าตั้งต้น: เพิ่มเฉพาะ Key ที่ยังไม่มี / ปฏิทินและเวลามาตรฐานเติมเฉพาะเมื่อแท็บว่าง
 *  - ไม่ใส่ข้อมูลตัวอย่าง (DEMO แยกเป็นเมนูต่างหาก)
 */

var OWNER_TH = { USER: 'ผู้ใช้กรอก (ผ่านฟอร์ม/แท็บตั้งค่า)', SYS: 'ระบบบันทึกให้', CALC: 'ระบบคำนวณจาก Log (ห้ามแก้เอง)' };
var VIEW_PROT_DESC = 'หน้าจอนี้ระบบสร้างให้ — แก้ได้เฉพาะช่องตัวกรองสีฟ้า (แถว 3)';
// v1.2.3: คอลัมน์ชนิดข้อความ (text) เป็นรูปแบบข้อความล้วน '@' ด้วย — Google Sheets จะไม่แปลง "001234" เป็น 1234 หรือ "TRUE"/"2026-12-01" เป็นค่าอื่น
var FORMAT_BY_TYPE = { date: 'dd/mm/yyyy', datetime: 'dd/mm/yyyy hh:mm', time: '@', id: '@', ref: '@', json: '@', text: '@' };
var COLUMN_FORMAT_VERSION = 1; // เพิ่มเมื่อกติการูปแบบคอลัมน์เปลี่ยน → ไฟล์ที่ติดตั้งก่อนหน้าจะถูกปรับรูปแบบให้เองครั้งเดียว (ensureColumnFormats_)

/** รูปแบบตัวเลขของคอลัมน์ตามชนิดข้อมูล (ใช้ทั้งตอน Setup และกับแถวที่ระบบเพิ่มใหม่) */
function columnFormat_(t, f) {
  if (t === 'settings' && f[0] === 'Value') return '@';
  return FORMAT_BY_TYPE[f[1]] || null;
}
/** ใส่รูปแบบคอลัมน์ให้ช่วงแถว fromRow..fromRow+n-1 ของตาราง t (เฉพาะคอลัมน์ที่ชนิดกำหนดรูปแบบไว้) */
function applyColumnFormats_(t, sh, header, fromRow, n) {
  if (!SCHEMA[t] || n <= 0) return;
  header.forEach(function (h, i) {
    var f = h ? fieldDef_(t, h) : null;
    var fmt = f ? columnFormat_(t, f) : null;
    if (fmt) sh.getRange(fromRow, i + 1, n, 1).setNumberFormat(fmt);
  });
}
/**
 * ไฟล์ที่ติดตั้งก่อน v1.2.3 และยังไม่ได้รัน ติดตั้ง/ซ่อมโครงสร้าง หลังอัปเกรด: ปรับรูปแบบคอลัมน์ของทุกตารางครั้งเดียว
 * ก่อนเขียนข้อมูลที่ขึ้นกับรูปแบบคอลัมน์ (เรียกภายใต้ Lock) — เปลี่ยนเฉพาะรูปแบบการตีความค่าใหม่ ไม่แก้ค่าที่มีอยู่
 * v1.2.4: อ่าน COLUMN_FORMAT_VERSION ไม่ได้ = “ไม่รู้สถานะ” → ปรับรูปแบบซ้ำ (ทำซ้ำได้ปลอดภัย) แทนการข้ามไป
 *         ปรับรูปแบบไม่สำเร็จ = throw — ผู้เรียกต้องหยุดก่อนเขียนข้อมูล (runAction_ แจ้งผู้ใช้ ลองใหม่ด้วยรหัสเดิมได้)
 *         บันทึก flag ไม่สำเร็จไม่ถือเป็นความผิดพลาด (ครั้งถัดไปแค่ปรับรูปแบบซ้ำ)
 */
function ensureColumnFormats_() {
  var props = null, have = null;
  try {
    props = PropertiesService.getDocumentProperties();
    have = num_(props.getProperty('COLUMN_FORMAT_VERSION'));
  } catch (e) { have = null; }
  if (have !== null && have >= COLUMN_FORMAT_VERSION) return false;
  for (var t in SCHEMA) {
    var sh = ss_().getSheetByName(SCHEMA[t].sheet);
    if (!sh) continue;
    var width = Math.max(sh.getLastColumn(), 1);
    var header = sh.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });
    applyColumnFormats_(t, sh, header, 2, Math.max(1, sh.getMaxRows() - 1));
  }
  try { (props || PropertiesService.getDocumentProperties()).setProperty('COLUMN_FORMAT_VERSION', String(COLUMN_FORMAT_VERSION)); } catch (e2) { /* ครั้งถัดไปปรับรูปแบบซ้ำ */ }
  return true;
}
/** สำหรับเส้นทางที่ไม่ใช่คำสั่งจากฟอร์ม (รีเฟรช / แก้ไขตรงในชีต): true = รูปแบบคอลัมน์พร้อมสำหรับข้อมูลที่ขึ้นกับรูปแบบ */
function columnFormatsReady_() {
  try { ensureColumnFormats_(); return true; } catch (e) { return false; }
}

var DEFAULT_STANDARDS = [
  ['STD-001', 'Napkin', '*', 'CUT', 15, 0.3, 'ผืน'],
  ['STD-002', 'Napkin', '*', 'SEW', 10, 1.5, 'ผืน'],
  ['STD-003', 'ผ้าปูโต๊ะ (Tablecloth)', '*', 'CUT', 20, 1.5, 'ผืน'],
  ['STD-004', 'ผ้าปูโต๊ะ (Tablecloth)', '*', 'SEW', 10, 4, 'ผืน'],
  ['STD-005', 'ผ้าปูที่นอน (Bed Sheet)', '*', 'CUT', 15, 1.2, 'ผืน'],
  ['STD-006', 'ผ้าปูที่นอน (Bed Sheet)', '*', 'SEW', 10, 3.5, 'ผืน'],
  ['STD-007', 'ปลอกหมอน (Pillowcase)', '*', 'CUT', 10, 0.6, 'ใบ'],
  ['STD-008', 'ปลอกหมอน (Pillowcase)', '*', 'SEW', 10, 2, 'ใบ'],
  ['STD-009', '*', '*', 'QC', 5, 0.4, 'ชิ้น']
];

function safeUi_() { try { return SpreadsheetApp.getUi(); } catch (e) { return null; } }

/** เมนู: ติดตั้ง/ซ่อมโครงสร้าง */
function setupSystem() {
  var summary = withLock_(function () { return setupStructure_(); });
  clearTableCache_();
  try { refreshAll_(); } catch (e) { summary.push('รีเฟรชหน้าจอไม่สำเร็จ: ' + e.message); }
  var ui = safeUi_();
  if (ui) ui.alert('ติดตั้ง/ซ่อมโครงสร้างเสร็จแล้ว', summary.join('\n') || 'โครงสร้างครบถ้วนแล้ว ไม่มีการเปลี่ยนแปลง', ui.ButtonSet.OK);
  return summary;
}

function setupStructure_() {
  var ss = ss_(), props = PropertiesService.getDocumentProperties(), out = [];
  var first = !props.getProperty('SCHEMA_VERSION');
  if (first) {
    try { ss.setSpreadsheetTimeZone('Asia/Bangkok'); out.push('ตั้งเขตเวลาไฟล์เป็น Asia/Bangkok'); } catch (e) { /* ignore */ }
  }
  __tzOffsetMin = null;
  for (var t in SCHEMA) out.push(ensureTable_(t));
  props.setProperty('COLUMN_FORMAT_VERSION', String(COLUMN_FORMAT_VERSION)); // ensureTable_ ใส่รูปแบบคอลัมน์ครบแล้ว
  out.push(ensureLists_());
  clearTableCache_();
  out.push(ensureSettingsDefaults_());
  out.push(ensureCalendarDefaults_());
  out.push(ensureStandardsDefaults_());
  applyDbValidations_();
  for (var v = 0; v < VIEW_SHEETS.length; v++) out.push(ensureViewSheet_(VIEW_SHEETS[v]));
  ensureOptionsSheet_();
  clearTableCache_();
  updateOptions_(buildModel_(loadData_()));
  applyControlValidations_();
  arrangeSheets_(first);
  if (first) {
    var junk = ['Sheet1', 'แผ่น1', 'ชีต1'];
    for (var j = 0; j < junk.length; j++) {
      var sh = ss.getSheetByName(junk[j]);
      if (sh && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh);
    }
    props.setProperty('INSTALLED_AT', String(nowDate_().getTime()));
  }
  props.setProperty('SCHEMA_VERSION', String(SCHEMA_VERSION));
  logChange_('SETUP', 'System', 'SETUP', 'version', '', APP_VERSION, first ? 'ติดตั้งครั้งแรก' : 'รันซ้ำ (ซ่อม/ตรวจโครงสร้าง)', 'SETUP');
  flushLog_();
  return out.filter(function (x) { return !!x; });
}

function fieldDef_(t, header) {
  var f = SCHEMA[t].fields;
  for (var i = 0; i < f.length; i++) if (fieldKey_(f[i][0]) === fieldKey_(header)) return f[i];
  return null;
}

/** สร้างแท็บตาราง/เพิ่มคอลัมน์ที่ขาด (ไม่แตะแถวข้อมูล) */
function ensureTable_(t) {
  var sc = SCHEMA[t], ss = ss_();
  var sh = ss.getSheetByName(sc.sheet), created = false;
  if (!sh) { sh = ss.insertSheet(sc.sheet); created = true; }
  var lastCol = sh.getLastColumn();
  var header = lastCol > 0 ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); }) : [];
  while (header.length && !header[header.length - 1]) header.pop();
  var have = {};
  header.forEach(function (h) { if (h) have[fieldKey_(h)] = true; });
  var added = [];
  sc.fields.forEach(function (f) { if (!have[fieldKey_(f[0])]) { header.push(f[0]); added.push(f[0]); } });
  if (header.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), header.length - sh.getMaxColumns());
  if (added.length) sh.getRange(1, 1, 1, header.length).setValues([header]);
  var width = header.length;
  var hr = sh.getRange(1, 1, 1, width);
  hr.setFontWeight('bold').setBackground(C.NAVY).setFontColor(C.WHITE).setVerticalAlignment('middle').setWrap(true);
  hr.setNotes([header.map(function (h) {
    var f = fieldDef_(t, h);
    return f ? (f[2] + '\nชนิด: ' + f[1] + '\nเจ้าของข้อมูล: ' + OWNER_TH[f[3]]) : '';
  })]);
  sh.setFrozenRows(1);
  if (sc.id) sh.setFrozenColumns(1);
  sh.setRowHeight(1, 36);
  sh.setColumnWidths(1, width, 130);
  var rowsN = Math.max(1, sh.getMaxRows() - 1);
  header.forEach(function (h, i) {
    var f = fieldDef_(t, h);
    if (!f) return;
    var fmt = columnFormat_(t, f);
    if (fmt) sh.getRange(2, i + 1, rowsN, 1).setNumberFormat(fmt);
    if (f[1] === 'bool' && sh.getName().indexOf('CFG_') === 0) {
      sh.getRange(2, i + 1, rowsN, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
    }
  });
  if (sh.getName().indexOf('DB_') === 0 || sh.getName().indexOf('LOG_') === 0 || sh.getName().indexOf('SYS_') === 0) {
    // สร้างการป้องกันแบบเตือนเฉพาะเมื่อยังไม่มี — มีอยู่แล้ว (เจ้าของตั้งเอง) = ไม่แตะ
    if (!sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) {
      sh.protect().setDescription('ฐานข้อมูลของระบบ — แนะนำให้แก้ผ่านเมนู SFG Production เท่านั้น').setWarningOnly(true);
    }
  }
  if (created) return 'สร้างแท็บ ' + sc.sheet;
  return added.length ? 'เพิ่มคอลัมน์ใน ' + sc.sheet + ': ' + added.join(', ') : '';
}

function ensureSettingsDefaults_() {
  var rows = readRows_('settings'), have = {};
  rows.forEach(function (r) { have[str_(r.key)] = true; });
  var add = DEFAULT_SETTINGS.filter(function (d) { return !have[d[0]]; }).map(function (d) {
    return { key: d[0], value: d[1], description: d[2], group: d[3] };
  });
  if (add.length) appendRows_('settings', add);
  return add.length ? 'เพิ่มค่าตั้งใหม่ ' + add.length + ' รายการ (ค่าที่ตั้งไว้เดิมไม่ถูกแก้)' : '';
}

function ensureCalendarDefaults_() {
  if (readRows_('calendars').length) return '';
  appendRows_('calendars', DEFAULT_CALENDAR_ROWS.map(function (r) {
    return { calendarId: r[0], calendarName: r[1], weekday: r[2], workStart: r[3], workEnd: r[4], breakStart: r[5], breakEnd: r[6], break2Start: r[7], break2End: r[8], note: r[9] };
  }));
  return 'สร้างปฏิทินทำงานเริ่มต้น STD (จ.–ศ. 08:30–17:30 พัก 12:00–13:00)';
}

function ensureStandardsDefaults_() {
  if (readRows_('standards').length) return '';
  var now = nowDate_();
  appendRows_('standards', DEFAULT_STANDARDS.map(function (r) {
    return { standardId: r[0], productType: r[1], fabricType: r[2], process: r[3], setupMinutes: r[4], minutesPerPiece: r[5], unit: r[6], isEstimate: true, lastUpdated: now, note: 'ค่าประมาณเริ่มต้น — ยังไม่ใช่เวลามาตรฐานจริงของโรงงาน' };
  }));
  return 'สร้างตัวอย่างเวลามาตรฐาน (ค่าประมาณ) ' + DEFAULT_STANDARDS.length + ' รายการ';
}

/** CFG_Lists: คอลัมน์ของระบบเขียนทับทุกครั้ง / คอลัมน์ของผู้ใช้เติมเฉพาะเมื่อว่าง */
function ensureLists_() {
  var ss = ss_(), sh = ss.getSheetByName(SH.LISTS), created = false;
  if (!sh) { sh = ss.insertSheet(SH.LISTS); created = true; }
  var lastCol = sh.getLastColumn(), lastRow = Math.max(sh.getLastRow(), 1);
  var vals = lastCol > 0 ? sh.getRange(1, 1, lastRow, lastCol).getValues() : [[]];
  var header = vals[0].map(function (h) { return String(h).trim(); });
  while (header.length && !header[header.length - 1]) header.pop();
  var changed = [];
  LIST_COLUMNS.forEach(function (lc) {
    var idx = header.indexOf(lc.name);
    if (idx < 0) { header.push(lc.name); idx = header.length - 1; }
    var existing = [];
    for (var r = 1; r < vals.length; r++) { var v = vals[r] && vals[r][idx] !== undefined ? String(vals[r][idx]).trim() : ''; if (v) existing.push(v); }
    var writeVals = null;
    if (lc.owner === 'SYS') writeVals = lc.values;
    else if (!existing.length && lc.values.length) writeVals = lc.values;
    if (writeVals) {
      var height = Math.max(existing.length, writeVals.length, 1);
      if (height + 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), height + 1 - sh.getMaxRows());
      if (idx + 1 > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), idx + 1 - sh.getMaxColumns());
      var col = [];
      for (var i = 0; i < height; i++) col.push([i < writeVals.length ? writeVals[i] : '']);
      sh.getRange(2, idx + 1, height, 1).setNumberFormat('@').setValues(col);
      if (lc.owner === 'USER') changed.push(lc.name);
    }
  });
  if (header.length > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), header.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground(C.NAVY).setFontColor(C.WHITE);
  sh.getRange(1, 1, 1, header.length).setNotes([header.map(function (h) {
    var lc = LIST_COLUMNS.filter(function (x) { return x.name === h; })[0];
    return lc ? (lc.owner === 'SYS' ? 'รายการของระบบ (ระบบเขียนทับทุกครั้งที่ Setup — ห้ามแก้)' : 'รายการที่ผู้ใช้เพิ่ม/แก้ได้') : '';
  })]);
  sh.setFrozenRows(1);
  sh.setColumnWidths(1, header.length, 150);
  if (created) return 'สร้างแท็บ ' + SH.LISTS;
  return changed.length ? 'เติมรายการเริ่มต้น: ' + changed.join(', ') : '';
}

/** ตำแหน่งรายการใน CFG_Lists สำหรับใช้ทำ Dropdown */
function listRange_(name) {
  var sh = ss_().getSheetByName(SH.LISTS);
  if (!sh) return null;
  var header = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(function (h) { return String(h).trim(); });
  var idx = header.indexOf(name);
  if (idx < 0) return null;
  return sh.getRange(2, idx + 1, Math.max(1, sh.getMaxRows() - 1), 1);
}

/** Dropdown ในแท็บฐานข้อมูล (ยอมให้ค่าที่ไม่อยู่ในรายการแต่แสดงคำเตือน) */
function applyDbValidations_() {
  var ss = ss_();
  COLUMN_LISTS.forEach(function (cl) {
    var sc = SCHEMA[cl[0]], sh = ss.getSheetByName(sc.sheet);
    if (!sh) return;
    var header = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(function (h) { return String(h).trim(); });
    var idx = header.indexOf(cl[1]);
    var src = listRange_(cl[2]);
    if (idx < 0 || !src) return;
    var rule = SpreadsheetApp.newDataValidation().requireValueInRange(src, true).setAllowInvalid(true).build();
    sh.getRange(2, idx + 1, Math.max(1, sh.getMaxRows() - 1), 1).setDataValidation(rule);
  });
}

function defaultControlValue_(c) {
  switch (c.type) {
    case 'date': return ''; // ว่าง = ใช้วันนี้อัตโนมัติ
    case 'list': return c.key === 'slot' ? '30' : c.values[0];
    case 'resource': case 'pdn': case 'customer': return ALL_OPTION;
    default: return '';
  }
}

/** สร้างหน้าจอหลัก + ค่าเริ่มต้นของช่องตัวกรอง + Protection แบบเตือน (ยกเว้นช่องตัวกรอง) */
function ensureViewSheet_(name) {
  var ss = ss_(), sh = ss.getSheetByName(name), created = false;
  if (!sh) { sh = ss.insertSheet(name); created = true; }
  sh.setHiddenGridlines(true);
  var ctrls = VIEW_CONTROLS[name] || [];
  var row3 = sh.getRange(3, 1, 1, Math.max(12, sh.getLastColumn())).getValues()[0];
  ctrls.forEach(function (c) {
    var rc = a1ToRC_(c.cell);
    var cur = row3[rc.col - 1];
    if (cur === '' || cur === null || cur === undefined) {
      var dv = defaultControlValue_(c);
      if (dv !== '') sh.getRange(c.cell).setValue(dv);
    }
  });
  var prots = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET);
  if (!prots.length) {
    var prot = sh.protect().setDescription(VIEW_PROT_DESC).setWarningOnly(true);
    if (ctrls.length) prot.setUnprotectedRanges(ctrls.map(function (c) { return sh.getRange(c.cell); }));
  } else {
    // มีการป้องกันอยู่แล้ว → คงตามที่เจ้าของตั้ง (ไม่ลดระดับเป็นแค่เตือน ไม่เปลี่ยนคำอธิบาย/ผู้แก้ไข)
    // อัปเดตช่องตัวกรองให้เฉพาะการป้องกันแบบเตือนที่ระบบสร้างเอง
    var own = prots.filter(function (pr) { return pr.isWarningOnly() && pr.getDescription() === VIEW_PROT_DESC; })[0];
    if (own && ctrls.length) own.setUnprotectedRanges(ctrls.map(function (c) { return sh.getRange(c.cell); }));
  }
  return created ? 'สร้างหน้าจอ ' + name : '';
}

function arrangeSheets_(first) {
  var ss = ss_();
  var order = VIEW_SHEETS.concat([SH.SET, SH.RES, SH.CAL, SH.AVAIL, SH.STD, SH.LISTS,
    SH.ORDERS, SH.LINES, SH.BATCHES, SH.JOBDB, SH.SEWTX, SH.OUTLOG, SH.RETPLAN, SH.PLANHIST, SH.LOG, 'SYS_Options']);
  var pos = 1;
  order.forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) return;
    ss.setActiveSheet(sh);
    ss.moveActiveSheet(pos++);
    if (VIEW_SHEETS.indexOf(name) >= 0) sh.setTabColor(C.BLUE);
    else if (name.indexOf('CFG_') === 0) sh.setTabColor(C.GREY);
    else sh.setTabColor(C.LINE);
    if (first && (name.indexOf('DB_') === 0 || name.indexOf('LOG_') === 0)) sh.hideSheet();
    if (name === 'SYS_Options' && !sh.isSheetHidden()) sh.hideSheet();
  });
  var home = ss.getSheetByName(SH.DASH);
  if (home) ss.setActiveSheet(home);
}

/** เมนู: แสดง/ซ่อนแท็บฐานข้อมูล */
function toggleDbSheets() {
  var ss = ss_();
  var dbs = ss.getSheets().filter(function (s) { var n = s.getName(); return n.indexOf('DB_') === 0 || n.indexOf('LOG_') === 0 || n === SH.REQ; });
  var anyHidden = dbs.some(function (s) { return s.isSheetHidden(); });
  dbs.forEach(function (s) { if (anyHidden) s.showSheet(); else s.hideSheet(); });
  ss.toast(anyHidden ? 'แสดงแท็บฐานข้อมูลแล้ว (แนะนำให้แก้ข้อมูลผ่านเมนูเท่านั้น)' : 'ซ่อนแท็บฐานข้อมูลแล้ว', APP_NAME, 5);
}
