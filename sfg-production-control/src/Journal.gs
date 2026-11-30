/**
 * Journal.gs — บันทึกคำขอ (Request Journal) ใน SYS_Requests
 *
 * ปัญหาที่แก้: Google Sheets ไม่มี transaction — ถ้าเขียนลงชีตไปบางส่วนแล้วล้มเหลว ข้อมูลจะค้างครึ่งทาง
 * และ cache กันบันทึกซ้ำอาจถูกลบก่อนเวลา (Google ระบุว่าไม่รับประกันอายุ cache)
 *
 * หลักการ (เขียนล่วงหน้าแล้วทำซ้ำได้ — redo journal):
 *  1) คำสั่งผ่านการตรวจครบแล้ว → เก็บ “รายการที่จะเขียนทั้งหมด” (op ที่อ้างแถวด้วยรหัส) ลง SYS_Requests สถานะ PENDING ในการเขียนครั้งเดียว
 *  2) เขียนข้อมูลจริงตามรายการ → ทุก op ทำซ้ำได้: เพิ่มแถวเฉพาะรหัสที่ยังไม่มี · แก้แถวตามรหัส · ลบแถวตามรหัส
 *  3) ครบแล้ว → สถานะ DONE + เก็บผลลัพธ์ไว้ตอบคำขอซ้ำ (ลบข้อมูลที่จะเขียนทิ้ง)
 *  ถ้าล้มกลางข้อ 2 → คงสถานะ PENDING · คำสั่ง/การรีเฟรชครั้งถัดไป (ของใครก็ได้) ทำต่อให้ครบก่อนเสมอ
 *  ส่งคำขอเดิมซ้ำ (Request ID เดิม) → ได้ผลเดิม ไม่เกิดรายการซ้ำ แม้ cache ถูกลบ
 * ทุกฟังก์ชันในไฟล์นี้ต้องเรียกภายใต้ Document Lock
 */

var JOURNAL_CHUNK = 40000;       // ความยาวสูงสุดต่อเซลล์ที่ใช้ (Google Sheets รับได้ 50,000 ตัวอักษร)
var JOURNAL_KEEP_DAYS = 7;       // เก็บประวัติคำขอที่ทำครบแล้วไว้กันบันทึกซ้ำกี่วัน
var JOURNAL_PRUNE_AT = 1500;     // เริ่มลบประวัติเก่าเมื่อแท็บยาวเกินกี่แถว
var CHANGELOG_TAIL = 3000;       // ตรวจรหัสซ้ำของ Change Log เฉพาะช่วงท้าย (แท็บนี้ยาวมาก)

/* ---------------- แปลงค่าให้เก็บเป็น JSON ได้ (รวมวันที่) ---------------- */
function jEnc_(v) {
  if (isDate_(v)) return { $d: v.getTime() };
  if (Array.isArray(v)) return v.map(jEnc_);
  if (v && typeof v === 'object') { var o = {}; for (var k in v) if (k !== '_row') o[k] = jEnc_(v[k]); return o; }
  return v;
}
function jDec_(v) {
  if (Array.isArray(v)) return v.map(jDec_);
  if (v && typeof v === 'object') {
    if (typeof v.$d === 'number' && Object.keys(v).length === 1) return new Date(v.$d);
    var o = {}; for (var k in v) o[k] = jDec_(v[k]); return o;
  }
  return v;
}
function shortUid_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function shortErr_(e) { var s = (e && e.message) ? e.message : String(e); return s.length > 300 ? s.slice(0, 300) + '…' : s; }

/* ---------------- ลายนิ้วมือของคำขอ (v1.2.1 · รูปแบบ v3 ตั้งแต่ v1.2.3) ----------------
 * Request ID เดิมจะได้ผลเดิมก็ต่อเมื่อ “คำสั่ง + ข้อมูลธุรกิจ” ตรงกันจริง (เช่น ประเภท งาน จำนวน ลูกค้า วันที่ รายการสินค้า)
 * ไม่นับ metadata ของฟอร์ม (requestId, cardJobId) · ไม่สนลำดับชื่อฟิลด์ (ลำดับรายการใน array ยังมีผล เช่น ลำดับรายการสินค้า)
 * normalize เฉพาะสิ่งที่เท่ากันจริง: ตัดช่องว่างหัวท้าย · null = ค่าว่าง '' · ข้อความตัวเลขที่เป็น “รูปแบบมาตรฐาน” ของตัวเลขนั้น = ตัวเลข
 *   (เช่น "100" = 100, "12.5" = 12.5) — v3 (v1.2.3): ข้อความตัวเลขรูปแบบอื่นคงเป็นข้อความ เพราะอาจเป็นเลขเอกสาร เช่น PDN "12345.10"
 *   ≠ "12345.1", "1.0" ≠ "1" (v2 แปลงทั้งคู่เป็น 12345.1 จนคำขอของคนละใบได้ลายนิ้วมือเดียวกัน)
 * v2 (v1.2.2): “ไม่ส่งฟิลด์” ต่างจาก “ส่งค่าว่าง/false” — หลายคำสั่งแยกความหมายนี้ (เช่น แก้ใบสั่งผลิต: ไม่ส่ง soRef = คงเดิม,
 *   soRef '' = ล้างค่า) จึงเก็บการมีฟิลด์ไว้ในลายนิ้วมือ · v1 (v1.2.1) / v2 (v1.2.2) → ถือเป็นหลักฐานรุ่นเก่า
 *   (ยืนยันไม่ได้ว่าเป็นข้อมูลชุดเดียวกัน → ไม่บันทึก ไม่ตอบสำเร็จ) ดู requestMatch_
 */
var FP_VERSION = 'v3';
var FP_IGNORE_KEYS = { requestId: true, cardJobId: true };
function canonical_(v) {
  if (v === undefined) return undefined;          // ไม่ส่งฟิลด์ → ไม่มีในลายนิ้วมือ
  if (v === null) return '';                      // null = ส่งค่าว่าง (ยังถือว่ามีฟิลด์)
  if (isDate_(v)) return toInputDT_(v);
  if (Array.isArray(v)) return v.map(function (x) { var c = canonical_(x); return c === undefined ? '' : c; });
  if (typeof v === 'object') {
    var o = {}, keys = Object.keys(v).sort();
    for (var i = 0; i < keys.length; i++) {
      if (FP_IGNORE_KEYS[keys[i]]) continue;
      var c = canonical_(v[keys[i]]);
      if (c !== undefined) o[keys[i]] = c;
    }
    return o;
  }
  if (typeof v === 'string') {
    var s = v.trim();
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s)) { var n = Number(s); if (String(n) === s) return n; } // เฉพาะรูปแบบมาตรฐาน ("12345.10" คงเป็นข้อความ)
    return s;
  }
  if (typeof v === 'number') return isFinite(v) ? v : String(v);
  if (typeof v === 'boolean') return v;           // false ≠ ไม่ส่งฟิลด์
  return String(v);
}
function requestFingerprint_(name, p) {
  var json = JSON.stringify({ action: name, data: canonical_(p || {}) });
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, json, Utilities.Charset.UTF_8);
  return FP_VERSION + ':' + bytes.map(function (b) { var h = (b < 0 ? b + 256 : b).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
}
function fpVersion_(fp) { var m = /^(v\d+):/.exec(String(fp || '')); return m ? m[1] : ''; }

/** สิ่งที่คำขออ้างถึง (แสดงในบันทึกคำขอ) */
function targetOf_(p) {
  p = p || {};
  return str_(p.jobId || p.pdnId || p.batchId || p.lineId || p.entryId || p.resId || '');
}
/** ผลลัพธ์ที่เก็บไว้ตอบคำขอซ้ำ (ไม่รวมคำเตือนเฉพาะครั้ง) */
function jResult_(out) {
  var r = {};
  for (var k in out) if (['ok', 'warnings', 'refresh', 'needConfirm', 'duplicate'].indexOf(k) < 0) r[k] = out[k];
  var s = JSON.stringify(jEnc_(r));
  return s.length > JOURNAL_CHUNK ? JSON.stringify({ message: String(out.message || '') }) : s;
}

/* ---------------- อ่าน / เขียนแถวของ SYS_Requests ---------------- */
function jRowObj_(tb, arr) { var o = {}; for (var k in tb.col) o[k] = arr[tb.col[k]]; return o; }

/** แท็บ SYS_Requests (สร้างให้เองถ้ายังไม่มี เช่น อัปเกรดโค้ดแล้วยังไม่ได้รัน Setup) */
function journalTable_() {
  if (!ss_().getSheetByName(SH.REQ)) {
    ensureTable_('requests');
    var sh = ss_().getSheetByName(SH.REQ);
    if (sh) sh.hideSheet();
  }
  var tb = openTable_('requests');
  if (tb.col.fingerprint === undefined) { ensureTable_('requests'); tb = openTable_('requests'); } // แท็บจาก v1.2.0 → เพิ่มคอลัมน์ Fingerprint
  return tb;
}

/** อ่านดัชนีคำขอทั้งหมด → { tb, vals, heads:[{row, head}], byRid } */
function readJournal_() {
  var tb = journalTable_();
  var last = tb.sh.getLastRow();
  var vals = last >= 2 ? tb.sh.getRange(2, 1, last - 1, tb.width).getValues() : [];
  var heads = [], byRid = {};
  for (var i = 0; i < vals.length; i++) {
    var h = jRowObj_(tb, vals[i]);
    if (!str_(h.requestId) || num_(h.part) !== 0) continue;
    h.status = str_(h.status).toUpperCase();
    var jr = { tb: tb, row: i + 2, head: h };
    heads.push(jr);
    byRid[str_(h.requestId)] = jr;
  }
  return { tb: tb, vals: vals, heads: heads, byRid: byRid };
}

/** ข้อมูลที่จะเขียนของคำขอ (ต่อจากหลายแถวถ้ายาว) — null ถ้าไม่ครบ */
function journalPayload_(J, jr) {
  var h = jr.head, parts = num_(h.parts) || 1;
  var s = h.payload === null || h.payload === undefined ? '' : String(h.payload);
  for (var p = 1; p < parts; p++) {
    var r = J.vals[jr.row - 2 + p];
    if (!r) return null;
    var o = jRowObj_(J.tb, r);
    if (str_(o.requestId) !== str_(h.requestId) || num_(o.part) !== p) return null;
    s += o.payload === null || o.payload === undefined ? '' : String(o.payload);
  }
  return s;
}

/** เขียนคำขอใหม่สถานะ PENDING (แถวหลัก + ส่วนต่อ) ในการเขียนครั้งเดียว */
function writeJournal_(head, payload) {
  var tb = journalTable_();
  var chunks = [];
  for (var i = 0; i < payload.length; i += JOURNAL_CHUNK) chunks.push(payload.slice(i, i + JOURNAL_CHUNK));
  if (!chunks.length) chunks.push('');
  head.parts = chunks.length;
  head.payload = chunks[0];
  var rows = [head];
  for (var c = 1; c < chunks.length; c++) rows.push({ requestId: head.requestId, part: c, parts: chunks.length, action: head.action, payload: chunks[c] });
  var start = appendData_(tb, rows.map(function (o) { return toRowArray_(tb, o); }));
  return { tb: tb, row: start, head: head };
}

function updateJournalHead_(jr, changes) {
  for (var k in changes) jr.head[k] = changes[k];
  jr.tb.sh.getRange(jr.row, 1, 1, jr.tb.width).setValues([toRowArray_(jr.tb, jr.head)]);
}

/** ทำครบแล้ว: DONE + ลบข้อมูลที่จะเขียน (ส่วนต่อถูกลบทิ้ง) */
function finishJournal_(jr, recovered) {
  var parts = num_(jr.head.parts) || 1;
  updateJournalHead_(jr, { status: 'DONE', finishedAt: toInputDT_(nowDate_()), lastError: recovered ? 'ทำต่อให้ครบอัตโนมัติ' : '', payload: '' });
  if (parts > 1) jr.tb.sh.deleteRows(jr.row + 1, parts - 1);
}

/* ---------------- ค้นหาคำขอเดิม (กันบันทึกซ้ำ) ---------------- */

/** cache เป็นทางลัด · SYS_Requests เป็นหลักฐานถาวร · รหัสคำขอในธุรกรรมเดิม (ก่อน v1.2) เป็นทางสำรอง */
/**
 * หาคำขอเดิมของ Request ID: cache (เฉพาะรูปแบบ v1.2.1 ที่มีลายนิ้วมือ) → SYS_Requests → รหัสคำขอในธุรกรรมเดิม
 * นโยบายข้อมูลรุ่นเก่า: cache/Journal ที่ไม่มีลายนิ้วมือ และรหัสคำขอที่พบเฉพาะในธุรกรรม (ก่อน v1.2) = legacy
 * → ยืนยันไม่ได้ว่าเป็นข้อมูลชุดเดียวกัน จึงไม่ตอบว่าสำเร็จ และไม่บันทึกซ้ำ (ตอบ conflict แบบ legacy)
 */
function lookupRequest_(rid, J) {
  if (!rid) return null;
  try {
    var c = CacheService.getDocumentCache().get('REQ_' + rid);
    if (c && c !== '1') {
      var o = JSON.parse(c);
      if (o && o.fp) return { status: 'DONE', action: o.a, target: o.t, fp: o.fp, result: o.r, from: 'cache' };
    }
  } catch (e) { /* cache ใช้ไม่ได้ / รูปแบบเก่า → อ่านจากชีต */ }
  J = J || readJournal_();
  for (var i = J.heads.length - 1; i >= 0; i--) {
    var h = J.heads[i].head;
    if (str_(h.requestId) !== rid || h.status === 'ABORTED') continue; // ABORTED = ไม่ได้เขียนอะไร ใช้รหัสนี้ใหม่ได้
    var fp = str_(h.fingerprint);
    return { status: h.status, action: str_(h.action), target: str_(h.target), fp: fp, legacy: !fp, result: String(h.result || ''), jr: J.heads[i], from: 'journal' };
  }
  var tx = readRows_('sewtx');
  for (var k = 0; k < tx.length; k++) if (str_(tx[k].requestId) === rid) return { status: 'DONE', legacy: true, from: 'legacy-transaction' };
  var out = readRows_('outlog');
  for (var m = 0; m < out.length; m++) if (str_(out[m].requestId) === rid) return { status: 'DONE', legacy: true, from: 'legacy-transaction' };
  return null;
}
/** 'same' = คำสั่งและข้อมูลตรงกัน · 'conflict' = ข้อมูลต่างกัน · 'legacy' = หลักฐานรุ่นเก่า (ไม่มีลายนิ้วมือ หรือลายนิ้วมือรุ่นก่อนรุ่นปัจจุบัน) */
function requestMatch_(prev, name, fp) {
  if (prev.legacy || !prev.fp) return 'legacy';
  // ลายนิ้วมือรุ่นอื่น (v1: ทิ้งค่าว่าง/false · v2: รวมข้อความตัวเลขต่างรูปแบบ) เทียบกับรุ่นปัจจุบันไม่ได้ → ไม่ถือว่าตรงกันโดยไม่มีหลักฐาน
  if (fpVersion_(prev.fp) !== fpVersion_(fp)) return 'legacy';
  return prev.fp === fp && prev.action === name ? 'same' : 'conflict';
}

function cacheRequest_(rid, name, p, result, fp) {
  try { CacheService.getDocumentCache().put('REQ_' + rid, JSON.stringify({ a: name, t: targetOf_(p), fp: fp, r: result }), 21600); } catch (e) { /* ignore */ }
}

/**
 * คำตอบเมื่อ Request ID เดิมถูกใช้กับข้อมูลที่ต่างกัน (หรือยืนยันไม่ได้): ไม่บันทึก ไม่ตอบว่าสำเร็จ
 * แสดงผลของรายการที่บันทึกไว้แล้ว และบอกชัดว่าข้อมูลที่ส่งมาครั้งนี้ยังไม่ถูกบันทึก
 */
function conflictResult_(prev, kind, rid, recovered) {
  var r = {};
  try { r = prev.result ? jDec_(JSON.parse(prev.result)) : {}; } catch (e) { r = {}; }
  var orig = r.message ? String(r.message) : '';
  var abandoned = prev.status === 'ABANDONED';
  var head = kind === 'legacy'
    ? 'ไม่บันทึก: รหัสคำขอนี้เคยใช้บันทึกรายการไปแล้วก่อนอัปเกรด ระบบยืนยันไม่ได้ว่าเป็นข้อมูลชุดเดียวกัน'
    : abandoned
      ? 'ไม่บันทึก: รหัสคำขอนี้เป็นของรายการที่บันทึกค้างและผู้ดูแลระบบสั่งไม่ทำต่อ (ABANDONED) — ระบบไม่ทำรายการนี้ซ้ำ เพราะอาจมีข้อมูลบางส่วนถูกเขียนไปแล้ว'
      : 'ไม่บันทึก: รหัสคำขอนี้ถูกใช้บันทึกรายการที่ข้อมูลต่างจากครั้งนี้ไปแล้ว';
  return {
    ok: false, conflict: true, legacy: kind === 'legacy', abandoned: abandoned, requestId: rid, previous: r, recoveredPrevious: !!recovered, warnings: [],
    message: head + (orig ? ' — รายการที่บันทึกไว้: ' + orig : '') + (recovered ? ' (ระบบเพิ่งทำรายการเดิมที่ค้างอยู่ให้ครบ)' : '') +
      ' · ข้อมูลที่ส่งมาครั้งนี้ (รวมยอดที่แก้) ยังไม่ถูกบันทึก — ตรวจยอดล่าสุดก่อน ถ้าต้องการบันทึกเพิ่มจริงให้กด “บันทึกเป็นรายการใหม่”'
  };
}

/** คำตอบของคำขอซ้ำ: ผลเดิมของรายการที่บันทึกไว้ */
function duplicateResult_(prev) {
  var r = {};
  try { r = prev.result ? jDec_(JSON.parse(prev.result)) : {}; } catch (e) { r = {}; }
  var orig = r.message ? String(r.message) : '';
  r.ok = true; r.duplicate = true; r.warnings = [];
  r.message = 'รายการนี้บันทึกครบแล้ว (ระบบกันบันทึกซ้ำ)' + (orig ? ' · ' + orig : '');
  return r;
}

/* ---------------- คิวถาวรของประวัติการแก้ไขตรงในชีต (v1.2.1) ----------------
 * onEdit เก็บ snapshot ของเหตุการณ์พร้อมรหัส Log ที่คงที่ลง Document Properties (1 key ต่อ 1 เหตุการณ์) ก่อนเสมอ
 * แล้วจึงเขียนลง LOG_Changes ภายใต้ Document Lock เท่านั้น (drain) — ไม่มีการเขียน LOG_Changes นอก Lock
 * drain ทำซ้ำได้: ข้ามรหัสที่มีใน LOG_Changes แล้ว และลบออกจากคิวหลังเขียนสำเร็จเท่านั้น → ประวัติครบครั้งเดียว ไม่หาย ไม่ซ้ำ
 * drain ทุกครั้งที่: แก้ไขตรงในชีต (ถ้าได้ Lock) · คำสั่งจากฟอร์ม · รีเฟรชทุกแบบ
 * v1.2.5: “เขียนสำเร็จ” = เขียนลงแถวที่ตั้งรูปแบบข้อความแล้วเท่านั้น — ค่าในประวัติต้องอ่านกลับได้ตรงกับต้นทางทุกตัวอักษร
 *         (เช่น SO "000777" → "001234" ไม่ใช่ 777 → 1234) แม้ไฟล์อัปเกรดยังปรับรูปแบบทั้งไฟล์ไม่สำเร็จ
 */
var AUDITQ_PREFIX = 'SFG_AUDITQ_';
var AUDIT_VALUE_MAX = 1000; // ตัดค่าที่ยาวมากในคิว: Properties เก็บได้ ~9 KB ต่อค่า และอักษรไทย = 3 ไบต์ (ค่าเดิม+ค่าใหม่ ≤ ~6 KB)

function newAuditEventId_() {
  return 'LOG-M' + Date.now().toString(36).toUpperCase() + shortUid_().slice(0, 6).toUpperCase();
}
function clipAudit_(v) { var s = displayVal_(v); return s.length > AUDIT_VALUE_MAX ? s.slice(0, AUDIT_VALUE_MAX) + '…(ตัด)' : s; }

/** เก็บเหตุการณ์ลงคิวถาวร (เขียนครั้งเดียว ไม่ต้องใช้ Lock เพราะแต่ละเหตุการณ์มี key ของตัวเอง) */
function queueAuditEvents_(rows) {
  var o = {};
  rows.forEach(function (r) { o[AUDITQ_PREFIX + r.logId] = JSON.stringify(jEnc_(r)); });
  PropertiesService.getDocumentProperties().setProperties(o);
}
/** เหตุการณ์ที่ยังรอเขียนลง LOG_Changes (เรียงตามเวลา) */
function pendingAuditEvents_() {
  var all = PropertiesService.getDocumentProperties().getProperties(), out = [];
  for (var k in all) {
    if (k.indexOf(AUDITQ_PREFIX) !== 0) continue;
    try { var r = jDec_(JSON.parse(all[k])); r._key = k; out.push(r); } catch (e) { out.push({ _key: k, logId: k.slice(AUDITQ_PREFIX.length), action: 'SHEET_EDIT', reason: 'ข้อมูลในคิวเสีย: ' + shortErr_(e) }); }
  }
  out.sort(function (a, b) { return (toLM_(a.timestamp) || 0) - (toLM_(b.timestamp) || 0) || (a._key < b._key ? -1 : 1); });
  return out;
}
/** เหตุการณ์นี้อยู่ในคิวถาวรแล้วหรือไม่ (ใช้ตรวจซ้ำเมื่อเขียนคิวแล้วได้ error — การเขียนอาจสำเร็จไปแล้ว) */
function auditEventQueued_(logId) {
  try { return !!PropertiesService.getDocumentProperties().getProperty(AUDITQ_PREFIX + logId); } catch (e) { return false; }
}
/**
 * เขียนเหตุการณ์ประวัติด้วย “รหัสคงที่ของเหตุการณ์เอง” เฉพาะรหัสที่ยังไม่มีใน LOG_Changes (ต้องถือ Lock)
 * ใช้ร่วมกันทั้งทางคิว (drain) และทางสำรอง (คิวใช้ไม่ได้) → เหตุการณ์เดียวกันมีแถวเดียวเสมอ (v1.2.2)
 * v1.2.5: ตั้งรูปแบบคอลัมน์ให้ “แถวที่จะเขียน” ก่อนเขียนทุกครั้ง (prepareAuditRows_) ไม่พึ่ง flag ปรับรูปแบบทั้งไฟล์
 *         ตั้งไม่สำเร็จ = throw (err.auditFormat) ก่อนเขียนสิ่งใด → ทางคิว: เหตุการณ์ยังอยู่ในคิวพร้อมรหัสเดิม รอเขียนรอบถัดไป
 *         opt.unformatted ใช้เฉพาะทางสำรองที่ไม่มีคิวให้รอ (writeAuditFallback_)
 * v1.2.7: คืนรายละเอียด { written, start, unconfirmed } — unconfirmed[รหัส] = มีแถวของรหัสนั้นแล้ว แต่แถวยังมีข้อมูลกู้คืน
 *         (ยังซ่อม/ยืนยันค่าไม่เสร็จ) → drain ต้องไม่ลบสำเนาในคิวของรหัสนั้น · known = รหัสที่รู้แล้วว่ามีแถวรอซ่อม (นับว่ามีแถวแล้ว ไม่เขียนซ้ำ)
 */
function appendAuditCore_(events, opt, known) {
  if (__lockDepth <= 0) throw new Error('ภายในระบบ: appendAuditEventsOnce_ ต้องเรียกภายใต้ Document Lock');
  var out = { written: 0, start: 0, unconfirmed: {} };
  if (!events.length) return out;
  var c = jKeys_({}, 'changelog'), seen = {};
  var todo = events.filter(function (r) {
    if (!r.logId) r.logId = newAuditEventId_();
    if (known && known[r.logId]) { out.unconfirmed[r.logId] = true; return false; }
    var rows = c.keys[r.logId];
    if (rows && rows.length) {
      if (auditRowPendingRepair_(c.tb, rows[0])) out.unconfirmed[r.logId] = true;
      return false;
    }
    if (seen[r.logId]) return false;
    seen[r.logId] = true;
    return true;
  });
  if (!todo.length) return out;
  if (!(opt && opt.unformatted)) prepareAuditRows_(c.tb, todo.length);
  out.start = appendData_(c.tb, todo.map(function (r) { var o = {}; for (var k in r) if (k !== '_key') o[k] = r[k]; return toRowArray_(c.tb, o); }));
  out.written = todo.length;
  return out;
}
/** รูปแบบเดิม (v1.2.2–v1.2.6): คืนจำนวนแถวที่เขียนใหม่ */
function appendAuditEventsOnce_(events, opt) { return appendAuditCore_(events, opt).written; }
/**
 * ตั้งรูปแบบคอลัมน์ตามชนิดข้อมูล (ข้อความ '@' / วันเวลา) ให้ n แถวท้ายตารางที่กำลังจะเขียน (v1.2.5)
 * ล้มเหลว = throw โดยยังไม่เขียนข้อมูล — ไฟล์อัปเกรดที่คอลัมน์ยังเป็น General จะไม่เขียน "000777" ลงเป็น 777
 */
function prepareAuditRows_(tb, n) {
  try {
    var sh = tb.sh, start = Math.max(sh.getLastRow(), 1) + 1, need = start + n - 1;
    if (need > sh.getMaxRows()) growRows_(tb, need - sh.getMaxRows() + 50);
    applyColumnFormats_(tb.t, sh, tb.header, start, n);
  } catch (e) {
    var fe = new Error('ระบบเตรียมรูปแบบคอลัมน์ข้อความของ ' + tb.sh.getName() + ' ไม่สำเร็จ (' + shortErr_(e) + ') — ยังไม่ได้เขียนประวัติ');
    fe.auditFormat = true;
    throw fe;
  }
}
/**
 * ทางสำรองเมื่อคิวใช้ไม่ได้จริง (ต้องถือ Lock): เขียนเหตุการณ์นี้ทันทีด้วยรหัสเดิม — ไม่ทิ้งเหตุการณ์ (พฤติกรรมเดิมตั้งแต่ v1.2.2)
 * v1.2.5: ตั้งรูปแบบข้อความให้แถวไม่ได้ และไม่มีคิวให้รอเขียนทีหลัง → ยังบันทึกแถว (ใคร/เมื่อไร/ตาราง/ฟิลด์)
 *         พร้อมเก็บค่าตามต้นทางครบทุกหลักในช่อง Reason (ข้อความผสม — Sheets ไม่แปลงเป็นตัวเลข) → คืน {degraded:true} ให้ผู้เรียกแจ้งผู้ใช้
 *         error อื่น (เช่น เขียนชีตไม่ได้) = throw ตามเดิม
 * v1.2.6: แถวนี้เองคือที่เก็บถาวรของข้อมูลกู้คืน — ต่อท้าย Reason ด้วย AUDIT_RAW_TAG + JSON ค่าตามต้นทาง (รหัสเหตุการณ์ + Reason เดิม)
 *         แล้วทุกครั้งที่ drain (รีเฟรช / คำสั่งจากฟอร์ม / แก้ไขตรงครั้งถัดไป) จะซ่อมช่อง Entity ID / Field / Old / New ให้ตรงตามต้นทาง
 *         (repairDegradedAuditRows_) และทิ้งข้อมูลกู้คืนเมื่อแถวถูกต้องแล้วเท่านั้น
 * v1.2.7: จำแถวแรกที่รอซ่อมไว้ด้วย (best effort — ถ้า Properties ใช้ไม่ได้ การไล่ย้อนจากท้ายตารางยังค้นพบ)
 */
function writeAuditFallback_(ev) {
  try { appendAuditCore_([ev]); return { degraded: false }; } catch (e) {
    if (!e || !e.auditFormat) throw e;
    var d = {};
    for (var k in ev) d[k] = ev[k];
    var raw = { id: ev.logId, r: ev.reason || '', e: ev.entityId, f: ev.field, o: ev.oldValue, n: ev.newValue };
    d.reason = (ev.reason || '') + ' · ⚠ ตั้งรูปแบบข้อความไม่สำเร็จ ช่องรหัส/ค่าเดิม/ค่าใหม่อาจถูกแปลงชั่วคราว (ระบบจะซ่อมให้เองเมื่อบริการกลับมา) — ค่าตามต้นทาง: รหัส "' + ev.entityId +
      '" · ค่าเดิม "' + ev.oldValue + '" · ค่าใหม่ "' + ev.newValue + '" ' + AUDIT_RAW_TAG + JSON.stringify(raw);
    var res = appendAuditCore_([d], { unformatted: true });
    if (res.start) setAuditRawHint_(res.start, false);
    return { degraded: true };
  }
}
/* ---------------- ซ่อมแถวที่บันทึกแบบลดระดับ (v1.2.6 · การค้นพบแบบไม่จำกัดขอบเขต v1.2.7) ----------------
 * ข้อมูลกู้คืนอยู่ท้ายช่อง Reason ของแถวนั้นเอง: AUDIT_RAW_TAG ตามด้วย JSON {id, r, e, f, o, n} (รหัส LOG-M · Reason เดิม · รหัส · ฟิลด์ · ค่าเดิม · ค่าใหม่)
 * v1.2.7 — การค้นพบไม่มีขอบเขตตายตัว (v1.2.6 ค้นแค่ 500 แถวท้าย → แถวที่ 501 ย้อนขึ้นไปหลุดทั้งจากการซ่อมและรายการรอซ่อม):
 *   1) ไล่ย้อนจากท้ายตารางทีละ AUDIT_SCAN_CHUNK แถวตราบที่ช่วงนั้นยังพบข้อมูลกู้คืน — แถวลดระดับของช่วงที่บริการมีปัญหาเกิดต่อกันที่ท้ายตาราง
 *      (ระหว่างนั้นคำสั่งจากฟอร์มบันทึกไม่ได้ และหลังบริการกลับมาทุกเส้นทางที่เขียน LOG_Changes ซ่อมก่อนเขียนแถวของตัวเอง) จึงพบครบไม่ว่ากี่แถว
 *   2) จุดที่จำไว้ (Document Property SFG_AUDIT_RAW_FROM = แถวแรกที่ยังรอซ่อม) — กรณีซ่อมไม่จบแล้วมีแถวใหม่ต่อท้าย เช่น ตรวจค่ากลับไม่ผ่าน
 *   3) ครั้งแรกหลังอัปเกรดเป็น v1.2.7 ค้นทั้งตารางหนึ่งครั้ง (รองรับข้อมูลกู้คืนที่ v1.2.6 เขียนไว้) · เมนูตรวจความถูกต้องค้นทั้งตารางทุกครั้ง
 * ซ่อมสูงสุด AUDIT_REPAIR_BATCH แถวต่อรอบ — ที่เหลือคือจุดที่จำไว้ ทำต่อรอบถัดไป
 */
var AUDIT_RAW_TAG = '[[SFG-RAW]]';
var AUDIT_SCAN_CHUNK = 500;      // อ่านคอลัมน์ Reason ครั้งละกี่แถว (ขนาดช่วงอ่าน ไม่ใช่ขอบเขตการค้น)
var AUDIT_REPAIR_MARGIN = 500;   // เผื่อแถวถูกลบเหนือจุดที่จำไว้
var AUDIT_REPAIR_BATCH = 2000;   // ซ่อมสูงสุดต่อรอบ
var AUDIT_RAW_FROM_KEY = 'SFG_AUDIT_RAW_FROM';
var AUDIT_RAW_SCANNED_KEY = 'SFG_AUDIT_RAW_SCANNED';
var AUDIT_REPAIRED_NOTE = ' · ระบบซ่อมช่องรหัส/ค่าเดิม/ค่าใหม่ให้ตรงตามต้นทางแล้ว (ครั้งแรกบันทึกแบบลดระดับ)';
/** จุดที่จำไว้ (best effort): { row: แถวแรกที่ยังรอซ่อม | null, scanned: เคยค้นทั้งตารางหลังอัปเกรดแล้ว } — อ่านไม่ได้ = ค้นทั้งตาราง */
function auditRawHint_() {
  try {
    var p = PropertiesService.getDocumentProperties(), row = num_(p.getProperty(AUDIT_RAW_FROM_KEY));
    return { row: row >= 2 ? row : null, scanned: p.getProperty(AUDIT_RAW_SCANNED_KEY) === '1' };
  } catch (e) { return { row: null, scanned: false }; }
}
/** บันทึกจุดที่จำไว้ (best effort) — row = null ล้าง · exact = แทนค่าเดิม · ไม่ exact = เก็บแถวที่น้อยกว่า */
function setAuditRawHint_(row, exact) {
  try {
    var p = PropertiesService.getDocumentProperties(), cur = num_(p.getProperty(AUDIT_RAW_FROM_KEY));
    if (row === null) { if (cur) p.deleteProperty(AUDIT_RAW_FROM_KEY); return; }
    if (!exact && cur >= 2 && cur <= row) return;
    p.setProperty(AUDIT_RAW_FROM_KEY, String(row));
  } catch (e) { /* การไล่ย้อนจากท้ายตาราง + การค้นทั้งตารางของเมนูตรวจ ยังค้นพบได้ */ }
}
function markAuditRawScanned_() {
  try { PropertiesService.getDocumentProperties().setProperty(AUDIT_RAW_SCANNED_KEY, '1'); } catch (e) { /* ครั้งถัดไปค้นทั้งตารางอีกครั้ง */ }
}
/**
 * แถวที่บันทึกแบบลดระดับและยังมีข้อมูลกู้คืน (อ่านอย่างเดียว · เรียงตามแถว) — ข้อมูลกู้คืนเสียหรือรหัสไม่ตรงกับแถว = ไม่แตะ
 * full = ค้นทั้งตาราง (เมนูตรวจความถูกต้อง) · ไม่ full = การค้นพบของ drain (ดูหัวข้อด้านบน)
 */
function degradedAuditRows_(tb, full) {
  tb = tb || openTable_('changelog');
  var sh = tb.sh, last = sh.getLastRow(), rc = tb.col.reason, ic = tb.col.logId, out = [], seen = {};
  if (last < 2 || rc === undefined || ic === undefined) return out;
  var take = function (start, end) { // ค้นช่วง [start..end] ทีละ AUDIT_SCAN_CHUNK แถว · คืนจำนวนเซลล์ที่มีเครื่องหมายข้อมูลกู้คืน
    var hits = 0;
    for (var s = start; s <= end; s += AUDIT_SCAN_CHUNK) {
      var e = Math.min(end, s + AUDIT_SCAN_CHUNK - 1), vals = sh.getRange(s, rc + 1, e - s + 1, 1).getValues();
      for (var i = 0; i < vals.length; i++) {
        var r = s + i, v = vals[i][0];
        if (typeof v !== 'string' || v.indexOf(AUDIT_RAW_TAG) < 0) continue;
        hits++;
        if (seen[r]) continue;
        seen[r] = true;
        var p = auditRawOf_(v);
        if (!p || str_(sh.getRange(r, ic + 1).getValue()) !== str_(p.id)) continue;
        out.push({ row: r, id: str_(p.id), p: p });
      }
    }
    return hits;
  };
  if (full) take(2, last);
  else {
    var end = last, lowest = last + 1;
    while (end >= 2) { // 1) ไล่ย้อนจากท้ายตาราง
      var start = Math.max(2, end - AUDIT_SCAN_CHUNK + 1);
      lowest = start;
      if (!take(start, end)) break;
      end = start - 1;
    }
    var hint = auditRawHint_(); // 2) จุดที่จำไว้ · 3) ค้นทั้งตารางครั้งแรกหลังอัปเกรด
    var from = !hint.scanned ? 2 : (hint.row ? Math.max(2, hint.row - AUDIT_REPAIR_MARGIN) : lowest);
    if (from < lowest) take(from, lowest - 1);
    if (!hint.scanned) markAuditRawScanned_();
  }
  out.sort(function (a, b) { return a.row - b.row; });
  return out;
}
/** อ่านข้อมูลกู้คืนจาก Reason: ลองทุกตำแหน่งของ AUDIT_RAW_TAG จนได้ JSON ที่สมบูรณ์ถึงท้ายข้อความ (ค่าของผู้ใช้อาจมีข้อความเดียวกับ tag) */
function auditRawOf_(s) {
  for (var at = s.indexOf(AUDIT_RAW_TAG); at >= 0; at = s.indexOf(AUDIT_RAW_TAG, at + 1)) {
    try {
      var p = JSON.parse(s.slice(at + AUDIT_RAW_TAG.length));
      if (p && typeof p === 'object' && p.id) return p;
    } catch (e) { /* ไม่ใช่ตำแหน่งของข้อมูลกู้คืน — ลองตำแหน่งถัดไป */ }
  }
  return null;
}
/** แถวนี้ยังมีข้อมูลกู้คืนที่ใช้ได้ (ยังซ่อม/ยืนยันค่าไม่เสร็จ) หรือไม่ */
function auditRowPendingRepair_(tb, row) {
  if (tb.col.reason === undefined) return false;
  var s = tb.sh.getRange(row, tb.col.reason + 1).getValue();
  return typeof s === 'string' && s.indexOf(AUDIT_RAW_TAG) >= 0 && !!auditRawOf_(s);
}
/**
 * ซ่อมแถวที่บันทึกแบบลดระดับ (ต้องถือ Lock) — คืน { fixed, pending: {รหัส: แถว ที่ยังรอซ่อม}, remaining }
 * ลำดับ: ค้นพบ → จำแถวแรกที่รอซ่อมไว้ก่อนลงมือ → ตั้งรูปแบบช่วงแถว (ล้ม = throw auditFormat — ข้อมูลกู้คืนและสำเนาในคิวยังอยู่ครบ)
 *        → เขียน Entity ID / Field / Old / New ตามต้นทาง (ทีละช่วงแถวติดกัน) → อ่านกลับเทียบค่าและชนิดทุกช่อง
 *        → แถวที่ตรงครบจึงคืน Reason เดิม (ทิ้งข้อมูลกู้คืน) · ยังไม่ตรง = เก็บไว้ (pending) ลองรอบถัดไป และ drain ไม่ลบสำเนาในคิวของรหัสนั้น
 * รหัส LOG-M · เวลา · ผู้แก้ ของแถวไม่เปลี่ยน และไม่เพิ่มแถว
 */
function repairDegradedAuditRows_() {
  if (__lockDepth <= 0) throw new Error('ภายในระบบ: repairDegradedAuditRows_ ต้องเรียกภายใต้ Document Lock');
  var tb = openTable_('changelog'), sh = tb.sh, res = { fixed: 0, pending: {}, remaining: 0 };
  var list = degradedAuditRows_(tb, false);
  if (!list.length) { setAuditRawHint_(null); return res; }
  setAuditRawHint_(list[0].row, true);
  list.forEach(function (d) { res.pending[d.id] = d.row; });
  res.remaining = list.length;
  var batch = list.slice(0, AUDIT_REPAIR_BATCH), r0 = batch[0].row, r1 = batch[batch.length - 1].row;
  try { applyColumnFormats_(tb.t, sh, tb.header, r0, r1 - r0 + 1); } catch (e) {
    var fe = new Error('ระบบเตรียมรูปแบบคอลัมน์ข้อความของ ' + sh.getName() + ' ไม่สำเร็จ (' + shortErr_(e) + ') — ยังซ่อมประวัติที่บันทึกแบบลดระดับ ' + list.length + ' รายการไม่ได้ (ข้อมูลกู้คืนยังอยู่ครบ)');
    fe.auditFormat = true;
    throw fe;
  }
  var KEYS = ['entityId', 'field', 'oldValue', 'newValue'].filter(function (k) { return tb.col[k] !== undefined; });
  var want = function (d, k) { var v = ({ entityId: d.p.e, field: d.p.f, oldValue: d.p.o, newValue: d.p.n })[k]; return v === undefined || v === null ? null : String(v); };
  var cols = KEYS.map(function (k) { return tb.col[k]; }).sort(function (a, b) { return a - b; });
  var c0 = cols[0], width = cols.length ? cols[cols.length - 1] - c0 + 1 : 0, contiguous = cols.length > 0 && width === cols.length;
  var whole = function (d) { return contiguous && KEYS.every(function (k) { return want(d, k) !== null; }); };
  var runs = []; // ช่วงแถวติดกันที่ข้อมูลกู้คืนครบทุกช่อง → เขียน/อ่านครั้งเดียวต่อช่วง · นอกนั้นทำทีละเซลล์
  batch.forEach(function (d) {
    var lr = runs[runs.length - 1];
    if (whole(d) && lr && lr.block && lr.rows[lr.rows.length - 1].row === d.row - 1) lr.rows.push(d);
    else runs.push({ block: whole(d), rows: [d] });
  });
  runs.forEach(function (run) {
    var first = run.rows[0].row, n = run.rows.length;
    if (run.block) {
      sh.getRange(first, c0 + 1, n, width).setValues(run.rows.map(function (d) {
        var a = new Array(width);
        KEYS.forEach(function (k) { a[tb.col[k] - c0] = want(d, k); });
        return a;
      }));
      var got = sh.getRange(first, c0 + 1, n, width).getValues();
      run.rows.forEach(function (d, i) { d.ok = KEYS.every(function (k) { var v = got[i][tb.col[k] - c0]; return typeof v === 'string' && v === want(d, k); }); });
    } else {
      var d = run.rows[0], ks = KEYS.filter(function (k) { return want(d, k) !== null; });
      ks.forEach(function (k) { sh.getRange(d.row, tb.col[k] + 1).setValue(want(d, k)); });
      d.ok = ks.length > 0 && ks.every(function (k) { var v = sh.getRange(d.row, tb.col[k] + 1).getValue(); return typeof v === 'string' && v === want(d, k); });
    }
  });
  var ok = batch.filter(function (d) { return d.ok; }), group = [];
  var flush = function () {
    if (!group.length) return;
    sh.getRange(group[0].row, tb.col.reason + 1, group.length, 1).setValues(group.map(function (d) { return [String(d.p.r || '') + AUDIT_REPAIRED_NOTE]; }));
    group = [];
  };
  ok.forEach(function (d) { if (group.length && group[group.length - 1].row !== d.row - 1) flush(); group.push(d); });
  flush();
  ok.forEach(function (d) { delete res.pending[d.id]; });
  res.fixed = ok.length;
  var rest = Object.keys(res.pending).map(function (k) { return res.pending[k]; });
  res.remaining = rest.length;
  setAuditRawHint_(rest.length ? Math.min.apply(null, rest) : null, true);
  return res;
}
/**
 * เขียนเหตุการณ์ในคิวลง LOG_Changes (ต้องถือ Lock) — คืนจำนวนแถวที่เขียนใหม่ · ล้มเหลว = throw และเหตุการณ์ยังอยู่ในคิว
 * v1.2.5: ลบออกจากคิวหลังเขียนลงแถวที่ตั้งรูปแบบข้อความแล้วเท่านั้น (ตั้งไม่ได้ → appendAuditEventsOnce_ throw ก่อนเขียน → ไม่ลบ)
 * v1.2.6: ซ่อมแถวที่บันทึกแบบลดระดับก่อนเสมอ — ซ่อมไม่ได้ = throw ก่อนลบคิว
 * v1.2.7: ลบสำเนาในคิวเฉพาะรหัสที่แถวถูกต้องแล้ว — แถวที่ยังมีข้อมูลกู้คืน (ยืนยันค่าไม่ผ่าน / ยังไม่ถึงรอบ) เก็บสำเนาในคิวไว้
 *         (__auditRepaired = ซ่อมได้รอบนี้ · __auditRepairPending = ยังรอซ่อม)
 */
var __auditRepaired = 0, __auditRepairPending = 0;
function drainAuditQueue_() {
  if (__lockDepth <= 0) throw new Error('ภายในระบบ: drainAuditQueue_ ต้องเรียกภายใต้ Document Lock');
  __auditRepaired = 0;
  __auditRepairPending = 0;
  var rep = repairDegradedAuditRows_();
  __auditRepaired = rep.fixed;
  __auditRepairPending = rep.remaining;
  var q = pendingAuditEvents_();
  if (!q.length) return 0;
  var res = appendAuditCore_(q, null, rep.pending);
  var props = PropertiesService.getDocumentProperties();
  q.forEach(function (r) { if (!res.unconfirmed[r.logId]) props.deleteProperty(r._key); });
  return res.written;
}
var __auditDrainErr = '';
/** drain แบบไม่ให้คำสั่งหลักล้ม (ล้มเหลว = เก็บไว้ในคิวรอรอบหน้า · สาเหตุล่าสุดอยู่ใน __auditDrainErr) */
function drainAuditQueueSafe_() {
  __auditDrainErr = '';
  try { return drainAuditQueue_(); } catch (e) { __auditDrainErr = shortErr_(e); return -1; }
}

/* ---------------- ทำคำขอที่ค้างให้ครบ ---------------- */

/** คำขอที่ยังเขียนไม่ครบ (ใช้แสดงในเมนูตรวจความถูกต้องของข้อมูล) */
function pendingRequests_() {
  var out = [];
  try {
    out = readJournal_().heads.filter(function (jr) { return jr.head.status === 'PENDING'; }).map(function (jr) {
      var h = jr.head;
      return { kind: 'request', requestId: str_(h.requestId), action: str_(h.action), target: str_(h.target), user: str_(h.user), startedAt: str_(h.startedAt), attempts: num_(h.attempts), lastError: str_(h.lastError) };
    });
  } catch (e) { out = []; }
  try {
    pendingAuditEvents_().forEach(function (r) {
      out.push({ kind: 'audit', requestId: str_(r.logId), action: 'บันทึกประวัติการแก้ไขตรง (' + str_(r.entity) + ' · ' + str_(r.field) + ')', target: str_(r.entityId), user: str_(r.user), startedAt: str_(r.timestamp), attempts: 0, lastError: 'ยังไม่ได้เขียนลง LOG_Changes' });
    });
  } catch (e2) { /* ignore */ }
  try { // v1.2.6: แถวที่บันทึกแบบลดระดับและยังรอซ่อม · v1.2.7: ค้นทั้งตาราง และจำแถวแรกไว้ให้การซ่อมรอบถัดไปค้นพบแน่นอน
    var deg = degradedAuditRows_(null, true);
    deg.forEach(function (d) {
      out.push({ kind: 'audit-repair', requestId: d.id, action: 'ซ่อมค่าข้อความของประวัติการแก้ไขตรง (' + str_(d.p.f) + ')', target: str_(d.p.e), user: '', startedAt: '', attempts: 0, lastError: 'ช่อง Entity ID / Old / New ยังรอซ่อมจากข้อมูลกู้คืนในช่อง Reason' });
    });
    if (deg.length) setAuditRawHint_(deg[0].row, false);
  } catch (e3) { /* ignore */ }
  return out;
}

/**
 * ทำคำขอ PENDING ให้ครบ (เรียกก่อนทุกคำสั่งจากฟอร์มและทุกการรีเฟรช ภายใต้ Lock)
 * @return {Array} คำขอที่ทำต่อให้ครบในรอบนี้
 * ทำต่อไม่สำเร็จ → throw (คำสั่งใหม่จะไม่ถูกบันทึกทับข้อมูลที่ยังค้าง)
 */
function recoverPendingRequests_(J0) {
  var J = J0 || readJournal_(), done = [];
  var pend = J.heads.filter(function (jr) { return jr.head.status === 'PENDING'; });
  for (var i = 0; i < pend.length; i++) {
    J = i ? readJournal_() : J;
    var jr = J.byRid[str_(pend[i].head.requestId)];
    if (!jr || jr.head.status !== 'PENDING') continue;
    var payload = journalPayload_(J, jr);
    if (payload === null) {
      updateJournalHead_(jr, { status: 'ABORTED', finishedAt: toInputDT_(nowDate_()), lastError: 'ข้อมูลคำขอไม่ครบ — ยังไม่ได้เขียนข้อมูลใด ๆ' });
      continue;
    }
    try {
      applyOps_(jDec_(JSON.parse(payload)).ops);
    } catch (e) {
      clearTableCache_();
      try { updateJournalHead_(jr, { attempts: num_(jr.head.attempts) + 1, lastError: shortErr_(e) }); } catch (x) { /* ignore */ }
      throw new Error('มีคำขอที่บันทึกค้าง ' + str_(jr.head.requestId) + ' (' + str_(jr.head.action) + (str_(jr.head.target) ? ' · ' + str_(jr.head.target) : '') +
        ') และระบบทำต่อให้ครบไม่สำเร็จ: ' + shortErr_(e) + ' — ลองใหม่อีกครั้ง หากยังไม่ได้ให้แจ้งผู้ดูแลระบบ (ดูแท็บ SYS_Requests)');
    }
    jr.head.attempts = num_(jr.head.attempts) + 1;
    finishJournal_(jr, true);
    done.push({ requestId: str_(jr.head.requestId), action: str_(jr.head.action), target: str_(jr.head.target) });
  }
  if (done.length) clearTableCache_();
  return done;
}

/* ---------------- บันทึกคำสั่งจากฟอร์ม ---------------- */

/**
 * เขียนผลของคำสั่งที่ผ่านการตรวจแล้ว: Journal (PENDING) → เขียนจริง → DONE
 * ล้มเหลวระหว่างเขียนจริง → throw พร้อมข้อความให้กดบันทึกซ้ำ (คำขอยังค้างใน Journal และจะถูกทำต่อให้ครบ)
 */
/** error ที่ยังยืนยันผลไม่ได้ (อาจมีคำขอค้าง) — ฟอร์มจะให้ลองรายการเดิมซ้ำด้วยรหัสเดิมแทนการสร้างรายการใหม่ */
function uncertainError_(msg, rid) { var e = new Error(msg); e.uncertain = true; e.requestId = rid; return e; }

/** หลังเขียนบันทึกคำขอแล้วไม่ได้รับคำตอบ: ตรวจว่ามีคำขอค้างจริงหรือไม่ เพื่อบอกผู้ใช้ตามจริง (ไม่ยืนยันว่า “ไม่มีผล”) */
function journalWriteOutcome_(rid) {
  try {
    var J = readJournal_();
    for (var i = J.heads.length - 1; i >= 0; i--) {
      var jr = J.heads[i];
      if (str_(jr.head.requestId) !== rid || jr.head.status !== 'PENDING') continue;
      return journalPayload_(J, jr) === null ? 'incomplete' : 'pending';
    }
    return 'absent';
  } catch (e) { return 'unknown'; }
}

function commitRequest_(name, p, rid, out, fp) {
  var ops = takeUowOps_();
  var logs = takeLogRows_();
  if (logs.length) ops.push({ op: 'append', t: 'changelog', rows: logs.map(function (r) { return schemaFields_('changelog', r); }) });
  var result = jResult_(out);
  if (!ops.length) { cacheRequest_(rid, name, p, result, fp); return; }
  var head = {
    requestId: rid, part: 0, status: 'PENDING', parts: 1, action: name, target: targetOf_(p), user: currentUser_(),
    startedAt: toInputDT_(nowDate_()), finishedAt: '', attempts: 1, lastError: '', result: result, payload: '', fingerprint: fp || ''
  };
  var jr;
  try {
    jr = writeJournal_(head, JSON.stringify(jEnc_({ v: 1, ops: ops })));
  } catch (e) {
    var st = journalWriteOutcome_(rid), why = ' (' + shortErr_(e) + ')';
    if (st === 'pending') throw uncertainError_('ยังยืนยันผลไม่ได้: ระบบบันทึกคำขอนี้ไว้แล้ว (รหัส ' + rid + ') แต่ยังไม่ได้เขียนข้อมูล' + why +
      ' — คำขอจะถูกทำต่อให้ครบเมื่อมีการบันทึกหรือรีเฟรชครั้งถัดไป · กด “ลองบันทึกรายการเดิมซ้ำ” เพื่อดูผล (ไม่เกิดรายการซ้ำ) และอย่าบันทึกเป็นรายการใหม่จนกว่าจะตรวจยอด', rid);
    if (st === 'incomplete') throw uncertainError_('ยังยืนยันผลไม่ได้: บันทึกคำขอได้ไม่ครบ' + why + ' — ระบบจะยกเลิกคำขอที่ไม่ครบนี้เอง และยังไม่มีข้อมูลงานถูกเขียน · กด “ลองบันทึกรายการเดิมซ้ำ” ได้', rid);
    throw uncertainError_('ยังยืนยันผลไม่ได้: เขียนบันทึกคำขอไม่สำเร็จ' + why + (st === 'absent' ? ' และตรวจไม่พบคำขอค้าง' : ' และตรวจสอบคำขอค้างไม่ได้') +
      ' — ยังไม่อาจยืนยันได้ว่าไม่มีผลเลย · กด “ลองบันทึกรายการเดิมซ้ำ” เพื่อตรวจผลก่อน (ไม่เกิดรายการซ้ำ) แล้วจึงตัดสินใจบันทึกใหม่', rid);
  }
  clearTableCache_();
  try {
    applyOps_(ops);
  } catch (e2) {
    clearTableCache_();
    try { updateJournalHead_(jr, { lastError: shortErr_(e2) }); } catch (x) { /* ignore */ }
    throw uncertainError_('บันทึกไม่ครบ: ระบบเขียนลงชีตไม่สำเร็จระหว่างทาง (' + shortErr_(e2) + ') — ระบบจำคำขอนี้ไว้แล้ว (รหัส ' + rid +
      ') และจะทำส่วนที่เหลือให้ครบเมื่อมีการบันทึกหรือรีเฟรชครั้งถัดไป · กด “ลองบันทึกรายการเดิมซ้ำ” เพื่อดูผล (ไม่เกิดรายการซ้ำ)', rid);
  }
  try { finishJournal_(jr, false); } catch (e3) { /* ข้อมูลครบแล้ว — คำสั่งถัดไปจะปิดสถานะคำขอนี้ให้ */ }
  cacheRequest_(rid, name, p, result, fp);
  try { if (jr.row > JOURNAL_PRUNE_AT) pruneJournal_(); } catch (e4) { /* ignore */ }
}

/** ลบประวัติคำขอที่ทำครบแล้วและเก่ากว่า JOURNAL_KEEP_DAYS วัน (เฉพาะช่วงต้นแท็บที่ต่อเนื่องกัน) */
function pruneJournal_() {
  var J = readJournal_(), cutoff = nowLM_() - JOURNAL_KEEP_DAYS * DAY_MIN, n = 0;
  for (var i = 0; i < J.vals.length; i++) {
    var o = jRowObj_(J.tb, J.vals[i]);
    var st = str_(o.status).toUpperCase();
    if (num_(o.part) !== 0) { var hd = J.byRid[str_(o.requestId)]; if (!hd || hd.head.status !== 'PENDING') { n++; continue; } break; }
    if (st === 'PENDING') break;
    var t = toLM_(parseLocalDateTime_(str_(o.finishedAt) || str_(o.startedAt)));
    if (t === null || t > cutoff) break;
    n++;
  }
  if (n > 0) J.tb.sh.deleteRows(2, n);
  return n;
}

/* ---------------- เขียนจริงตามรายการ (ทำซ้ำได้) ---------------- */

function jKeyCols_(t, tb) {
  if (t === 'calendars') return [tb.col.calendarId, tb.col.weekday];
  var id = SCHEMA[t].id ? fieldKey_(SCHEMA[t].id) : null;
  return id && tb.col[id] !== undefined ? [tb.col[id]] : [];
}
function jKeyOfArr_(t, cols, arr, offset) {
  if (!cols.length) return '';
  var parts = [];
  for (var i = 0; i < cols.length; i++) { var v = arr[cols[i] - (offset || 0)]; if (i === 0 && (v === '' || v === null || v === undefined)) return ''; parts.push(str_(v)); }
  return parts.join('|');
}

/**
 * เลขแถวของแต่ละรหัส (อ่านเฉพาะคอลัมน์รหัส ไม่อ่านทั้งตาราง — Change Log อ่านเฉพาะช่วงท้ายเพราะยาวมาก)
 * keys[รหัส] = [เลขแถว, …] (ปกติมีแถวเดียว)
 */
function jKeys_(st, t) {
  if (st['k:' + t]) return st['k:' + t];
  var tb = openTable_(t), last = tb.sh.getLastRow(), cols = jKeyCols_(t, tb), keys = {};
  var base = 2, n = Math.max(0, last - 1);
  if (t === 'changelog' && n > CHANGELOG_TAIL) { base = last - CHANGELOG_TAIL + 1; n = CHANGELOG_TAIL; }
  if (n > 0 && cols.length) {
    var c0 = Math.min.apply(null, cols), c1 = Math.max.apply(null, cols);
    var vals = tb.sh.getRange(base, c0 + 1, n, c1 - c0 + 1).getValues();
    for (var i = 0; i < vals.length; i++) { var k = jKeyOfArr_(t, cols, vals[i], c0); if (k) (keys[k] = keys[k] || []).push(base + i); }
  }
  return (st['k:' + t] = { tb: tb, keys: keys });
}

function applyOps_(ops) {
  var st = {};
  for (var i = 0; i < ops.length; i++) {
    var op = ops[i];
    if (op.op === 'append') jAppend_(st, op.t, op.rows);
    else if (op.op === 'update') jUpdate_(st, op.t, op.key, op.changes);
    else if (op.op === 'delete') jDelete_(st, op.t, op.keys);
    else if (op.op === 'list') addToUserListNow_(op.name, op.value);
    else throw new Error('ภายในระบบ: ไม่รู้จักรายการเขียน ' + op.op);
  }
}

/** เพิ่มแถวเฉพาะรหัสที่ยังไม่มี */
function jAppend_(st, t, rows) {
  var c = jKeys_(st, t);
  var todo = rows.filter(function (o) { var k = rowKeyOfObj_(t, o); return !k || !c.keys[k]; });
  if (!todo.length) return;
  var start = appendData_(c.tb, todo.map(function (o) { return toRowArray_(c.tb, o); }));
  todo.forEach(function (o, i) { var k = rowKeyOfObj_(t, o); if (k) (c.keys[k] = c.keys[k] || []).push(start + i); });
}

/** แก้แถวตามรหัส: อ่านแถวนั้นแถวเดียว รวมค่าที่เปลี่ยน แล้วเขียนกลับ (เขียนค่าเดิมซ้ำได้) */
function jUpdate_(st, t, key, changes) {
  var c = jKeys_(st, t), hit = c.keys[key];
  if (!hit || !hit.length) throw new Error('ไม่พบแถว ' + key + ' ใน ' + SCHEMA[t].sheet);
  var rng = c.tb.sh.getRange(hit[0], 1, 1, c.tb.width), arr = rng.getValues()[0];
  for (var k in changes) if (c.tb.col[k] !== undefined) { var v = changes[k]; arr[c.tb.col[k]] = (v === null || v === undefined) ? '' : v; }
  rng.setValues([arr]);
}

/** ลบแถวตามรหัส (รหัสที่ไม่มีแล้ว = ข้าม) — ลบจากล่างขึ้นบน แล้วอ่านเลขแถวใหม่ */
function jDelete_(st, t, keys) {
  var c = jKeys_(st, t), rows = [];
  keys.forEach(function (k) { (c.keys[k] || []).forEach(function (r) { if (rows.indexOf(r) < 0) rows.push(r); }); });
  rows.sort(function (a, b) { return b - a; }).forEach(function (r) { c.tb.sh.deleteRow(r); });
  if (rows.length) delete st['k:' + t];
}
