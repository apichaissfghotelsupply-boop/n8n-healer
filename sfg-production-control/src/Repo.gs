/**
 * Repo.gs — ชั้นข้อมูล: อ่าน/เขียนตารางแบบ Batch, Change Log, กันบันทึกซ้ำ
 * - อ่านด้วย getValues() ครั้งเดียวต่อแท็บ และจับคู่คอลัมน์ด้วยชื่อหัวคอลัมน์ (ย้ายคอลัมน์ได้)
 * - เขียนด้วย setValues() ครั้งเดียวต่อกลุ่มแถว
 */

var __tableCache = {};
var __logBuffer = [];

function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function clearTableCache_() { __tableCache = {}; }

/** เปิดตาราง: คืนชีต หัวคอลัมน์ และตำแหน่งคอลัมน์ตาม key */
function openTable_(t) {
  var sc = SCHEMA[t];
  var sh = ss_().getSheetByName(sc.sheet);
  if (!sh) throw new Error('ไม่พบแท็บ ' + sc.sheet + ' — กรุณาเลือกเมนู SFG Production > ผู้ดูแลระบบ > ติดตั้ง/ซ่อมโครงสร้าง');
  var width = Math.max(sh.getLastColumn(), 1);
  var header = sh.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });
  var col = {};
  for (var i = 0; i < header.length; i++) if (header[i]) col[fieldKey_(header[i])] = i;
  var idKey = sc.id ? fieldKey_(sc.id) : null;
  return { t: t, sc: sc, sh: sh, header: header, col: col, width: width, idKey: idKey };
}

/** อ่านทุกแถวเป็น object (มี _row = เลขแถวในชีต) */
function readRows_(t) {
  if (__tableCache[t]) return __tableCache[t].rows;
  var tb = openTable_(t);
  var last = tb.sh.getLastRow();
  var rows = [];
  if (last >= 2) {
    var vals = tb.sh.getRange(2, 1, last - 1, tb.width).getValues();
    for (var r = 0; r < vals.length; r++) {
      var row = vals[r], empty = true;
      for (var c = 0; c < row.length; c++) if (row[c] !== '' && row[c] !== null) { empty = false; break; }
      if (empty) continue;
      var o = { _row: r + 2 };
      for (var k in tb.col) o[k] = row[tb.col[k]];
      rows.push(o);
    }
  }
  __tableCache[t] = { tb: tb, rows: rows };
  return rows;
}

function tableOf_(t) { readRows_(t); return __tableCache[t].tb; }

function idSet_(t) {
  var tb = tableOf_(t), rows = readRows_(t), set = {};
  for (var i = 0; i < rows.length; i++) { var v = str_(rows[i][tb.idKey]); if (v) set[v] = true; }
  return set;
}

function findRow_(t, id) {
  var tb = tableOf_(t), rows = readRows_(t);
  for (var i = 0; i < rows.length; i++) if (str_(rows[i][tb.idKey]) === id) return rows[i];
  return null;
}

/** แปลง object เป็นแถวตามลำดับหัวคอลัมน์ของชีต */
function toRowArray_(tb, obj, base) {
  var arr = base ? base.slice() : new Array(tb.width);
  for (var i = 0; i < tb.width; i++) if (arr[i] === undefined) arr[i] = '';
  for (var k in obj) {
    if (k === '_row') continue;
    if (tb.col[k] === undefined) continue;
    var v = obj[k];
    arr[tb.col[k]] = (v === null || v === undefined) ? '' : v;
  }
  return arr;
}

/** เขียนต่อท้ายตารางด้วย handle ที่เปิดไว้แล้ว (ไม่อ่านข้อมูลเดิมทั้งหมด) */
function appendWithTable_(tb, objs) {
  var sh = tb.sh;
  var start = Math.max(sh.getLastRow(), 1) + 1;
  var need = start + objs.length - 1;
  if (need > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows() + 50);
  var data = objs.map(function (o) { return toRowArray_(tb, o); });
  sh.getRange(start, 1, data.length, tb.width).setValues(data);
  return { start: start, data: data };
}

/* ---------------- Unit of Work: เขียนทั้งหมดหรือไม่เขียนเลย ----------------
 * ระหว่างคำสั่งจากฟอร์ม (runAction_) การเขียนทุกครั้งถูกเก็บไว้ในคิวก่อน และ cache ในหน่วยความจำถูกอัปเดตทันที
 * (โค้ดส่วนถัดไปจึงเห็นค่าล่าสุด) — เมื่อคำสั่งทำงานจบโดยไม่มี error จึงเขียนลงชีตจริงตามลำดับ (commit)
 * ถ้ามี error ระหว่างทาง คิวทั้งหมดถูกทิ้ง (rollback) → ไม่มีการบันทึกบางส่วน
 */
var __uow = null;

function beginUow_() { __uow = { ops: [], rowWrites: {} }; }
function inUow_() { return __uow !== null; }
function rollbackUow_() { __uow = null; clearTableCache_(); }
function commitUow_() {
  var u = __uow;
  __uow = null;
  if (!u) return 0;
  for (var i = 0; i < u.ops.length; i++) u.ops[i]();
  return u.ops.length;
}
/** งานเขียนอื่น ๆ (เช่น เพิ่มชื่อลูกค้าลงรายการ) ให้รอ commit พร้อมกัน */
function deferWrite_(fn) { if (__uow) __uow.ops.push(fn); else fn(); }

function appendData_(tb, data) {
  var sh = tb.sh;
  var start = Math.max(sh.getLastRow(), 1) + 1;
  var need = start + data.length - 1;
  if (need > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows() + 50);
  sh.getRange(start, 1, data.length, tb.width).setValues(data);
  return start;
}

/** เพิ่มหลายแถวในครั้งเดียว (และอัปเดต cache ของการทำงานรอบนี้) */
function appendRows_(t, objs) {
  if (!objs || !objs.length) return;
  var tb = tableOf_(t);
  var cache = __tableCache[t];
  var data = objs.map(function (o) { return toRowArray_(tb, o); });
  var start;
  if (__uow) {
    start = cache.nextRow || (Math.max(tb.sh.getLastRow(), 1) + 1);
    cache.nextRow = start + data.length;
    __uow.ops.push(function () { appendData_(tb, data); });
  } else {
    start = appendData_(tb, data);
  }
  for (var i = 0; i < objs.length; i++) {
    var copy = {}; for (var k in tb.col) copy[k] = data[i][tb.col[k]];
    copy._row = start + i;
    cache.rows.push(copy);
  }
}

/** แก้ไขบางฟิลด์ของแถวเดียว (อ่านค่าปัจจุบันจาก cache แล้วเขียนทั้งแถวครั้งเดียว — แก้แถวเดิมซ้ำในคำสั่งเดียวกันจะรวมเป็นการเขียนครั้งเดียว) */
function updateRow_(t, rowObj, changes) {
  var tb = tableOf_(t), cache = __tableCache[t];
  if (__uow && cache && cache.deletedPending) throw new Error('ภายในระบบ: แก้แถวหลังลบแถวของตาราง ' + t + ' ในคำสั่งเดียวกันไม่ได้');
  var base = new Array(tb.width);
  for (var k in tb.col) base[tb.col[k]] = rowObj[k];
  var arr = toRowArray_(tb, changes, base);
  for (var c in changes) if (tb.col[c] !== undefined) rowObj[c] = changes[c];
  var r = rowObj._row;
  if (__uow) {
    var key = t + ':' + r;
    var first = !__uow.rowWrites[key];
    __uow.rowWrites[key] = arr;
    if (first) {
      var u = __uow;
      u.ops.push(function () { tb.sh.getRange(r, 1, 1, tb.width).setValues([u.rowWrites[key]]); });
    }
  } else {
    tb.sh.getRange(r, 1, 1, tb.width).setValues([arr]);
  }
}

/** ลบแถว (ใช้กับแผนรับคืนรายงวดและปฏิทินเท่านั้น) — ลบจากล่างขึ้นบน */
function deleteRows_(t, rowObjs) {
  var tb = tableOf_(t);
  var rows = rowObjs.map(function (r) { return r._row; }).sort(function (a, b) { return b - a; });
  var exec = function () { for (var i = 0; i < rows.length; i++) tb.sh.deleteRow(rows[i]); };
  if (__uow) {
    var cache = __tableCache[t];
    cache.nextRow = (cache.nextRow || (Math.max(tb.sh.getLastRow(), 1) + 1)) - rows.length;
    cache.rows = cache.rows.filter(function (r) { return rowObjs.indexOf(r) < 0; });
    cache.deletedPending = true;
    __uow.ops.push(exec);
  } else {
    exec();
    delete __tableCache[t];
  }
}

/** ค่าตั้งระบบ {KEY: value} */
function readSettings_() {
  var rows = readRows_('settings'), out = {};
  for (var i = 0; i < rows.length; i++) { var k = str_(rows[i].key); if (k) out[k] = rows[i].value; }
  for (var d = 0; d < DEFAULT_SETTINGS.length; d++) if (out[DEFAULT_SETTINGS[d][0]] === undefined) out[DEFAULT_SETTINGS[d][0]] = DEFAULT_SETTINGS[d][1];
  return out;
}

/** รายการ Dropdown จาก CFG_Lists {ชื่อรายการ: [ค่า]} */
function readLists_() {
  var sh = ss_().getSheetByName(SH.LISTS), out = {};
  if (!sh || sh.getLastRow() < 1) return out;
  var vals = sh.getRange(1, 1, sh.getLastRow(), Math.max(1, sh.getLastColumn())).getValues();
  for (var c = 0; c < vals[0].length; c++) {
    var name = String(vals[0][c]).trim();
    if (!name) continue;
    var list = [];
    for (var r = 1; r < vals.length; r++) { var v = String(vals[r][c]).trim(); if (v) list.push(v); }
    out[name] = list;
  }
  return out;
}

/** โหลดข้อมูลทั้งหมดสำหรับสร้าง Model (อ่านครั้งละแท็บ) */
function loadData_() {
  var d = {};
  ['orders', 'lines', 'batches', 'jobs', 'sewtx', 'outlog', 'retplan', 'planhist', 'resources', 'calendars', 'availability', 'standards'].forEach(function (t) {
    d[t] = readRows_(t);
  });
  d.settings = readSettings_();
  return d;
}

/* ---------------- Change Log ---------------- */

function displayVal_(v) {
  if (v === null || v === undefined) return '';
  if (isDate_(v)) return fmtLM_(toLM_(v), true);
  return String(v);
}

/** บันทึกการเปลี่ยนแปลงสำคัญลง buffer (เขียนลงชีตครั้งเดียวด้วย flushLog_) */
function logChange_(action, entity, entityId, field, oldV, newV, reason, source) {
  __logBuffer.push({
    timestamp: nowDate_(), user: currentUser_(), action: action, entity: entity, entityId: entityId,
    field: field || '', oldValue: displayVal_(oldV), newValue: displayVal_(newV), reason: reason || '', source: source || 'FORM'
  });
}

/** บันทึกทุกฟิลด์ที่ค่าเปลี่ยนจริง */
function logDiff_(action, entity, entityId, rowObj, changes, reason, skipKeys) {
  skipKeys = skipKeys || ['lastUpdated', 'updatedBy'];
  for (var k in changes) {
    if (skipKeys.indexOf(k) >= 0) continue;
    var a = displayVal_(rowObj[k]), b = displayVal_(changes[k]);
    if (a !== b) logChange_(action, entity, entityId, k, rowObj[k], changes[k], reason);
  }
}

function flushLog_() {
  if (!__logBuffer.length) return;
  // ไม่อ่าน Change Log ทั้งแท็บ (อาจยาวมาก) — ใช้ตัวนับ + ตรวจรหัสแถวสุดท้าย
  var tb = openTable_('changelog');
  var existing = {};
  var last = tb.sh.getLastRow();
  if (last >= 2 && tb.col.logId !== undefined) {
    var lastId = str_(tb.sh.getRange(last, tb.col.logId + 1).getValue());
    if (lastId) existing[lastId] = true;
  }
  var rows = __logBuffer.map(function (e) { e.logId = nextId_('LOG-', 6, existing); return e; });
  __logBuffer = [];
  appendWithTable_(tb, rows);
}

/* ---------------- กันบันทึกซ้ำ ---------------- */

function isDuplicateRequest_(requestId) {
  if (!requestId) return false;
  try {
    if (CacheService.getDocumentCache().get('REQ_' + requestId)) return true;
  } catch (e) { /* ignore */ }
  var tx = readRows_('sewtx');
  for (var i = 0; i < tx.length; i++) if (str_(tx[i].requestId) === requestId) return true;
  var out = readRows_('outlog');
  for (var k = 0; k < out.length; k++) if (str_(out[k].requestId) === requestId) return true;
  return false;
}

function markRequestDone_(requestId) {
  if (!requestId) return;
  try { CacheService.getDocumentCache().put('REQ_' + requestId, '1', 21600); } catch (e) { /* ignore */ }
}

/** เวลาอัปเดตล่าสุดของหน้าจอ */
function setLastRefresh_(view) {
  try { PropertiesService.getDocumentProperties().setProperty('LAST_REFRESH_' + view, String(nowDate_().getTime())); } catch (e) { /* ignore */ }
}
