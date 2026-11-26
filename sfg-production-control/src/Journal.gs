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

/** สิ่งที่คำขออ้างถึง — ใช้ยืนยันว่าคำขอซ้ำเป็นรายการเดียวกันจริง */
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
  return openTable_('requests');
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
function lookupRequest_(rid, J) {
  if (!rid) return null;
  try {
    var c = CacheService.getDocumentCache().get('REQ_' + rid);
    if (c) {
      if (c === '1') return { status: 'DONE', legacy: true };
      var o = JSON.parse(c);
      return { status: 'DONE', action: o.a, target: o.t, result: o.r };
    }
  } catch (e) { /* cache ใช้ไม่ได้ → อ่านจากชีต */ }
  var jr = (J || readJournal_()).byRid[rid];
  if (jr) return { status: jr.head.status, action: str_(jr.head.action), target: str_(jr.head.target), result: String(jr.head.result || ''), jr: jr };
  var tx = readRows_('sewtx');
  for (var i = 0; i < tx.length; i++) if (str_(tx[i].requestId) === rid) return { status: 'DONE', legacy: true };
  var out = readRows_('outlog');
  for (var k = 0; k < out.length; k++) if (str_(out[k].requestId) === rid) return { status: 'DONE', legacy: true };
  return null;
}
function sameRequest_(prev, name, p) { return !!prev.legacy || (prev.action === name && prev.target === targetOf_(p)); }

function cacheRequest_(rid, name, p, result) {
  try { CacheService.getDocumentCache().put('REQ_' + rid, JSON.stringify({ a: name, t: targetOf_(p), r: result }), 21600); } catch (e) { /* ignore */ }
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

/* ---------------- ทำคำขอที่ค้างให้ครบ ---------------- */

/** คำขอที่ยังเขียนไม่ครบ (ใช้แสดงในเมนูตรวจความถูกต้องของข้อมูล) */
function pendingRequests_() {
  try {
    return readJournal_().heads.filter(function (jr) { return jr.head.status === 'PENDING'; }).map(function (jr) {
      var h = jr.head;
      return { requestId: str_(h.requestId), action: str_(h.action), target: str_(h.target), user: str_(h.user), startedAt: str_(h.startedAt), attempts: num_(h.attempts), lastError: str_(h.lastError) };
    });
  } catch (e) { return []; }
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
function commitRequest_(name, p, rid, out) {
  var ops = takeUowOps_();
  var logs = takeLogRows_();
  if (logs.length) ops.push({ op: 'append', t: 'changelog', rows: logs.map(function (r) { return schemaFields_('changelog', r); }) });
  var result = jResult_(out);
  if (!ops.length) { cacheRequest_(rid, name, p, result); return; }
  var head = {
    requestId: rid, part: 0, status: 'PENDING', parts: 1, action: name, target: targetOf_(p), user: currentUser_(),
    startedAt: toInputDT_(nowDate_()), finishedAt: '', attempts: 1, lastError: '', result: result, payload: ''
  };
  var jr;
  try {
    jr = writeJournal_(head, JSON.stringify(jEnc_({ v: 1, ops: ops })));
  } catch (e) {
    throw new Error('บันทึกไม่สำเร็จ: เขียนบันทึกคำขอไม่ได้ (' + shortErr_(e) + ') — ยังไม่มีข้อมูลใดถูกบันทึก ลองใหม่ได้');
  }
  clearTableCache_();
  try {
    applyOps_(ops);
  } catch (e2) {
    clearTableCache_();
    try { updateJournalHead_(jr, { lastError: shortErr_(e2) }); } catch (x) { /* ignore */ }
    throw new Error('บันทึกไม่ครบ: ระบบเขียนลงชีตไม่สำเร็จระหว่างทาง (' + shortErr_(e2) + ') — ระบบจำคำขอนี้ไว้แล้ว (รหัส ' + rid +
      ') กด “บันทึก” อีกครั้งเพื่อทำส่วนที่เหลือให้ครบ โดยไม่เกิดรายการซ้ำ');
  }
  try { finishJournal_(jr, false); } catch (e3) { /* ข้อมูลครบแล้ว — คำสั่งถัดไปจะปิดสถานะคำขอนี้ให้ */ }
  cacheRequest_(rid, name, p, result);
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
