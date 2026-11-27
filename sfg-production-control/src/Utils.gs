/**
 * Utils.gs — ฟังก์ชันช่วยทั่วไป: เวลา (Asia/Bangkok), รหัส, การล็อก, การแปลงค่า
 *
 * หลักการเวลา: ภายใน Logic ใช้ "นาทีตามเวลาท้องถิ่น" (Local Minutes: LM)
 *   LM = floor((UTC ms + offset ms) / 60000)  → วัน = floor(LM / 1440), นาทีของวัน = LM % 1440
 *   Asia/Bangkok ไม่มี Daylight Saving จึงใช้ offset คงที่ได้ถูกต้องเสมอ
 */

var DAY_MIN = 1440;
var TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
var TH_DAYS = ['', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
var TH_DAYS_FULL = ['', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์', 'อาทิตย์'];

var __tzOffsetMin = null;

/** offset ของเขตเวลา (นาที) — Asia/Bangkok = 420 */
function tzOffsetMin_() {
  if (__tzOffsetMin !== null) return __tzOffsetMin;
  var off = 420;
  try {
    if (typeof Utilities !== 'undefined' && typeof SpreadsheetApp !== 'undefined') {
      var tz = sheetTimeZone_();
      var z = Utilities.formatDate(new Date(), tz, 'Z'); // เช่น +0700
      var m = /^([+-])(\d{2})(\d{2})$/.exec(z);
      if (m) off = (m[1] === '-' ? -1 : 1) * (parseInt(m[2], 10) * 60 + parseInt(m[3], 10));
    }
  } catch (e) { off = 420; }
  __tzOffsetMin = off;
  return off;
}

function sheetTimeZone_() {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss && ss.getSpreadsheetTimeZone()) return ss.getSpreadsheetTimeZone();
  } catch (e) { /* ignore */ }
  return 'Asia/Bangkok';
}

/** เวลาปัจจุบัน (ทดสอบสามารถกำหนด SFG_NOW_OVERRIDE เป็น epoch ms ได้) */
function nowDate_() {
  if (typeof SFG_NOW_OVERRIDE !== 'undefined' && SFG_NOW_OVERRIDE) return new Date(SFG_NOW_OVERRIDE);
  return new Date();
}

function isDate_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }

/** Date → Local Minutes (null ถ้าว่าง/ไม่ถูกต้อง) */
function toLM_(v) {
  if (v === null || v === undefined || v === '') return null;
  if (isDate_(v)) return Math.floor((v.getTime() + tzOffsetMin_() * 60000) / 60000);
  if (typeof v === 'number' && isFinite(v)) return v; // ถือว่าเป็น LM อยู่แล้ว
  if (typeof v === 'string') {
    var d = parseLocalDateTime_(v);
    return d ? toLM_(d) : null;
  }
  return null;
}

/** Local Minutes → Date */
function fromLM_(lm) {
  if (lm === null || lm === undefined) return null;
  return new Date(lm * 60000 - tzOffsetMin_() * 60000);
}

function dayOf_(lm) { return Math.floor(lm / DAY_MIN); }
function minOfDay_(lm) { return ((lm % DAY_MIN) + DAY_MIN) % DAY_MIN; }
function todayDay_() { return dayOf_(toLM_(nowDate_())); }
function nowLM_() { return toLM_(nowDate_()); }

/** วันในสัปดาห์แบบ ISO: 1=จันทร์ ... 7=อาทิตย์ (วันที่ 0 = 1970-01-01 เป็นวันพฤหัส) */
function isoWeekday_(day) { return ((((day + 3) % 7) + 7) % 7) + 1; }

/** วันจันทร์ของสัปดาห์ */
function weekStart_(day) { return day - (isoWeekday_(day) - 1); }

function pad_(n, w) { var s = String(Math.abs(Math.floor(n))); while (s.length < (w || 2)) s = '0' + s; return s; }

/** dayIdx → 'YYYY-MM-DD' */
function dayKey_(day) {
  var d = new Date(day * 86400000);
  return d.getUTCFullYear() + '-' + pad_(d.getUTCMonth() + 1) + '-' + pad_(d.getUTCDate());
}

/** 'YYYY-MM-DD' → dayIdx */
function parseDayKey_(s) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s || ''));
  if (!m) return null;
  return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
}

/** 'HH:MM' หรือ Date (เซลล์เวลา) → นาทีของวัน */
function parseHHMM_(v) {
  if (v === null || v === undefined || v === '') return null;
  if (isDate_(v)) {
    var s;
    try { s = Utilities.formatDate(v, sheetTimeZone_(), 'HH:mm'); } catch (e) { s = pad_(v.getHours()) + ':' + pad_(v.getMinutes()); }
    return parseHHMM_(s);
  }
  if (typeof v === 'number') { // เศษของวันแบบ Sheets
    if (v >= 0 && v < 1) return Math.round(v * DAY_MIN);
    return null;
  }
  var m = /^\s*(\d{1,2})[:.](\d{2})/.exec(String(v));
  if (!m) return null;
  var h = parseInt(m[1], 10), mi = parseInt(m[2], 10);
  if (h > 24 || mi > 59) return null;
  return h * 60 + mi;
}

function fmtHHMM_(minOfDay) {
  if (minOfDay === null || minOfDay === undefined) return '';
  var m = ((minOfDay % DAY_MIN) + DAY_MIN) % DAY_MIN;
  if (minOfDay === DAY_MIN) return '24:00';
  return pad_(Math.floor(m / 60)) + ':' + pad_(m % 60);
}

/** 'YYYY-MM-DDTHH:MM' หรือ 'YYYY-MM-DD HH:MM' หรือ 'YYYY-MM-DD' (เวลาไทย) → Date */
function parseLocalDateTime_(s) {
  if (isDate_(s)) return s;
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{2}))?/.exec(String(s || '').trim());
  if (!m) return null;
  var utc = Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
  return new Date(utc - tzOffsetMin_() * 60000);
}

/** Date → 'YYYY-MM-DDTHH:MM' (สำหรับ input datetime-local) */
function toInputDT_(v) {
  var lm = toLM_(v);
  if (lm === null) return '';
  return dayKey_(dayOf_(lm)) + 'T' + fmtHHMM_(minOfDay_(lm));
}

function toInputD_(v) {
  var lm = toLM_(v);
  if (lm === null) return '';
  return dayKey_(dayOf_(lm));
}

/** วันที่แบบไทยสั้น เช่น 'อ. 25 พ.ย. 69' */
function fmtDayTH_(day, opts) {
  if (day === null || day === undefined) return '';
  opts = opts || {};
  var d = new Date(day * 86400000);
  var s = d.getUTCDate() + ' ' + TH_MONTHS[d.getUTCMonth()];
  if (opts.year !== false) s += ' ' + pad_((d.getUTCFullYear() + 543) % 100);
  if (opts.weekday) s = TH_DAYS[isoWeekday_(day)] + ' ' + s;
  return s;
}

/** วันที่ตัวเลข dd/mm (ไม่ใส่ปี) */
function fmtDM_(day) {
  if (day === null || day === undefined) return '';
  var d = new Date(day * 86400000);
  return pad_(d.getUTCDate()) + '/' + pad_(d.getUTCMonth() + 1);
}

/** LM → 'dd/mm HH:MM' */
function fmtLM_(lm, withYear) {
  if (lm === null || lm === undefined) return '';
  var d = new Date(dayOf_(lm) * 86400000);
  var s = pad_(d.getUTCDate()) + '/' + pad_(d.getUTCMonth() + 1);
  if (withYear) s += '/' + ((d.getUTCFullYear() + 543) % 100);
  return s + ' ' + fmtHHMM_(minOfDay_(lm));
}

/** แปลงหัวคอลัมน์เป็น key: 'PDN ID' → 'pdnId', 'Internal/External' → 'internalExternal' */
function fieldKey_(header) {
  var parts = String(header).replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ');
  return parts.map(function (p, i) {
    var low = p.toLowerCase();
    return i === 0 ? low : low.charAt(0).toUpperCase() + low.slice(1);
  }).join('');
}

function num_(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var n = parseFloat(String(v).replace(/,/g, ''));
  return isFinite(n) ? n : 0;
}

function str_(v) {
  if (v === null || v === undefined) return '';
  if (isDate_(v)) return toInputDT_(v);
  return String(v).trim();
}

function bool_(v) {
  if (v === true) return true;
  if (v === false || v === null || v === undefined) return false;
  var s = String(v).trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES' || s === 'Y' || s === 'ใช่';
}

function fmtQty_(n) {
  var v = Math.round(num_(n) * 100) / 100;
  var neg = v < 0; v = Math.abs(v);
  var parts = String(v).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + parts.join('.');
}

function fmtHours_(min) {
  var h = Math.round((num_(min) / 60) * 10) / 10;
  return (Math.abs(h) % 1 === 0 ? h.toFixed(0) : h.toFixed(1));
}

function fmtPct_(ratio) {
  if (ratio === null || ratio === undefined || !isFinite(ratio)) return '–';
  return Math.round(ratio * 100) + '%';
}

function indexBy_(arr, key) {
  var m = {};
  for (var i = 0; i < arr.length; i++) { var k = arr[i][key]; if (k !== '' && k !== null && k !== undefined) m[k] = arr[i]; }
  return m;
}

function groupBy_(arr, key) {
  var m = {};
  for (var i = 0; i < arr.length; i++) {
    var k = typeof key === 'function' ? key(arr[i]) : arr[i][key];
    if (!m[k]) m[k] = [];
    m[k].push(arr[i]);
  }
  return m;
}

function uniq_(arr) {
  var seen = {}, out = [];
  for (var i = 0; i < arr.length; i++) { var k = arr[i]; if (!seen[k]) { seen[k] = true; out.push(k); } }
  return out;
}

function sum_(arr, fn) { var s = 0; for (var i = 0; i < arr.length; i++) s += fn ? num_(fn(arr[i])) : num_(arr[i]); return s; }

function clamp_(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/** ผู้ใช้ปัจจุบัน (บางบัญชีไม่เปิดเผยอีเมล จะใช้ค่าสำรอง) */
function currentUser_() {
  try {
    var e = Session.getActiveUser().getEmail();
    if (e) return e;
  } catch (err) { /* ignore */ }
  try {
    var e2 = Session.getEffectiveUser().getEmail();
    if (e2) return e2;
  } catch (err2) { /* ignore */ }
  return 'ผู้ใช้ไม่ระบุ';
}

/** ทำงานภายใต้ Document Lock ป้องกันการบันทึกชนกันเมื่อใช้งานพร้อมกัน */
/**
 * ทำงานภายใต้ Document Lock — ทุกการเขียนข้อมูลร่วม (DB_ / LOG_ / SYS_ / หน้าจอ 01–06) ต้องผ่านฟังก์ชันนี้
 * เรียกซ้อนได้: ถ้าถือ Lock อยู่แล้วจะไม่ขอ/ปลดซ้ำ (releaseLock ของ Apps Script ปลดทันทีไม่นับชั้น)
 */
var __lockDepth = 0;
function withLock_(fn) { return withLockWait_(30000, fn); }
function withLockWait_(ms, fn) {
  if (__lockDepth > 0) return fn();
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(ms)) {
    var busy = new Error('ระบบกำลังบันทึกข้อมูลของผู้ใช้อื่นอยู่ กรุณาลองใหม่อีกครั้งใน 1 นาที');
    busy.lockBusy = true; // รอ Lock ไม่ได้ ≠ เขียนข้อมูลล้มเหลว
    throw busy;
  }
  __lockDepth++;
  try { return fn(); } finally {
    __lockDepth--;
    // Google แนะนำให้ flush การเขียนที่ค้างก่อนปล่อย Lock ชั้นนอก (การเขียนจะไม่ไปเกิดหลังผู้อื่นได้ Lock)
    try { SpreadsheetApp.flush(); } catch (fe) { /* ปล่อย Lock ต่อ */ }
    lock.releaseLock();
  }
}
/** ทำงานภายใต้ Lock แล้วแยกผล: {value} สำเร็จ · {busy:true} รอ Lock ไม่ได้ · {error} เขียน/ทำงานไม่สำเร็จ */
function runLocked_(ms, fn) {
  try { return { value: withLockWait_(ms, fn) }; }
  catch (e) { return e && e.lockBusy ? { busy: true } : { error: shortErr_(e) }; }
}

/**
 * ออกรหัสไม่ซ้ำ — ใช้ตัวนับใน Document Properties + ตรวจกับรหัสที่มีอยู่จริง (ต้องเรียกภายใต้ Lock)
 * @param {string} prefix เช่น 'JOB-'
 * @param {number} width จำนวนหลัก
 * @param {Object} existing set ของรหัสที่มีอยู่ {id:true}
 */
function nextId_(prefix, width, existing) {
  var props = PropertiesService.getDocumentProperties();
  var key = 'SEQ_' + prefix;
  var n = parseInt(props.getProperty(key) || '0', 10);
  // เทียบกับเลขสูงสุดที่มีอยู่จริง (กันกรณีมีคนเพิ่มแถวเอง)
  var re = new RegExp('^' + prefix.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '(\\d+)$');
  for (var id in existing) {
    var m = re.exec(id);
    if (m) n = Math.max(n, parseInt(m[1], 10));
  }
  var cand;
  do { n++; cand = prefix + pad_(n, width); } while (existing[cand]);
  props.setProperty(key, String(n));
  existing[cand] = true;
  return cand;
}

/** รหัสคำขอแบบสุ่ม */
function uuid_() {
  try { return Utilities.getUuid(); } catch (e) { return 'r' + Math.random().toString(36).slice(2) + Date.now().toString(36); }
}

/** ชื่อคอลัมน์ A1 จากเลขคอลัมน์ (1 → A) */
function colLetter_(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** แปลง A1 (เช่น 'B3') → {row, col} */
function a1ToRC_(a1) {
  var m = /^([A-Z]+)(\d+)$/.exec(a1);
  var col = 0;
  for (var i = 0; i < m[1].length; i++) col = col * 26 + (m[1].charCodeAt(i) - 64);
  return { row: parseInt(m[2], 10), col: col };
}

/** อ่านค่าตั้งเป็นตัวเลข/ข้อความพร้อมค่าสำรอง */
function setNum_(settings, key, def) {
  var v = settings && settings[key];
  if (v === undefined || v === null || v === '') return def;
  var n = num_(v);
  return isFinite(n) ? n : def;
}
function setStr_(settings, key, def) {
  var v = settings && settings[key];
  return (v === undefined || v === null || v === '') ? def : String(v).trim();
}
