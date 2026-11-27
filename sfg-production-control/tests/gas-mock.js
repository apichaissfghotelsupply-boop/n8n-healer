/**
 * gas-mock.js — Mock ของบริการ Google Apps Script สำหรับทดสอบในเครื่อง (Node.js)
 * หลักการ: implement เฉพาะเมธอดที่มีจริงใน Apps Script และที่ระบบนี้ใช้
 *          เรียกเมธอดที่ไม่มี → TypeError (จับการพิมพ์ชื่อ API ผิดได้)
 * ข้อจำกัด: ไม่คำนวณสูตร (SPARKLINE เก็บเป็นข้อความสูตร) และไม่จำลองสิทธิ์/Quota จริง
 * เครื่องมือทดสอบ (v1.2):
 *  - __mock.failWrites({sheet, method, skip, count}) : ทำให้การเขียนลงชีตที่ระบุล้มเหลว (จำลองการบันทึกล้มกลางทาง)
 *  - __mock.ss._writes : บันทึกการเขียนทุกครั้ง {sheet, method, locked} — ใช้ตรวจว่าเขียนข้อมูลร่วมภายใต้ Document Lock เสมอ
 *  - Document Lock จำลองตามจริง: tryLock ได้ล็อก, releaseLock ปลดทันที (ไม่นับซ้อน) · ss._lock.busy = true จำลองผู้ใช้อื่นถือ Lock
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TZ = 'Asia/Bangkok';

function tzParts(date, tz) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return o;
}
function tzOffsetMin(date, tz) {
  const p = tzParts(date, tz);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}
function formatDate(date, tz, pattern) {
  const p = tzParts(date, tz);
  const off = tzOffsetMin(date, tz);
  const sign = off < 0 ? '-' : '+';
  const z = sign + String(Math.floor(Math.abs(off) / 60)).padStart(2, '0') + String(Math.abs(off) % 60).padStart(2, '0');
  return pattern.replace(/yyyy|MM|dd|HH|mm|ss|Z/g, (t) => ({ yyyy: p.year, MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second, Z: z }[t]));
}
function localDate(y, m, d, hh, mi) { // เวลาไทย → Date
  return new Date(Date.UTC(y, m - 1, d, hh || 0, mi || 0) - 7 * 3600000);
}

function colToLetters(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function a1Parse(a1) {
  const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(a1);
  if (!m) throw new Error('Mock: unsupported A1 ' + a1);
  const col = (s) => s.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
  const r1 = +m[2], c1 = col(m[1]);
  const r2 = m[3] ? +m[4] : r1, c2 = m[3] ? col(m[3]) : c1;
  return { r: r1, c: c1, nr: r2 - r1 + 1, nc: c2 - c1 + 1 };
}
const isDate = (v) => Object.prototype.toString.call(v) === '[object Date]';

/* ---------------- Range ---------------- */
class Range {
  constructor(sheet, r, c, nr, nc) {
    if (r < 1 || c < 1 || nr < 1 || nc < 1) throw new Error(`Mock: invalid range ${r},${c},${nr},${nc}`);
    if (r + nr - 1 > sheet._maxRows || c + nc - 1 > sheet._maxCols) {
      throw new Error(`The coordinates of the range are outside the dimensions of the sheet. (${sheet._name} ${r},${c},${nr},${nc} max ${sheet._maxRows}x${sheet._maxCols})`);
    }
    this._s = sheet; this._r = r; this._c = c; this._nr = nr; this._nc = nc;
  }
  _each(fn) { for (let i = 0; i < this._nr; i++) for (let j = 0; j < this._nc; j++) fn(this._s._cell(this._r + i, this._c + j, true), i, j); }
  _dims(arr, what) {
    if (!Array.isArray(arr) || arr.length !== this._nr) throw new Error(`The number of rows in the data does not match the number of rows in the range. The data has ${arr && arr.length} but the range has ${this._nr}. (${what})`);
    for (const row of arr) if (!Array.isArray(row) || row.length !== this._nc) throw new Error(`The number of columns in the data does not match the number of columns in the range. The data has ${row && row.length} but the range has ${this._nc}. (${what})`);
  }
  _setProp(prop, arr, what) { this._dims(arr, what); this._each((c, i, j) => { c[prop] = arr[i][j]; }); this._s._ss._calls++; return this; }
  _setAll(prop, v) { this._each((c) => { c[prop] = v; }); this._s._ss._calls++; return this; }
  getSheet() { return this._s; }
  getRow() { return this._r; }
  getColumn() { return this._c; }
  getLastRow() { return this._r + this._nr - 1; }
  getLastColumn() { return this._c + this._nc - 1; }
  getNumRows() { return this._nr; }
  getNumColumns() { return this._nc; }
  getA1Notation() { const a = colToLetters(this._c) + this._r; return (this._nr === 1 && this._nc === 1) ? a : a + ':' + colToLetters(this._c + this._nc - 1) + (this._r + this._nr - 1); }
  getCell(r, c) { return new Range(this._s, this._r + r - 1, this._c + c - 1, 1, 1); }
  getValues() {
    this._s._ss._calls++;
    const out = [];
    for (let i = 0; i < this._nr; i++) {
      const row = [];
      for (let j = 0; j < this._nc; j++) {
        const c = this._s._cell(this._r + i, this._c + j, false);
        let v = c ? c.v : '';
        if (c && c.f) v = '';
        row.push(isDate(v) ? new Date(v.getTime()) : (v === undefined || v === null ? '' : v));
      }
      out.push(row);
    }
    return out;
  }
  getValue() { return this.getValues()[0][0]; }
  getDisplayValues() {
    return this.getValues().map((row, i) => row.map((v, j) => {
      const c = this._s._cell(this._r + i, this._c + j, false);
      const nf = (c && c.nf) || '';
      if (isDate(v)) return formatDate(v, this._s._ss._tz, /h/.test(nf) ? 'dd/MM/yyyy HH:mm' : 'dd/MM/yyyy');
      if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
      return String(v);
    }));
  }
  getDisplayValue() { return this.getDisplayValues()[0][0]; }
  getBackgrounds() { const out = []; for (let i = 0; i < this._nr; i++) { const row = []; for (let j = 0; j < this._nc; j++) { const c = this._s._cell(this._r + i, this._c + j, false); row.push(((c && c.bg) || '#ffffff').toLowerCase()); } out.push(row); } return out; }
  setValues(values) {
    this._dims(values, 'setValues');
    this._s._ss._write(this._s._name, 'setValues');
    this._s._ss._calls++;
    this._each((c, i, j) => { this._s._assign(c, values[i][j]); });
    return this;
  }
  setValue(v) { return new Range(this._s, this._r, this._c, 1, 1).setValues([[v]]); }
  getFormulas() { const out = []; for (let i = 0; i < this._nr; i++) { const row = []; for (let j = 0; j < this._nc; j++) { const c = this._s._cell(this._r + i, this._c + j, false); row.push(c && c.f ? c.f : ''); } out.push(row); } return out; }
  clearContent() { this._s._ss._write(this._s._name, 'clearContent'); this._each((c) => { c.v = ''; c.f = null; }); this._s._ss._calls++; return this; }
  setNumberFormat(f) { return this._setAll('nf', f); }
  setNumberFormats(a) { return this._setProp('nf', a, 'setNumberFormats'); }
  setBackground(v) { return this._setAll('bg', v); }
  setBackgrounds(a) { return this._setProp('bg', a, 'setBackgrounds'); }
  setFontColor(v) { return this._setAll('fc', v); }
  setFontColors(a) { return this._setProp('fc', a, 'setFontColors'); }
  setFontWeight(v) { return this._setAll('fw', v); }
  setFontWeights(a) { return this._setProp('fw', a, 'setFontWeights'); }
  setFontSize(v) { return this._setAll('fs', v); }
  setFontSizes(a) { return this._setProp('fs', a, 'setFontSizes'); }
  setHorizontalAlignment(v) { return this._setAll('ha', v); }
  setHorizontalAlignments(a) { return this._setProp('ha', a, 'setHorizontalAlignments'); }
  setVerticalAlignment(v) { return this._setAll('va', v); }
  setVerticalAlignments(a) { return this._setProp('va', a, 'setVerticalAlignments'); }
  setWrap(b) { return this._setAll('ws', b ? 'WRAP' : 'OVERFLOW'); }
  setWrapStrategies(a) { return this._setProp('ws', a, 'setWrapStrategies'); }
  setNotes(a) { return this._setProp('note', a, 'setNotes'); }
  setDataValidation(rule) { if (rule && !rule.__dv) throw new Error('Mock: setDataValidation expects a built rule'); return this._setAll('dv', rule); }
  setBorder(top, left, bottom, right, vertical, horizontal, color, style) {
    if (arguments.length !== 6 && arguments.length !== 8) throw new Error('Mock: setBorder expects 6 or 8 arguments');
    this._s._ss._calls++;
    this._s._borders.push({ r: this._r, c: this._c, nr: this._nr, nc: this._nc, on: !!top, color: color || null });
    if (!top && !left && !bottom && !right) this._s._borders = this._s._borders.filter((b) => b.on);
    return this;
  }
}

/* ---------------- Protection / Validation ---------------- */
class Protection {
  constructor(sheet) { this._sheet = sheet; this._desc = ''; this._warn = false; this._unprot = []; }
  setDescription(d) { this._desc = d; return this; }
  setWarningOnly(b) { this._warn = b; return this; }
  setUnprotectedRanges(r) { this._unprot = r; return this; }
  getUnprotectedRanges() { return this._unprot; }
  isWarningOnly() { return this._warn; }
  getDescription() { return this._desc; }
  remove() { this._sheet._prots = this._sheet._prots.filter((p) => p !== this); }
}
class DVBuilder {
  constructor() { this._r = { __dv: true }; }
  requireValueInList(values, show) { if (!Array.isArray(values)) throw new Error('Mock: list must be array'); this._r.type = 'list'; this._r.values = values; return this; }
  requireValueInRange(range, show) { if (!(range instanceof Range)) throw new Error('Mock: requireValueInRange expects Range'); this._r.type = 'range'; this._r.range = range.getA1Notation(); return this; }
  requireDate() { this._r.type = 'date'; return this; }
  requireCheckbox() { this._r.type = 'checkbox'; return this; }
  setAllowInvalid(b) { this._r.allowInvalid = b; return this; }
  setHelpText(t) { this._r.help = t; return this; }
  build() { return Object.assign({}, this._r); }
}

/* ---------------- Sheet ---------------- */
class Sheet {
  constructor(ss, name, id) {
    this._ss = ss; this._name = name; this._id = id; this._rows = []; this._maxRows = 1000; this._maxCols = 26;
    this._frozenRows = 0; this._frozenCols = 0; this._hidden = false; this._grid = true; this._colW = {}; this._rowH = {};
    this._prots = []; this._borders = []; this._active = null; this._tab = null;
  }
  _cell(r, c, create) {
    let row = this._rows[r];
    if (!row) { if (!create) return null; row = this._rows[r] = []; }
    let cell = row[c];
    if (!cell && create) cell = row[c] = { v: '' };
    return cell || null;
  }
  _assign(cell, v) {
    cell.f = null;
    if (v === null || v === undefined) { cell.v = ''; return; }
    if (typeof v === 'string') {
      const text = cell.nf === '@';
      if (!text && v.charAt(0) === '=') { cell.f = v; cell.v = ''; return; }
      if (!text) {
        if (/^-?\d+(\.\d+)?$/.test(v.trim())) { cell.v = parseFloat(v); return; }
        if (/^(TRUE|FALSE)$/i.test(v.trim())) { cell.v = v.trim().toUpperCase() === 'TRUE'; return; }
        let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
        if (m) { cell.v = localDate(+m[1], +m[2], +m[3]); return; }
        m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
        if (m) { cell.v = localDate(1899, 12, 30, +m[1], +m[2]); return; }
      }
      cell.v = v; return;
    }
    cell.v = isDate(v) ? new Date(v.getTime()) : v;
  }
  getName() { return this._name; }
  getSheetId() { return this._id; }
  getParent() { return this._ss; }
  getRange(a, b, c, d) {
    if (typeof a === 'string') { const p = a1Parse(a); return new Range(this, p.r, p.c, p.nr, p.nc); }
    return new Range(this, a, b, c === undefined ? 1 : c, d === undefined ? 1 : d);
  }
  getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  getLastRow() {
    for (let r = this._rows.length - 1; r >= 1; r--) { const row = this._rows[r]; if (row && row.some((c) => c && ((c.v !== '' && c.v !== null && c.v !== undefined) || c.f))) return r; }
    return 0;
  }
  getLastColumn() {
    let max = 0;
    this._rows.forEach((row) => { if (!row) return; row.forEach((c, j) => { if (c && ((c.v !== '' && c.v !== null && c.v !== undefined) || c.f)) max = Math.max(max, j); }); });
    return max;
  }
  getMaxRows() { return this._maxRows; }
  getMaxColumns() { return this._maxCols; }
  insertRowsAfter(after, n) {
    this._ss._write(this._name, 'insertRowsAfter');
    if (after < this._maxRows) { const tail = this._rows.splice(after + 1); this._rows.length = after + 1 + n; tail.forEach((row, i) => { this._rows[after + 1 + n + i] = row; }); }
    this._maxRows += n; this._ss._calls++; return this;
  }
  insertColumnsAfter(after, n) { this._maxCols += n; this._ss._calls++; return this; }
  appendRow(values) {
    if (!Array.isArray(values)) throw new Error('Mock: appendRow expects an array');
    this._ss._write(this._name, 'appendRow');
    const r = this.getLastRow() + 1;
    if (r > this._maxRows) this._maxRows = r;
    values.forEach((v, j) => { this._assign(this._cell(r, j + 1, true), v); });
    this._ss._calls++; return this;
  }
  deleteRow(r) { this._ss._write(this._name, 'deleteRow'); this._rows.splice(r, 1); this._maxRows--; this._ss._calls++; return this; }
  deleteRows(r, n) { this._ss._write(this._name, 'deleteRows'); this._rows.splice(r, n); this._maxRows -= n; this._ss._calls++; return this; }
  setFrozenRows(n) { this._frozenRows = n; this._ss._calls++; }
  setFrozenColumns(n) { this._frozenCols = n; this._ss._calls++; }
  getFrozenRows() { return this._frozenRows; }
  setHiddenGridlines(b) { this._grid = !b; return this; }
  setTabColor(c) { this._tab = c; return this; }
  hideSheet() { this._hidden = true; return this; }
  showSheet() { this._hidden = false; return this; }
  isSheetHidden() { return this._hidden; }
  setColumnWidth(c, w) { this._colW[c] = w; return this; }
  setColumnWidths(c, n, w) { for (let i = 0; i < n; i++) this._colW[c + i] = w; this._ss._calls++; return this; }
  setRowHeight(r, h) { this._rowH[r] = h; return this; }
  setRowHeights(r, n, h) { for (let i = 0; i < n; i++) this._rowH[r + i] = h; this._ss._calls++; return this; }
  getProtections(type) { if (type !== 'SHEET' && type !== 'RANGE') throw new Error('Mock: ProtectionType required'); return type === 'SHEET' ? this._prots.slice() : []; }
  protect() { const p = new Protection(this); this._prots.push(p); return p; }
  getActiveRange() { return this._active; }
  setActiveRange(r) { this._active = r; return r; }
  activate() { this._ss._activeSheet = this; return this; }
}

/* ---------------- Spreadsheet ---------------- */
class Spreadsheet {
  constructor() {
    this._sheets = []; this._tz = 'America/New_York'; this._activeSheet = null; this._nextId = 1; this._toasts = []; this._calls = 0;
    this._lock = { held: false }; this._writes = []; this._faults = []; this.insertSheet('Sheet1');
  }
  /** ทุกการเขียน: บันทึกว่าถือ Lock อยู่หรือไม่ และทำให้ล้มเหลวตามที่ทดสอบสั่ง */
  _write(sheet, method) {
    this._writes.push({ sheet, method, locked: this._lock.held });
    for (const f of this._faults) {
      if (f.count <= 0) continue;
      if (f.sheet && f.sheet !== sheet) continue;
      if (f.method && f.method !== method) continue;
      if (f.skip > 0) { f.skip--; continue; }
      f.count--;
      throw new Error('Mock: injected write failure (' + sheet + '.' + method + ')');
    }
  }
  getId() { return 'mock-spreadsheet-id'; }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/mock'; }
  getName() { return 'SFG Production (mock)'; }
  getSheetByName(n) { return this._sheets.find((s) => s._name === n) || null; }
  getSheets() { return this._sheets.slice(); }
  insertSheet(name) {
    if (this.getSheetByName(name)) throw new Error('A sheet with the name "' + name + '" already exists.');
    const s = new Sheet(this, name, this._nextId++); this._sheets.push(s); this._activeSheet = s; return s;
  }
  deleteSheet(s) { this._sheets = this._sheets.filter((x) => x !== s); if (this._activeSheet === s) this._activeSheet = this._sheets[0]; }
  setActiveSheet(s) { this._activeSheet = s; return s; }
  getActiveSheet() { return this._activeSheet; }
  moveActiveSheet(pos) { const s = this._activeSheet; this._sheets = this._sheets.filter((x) => x !== s); this._sheets.splice(pos - 1, 0, s); }
  getSpreadsheetTimeZone() { return this._tz; }
  setSpreadsheetTimeZone(tz) { this._tz = tz; }
  toast(msg, title, t) { this._toasts.push(String(msg)); }
}

/* ---------------- สร้าง context ---------------- */
function createGlobals(opts) {
  opts = opts || {};
  const ss = new Spreadsheet();
  const store = { doc: {}, script: {}, user: {}, cache: {} };
  const alerts = [], sidebars = [], dialogs = [], menus = [], triggers = [];
  const props = (o) => ({
    getProperty: (k) => (k in o ? o[k] : null), setProperty: (k, v) => { o[k] = String(v); return this; },
    deleteProperty: (k) => { delete o[k]; }, getProperties: () => Object.assign({}, o), setProperties: (p) => { Object.assign(o, p); }
  });
  const ui = {
    ButtonSet: { OK: 'OK', YES_NO: 'YES_NO', OK_CANCEL: 'OK_CANCEL' },
    Button: { OK: 'OK', YES: 'YES', NO: 'NO', CANCEL: 'CANCEL' },
    alert: function (title, msg, buttons) { alerts.push({ title: String(title), msg: msg === undefined ? '' : String(msg) }); return buttons === 'YES_NO' ? (opts.answer || 'YES') : 'OK'; },
    createMenu: function (name) {
      const m = { name, items: [] };
      const api = { addItem: (l, fn) => { m.items.push({ l, fn }); return api; }, addSeparator: () => { m.items.push('-'); return api; },
        addSubMenu: (sub) => { m.items.push({ sub: sub.__m }); return api; }, addToUi: () => { menus.push(m); }, __m: m };
      return api;
    },
    showSidebar: (h) => { sidebars.push(h); }, showModelessDialog: (h, t) => { dialogs.push({ h, t }); }, showModalDialog: (h, t) => { dialogs.push({ h, t }); }
  };
  const htmlOutput = (content) => {
    const o = { _c: content, _title: '', setTitle(t) { this._title = t; return this; }, setWidth(w) { this._w = w; return this; }, setHeight(h) { this._h = h; return this; },
      setSandboxMode(m) { return this; }, getContent() { return this._c; } };
    return o;
  };
  const G = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss, getActive: () => ss, getUi: () => ui, newDataValidation: () => new DVBuilder(),
      WrapStrategy: { WRAP: 'WRAP', CLIP: 'CLIP', OVERFLOW: 'OVERFLOW' }, BorderStyle: { SOLID: 'SOLID', DOTTED: 'DOTTED', DASHED: 'DASHED' },
      ProtectionType: { SHEET: 'SHEET', RANGE: 'RANGE' }, flush: () => {}
    },
    Utilities: {
      formatDate, getUuid: () => crypto.randomUUID(), sleep: () => {},
      DigestAlgorithm: { SHA_256: 'SHA_256', MD5: 'MD5', SHA_1: 'SHA_1' }, Charset: { UTF_8: 'UTF_8', US_ASCII: 'US_ASCII' },
      // เหมือน Apps Script: คืน byte[] แบบมีเครื่องหมาย (-128..127)
      computeDigest: (alg, value, charset) => {
        const algo = { SHA_256: 'sha256', MD5: 'md5', SHA_1: 'sha1' }[alg];
        if (!algo) throw new Error('Mock: unsupported DigestAlgorithm ' + alg);
        if (charset !== undefined && charset !== 'UTF_8' && charset !== 'US_ASCII') throw new Error('Mock: unsupported Charset ' + charset);
        return Array.from(crypto.createHash(algo).update(String(value), 'utf8').digest()).map((x) => (x > 127 ? x - 256 : x));
      }
    },
    Session: { getActiveUser: () => ({ getEmail: () => opts.user || 'lead@sfg.test' }), getEffectiveUser: () => ({ getEmail: () => 'owner@sfg.test' }), getScriptTimeZone: () => TZ },
    PropertiesService: { getDocumentProperties: () => props(store.doc), getScriptProperties: () => props(store.script), getUserProperties: () => props(store.user) },
    CacheService: { getDocumentCache: () => ({ get: (k) => (k in store.cache ? store.cache[k] : null), put: (k, v, s) => { if (s > 21600) throw new Error('Mock: cache max 21600s'); store.cache[k] = String(v); }, remove: (k) => { delete store.cache[k]; } }) },
    LockService: {
      // ss._lock.busy = true จำลองว่าผู้ใช้อื่นถือ Lock อยู่ (tryLock ได้ false)
      getDocumentLock: () => ({ tryLock: () => { if (ss._lock.busy) return false; ss._lock.held = true; return true; }, waitLock: () => { if (ss._lock.busy) throw new Error('Mock: lock timeout'); ss._lock.held = true; }, releaseLock: () => { ss._lock.held = false; }, hasLock: () => ss._lock.held }),
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
    },
    HtmlService: {
      SandboxMode: { IFRAME: 'IFRAME' },
      createTemplateFromFile: (name) => {
        const file = path.join(opts.srcDir, name + '.html');
        const src = fs.readFileSync(file, 'utf8');
        const t = { evaluate() { return htmlOutput(src.replace(/<\?!=\s*(\w+)\s*\?>/g, (m, k) => String(t[k]))); } };
        return t;
      },
      createHtmlOutput: (c) => htmlOutput(c || '')
    },
    ScriptApp: {
      newTrigger: (fn) => { const t = { fn, every: null, getHandlerFunction: () => fn, getUniqueId: () => fn + triggers.length }; const b = { timeBased: () => b, everyMinutes: (n) => { if ([1, 5, 10, 15, 30].indexOf(n) < 0) throw new Error('Mock: everyMinutes must be 1,5,10,15,30'); t.every = n; return b; }, everyHours: (n) => b, create: () => { triggers.push(t); return t; } }; return b; },
      getProjectTriggers: () => triggers.slice(), deleteTrigger: (t) => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); }
    },
    console
  };
  const failWrites = (f) => { ss._faults.push(Object.assign({ sheet: null, method: null, skip: 0, count: 1 }, f)); };
  const clearFaults = () => { ss._faults = []; };
  G.__mock = { ss, store, alerts, sidebars, dialogs, menus, triggers, localDate, formatDate, failWrites, clearFaults };
  return G;
}

module.exports = { createGlobals, localDate, formatDate, a1Parse };
