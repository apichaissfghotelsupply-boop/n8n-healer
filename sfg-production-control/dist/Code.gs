/**
 * SFG Production Planning & Control V1 — ไฟล์รวม (All-in-one) v1.2.7
 * วิธีใช้: วางไฟล์นี้ทั้งหมดในไฟล์ Code.gs ของ Apps Script (ลบโค้ดเดิมในไฟล์ก่อน)
 *         และสร้างไฟล์ HTML ชื่อ "Sidebar" จาก dist/Sidebar.html
 * แหล่งโค้ดแยกไฟล์อยู่ที่โฟลเดอร์ src/ — ไฟล์นี้สร้างอัตโนมัติด้วย node tools/build.js (อย่าแก้ไฟล์นี้โดยตรง)
 */

/* ===================== Code.gs ===================== */
/**
 * Code.gs — จุดเริ่มของระบบ SFG Production Planning & Control V1
 *  - เมนู "SFG Production"
 *  - onOpen / onEdit (Simple Trigger)
 *  - เปิดฟอร์ม (Sidebar / Dialog)
 *  - รีเฟรช / Trigger ตามเวลา / ตรวจความถูกต้องของข้อมูล
 *
 * วิธีอัปเดตหน้าจอ:
 *  1) บันทึกผ่านฟอร์ม → ฟอร์มเรียก sfgRefreshAfterAction() ให้อัตโนมัติ (ตั้งค่า AUTO_REFRESH_AFTER_ACTION)
 *  2) เปลี่ยนตัวกรองแถว 3 ของหน้าจอ → onEdit วาดหน้าจอนั้นใหม่
 *  3) เมนู SFG Production > รีเฟรชตารางและ Dashboard
 *  4) (ทางเลือก) Trigger ทุก 30 นาที — เมนู ผู้ดูแลระบบ > เปิดรีเฟรชอัตโนมัติ
 */

function onOpen() {
  var ui = SpreadsheetApp.getUi();
  ui.createMenu('SFG Production')
    .addItem('📋 เพิ่มใบสั่งผลิต', 'menuAddOrder')
    .addItem('➕ เพิ่มงานผลิต', 'menuAddJob')
    .addItem('▶ เริ่มงาน', 'menuStartJob')
    .addItem('✔ บันทึกผล / ปิดงาน', 'menuRecordOutput')
    .addItem('⚠ แจ้งปัญหา', 'menuReportIssue')
    .addItem('📤 บันทึกส่งเย็บ', 'menuSendSewing')
    .addItem('📥 บันทึกรับคืนงานเย็บ', 'menuReceiveSewing')
    .addItem('📅 เลื่อนแผนงาน', 'menuReschedule')
    .addSeparator()
    .addSubMenu(ui.createMenu('คำสั่งเพิ่มเติม')
      .addItem('🧰 เปิดแผงคำสั่งงาน (ค้างไว้ข้างตาราง)', 'menuConsole')
      .addItem('แบ่ง Batch เพิ่ม', 'menuAddBatch')
      .addItem('แก้ไขใบสั่งผลิต / ความพร้อมวัตถุดิบ', 'menuUpdateOrder')
      .addItem('วันนัดรับคืน / แผนรับคืนรายงวด (เย็บภายนอก)', 'menuReturnPlan')
      .addItem('ยกเลิกงาน', 'menuCancelJob')
      .addItem('ยกเลิกรายการที่บันทึกผิด (VOID)', 'menuVoid')
      .addItem('เพิ่มช่าง / ทีม / ผู้รับเย็บ', 'menuAddResource')
      .addItem('บันทึกวันหยุด / วันลา / ช่วงไม่พร้อม / OT', 'menuAddAvailability'))
    .addItem('🔄 รีเฟรชตารางและ Dashboard', 'menuRefresh')
    .addItem('⚙ ตั้งค่าระบบ', 'menuSettings')
    .addSeparator()
    .addSubMenu(ui.createMenu('ผู้ดูแลระบบ')
      .addItem('ติดตั้ง / ซ่อมโครงสร้าง (Setup)', 'setupSystem')
      .addItem('ใส่ข้อมูลตัวอย่าง (DEMO)', 'loadDemoData')
      .addItem('ลบข้อมูล DEMO', 'removeDemoData')
      .addItem('ตรวจความถูกต้องของข้อมูล', 'menuIntegrityCheck')
      .addItem('เปิดรีเฟรชอัตโนมัติทุก 30 นาที', 'installAutoRefresh')
      .addItem('ปิดรีเฟรชอัตโนมัติ', 'removeAutoRefresh')
      .addItem('แสดง / ซ่อนแท็บฐานข้อมูล', 'toggleDbSheets'))
    .addToUi();
}

/** Simple Trigger: เปลี่ยนตัวกรองแถว 3 → วาดหน้าจอนั้นใหม่ / แก้แท็บฐานข้อมูลตรง → บันทึก Change Log */
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet(), name = sh.getName();
    if (VIEW_CONTROLS[name]) {
      if (e.range.getRow() > 3 || e.range.getLastRow() < 3) return;
      var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
      var hit = VIEW_CONTROLS[name].some(function (c) { var col = a1ToRC_(c.cell).col; return col >= c1 && col <= c2; });
      if (hit) refreshView_(name);
      return;
    }
    if (name.indexOf('DB_') === 0) { logSheetEdit_(e, sh); return; }
    if (name.indexOf('CFG_') === 0) e.source.toast('บันทึกค่าตั้งแล้ว — เลือกเมนู SFG Production > รีเฟรช เพื่ออัปเดตตาราง', APP_NAME, 4);
  } catch (err) {
    try { e.source.toast('อัปเดตหน้าจออัตโนมัติไม่สำเร็จ: ' + err.message + ' — ใช้เมนู รีเฟรช แทน', APP_NAME, 6); } catch (x) { /* ignore */ }
  }
}

/** บันทึกการแก้ไขตรงในแท็บฐานข้อมูล (ไม่แนะนำ แต่ต้องตรวจย้อนหลังได้) */
function logSheetEdit_(e, sh) {
  var r = e.range;
  if (r.getRow() < 2) return;
  var header = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
  var entityId = String(sh.getRange(r.getRow(), 1).getValue());
  var single = r.getNumRows() === 1 && r.getNumColumns() === 1;
  var field = single ? String(header[r.getColumn() - 1]) : r.getA1Notation();
  // 1) เก็บ snapshot + รหัส Log ที่คงที่ลงคิวถาวรก่อน (ยังไม่แตะ LOG_Changes) — เหตุการณ์ไม่หายแม้เขียน Log ล้มหรือรอ Lock ไม่ได้
  var ev = { logId: newAuditEventId_(), timestamp: nowDate_(), user: currentUser_(), action: 'SHEET_EDIT', entity: sh.getName(), entityId: entityId, field: field,
    oldValue: single ? clipAudit_(e.oldValue) : '(หลายช่อง)', newValue: single ? clipAudit_(e.value) : '(หลายช่อง)', reason: 'แก้ไขตรงในแท็บฐานข้อมูล', source: 'SHEET_EDIT' };
  var queued = true;
  // เขียนคิวแล้วได้ error ≠ ไม่ได้เขียนเสมอไป (อาจบันทึกสำเร็จแต่รับผลไม่ได้) → ตรวจจากคิวจริงอีกครั้ง (v1.2.2)
  try { queueAuditEvents_([ev]); } catch (qe) { queued = auditEventQueued_(ev.logId); }
  // 2) เขียนลง LOG_Changes ภายใต้ Lock เท่านั้น (เขียนทุกเหตุการณ์ที่ค้างในคิว) — ไม่มีทางสำรองที่เขียนนอก Lock
  //    ทางสำรอง (คิวใช้ไม่ได้จริง) ใช้ตัวเขียนเดียวกับ drain: รหัส LOG-M… เดิม + ข้ามรหัสที่มีแล้ว → ไม่ซ้ำแม้คิวมีเหตุการณ์นี้อยู่
  //    v1.2.5: ตัวเขียนตั้งรูปแบบข้อความให้แถวที่จะเขียนเองก่อนทุกครั้ง — ตั้งไม่ได้ = ไม่เขียน และเหตุการณ์ยังอยู่ในคิวพร้อมรหัสเดิม
  //            (การปรับรูปแบบทั้งไฟล์ด้านล่างเป็นงานครั้งเดียวของไฟล์อัปเกรด ไม่ใช่เงื่อนไขของความถูกต้องของประวัติ)
  var st = runLocked_(8000, function () {
    columnFormatsReady_();
    var fb = queued ? null : writeAuditFallback_(ev);
    // ทางสำรองเขียนเหตุการณ์นี้แล้ว → drain เหตุการณ์อื่นที่ค้างล้ม ≠ เหตุการณ์นี้ไม่ถูกบันทึก (เหตุการณ์อื่นยังอยู่ในคิวรอรอบหน้า)
    var n = queued ? drainAuditQueue_() : drainAuditQueueSafe_();
    return { drained: n, degraded: !!(fb && fb.degraded) };
  });
  if (st.busy) {
    e.source.toast(queued ? 'ระบบกำลังบันทึกข้อมูลของผู้ใช้อื่นอยู่ — ประวัติการแก้ไขนี้เก็บไว้แล้ว และจะถูกบันทึกลง LOG_Changes อัตโนมัติเมื่อมีการบันทึกหรือรีเฟรชครั้งถัดไป'
      : '⚠ บันทึกประวัติการแก้ไขนี้ไม่สำเร็จ (เก็บลงคิวไม่ได้และระบบกำลังบันทึกของผู้ใช้อื่น) — กรุณาแจ้งผู้ดูแลระบบว่าแก้ ' + sh.getName() + ' ' + field, APP_NAME, 10);
  } else if (st.error) {
    e.source.toast(queued ? '⚠ ยังบันทึกประวัติการแก้ไขลง LOG_Changes ไม่สำเร็จ (' + st.error + ') — ระบบเก็บไว้แล้ว จะบันทึกให้เมื่อมีการบันทึกหรือรีเฟรชครั้งถัดไป'
      : '⚠ บันทึกประวัติการแก้ไขนี้ไม่สำเร็จ (' + st.error + ') — กรุณาแจ้งผู้ดูแลระบบว่าแก้ ' + sh.getName() + ' ' + field, APP_NAME, 10);
  } else if (st.value && st.value.degraded) {
    e.source.toast('⚠ บันทึกประวัติการแก้ไขนี้แล้ว (' + ev.logId + ') แต่ตั้งรูปแบบข้อความของ LOG_Changes ไม่สำเร็จ — ช่อง Entity ID / Old / New Value อาจแสดงค่าที่ขึ้นต้นด้วย 0 ผิดชั่วคราว · ค่าตามต้นทางครบทุกหลักอยู่ในช่อง Reason ของแถวนี้ และระบบจะซ่อมช่องเหล่านี้ให้เองเมื่อรีเฟรชหรือบันทึกครั้งถัดไป (ถ้ายังไม่หายให้แจ้งผู้ดูแลระบบ)', APP_NAME, 10);
  }
  if (single && (field === 'Completed Qty' || field === 'Rejected Qty')) {
    e.source.toast('ช่องนี้ระบบคำนวณจาก Log — ค่าที่พิมพ์จะถูกเขียนทับเมื่อรีเฟรช ให้ใช้เมนู บันทึกผล / ปรับยอด แทน', APP_NAME, 8);
  }
}

/* ---------------- เปิดฟอร์ม ---------------- */

function formHtml_(mode, asDialog) {
  var t = HtmlService.createTemplateFromFile('Sidebar');
  t.boot = JSON.stringify({ mode: mode, jobId: selectedJobId_(), dialog: !!asDialog });
  return t.evaluate().setTitle('SFG Production').setSandboxMode(HtmlService.SandboxMode.IFRAME);
}

function openSidebar_(mode) { SpreadsheetApp.getUi().showSidebar(formHtml_(mode, false)); }

function openDialog_(mode, title, w, h) {
  SpreadsheetApp.getUi().showModelessDialog(formHtml_(mode, true).setWidth(w || 820).setHeight(h || 680), title);
}

function menuAddOrder() { openDialog_('order', 'เพิ่มใบสั่งผลิต (Production Order)', 860, 700); }
function menuAddJob() { openDialog_('job', 'เพิ่มงานผลิต (ตัด / เย็บ / QC)', 860, 720); }
function menuStartJob() { openSidebar_('start'); }
function menuRecordOutput() { openSidebar_('output'); }
function menuReportIssue() { openSidebar_('issue'); }
function menuSendSewing() { openSidebar_('send'); }
function menuReceiveSewing() { openSidebar_('receive'); }
function menuReschedule() { openSidebar_('reschedule'); }
function menuConsole() { openSidebar_('console'); }
function menuAddBatch() { openSidebar_('batch'); }
function menuUpdateOrder() { openDialog_('orderEdit', 'แก้ไขใบสั่งผลิต / ความพร้อมวัตถุดิบ', 820, 640); }
function menuReturnPlan() { openSidebar_('returnPlan'); }
function menuCancelJob() { openSidebar_('cancel'); }
function menuVoid() { openSidebar_('void'); }
function menuAddResource() { openSidebar_('resource'); }
function menuAddAvailability() { openSidebar_('availability'); }
function menuSettings() { openDialog_('settings', 'ตั้งค่าระบบ', 760, 680); }

/** ฟอร์มเรียก: Job ID จากเซลล์/แถวที่เลือกอยู่ */
function sfgGetSelectedJobId() { return selectedJobId_(); }

/** ฟอร์มเรียก: เปิดแท็บที่ต้องการ (เช่น CFG_Resources) */
function sfgActivateSheet(name) {
  var allowed = [SH.RES, SH.CAL, SH.AVAIL, SH.STD, SH.SET, SH.LISTS, SH.JOBS, SH.DASH];
  if (allowed.indexOf(name) < 0) return false;
  var sh = ss_().getSheetByName(name);
  if (!sh) return false;
  ss_().setActiveSheet(sh);
  return true;
}

/** เมนู: รีเฟรชทุกหน้าจอ */
function menuRefresh() {
  var t = refreshAll_();
  ss_().toast('รีเฟรชทุกหน้าจอแล้ว · ' + t, APP_NAME, 4);
}

/** เรียกจากฟอร์มหลังบันทึกสำเร็จ */
function sfgRefreshAfterAction() {
  try { return { ok: true, text: refreshAll_() }; } catch (e) { return { ok: false, message: e.message }; }
}

/* ---------------- Trigger ตามเวลา ---------------- */

function installAutoRefresh() {
  removeAutoRefresh(true);
  ScriptApp.newTrigger('scheduledRefresh').timeBased().everyMinutes(30).create();
  var ui = safeUi_();
  if (ui) ui.alert('เปิดรีเฟรชอัตโนมัติแล้ว', 'ระบบจะคำนวณธงเตือน (เช่น เกินกำหนด) และวาดหน้าจอใหม่ทุก 30 นาทีระหว่าง 06:00–21:59', ui.ButtonSet.OK);
}

function removeAutoRefresh(silent) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'scheduledRefresh') ScriptApp.deleteTrigger(t); });
  var ui = silent === true ? null : safeUi_();
  if (ui) ui.alert('ปิดรีเฟรชอัตโนมัติแล้ว');
}

function scheduledRefresh() {
  var h = Math.floor(minOfDay_(nowLM_()) / 60);
  if (h < 6 || h > 21) return;
  try { withLockWait_(10000, function () { refreshAll_(); }); } catch (e) { /* มีคนกำลังบันทึก → ข้ามรอบนี้ */ }
}

/* ---------------- ตรวจความถูกต้องของข้อมูล ---------------- */

/** ตรวจ ID ซ้ำ การอ้างอิงที่ขาด จำนวนติดลบ และข้อมูลจำเป็น */
function integrityReport_() {
  clearTableCache_();
  var data = loadData_(), m = buildModel_(data), issues = [];
  pendingRequests_().forEach(function (q) {
    if (q.kind === 'audit') {
      issues.push('ประวัติการแก้ไขตรงที่ยังรอบันทึก ' + q.requestId + ' (' + q.action + (q.target ? ' · ' + q.target : '') + ' · ' + q.user + ') → รีเฟรชหรือบันทึกรายการใดก็ได้ ระบบจะเขียนลง LOG_Changes ให้');
      return;
    }
    if (q.kind === 'audit-repair') { // v1.2.6
      issues.push('ประวัติการแก้ไขตรงที่บันทึกแบบลดระดับและรอซ่อม ' + q.requestId + ' (' + q.action + (q.target ? ' · ' + q.target : '') + ') → รีเฟรชหรือบันทึกรายการใดก็ได้ ระบบจะซ่อมช่อง Entity ID / Old / New จากข้อมูลกู้คืนในช่อง Reason');
      return;
    }
    issues.push('คำขอที่บันทึกค้าง ' + q.requestId + ' (' + q.action + (q.target ? ' · ' + q.target : '') + ' · ' + q.user + ' · เริ่ม ' + q.startedAt + ') — ' +
      (q.lastError || 'ยังเขียนไม่ครบ') + ' → บันทึกรายการใดก็ได้หรือรีเฟรช ระบบจะทำต่อให้ครบ (ถ้าซ้ำหลายครั้งให้ตรวจแท็บ SYS_Requests)');
  });
  var check = function (t, key, label) {
    var seen = {};
    data[t].forEach(function (r) { var id = str_(r[key]); if (!id) issues.push(label + ': แถว ' + r._row + ' ไม่มีรหัส'); else if (seen[id]) issues.push(label + ': รหัสซ้ำ ' + id + ' (แถว ' + seen[id] + ' และ ' + r._row + ')'); else seen[id] = r._row; });
  };
  check('orders', 'pdnId', 'DB_Orders'); check('lines', 'orderLineId', 'DB_OrderLines'); check('batches', 'batchId', 'DB_Batches');
  check('jobs', 'jobId', 'DB_Jobs'); check('sewtx', 'transactionId', 'DB_SewingTx'); check('outlog', 'entryId', 'DB_OutputLog'); check('resources', 'resourceId', 'CFG_Resources');
  data.lines.forEach(function (l) { if (!m.orders[str_(l.pdnId)]) issues.push('รายการ ' + l.orderLineId + ' อ้างถึง PDN ที่ไม่มี: ' + l.pdnId); });
  data.batches.forEach(function (b) { if (!m.lines[str_(b.orderLineId)]) issues.push('ล็อต ' + b.batchId + ' อ้างถึงรายการที่ไม่มี: ' + b.orderLineId); });
  m.jobList.forEach(function (j) {
    if (!m.batches[j.batchId]) issues.push('งาน ' + j.id + ' อ้างถึงล็อตที่ไม่มี: ' + j.batchId);
    if (j.resId && !m.res[j.resId]) issues.push('งาน ' + j.id + ' อ้างถึงทรัพยากรที่ไม่มี: ' + j.resId);
    if (j.predId && !m.jobs[j.predId]) issues.push('งาน ' + j.id + ' อ้างถึงงานก่อนหน้าที่ไม่มี: ' + j.predId);
    if (JOB_STATUS_LIST.indexOf(j.status) < 0) issues.push('งาน ' + j.id + ' สถานะไม่ถูกต้อง: ' + j.status);
    if (j.s !== null && j.e !== null && j.e < j.s) issues.push('งาน ' + j.id + ' เวลาสิ้นสุดก่อนเวลาเริ่ม');
    if (j.process === 'SEW') {
      var b = sewBuckets_(j.sq);
      for (var k in b) if (b[k] < 0) issues.push('งาน ' + j.id + ' ยอด ' + k + ' ติดลบ (' + b[k] + ')');
    }
    if (j.out.good < 0) issues.push('งาน ' + j.id + ' ยอดทำได้ติดลบ');
  });
  data.sewtx.forEach(function (t) { if (!m.jobs[str_(t.sewingJobId)]) issues.push('ธุรกรรม ' + t.transactionId + ' อ้างถึงงานที่ไม่มี: ' + t.sewingJobId); });
  for (var bid in m.batches) { var bt = m.batches[bid]; if (bt.firstSent > bt.cutGood) issues.push('ล็อต ' + bid + ' ส่งเย็บ ' + bt.firstSent + ' มากกว่ายอดตัด ' + bt.cutGood); }
  return issues;
}

function menuIntegrityCheck() {
  var issues = integrityReport_();
  var ui = safeUi_();
  var msg = issues.length ? 'พบ ' + issues.length + ' รายการ:\n\n' + issues.slice(0, 40).join('\n') + (issues.length > 40 ? '\n…' : '') : '✓ ไม่พบปัญหา: รหัสไม่ซ้ำ การอ้างอิงครบ และไม่มียอดติดลบ';
  if (ui) ui.alert('ตรวจความถูกต้องของข้อมูล', msg, ui.ButtonSet.OK);
  return issues;
}


/* ===================== Config.gs ===================== */
/**
 * Config.gs — ค่าคงที่ โครงสร้างตาราง สถานะ สี และค่าตั้งต้นของระบบ
 * SFG Production Planning & Control V1
 *
 * หมายเหตุ: ไฟล์นี้มีเฉพาะค่าคงที่ (ไม่มีโค้ดที่เรียกบริการของ Google ตอนโหลด)
 */

var APP_NAME = 'SFG Production';
var APP_VERSION = '1.2.7';
var SCHEMA_VERSION = 4;

/** ชื่อแท็บทั้งหมด — แท็บ 01–06 คือหน้าจอหลักของพนักงาน */
var SH = {
  CUT: '01 ตารางตัด',
  SEW: '02 ตารางเย็บ',
  WEEK: '03 แผนสัปดาห์',
  TRACK: '04 ติดตามงานเย็บ',
  DASH: '05 Dashboard',
  JOBS: '06 จัดการงาน',
  ORDERS: 'DB_Orders',
  LINES: 'DB_OrderLines',
  BATCHES: 'DB_Batches',
  JOBDB: 'DB_Jobs',
  SEWTX: 'DB_SewingTx',
  OUTLOG: 'DB_OutputLog',
  RETPLAN: 'DB_ReturnPlans',
  PLANHIST: 'DB_PlanHistory',
  RES: 'CFG_Resources',
  CAL: 'CFG_Calendars',
  AVAIL: 'CFG_Availability',
  STD: 'CFG_Standards',
  SET: 'CFG_Settings',
  LISTS: 'CFG_Lists',
  LOG: 'LOG_Changes',
  REQ: 'SYS_Requests'
};

var VIEW_SHEETS = [SH.CUT, SH.SEW, SH.WEEK, SH.TRACK, SH.DASH, SH.JOBS];

/**
 * โครงสร้างตาราง: [หัวคอลัมน์ (ชื่อฟิลด์), ชนิด, คำอธิบายภาษาไทย, เจ้าของข้อมูล]
 * เจ้าของข้อมูล: USER = ผู้ใช้กรอก (ผ่านฟอร์ม/แท็บตั้งค่า), SYS = ระบบบันทึกให้, CALC = ระบบคำนวณจาก Log
 * key ของฟิลด์สร้างอัตโนมัติจากหัวคอลัมน์ เช่น 'PDN ID' -> pdnId
 */
var SCHEMA = {
  orders: {
    sheet: SH.ORDERS, id: 'PDN ID', title: 'Production Orders (ใบสั่งผลิต)',
    fields: [
      ['PDN ID', 'id', 'เลขที่ใบสั่งผลิต ไม่ซ้ำและไม่เปลี่ยน (กรอกเองหรือให้ระบบออกเลข)', 'USER'],
      ['Customer', 'text', 'ชื่อลูกค้า/โรงแรม', 'USER'],
      ['Sales Order Ref', 'text', 'เลขอ้างอิงใบสั่งขาย/ใบเสนอราคา', 'USER'],
      ['Order Date', 'date', 'วันที่รับคำสั่งผลิต', 'USER'],
      ['Customer Due Date', 'date', 'กำหนดส่งลูกค้า', 'USER'],
      ['Priority', 'list', 'ความเร่งด่วน Low / Normal / High / Urgent', 'USER'],
      ['Order Status', 'list', 'Open / On Hold / Delivered / Cancelled', 'USER'],
      ['Remark', 'text', 'หมายเหตุ', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง (DEMO)', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้างรายการ (บันทึกจริง)', 'SYS'],
      ['Created By', 'text', 'ผู้สร้างรายการ', 'SYS'],
      ['Last Updated', 'datetime', 'เวลาแก้ไขล่าสุด', 'SYS'],
      ['Updated By', 'text', 'ผู้แก้ไขล่าสุด', 'SYS']
    ]
  },
  lines: {
    sheet: SH.LINES, id: 'Order Line ID', title: 'Production Order Lines (รายการสินค้า)',
    fields: [
      ['Order Line ID', 'id', 'รหัสรายการสินค้า = PDN + L01, L02 ...', 'SYS'],
      ['PDN ID', 'ref', 'อ้างอิงใบสั่งผลิต', 'USER'],
      ['Line No', 'number', 'ลำดับรายการในใบสั่งผลิต', 'SYS'],
      ['Product', 'text', 'ชื่อสินค้า เช่น Napkin 50x50 cm', 'USER'],
      ['Product Type', 'list', 'ประเภทสินค้า (ใช้หาเวลามาตรฐาน)', 'USER'],
      ['Fabric Type', 'list', 'ชนิดผ้า', 'USER'],
      ['Specification', 'text', 'สเปก เช่น สี ลาย การเย็บขอบ', 'USER'],
      ['Size', 'text', 'ขนาด', 'USER'],
      ['Ordered Qty', 'number', 'จำนวนที่ต้องส่งลูกค้า', 'USER'],
      ['Unit', 'list', 'หน่วยนับ', 'USER'],
      ['Material Readiness', 'list', 'Ready / Partial / Waiting', 'USER'],
      ['Material ETA', 'date', 'วันที่คาดว่าวัตถุดิบพร้อม', 'USER'],
      ['Production Notes', 'text', 'หมายเหตุการผลิต', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้าง', 'SYS'],
      ['Last Updated', 'datetime', 'เวลาแก้ไขล่าสุด', 'SYS'],
      ['Updated By', 'text', 'ผู้แก้ไขล่าสุด', 'SYS']
    ]
  },
  batches: {
    sheet: SH.BATCHES, id: 'Batch ID', title: 'Batches (ล็อตผลิต)',
    fields: [
      ['Batch ID', 'id', 'รหัสล็อต = Order Line ID + B01, B02 ...', 'SYS'],
      ['Order Line ID', 'ref', 'อ้างอิงรายการสินค้า', 'USER'],
      ['PDN ID', 'ref', 'สำเนาเลข PDN เพื่อกรองข้อมูล (ระบบเติมให้)', 'SYS'],
      ['Batch No', 'number', 'ลำดับล็อตในรายการสินค้า', 'SYS'],
      ['Batch Qty', 'number', 'จำนวนชิ้นในล็อต', 'USER'],
      ['Batch Note', 'text', 'หมายเหตุล็อต', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้าง', 'SYS'],
      ['Created By', 'text', 'ผู้สร้าง', 'SYS']
    ]
  },
  jobs: {
    sheet: SH.JOBDB, id: 'Job ID', title: 'Production Jobs (งานผลิต)',
    fields: [
      ['Job ID', 'id', 'รหัสงาน JOB-0001 ไม่ซ้ำ ไม่เปลี่ยน', 'SYS'],
      ['PDN ID', 'ref', 'สำเนาเลข PDN (ระบบเติมให้)', 'SYS'],
      ['Order Line ID', 'ref', 'อ้างอิงรายการสินค้า', 'USER'],
      ['Batch ID', 'ref', 'อ้างอิงล็อต', 'USER'],
      ['Process', 'list', 'ขั้นตอน CUT (ตัด) / SEW (เย็บ) / QC', 'USER'],
      ['Sewing Step', 'list', 'ขั้นตอนเย็บย่อย (กรณีแยกหลายขั้นตอน)', 'USER'],
      ['Assigned Resource', 'ref', 'Resource ID ของช่าง/ทีม/ผู้รับเย็บ', 'USER'],
      ['Source Type', 'list', 'Internal / External (ระบบเติมตาม Resource)', 'SYS'],
      ['Predecessor Job ID', 'ref', 'งานก่อนหน้าที่ต้องส่งชิ้นงานมาให้', 'USER'],
      ['Planned Start', 'datetime', 'เวลาเริ่มตามแผนล่าสุด (งานภายนอก = วันวางแผนส่ง)', 'USER'],
      ['Planned End', 'datetime', 'เวลาเสร็จตามแผนล่าสุด', 'USER'],
      ['Baseline Start', 'datetime', 'เวลาเริ่มตามแผนตั้งต้น (ไม่เปลี่ยนเมื่อเลื่อนแผน)', 'SYS'],
      ['Baseline End', 'datetime', 'เวลาเสร็จตามแผนตั้งต้น', 'SYS'],
      ['Baseline Resource', 'ref', 'ผู้รับผิดชอบตามแผนตั้งต้น', 'SYS'],
      ['Plan Revision', 'number', 'จำนวนครั้งที่เลื่อนแผน (ดูรายละเอียดที่ DB_PlanHistory)', 'SYS'],
      ['Actual Start', 'datetime', 'เวลาเริ่มจริง (บันทึกตอนกดเริ่มงาน)', 'SYS'],
      ['Actual End', 'datetime', 'เวลาเสร็จจริง (บันทึกตอนปิดงาน)', 'SYS'],
      ['Planned Qty', 'number', 'จำนวนที่จัดสรรให้งานนี้', 'USER'],
      ['Completed Qty', 'number', 'จำนวนทำได้ (คำนวณจาก Log ห้ามแก้เอง)', 'CALC'],
      ['Rejected Qty', 'number', 'จำนวนเสีย/ไม่ผ่าน (คำนวณจาก Log ห้ามแก้เอง)', 'CALC'],
      ['Job Status', 'list', 'Planned / In Progress / Completed / Blocked / Cancelled', 'USER'],
      ['Blocked Reason', 'text', 'สาเหตุที่ติดปัญหา', 'USER'],
      ['Issue Owner', 'text', 'ผู้รับผิดชอบแก้ปัญหา', 'USER'],
      ['Corrective Action', 'text', 'แนวทางแก้ไข', 'USER'],
      ['Revised Completion Estimate', 'datetime', 'วันเวลาที่คาดว่าจะเสร็จหลังติดปัญหา', 'USER'],
      ['Expected Return Date', 'date', 'งานภายนอก: วันคืนที่คาดการณ์ (ฝั่ง SFG)', 'USER'],
      ['Confirmed Return Date', 'date', 'งานภายนอก: วันคืนที่ผู้รับเย็บยืนยัน (ว่าง = รอยืนยัน)', 'USER'],
      ['Time Is Estimate', 'bool', 'TRUE = เวลาที่ใช้เป็นค่าประมาณของผู้วางแผน (ไม่มีเวลามาตรฐาน)', 'USER'],
      ['Job Note', 'text', 'หมายเหตุงาน', 'USER'],
      ['Close Reason', 'text', 'เหตุผลการปิดงานก่อนครบจำนวน (บังคับเมื่อปิดงานก่อนครบ)', 'USER'],
      ['Previous Status', 'text', 'สถานะก่อนติดปัญหา (ใช้คืนสถานะเมื่อแก้ปัญหาแล้ว)', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้าง', 'SYS'],
      ['Created By', 'text', 'ผู้สร้าง', 'SYS'],
      ['Last Updated', 'datetime', 'เวลาแก้ไขล่าสุด', 'SYS'],
      ['Updated By', 'text', 'ผู้แก้ไขล่าสุด', 'SYS']
    ]
  },
  sewtx: {
    sheet: SH.SEWTX, id: 'Transaction ID', title: 'Sewing Transactions (ธุรกรรมงานเย็บ)',
    fields: [
      ['Transaction ID', 'id', 'รหัสธุรกรรม TX-000001', 'SYS'],
      ['Sewing Job ID', 'ref', 'งานเย็บที่เกี่ยวข้อง', 'USER'],
      ['Transaction Date', 'datetime', 'วันเวลาที่เกิดเหตุการณ์จริง', 'USER'],
      ['Transaction Type', 'list', 'SEND / RECEIVE / REWORK_SEND / REWORK_RECEIVE / QC_PASS / QC_FAIL / SCRAP / ADJUST_SEND / ADJUST_RECEIVE / VOID', 'USER'],
      ['Quantity', 'number', 'จำนวน (ADJUST เป็นบวกหรือลบได้)', 'USER'],
      ['Ref Transaction ID', 'ref', 'อ้างอิงธุรกรรมเดิม (เช่น VOID ยกเลิกรายการไหน / ส่งแก้จากการตรวจครั้งไหน)', 'USER'],
      ['QC Job ID', 'ref', 'งาน QC ที่บันทึกผลตรวจนี้ (ถ้ามี)', 'SYS'],
      ['Reason', 'text', 'เหตุผล (บังคับสำหรับ ADJUST / VOID / บันทึกเกินจำนวน)', 'USER'],
      ['Remark', 'text', 'หมายเหตุ', 'USER'],
      ['Over Allocation', 'bool', 'TRUE = ยืนยันบันทึกเกินจำนวนที่จัดสรร', 'SYS'],
      ['Updated By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Recorded At', 'datetime', 'เวลาที่บันทึกเข้าระบบ (บันทึกจริง)', 'SYS'],
      ['Request ID', 'text', 'รหัสคำขอจากฟอร์ม ใช้กันบันทึกซ้ำ', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  outlog: {
    sheet: SH.OUTLOG, id: 'Entry ID', title: 'Output Log (บันทึกผลผลิตงานตัด/งานอื่น)',
    fields: [
      ['Entry ID', 'id', 'รหัสรายการ OUT-000001', 'SYS'],
      ['Job ID', 'ref', 'งานที่บันทึกผล', 'USER'],
      ['Entry Date', 'datetime', 'วันเวลาที่เกิดผลผลิตจริง', 'USER'],
      ['Entry Type', 'list', 'OUTPUT (ทำได้) / REJECT (เสีย) / ADJUST_OUTPUT (ปรับยอด) / VOID', 'USER'],
      ['Quantity', 'number', 'จำนวน', 'USER'],
      ['Ref Entry ID', 'ref', 'อ้างอิงรายการเดิม (สำหรับ VOID)', 'USER'],
      ['Reason', 'text', 'เหตุผล (บังคับสำหรับ ADJUST / VOID / เกินจำนวน)', 'USER'],
      ['Remark', 'text', 'หมายเหตุ', 'USER'],
      ['Over Allocation', 'bool', 'TRUE = ยืนยันบันทึกเกินจำนวนที่จัดสรร', 'SYS'],
      ['Updated By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Recorded At', 'datetime', 'เวลาที่บันทึกเข้าระบบ', 'SYS'],
      ['Request ID', 'text', 'รหัสคำขอจากฟอร์ม ใช้กันบันทึกซ้ำ', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  retplan: {
    sheet: SH.RETPLAN, id: 'Plan ID', title: 'Return Plans (แผนรับคืนงานเย็บภายนอกรายงวด)',
    fields: [
      ['Plan ID', 'id', 'รหัสแผนรับคืน RP-0001', 'SYS'],
      ['Sewing Job ID', 'ref', 'งานเย็บภายนอก', 'USER'],
      ['Installment No', 'number', 'งวดที่', 'SYS'],
      ['Planned Return Date', 'date', 'วันนัดรับคืนงวดนี้', 'USER'],
      ['Planned Qty', 'number', 'จำนวนที่นัดรับคืนงวดนี้', 'USER'],
      ['Date Status', 'list', 'ESTIMATE (คาดการณ์) / CONFIRMED (ผู้รับเย็บยืนยัน)', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER'],
      ['Updated By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Updated At', 'datetime', 'เวลาที่บันทึก', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  planhist: {
    sheet: SH.PLANHIST, id: 'Revision ID', title: 'Plan History (ประวัติการเลื่อนแผน)',
    fields: [
      ['Revision ID', 'id', 'รหัสการแก้แผน REV-00001', 'SYS'],
      ['Job ID', 'ref', 'งานที่เลื่อนแผน', 'SYS'],
      ['Revision No', 'number', 'ครั้งที่แก้แผน', 'SYS'],
      ['Old Planned Start', 'datetime', 'เวลาเริ่มเดิม', 'SYS'],
      ['Old Planned End', 'datetime', 'เวลาเสร็จเดิม', 'SYS'],
      ['Old Resource', 'ref', 'ผู้รับผิดชอบเดิม', 'SYS'],
      ['New Planned Start', 'datetime', 'เวลาเริ่มใหม่', 'SYS'],
      ['New Planned End', 'datetime', 'เวลาเสร็จใหม่', 'SYS'],
      ['New Resource', 'ref', 'ผู้รับผิดชอบใหม่', 'SYS'],
      ['Reason', 'text', 'เหตุผลการเลื่อนแผน', 'USER'],
      ['Changed By', 'text', 'ผู้เปลี่ยน', 'SYS'],
      ['Changed At', 'datetime', 'เวลาที่เปลี่ยน', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  resources: {
    sheet: SH.RES, id: 'Resource ID', title: 'Resource Master (ช่าง ทีม เครื่อง ผู้รับเย็บ)',
    fields: [
      ['Resource ID', 'id', 'รหัสทรัพยากร เช่น CUT-01, SEW-01, OUT-01', 'USER'],
      ['Resource Name', 'text', 'ชื่อที่แสดงในตาราง', 'USER'],
      ['Resource Type', 'list', 'Cutter / Sewer / QC / Subcontractor / Team / Machine', 'USER'],
      ['Internal/External', 'list', 'Internal = ภายใน, External = ผู้รับเย็บภายนอก', 'USER'],
      ['Processes', 'text', 'ขั้นตอนที่ทำได้ คั่นด้วยจุลภาค เช่น CUT หรือ CUT,SEW', 'USER'],
      ['Working Calendar', 'ref', 'รหัสปฏิทินใน CFG_Calendars (ว่าง = ค่าเริ่มต้น)', 'USER'],
      ['Active', 'bool', 'TRUE = ใช้งาน, FALSE = ไม่แสดงในตาราง (ประวัติยังอยู่)', 'USER'],
      ['Display Order', 'number', 'ลำดับคอลัมน์ในตาราง', 'USER'],
      ['Contact', 'text', 'ผู้ติดต่อ/เบอร์โทร (ผู้รับเย็บ)', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  calendars: {
    sheet: SH.CAL, id: null, title: 'Working Calendars (ปฏิทินทำงานรายวันในสัปดาห์)',
    fields: [
      ['Calendar ID', 'text', 'รหัสปฏิทิน เช่น STD', 'USER'],
      ['Calendar Name', 'text', 'ชื่อปฏิทิน', 'USER'],
      ['Weekday', 'number', 'วันในสัปดาห์ 1=จันทร์ ... 7=อาทิตย์ (1 แถวต่อ 1 วันทำงาน)', 'USER'],
      ['Work Start', 'time', 'เวลาเริ่มงาน HH:MM', 'USER'],
      ['Work End', 'time', 'เวลาเลิกงาน HH:MM', 'USER'],
      ['Break Start', 'time', 'เริ่มพัก HH:MM', 'USER'],
      ['Break End', 'time', 'สิ้นสุดพัก HH:MM', 'USER'],
      ['Break2 Start', 'time', 'เริ่มพักช่วงที่ 2 (ถ้ามี)', 'USER'],
      ['Break2 End', 'time', 'สิ้นสุดพักช่วงที่ 2', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER']
    ]
  },
  availability: {
    sheet: SH.AVAIL, id: 'Entry ID', title: 'Availability (วันหยุด วันลา ช่วงไม่พร้อม และ OT)',
    fields: [
      ['Entry ID', 'id', 'รหัสรายการ AV-0001', 'SYS'],
      ['Resource ID', 'ref', 'Resource ID หรือ ALL = ทั้งบริษัท', 'USER'],
      ['Type', 'list', 'HOLIDAY (วันหยุด) / LEAVE (ลา) / UNAVAILABLE (ไม่พร้อม) / OVERTIME (ทำงานเพิ่ม)', 'USER'],
      ['Date From', 'date', 'วันที่เริ่ม', 'USER'],
      ['Date To', 'date', 'วันที่สิ้นสุด (ว่าง = วันเดียว)', 'USER'],
      ['Time From', 'time', 'เวลาเริ่ม HH:MM (ว่าง = ทั้งวัน)', 'USER'],
      ['Time To', 'time', 'เวลาสิ้นสุด HH:MM', 'USER'],
      ['Reason', 'text', 'เหตุผล', 'USER'],
      ['Created By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่บันทึก', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  standards: {
    sheet: SH.STD, id: 'Standard ID', title: 'Production Standards (เวลามาตรฐาน)',
    fields: [
      ['Standard ID', 'id', 'รหัส STD-001', 'USER'],
      ['Product Type', 'list', 'ประเภทสินค้า', 'USER'],
      ['Fabric Type', 'text', 'ชนิดผ้า (* = ทุกชนิด)', 'USER'],
      ['Process', 'list', 'CUT / SEW / QC', 'USER'],
      ['Setup Minutes', 'number', 'เวลาเตรียมงานต่อครั้ง (นาที)', 'USER'],
      ['Minutes Per Piece', 'number', 'เวลามาตรฐานต่อชิ้น (นาที)', 'USER'],
      ['Unit', 'list', 'หน่วยนับ', 'USER'],
      ['Is Estimate', 'bool', 'TRUE = ค่าประมาณ ยังไม่ได้จับเวลาจริง', 'USER'],
      ['Last Updated', 'datetime', 'วันที่ปรับปรุงล่าสุด', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER']
    ]
  },
  settings: {
    sheet: SH.SET, id: 'Key', title: 'Settings (ค่าตั้งระบบ)',
    fields: [
      ['Key', 'text', 'ชื่อค่าตั้ง (ห้ามแก้)', 'SYS'],
      ['Value', 'text', 'ค่าที่ใช้ (แก้ได้)', 'USER'],
      ['Description', 'text', 'คำอธิบาย', 'SYS'],
      ['Group', 'text', 'หมวด', 'SYS']
    ]
  },
  changelog: {
    sheet: SH.LOG, id: 'Log ID', title: 'Change Log (ประวัติการเปลี่ยนแปลงสำคัญ)',
    fields: [
      ['Log ID', 'id', 'รหัส LOG-000001', 'SYS'],
      ['Timestamp', 'datetime', 'เวลาที่เปลี่ยน (บันทึกจริง)', 'SYS'],
      ['User', 'text', 'ผู้เปลี่ยน', 'SYS'],
      ['Action', 'text', 'คำสั่งที่ทำ', 'SYS'],
      ['Entity', 'text', 'ชนิดข้อมูล', 'SYS'],
      ['Entity ID', 'text', 'รหัสข้อมูล', 'SYS'],
      ['Field', 'text', 'ฟิลด์ที่เปลี่ยน', 'SYS'],
      ['Old Value', 'text', 'ค่าเดิม', 'SYS'],
      ['New Value', 'text', 'ค่าใหม่', 'SYS'],
      ['Reason', 'text', 'เหตุผล', 'SYS'],
      ['Source', 'text', 'ช่องทาง FORM / SHEET_EDIT / SETUP / DEMO', 'SYS']
    ]
  },
  requests: {
    sheet: SH.REQ, id: null, title: 'Request Journal (บันทึกคำขอจากฟอร์ม: กันบันทึกซ้ำ และทำรายการที่บันทึกค้างให้ครบ)',
    fields: [
      ['Request ID', 'id', 'รหัสคำขอจากฟอร์ม — ส่งคำขอเดิมซ้ำจะได้ผลเดิม ไม่บันทึกซ้ำ', 'SYS'],
      ['Part', 'number', '0 = แถวหลักของคำขอ · 1, 2, … = ส่วนต่อของข้อมูลที่จะเขียน (ลบทิ้งเมื่อทำครบ)', 'SYS'],
      ['Status', 'id', 'PENDING = เขียนยังไม่ครบ (ระบบจะทำต่อให้ครบ) · DONE = ครบแล้ว · ABORTED = ไม่ได้เขียนอะไร · ABANDONED = ผู้ดูแลสั่งไม่ทำต่อ', 'SYS'],
      ['Parts', 'number', 'จำนวนส่วนของข้อมูลที่จะเขียน', 'SYS'],
      ['Action', 'id', 'ชื่อคำสั่ง เช่น SEWING_TX, CREATE_ORDER', 'SYS'],
      ['Target', 'id', 'งาน/ใบสั่งผลิต/รายการที่คำขออ้างถึง', 'SYS'],
      ['User', 'id', 'ผู้บันทึก', 'SYS'],
      ['Started At', 'id', 'เวลาเริ่ม (ข้อความ yyyy-mm-ddThh:mm)', 'SYS'],
      ['Finished At', 'id', 'เวลาที่ทำครบ', 'SYS'],
      ['Attempts', 'number', 'จำนวนครั้งที่พยายามเขียน', 'SYS'],
      ['Last Error', 'id', 'ข้อผิดพลาดล่าสุดระหว่างเขียน', 'SYS'],
      ['Result', 'json', 'ผลลัพธ์ที่ตอบกลับฟอร์ม (ใช้ตอบคำขอซ้ำ)', 'SYS'],
      ['Payload', 'json', 'ข้อมูลที่จะเขียนทั้งหมดของคำขอ (ลบเมื่อทำครบ)', 'SYS'],
      ['Fingerprint', 'id', 'ลายนิ้วมือข้อมูลคำขอ (SHA-256 ของคำสั่ง + ข้อมูลธุรกิจที่ normalize แล้ว) — Request ID เดิมต้องมีข้อมูลตรงกันจึงตอบผลเดิม ไม่ตรง = ปฏิเสธ (v1.2.1) · รูปแบบ v2: แยก “ไม่ส่งฟิลด์” กับ “ส่งค่าว่าง” (v1.2.2) · v3: ข้อความตัวเลขรูปแบบไม่มาตรฐาน (เช่น 12345.10) คงเป็นข้อความ (v1.2.3) · รุ่นก่อนหน้า = หลักฐานรุ่นเก่า', 'SYS']
    ]
  }
};

/** ค่าคงที่ของสถานะ (ระบบใช้ใน Logic — ห้ามเปลี่ยนชื่อ) */
var PROCESS = { CUT: 'CUT', SEW: 'SEW', QC: 'QC' };
var PROCESS_TH = { CUT: 'ตัด', SEW: 'เย็บ', QC: 'QC' };
var PROCESS_ICON = { CUT: '✂', SEW: '🧵', QC: '🔍' };

var JS = { PLANNED: 'Planned', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', BLOCKED: 'Blocked', CANCELLED: 'Cancelled' };
var JOB_STATUS_LIST = ['Planned', 'In Progress', 'Completed', 'Blocked', 'Cancelled'];
var JOB_STATUS_TH = {
  'Planned': '○ วางแผนแล้ว', 'In Progress': '▶ กำลังทำ', 'Completed': '✓ เสร็จแล้ว',
  'Blocked': '■ ติดปัญหา', 'Cancelled': '✕ ยกเลิก', 'Waiting Material': '◷ รอวัตถุดิบ'
};

/** สถานะงานเย็บใน Sewing Tracker (คำนวณจากสถานะงาน + Transaction Log) */
var SEW_STATUS = {
  WAIT_CUT: 'Waiting for Cutting', READY: 'Ready to Send', SENT: 'Sent to Sewing', IN_PROGRESS: 'In Progress',
  PARTIAL: 'Partial Received', FULL: 'Fully Received', BLOCKED: 'Blocked', CANCELLED: 'Cancelled'
};
var SEW_STATUS_LIST = ['Waiting for Cutting', 'Ready to Send', 'Sent to Sewing', 'In Progress', 'Partial Received', 'Fully Received', 'Blocked', 'Cancelled'];
var SEW_STATUS_TH = {
  'Waiting for Cutting': 'รอตัด', 'Ready to Send': 'พร้อมส่งเย็บ', 'Sent to Sewing': 'ส่งเย็บแล้ว',
  'In Progress': 'กำลังเย็บ', 'Partial Received': 'รับคืนบางส่วน', 'Fully Received': 'รับคืนครบ',
  'Blocked': 'ติดปัญหา', 'Cancelled': 'ยกเลิก'
};

var PRIORITY_LIST = ['Low', 'Normal', 'High', 'Urgent'];
var PRIORITY_TH = { 'Low': 'ต่ำ', 'Normal': 'ปกติ', 'High': 'สูง', 'Urgent': 'ด่วนมาก' };
var ORDER_STATUS_LIST = ['Open', 'On Hold', 'Delivered', 'Cancelled'];
var ORDER_STATUS_TH = { 'Open': 'กำลังผลิต', 'On Hold': 'พักไว้', 'Delivered': 'ส่งแล้ว', 'Cancelled': 'ยกเลิก' };
var MATERIAL_LIST = ['Ready', 'Partial', 'Waiting'];
var MATERIAL_TH = { 'Ready': 'พร้อม', 'Partial': 'พร้อมบางส่วน', 'Waiting': 'ยังไม่พร้อม' };
var SOURCE_LIST = ['Internal', 'External'];
var SEWTX_TYPES = ['SEND', 'RECEIVE', 'REWORK_SEND', 'REWORK_RECEIVE', 'QC_PASS', 'QC_FAIL', 'SCRAP', 'ADJUST_SEND', 'ADJUST_RECEIVE', 'VOID'];
var SEWTX_TH = {
  SEND: 'ส่งเย็บ', RECEIVE: 'รับคืน', REWORK_SEND: 'ส่งแก้', REWORK_RECEIVE: 'รับงานแก้คืน',
  QC_PASS: 'ผ่าน QC', QC_FAIL: 'ไม่ผ่าน QC', SCRAP: 'ตัดเป็นของเสีย', ADJUST_SEND: 'ปรับยอดส่ง',
  ADJUST_RECEIVE: 'ปรับยอดรับคืน', VOID: 'ยกเลิกรายการที่บันทึกผิด'
};
var OUTPUT_TYPES = ['OUTPUT', 'REJECT', 'ADJUST_OUTPUT', 'VOID'];
var OUTPUT_TH = { OUTPUT: 'ทำได้', REJECT: 'เสีย', ADJUST_OUTPUT: 'ปรับยอด', VOID: 'ยกเลิกรายการที่บันทึกผิด' };
var AVAIL_TYPES = ['HOLIDAY', 'LEAVE', 'UNAVAILABLE', 'OVERTIME'];
var AVAIL_TH = { HOLIDAY: 'วันหยุด', LEAVE: 'ลา', UNAVAILABLE: 'ไม่พร้อมทำงาน', OVERTIME: 'ทำงานล่วงเวลา' };
var DATE_STATUS_LIST = ['ESTIMATE', 'CONFIRMED'];

/** ธงเตือน (คำนวณ ไม่ใช่สถานะ) */
var FLAG = {
  OVERDUE: { code: 'OVERDUE', th: 'เกินกำหนด', sev: 3 },
  CONFLICT: { code: 'CONFLICT', th: 'เวลาซ้อน', sev: 3 },
  OFF_CAL: { code: 'OFF_CAL', th: 'นอกปฏิทินทำงาน', sev: 2 },
  MATERIAL: { code: 'MATERIAL', th: 'วัตถุดิบไม่พร้อม', sev: 2 },
  NO_RESOURCE: { code: 'NO_RESOURCE', th: 'ยังไม่มีผู้รับผิดชอบ', sev: 2 },
  NO_TIME: { code: 'NO_TIME', th: 'ยังไม่กำหนดเวลา', sev: 1 },
  INPUT: { code: 'INPUT', th: 'ยังไม่ได้รับชิ้นงานจากขั้นก่อน', sev: 2 },
  PRED_LATE: { code: 'PRED_LATE', th: 'งานต้นทางล่าช้า', sev: 2 },
  BLOCK_NO_ACTION: { code: 'BLOCK_NO_ACTION', th: 'ติดปัญหาแต่ยังไม่มีผู้แก้/แนวทาง', sev: 3 },
  OVER_ALLOC: { code: 'OVER_ALLOC', th: 'จัดสรรเกินจำนวนล็อต', sev: 2 },
  DUE_TODAY: { code: 'DUE_TODAY', th: 'ครบกำหนดวันนี้', sev: 1 },
  UNCONFIRMED: { code: 'UNCONFIRMED', th: 'รอยืนยันวันคืน', sev: 1 },
  REWORK: { code: 'REWORK', th: 'มีงานแก้ค้าง', sev: 1 },
  OPEN_QTY: { code: 'OPEN_QTY', th: 'ปิดงานแล้วแต่ยังมีของค้าง', sev: 3 },
  SHORT_CLOSE: { code: 'SHORT_CLOSE', th: 'ปิดงานก่อนครบโดยไม่มีเหตุผล', sev: 2 },
  INPUT_SHORT: { code: 'INPUT_SHORT', th: 'ชิ้นงานจากขั้นก่อนไม่พอตามแผน', sev: 2 },
  ORDER_CANCELLED: { code: 'ORDER_CANCELLED', th: 'ใบสั่งผลิตถูกยกเลิกแต่งานยังเปิด', sev: 3 },
  DATE_ORDER: { code: 'DATE_ORDER', th: 'วันคืนอยู่ก่อนวันส่ง', sev: 2 }
};

/** สี (ตาม Color Palette ที่กำหนด) */
var C = {
  NAVY: '#0F172A', BLUE: '#2563EB', LIGHT: '#F1F5F9', WHITE: '#FFFFFF',
  GREEN: '#16A34A', ORANGE: '#F59E0B', RED: '#DC2626',
  GREY: '#94A3B8', GREY_D: '#64748B', LINE: '#E2E8F0', MUTED: '#64748B', TEXT: '#0F172A',
  T_GREY: '#E2E8F0', T_BLUE: '#DBEAFE', T_GREEN: '#DCFCE7', T_ORANGE: '#FEF3C7', T_RED: '#FEE2E2',
  OFF: '#F8FAFC', BREAK: '#E9EEF5', LEAVE: '#FDE7C2', NAVY_2: '#1E293B', BLUE_D: '#1D4ED8'
};

/** สีตามสถานะ: head = หัวบล็อก (เข้ม), body = ตัวบล็อก (อ่อน) */
var STATUS_COLOR = {
  'Planned': { head: '#64748B', body: '#E2E8F0', font: '#0F172A' },
  'In Progress': { head: '#2563EB', body: '#DBEAFE', font: '#0F172A' },
  'Completed': { head: '#16A34A', body: '#DCFCE7', font: '#0F172A' },
  'Blocked': { head: '#D97706', body: '#FEF3C7', font: '#0F172A' },
  'Waiting Material': { head: '#D97706', body: '#FEF3C7', font: '#0F172A' },
  'Cancelled': { head: '#CBD5E1', body: '#F1F5F9', font: '#64748B' },
  'Conflict': { head: '#DC2626', body: '#FEE2E2', font: '#7F1D1D' }
};

var SEW_STATUS_COLOR = {
  'Waiting for Cutting': '#FEF3C7', 'Ready to Send': '#E2E8F0', 'Sent to Sewing': '#DBEAFE', 'In Progress': '#DBEAFE',
  'Partial Received': '#E0E7FF', 'Fully Received': '#DCFCE7', 'Blocked': '#FED7AA', 'Cancelled': '#F1F5F9'
};

/** ค่าตั้งต้น (แก้ไขได้ที่แท็บ CFG_Settings) [Key, Value, คำอธิบาย, หมวด] */
var DEFAULT_SETTINGS = [
  ['TIMEZONE', 'Asia/Bangkok', 'เขตเวลาของระบบ (ไม่แนะนำให้เปลี่ยน)', 'ทั่วไป'],
  ['DEFAULT_CALENDAR', 'STD', 'ปฏิทินทำงานเริ่มต้นของทรัพยากรที่ไม่ได้ระบุปฏิทิน (ดูแท็บ CFG_Calendars)', 'ปฏิทิน'],
  ['SLOT_MINUTES', '30', 'ช่วงเวลาแสดงผลเริ่มต้นของตารางรายวัน (นาที) เลือก 15 / 30 / 60', 'การแสดงผล'],
  ['DISPLAY_START', '08:00', 'เวลาเริ่มแสดงตารางรายวัน (ระบบขยายเองถ้ามีงานนอกช่วง)', 'การแสดงผล'],
  ['DISPLAY_END', '18:00', 'เวลาสิ้นสุดแสดงตารางรายวัน', 'การแสดงผล'],
  ['SHOW_FREE_TEXT', 'TRUE', 'แสดงคำว่า "ว่าง" ในช่องเวลาที่ยังไม่มีงาน', 'การแสดงผล'],
  ['LOAD_LOW_MAX', '60', 'Low Load: ใช้กำลังการผลิตไม่เกินกี่ %', 'กำลังการผลิต'],
  ['LOAD_NORMAL_MAX', '85', 'Normal Load: มากกว่า Low ถึงกี่ %', 'กำลังการผลิต'],
  ['LOAD_HIGH_MAX', '100', 'High Load: มากกว่า Normal ถึงกี่ % (เกินนี้ = Over Capacity)', 'กำลังการผลิต'],
  ['RECOMMENDED_CAPACITY', '85', 'Recommended Planning Capacity (%) — ค่าแนะนำเริ่มต้น ไม่ใช่ข้อจำกัดตายตัว', 'กำลังการผลิต'],
  ['RISK_DUE_DAYS', '3', 'เตือนงานที่ต้องส่งลูกค้าภายในกี่วันแต่ยังไม่พร้อม', 'เกณฑ์เตือน'],
  ['MATERIAL_ALERT_DAYS', '7', 'เตือนวัตถุดิบไม่พร้อมสำหรับงานตัดที่เริ่มภายในกี่วัน', 'เกณฑ์เตือน'],
  ['INPUT_ALERT_DAYS', '2', 'เตือนงานเย็บที่เริ่มภายในกี่วันแต่ชิ้นงานจากขั้นก่อนยังไม่พร้อม', 'เกณฑ์เตือน'],
  ['OVERDUE_DAYS_BASIS', 'CALENDAR', 'นับวันเกินกำหนดแบบ CALENDAR (วันปฏิทิน) หรือ WORKING (วันทำงานตามปฏิทินเริ่มต้น)', 'เกณฑ์เตือน'],
  ['OUTSOURCE_DEFAULT_LEAD_DAYS', '7', 'จำนวนวันคาดการณ์รับคืนจากผู้รับเย็บ (ใช้เติมวันคาดการณ์เมื่อยังไม่ได้กรอก)', 'เย็บภายนอก'],
  ['AUTO_REFRESH_AFTER_ACTION', 'TRUE', 'รีเฟรชทุกหน้าจออัตโนมัติหลังบันทึกผ่านฟอร์ม', 'ระบบ'],
  ['PDN_PREFIX', 'PDN-', 'คำนำหน้าเลข PDN ที่ระบบออกให้', 'รหัส'],
  ['USE_BUDDHIST_YEAR_IN_ID', 'TRUE', 'ใช้ปี พ.ศ. 2 หลักในเลข PDN ที่ระบบออกให้', 'รหัส']
];

/** ปฏิทินเริ่มต้น (ทดลอง — ยังไม่ใช่การยืนยันปฏิทินจริงของบริษัท) */
var DEFAULT_CALENDAR_ROWS = [
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 1, '08:30', '17:30', '12:00', '13:00', '', '', 'ค่าตั้งต้น ปรับได้'],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 2, '08:30', '17:30', '12:00', '13:00', '', '', ''],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 3, '08:30', '17:30', '12:00', '13:00', '', '', ''],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 4, '08:30', '17:30', '12:00', '13:00', '', '', ''],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 5, '08:30', '17:30', '12:00', '13:00', '', '', '']
];

/** รายการ Dropdown — คอลัมน์ที่ผู้ใช้แก้ได้ (USER) และที่ระบบกำหนด (SYS) */
var LIST_COLUMNS = [
  { name: 'Customers', owner: 'USER', values: [] },
  { name: 'Product Types', owner: 'USER', values: ['ผ้าปูโต๊ะ (Tablecloth)', 'Napkin', 'ผ้าสเกิร์ตโต๊ะ (Skirting)', 'ผ้าคลุมโต๊ะ (Table Cover)', 'ผ้าปูที่นอน (Bed Sheet)', 'ปลอกหมอน (Pillowcase)', 'ปลอกผ้านวม (Duvet Cover)', 'ผ้าขนหนู (Towel)', 'สั่งทำพิเศษ (Custom)'] },
  { name: 'Fabric Types', owner: 'USER', values: ['Polyester Spun', 'Cotton 100%', 'TC Cotton/Poly', 'Microfiber', 'Satin Stripe', 'Jacquard', 'Terry'] },
  { name: 'Units', owner: 'USER', values: ['ผืน', 'ชิ้น', 'ใบ', 'ชุด', 'เมตร'] },
  { name: 'Sewing Steps', owner: 'USER', values: ['เย็บครบทุกขั้นตอน', 'เย็บริม/พับขอบ', 'เย็บต่อผืน', 'ติดยางยืด', 'ติดป้าย/ปัก', 'เย็บประกอบปลอก'] },
  { name: 'Block Reasons', owner: 'USER', values: ['วัตถุดิบไม่พร้อม', 'เครื่องจักรเสีย', 'รอสเปก/แบบจากลูกค้า', 'คนไม่พอ/ลา', 'งานไม่ผ่าน QC', 'รอผู้รับเย็บ', 'อื่นๆ'] },
  { name: 'Resource Types', owner: 'USER', values: ['Cutter', 'Sewer', 'QC', 'Subcontractor', 'Team', 'Machine'] },
  { name: 'Processes', owner: 'SYS', values: ['CUT', 'SEW', 'QC'] },
  { name: 'Job Status', owner: 'SYS', values: JOB_STATUS_LIST },
  { name: 'Priority', owner: 'SYS', values: PRIORITY_LIST },
  { name: 'Order Status', owner: 'SYS', values: ORDER_STATUS_LIST },
  { name: 'Material Readiness', owner: 'SYS', values: MATERIAL_LIST },
  { name: 'Source Type', owner: 'SYS', values: SOURCE_LIST },
  { name: 'Sewing Tx Types', owner: 'SYS', values: SEWTX_TYPES },
  { name: 'Output Types', owner: 'SYS', values: OUTPUT_TYPES },
  { name: 'Availability Types', owner: 'SYS', values: AVAIL_TYPES },
  { name: 'Date Status', owner: 'SYS', values: DATE_STATUS_LIST },
  { name: 'Booleans', owner: 'SYS', values: ['TRUE', 'FALSE'] }
];

/** Data Validation ของคอลัมน์ในแท็บฐานข้อมูล: [table, field header, list name] */
var COLUMN_LISTS = [
  ['orders', 'Priority', 'Priority'], ['orders', 'Order Status', 'Order Status'],
  ['lines', 'Product Type', 'Product Types'], ['lines', 'Fabric Type', 'Fabric Types'], ['lines', 'Unit', 'Units'],
  ['lines', 'Material Readiness', 'Material Readiness'],
  ['jobs', 'Process', 'Processes'], ['jobs', 'Sewing Step', 'Sewing Steps'], ['jobs', 'Source Type', 'Source Type'],
  ['jobs', 'Job Status', 'Job Status'],
  ['sewtx', 'Transaction Type', 'Sewing Tx Types'], ['outlog', 'Entry Type', 'Output Types'],
  ['retplan', 'Date Status', 'Date Status'],
  ['resources', 'Resource Type', 'Resource Types'], ['resources', 'Internal/External', 'Source Type'],
  ['availability', 'Type', 'Availability Types'], ['standards', 'Process', 'Processes'], ['standards', 'Unit', 'Units']
];

/** ตำแหน่งช่องควบคุม (ตัวกรอง) ของแต่ละหน้าจอ — แถว 3 */
var VIEW_CONTROLS = {};
VIEW_CONTROLS[SH.CUT] = [
  { key: 'date', label: 'วันที่ (ว่าง=วันนี้)', cell: 'B3', type: 'date' },
  { key: 'slot', label: 'ช่วงเวลา (นาที)', cell: 'D3', type: 'list', values: ['15', '30', '60'] },
  { key: 'resource', label: 'ช่าง/ทรัพยากร', cell: 'F3', type: 'resource', process: 'CUT' }
];
VIEW_CONTROLS[SH.SEW] = [
  { key: 'mode', label: 'มุมมอง', cell: 'B3', type: 'list', values: ['รายวัน', 'รายสัปดาห์'] },
  { key: 'date', label: 'วันที่ (ว่าง=วันนี้)', cell: 'D3', type: 'date' },
  { key: 'slot', label: 'ช่วงเวลา (นาที)', cell: 'F3', type: 'list', values: ['15', '30', '60'] },
  { key: 'resource', label: 'ช่าง/ทีมเย็บ', cell: 'H3', type: 'resource', process: 'SEW' }
];
VIEW_CONTROLS[SH.WEEK] = [
  { key: 'date', label: 'สัปดาห์ของวันที่ (ว่าง=สัปดาห์นี้)', cell: 'B3', type: 'date' },
  { key: 'dept', label: 'แผนก', cell: 'D3', type: 'list', values: ['ทั้งหมด', 'ตัด', 'เย็บภายใน', 'QC'] }
];
VIEW_CONTROLS[SH.TRACK] = [
  { key: 'filter', label: 'ตัวกรอง', cell: 'B3', type: 'list', values: ['งานที่ยังไม่ปิด', 'ครบกำหนดวันนี้', 'เกินกำหนด', 'ติดปัญหา', 'ทั้งหมด (รวมที่ปิดแล้ว)'] },
  { key: 'source', label: 'ภายใน/ภายนอก', cell: 'D3', type: 'list', values: ['ทั้งหมด', 'Internal', 'External'] },
  { key: 'resource', label: 'ช่าง/ผู้รับเย็บ', cell: 'F3', type: 'resource', process: 'SEW', includeExternal: true }
];
VIEW_CONTROLS[SH.DASH] = [
  { key: 'pdn', label: 'PDN', cell: 'B3', type: 'pdn' },
  { key: 'customer', label: 'ลูกค้า', cell: 'D3', type: 'customer' },
  { key: 'resource', label: 'ผู้รับผิดชอบ', cell: 'F3', type: 'resource', process: '', includeExternal: true },
  { key: 'risk', label: 'สถานะ/ความเสี่ยง', cell: 'H3', type: 'list', values: ['ทั้งหมด', 'เกินกำหนดส่ง', 'เสี่ยงสูง', 'เฝ้าระวัง', 'ปกติ', 'พร้อมส่ง'] }
];
VIEW_CONTROLS[SH.JOBS] = [
  { key: 'status', label: 'สถานะ', cell: 'B3', type: 'list', values: ['งานที่ยังไม่ปิด', 'มีธงเตือน', 'Planned', 'In Progress', 'Blocked', 'Completed', 'Cancelled', 'ทั้งหมด'] },
  { key: 'process', label: 'ขั้นตอน', cell: 'D3', type: 'list', values: ['ทั้งหมด', 'CUT', 'SEW', 'QC'] },
  { key: 'resource', label: 'ผู้รับผิดชอบ', cell: 'F3', type: 'resource', process: '', includeExternal: true },
  { key: 'pdn', label: 'PDN', cell: 'H3', type: 'pdn' },
  { key: 'search', label: 'ค้นหา (Job/ลูกค้า/สินค้า)', cell: 'J3', type: 'text' }
];

var ALL_OPTION = 'ทั้งหมด';
var DEMO_TAG = 'DEMO';


/* ===================== Utils.gs ===================== */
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


/* ===================== LogicCalendar.gs ===================== */
/**
 * LogicCalendar.gs — Logic ล้วน (ไม่เรียก SpreadsheetApp) สำหรับปฏิทินทำงาน ช่วงเวลา และกำลังการผลิต
 * ทุกเวลาเป็น Local Minutes (LM) ดู Utils.gs
 */

/* ---------- Interval helpers: ช่วงเวลาเป็น [start, end) ---------- */

function ivSubtract_(list, s, e) {
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var a = list[i][0], b = list[i][1];
    if (b <= s || a >= e) { out.push([a, b]); continue; }
    if (a < s) out.push([a, s]);
    if (b > e) out.push([e, b]);
  }
  return out;
}

function ivUnion_(list, s, e) {
  var all = list.concat([[s, e]]).sort(function (x, y) { return x[0] - y[0]; });
  var out = [];
  for (var i = 0; i < all.length; i++) {
    var cur = all[i];
    if (cur[1] <= cur[0]) continue;
    if (out.length && cur[0] <= out[out.length - 1][1]) {
      out[out.length - 1][1] = Math.max(out[out.length - 1][1], cur[1]);
    } else out.push([cur[0], cur[1]]);
  }
  return out;
}

function ivOverlap_(s, e, list) {
  var t = 0;
  for (var i = 0; i < list.length; i++) {
    var a = Math.max(s, list[i][0]), b = Math.min(e, list[i][1]);
    if (b > a) t += b - a;
  }
  return t;
}

function ivTotal_(list) { var t = 0; for (var i = 0; i < list.length; i++) t += list[i][1] - list[i][0]; return t; }

/** ช่วง [s1,e1) กับ [s2,e2) ซ้อนกันจริงหรือไม่ — งานที่จบตรงเวลาเริ่มงานถัดไปไม่ถือว่าซ้อน */
function overlaps_(s1, e1, s2, e2) { return s1 < e2 && s2 < e1; }

/* ---------- Calendar index ---------- */

function indexCalendars_(m, rows) {
  m.cal = {};
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var id = str_(r.calendarId);
    var wd = Math.round(num_(r.weekday));
    var st = parseHHMM_(r.workStart), en = parseHHMM_(r.workEnd);
    if (!id || wd < 1 || wd > 7 || st === null || en === null || en <= st) continue;
    var breaks = [];
    var b1s = parseHHMM_(r.breakStart), b1e = parseHHMM_(r.breakEnd);
    var b2s = parseHHMM_(r.break2Start), b2e = parseHHMM_(r.break2End);
    if (b1s !== null && b1e !== null && b1e > b1s) breaks.push([b1s, b1e]);
    if (b2s !== null && b2e !== null && b2e > b2s) breaks.push([b2s, b2e]);
    if (!m.cal[id]) m.cal[id] = { name: str_(r.calendarName) || id, days: {} };
    m.cal[id].days[wd] = { start: st, end: en, breaks: breaks };
  }
}

function indexAvailability_(m, rows) {
  m.avail = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var type = str_(r.type).toUpperCase();
    if (AVAIL_TYPES.indexOf(type) < 0) continue;
    var lmFrom = toLM_(r.dateFrom);
    if (lmFrom === null) continue;
    var dFrom = dayOf_(lmFrom);
    var lmTo = toLM_(r.dateTo);
    var dTo = lmTo === null ? dFrom : dayOf_(lmTo);
    if (dTo < dFrom) dTo = dFrom;
    var rid = str_(r.resourceId);
    m.avail.push({
      id: str_(r.entryId), resId: (!rid || rid.toUpperCase() === 'ALL') ? 'ALL' : rid, type: type,
      dayFrom: dFrom, dayTo: dTo, tFrom: parseHHMM_(r.timeFrom), tTo: parseHHMM_(r.timeTo), reason: str_(r.reason)
    });
  }
}

/**
 * โปรไฟล์เวลาของทรัพยากรในหนึ่งวัน (LM):
 *  windows = ช่วงพร้อมทำงาน (หักพัก วันหยุด วันลา ช่วงไม่พร้อม แล้วบวก OT)
 *  breaks  = ช่วงพักตามปฏิทิน
 *  blocks  = ช่วงไม่พร้อมทำงานที่บันทึกไว้ [{s,e,type,reason}]
 *  external = ผู้รับเย็บภายนอก (ไม่สมมติเวลาว่างรายชั่วโมง)
 */
function dayProfile_(m, resId, day) {
  var key = resId + '|' + day;
  if (m.profileCache[key]) return m.profileCache[key];
  var res = m.res[resId];
  var prof = { windows: [], breaks: [], blocks: [], external: !!(res && res.external), template: null };
  if (res && res.external) { m.profileCache[key] = prof; return prof; }
  var calId = (res && res.calId) || m.cfg.defaultCal;
  var cal = m.cal[calId] || m.cal[m.cfg.defaultCal];
  var base = day * DAY_MIN;
  var t = cal ? cal.days[isoWeekday_(day)] : null;
  var win = [];
  if (t) {
    prof.template = t;
    win = [[base + t.start, base + t.end]];
    for (var b = 0; b < t.breaks.length; b++) {
      win = ivSubtract_(win, base + t.breaks[b][0], base + t.breaks[b][1]);
      prof.breaks.push([base + t.breaks[b][0], base + t.breaks[b][1]]);
    }
  }
  // ลำดับการคำนวณ: เวลาปฏิทิน − วันหยุด → + OT (อนุมัติทำงานวันหยุด/ล่วงเวลา) → − ลา/ไม่พร้อม (ลาและช่วงไม่พร้อมชนะ OT เสมอ)
  var ots = [], personal = [];
  for (var i = 0; i < m.avail.length; i++) {
    var a = m.avail[i];
    if (day < a.dayFrom || day > a.dayTo) continue;
    if (a.resId !== 'ALL' && a.resId !== resId) continue;
    var s = a.tFrom === null ? base : base + a.tFrom;
    var e = (a.tFrom === null || a.tTo === null) ? base + DAY_MIN : base + a.tTo;
    if (e <= s) continue;
    if (a.type === 'OVERTIME') { if (a.tFrom !== null) ots.push([s, e]); continue; }
    prof.blocks.push({ s: s, e: e, type: a.type, reason: a.reason });
    if (a.type === 'HOLIDAY') win = ivSubtract_(win, s, e);
    else personal.push([s, e]);
  }
  for (var o = 0; o < ots.length; o++) win = ivUnion_(win, ots[o][0], ots[o][1]);
  for (var q = 0; q < personal.length; q++) win = ivSubtract_(win, personal[q][0], personal[q][1]);
  prof.windows = win;
  m.profileCache[key] = prof;
  return prof;
}

/** ช่วงพร้อมทำงานทุกวันที่ครอบคลุม [s,e) */
function windowsBetween_(m, resId, s, e) {
  var out = [];
  var d0 = dayOf_(s), d1 = dayOf_(e - 1);
  if (d1 - d0 > 92) d1 = d0 + 92; // กันลูปยาวผิดปกติ
  for (var d = d0; d <= d1; d++) out = out.concat(dayProfile_(m, resId, d).windows);
  return out;
}

/** ช่วงไม่พร้อมทำงานที่บันทึก (ลา/หยุด/ไม่พร้อม) ที่ทับกับ [s,e) */
function blocksBetween_(m, resId, s, e) {
  var out = [];
  var d0 = dayOf_(s), d1 = dayOf_(e - 1);
  if (d1 - d0 > 92) d1 = d0 + 92;
  for (var d = d0; d <= d1; d++) {
    var bl = dayProfile_(m, resId, d).blocks;
    for (var i = 0; i < bl.length; i++) if (overlaps_(s, e, bl[i].s, bl[i].e)) out.push(bl[i]);
  }
  return out;
}

/** นาทีทำงานจริงของงานที่ตกอยู่ในวัน day (กระจายงานข้ามวันอย่างถูกต้อง) */
function bookedMinutesOnDay_(m, resId, s, e, day) {
  var base = day * DAY_MIN;
  var ds = Math.max(s, base), de = Math.min(e, base + DAY_MIN);
  if (de <= ds) return 0;
  return ivOverlap_(ds, de, dayProfile_(m, resId, day).windows);
}

/**
 * ตรวจว่างานอยู่นอกปฏิทินทำงานหรือไม่
 * @return {null|string} ข้อความอธิบาย (null = ปกติ)
 */
function calendarIssue_(m, resId, s, e) {
  var res = m.res[resId];
  if (!res || res.external || s === null || e === null || e <= s) return null;
  var wins = windowsBetween_(m, resId, s, e);
  var issues = [];
  var startOk = false, endOk = false;
  for (var i = 0; i < wins.length; i++) {
    if (wins[i][0] <= s && s < wins[i][1]) startOk = true;
    if (wins[i][0] < e && e <= wins[i][1]) endOk = true;
  }
  // ทับวันลา/ช่วงไม่พร้อมของคนนี้ = ปัญหาเสมอ · วันหยุดบริษัทที่อยู่กลางงานข้ามวัน = ปกติ (เวลาทำงานข้ามวันหยุดให้เอง)
  var blocks = blocksBetween_(m, resId, s, e).filter(function (x) { return x.type !== 'HOLIDAY'; });
  if (blocks.length) {
    var b = blocks[0];
    issues.push('ทับช่วง' + (AVAIL_TH[b.type] || b.type) + ' ' + fmtDM_(dayOf_(b.s)) + (b.reason ? ' (' + b.reason + ')' : ''));
  }
  if (!ivOverlap_(s, e, wins)) issues.push('ไม่มีเวลาทำงานในช่วงนี้');
  else {
    if (!startOk) issues.push('เริ่ม ' + fmtLM_(s) + ' นอกเวลาทำงาน');
    if (!endOk) issues.push('จบ ' + fmtLM_(e) + ' นอกเวลาทำงาน');
  }
  return issues.length ? issues.join(' · ') : null;
}

var WORK_SEARCH_DAYS = 120; // ขอบเขตค้นหาเวลาทำงานล่วงหน้า (วัน)

/**
 * คำนวณเวลาสิ้นสุดจากเวลาเริ่ม + นาทีทำงาน โดยเดินตามช่วงพร้อมทำงานของทรัพยากร (ข้ามพัก/วันหยุด)
 * ถ้าไม่มีปฏิทิน (ภายนอก) จะบวกเวลาตรง ๆ
 * @return {number|null} null = หาเวลาทำงานพอไม่พบภายใน WORK_SEARCH_DAYS วัน (เช่น ลายาว) — ห้ามเดาเวลาจบ
 */
function addWorkingMinutes_(m, resId, startLM, minutes) {
  var res = m.res[resId];
  if (!res || res.external || minutes <= 0) return startLM + Math.max(0, minutes);
  var left = minutes, day = dayOf_(startLM);
  for (var guard = 0; guard < WORK_SEARCH_DAYS; guard++, day++) {
    var w = dayProfile_(m, resId, day).windows;
    for (var i = 0; i < w.length; i++) {
      var a = Math.max(w[i][0], startLM), b = w[i][1];
      if (b <= a) continue;
      if (b - a >= left) return a + left;
      left -= (b - a);
    }
  }
  return null; // หาไม่พบในขอบเขตค้นหา
}

/** วันทำงานของบริษัท (ตามปฏิทินเริ่มต้น และวันหยุด ALL) */
function isCompanyWorkday_(m, day) {
  var cal = m.cal[m.cfg.defaultCal];
  if (!cal || !cal.days[isoWeekday_(day)]) return false;
  for (var i = 0; i < m.avail.length; i++) {
    var a = m.avail[i];
    if (a.resId === 'ALL' && a.type === 'HOLIDAY' && a.tFrom === null && day >= a.dayFrom && day <= a.dayTo) return false;
  }
  return true;
}

function nextCompanyWorkday_(m, day) {
  for (var d = day + 1; d < day + 30; d++) if (isCompanyWorkday_(m, d)) return d;
  return day + 1;
}

function prevCompanyWorkday_(m, day) {
  for (var d = day - 1; d > day - 30; d--) if (isCompanyWorkday_(m, d)) return d;
  return day - 1;
}

/** จำนวนวันเกินกำหนด ตามหลัก CALENDAR (วันปฏิทิน) หรือ WORKING (วันทำงาน) */
function overdueDays_(m, dueDay, today) {
  if (dueDay === null || dueDay === undefined || today <= dueDay) return 0;
  if (m.cfg.overdueBasis !== 'WORKING') return today - dueDay;
  var n = 0;
  for (var d = dueDay + 1; d <= today && d - dueDay < 400; d++) if (isCompanyWorkday_(m, d)) n++;
  return n;
}

/** ระดับการใช้กำลังการผลิต */
function loadLevel_(m, planned, avail) {
  if (avail <= 0) {
    if (planned > 0) return { code: 'OVER', th: 'เกินกำลัง (ไม่มีเวลาทำงาน)', en: 'Over Capacity', color: C.RED, tint: '#FECACA', font: '#7F1D1D' };
    return { code: 'NONE', th: 'ไม่มีเวลาทำงาน', en: 'No Capacity', color: C.GREY, tint: '#F1F5F9', font: C.MUTED };
  }
  var pct = planned / avail * 100;
  if (pct <= m.cfg.lowMax) return { code: 'LOW', th: 'งานน้อย', en: 'Low Load', color: '#0EA5E9', tint: '#E0F2FE', font: '#075985', pct: pct };
  if (pct <= m.cfg.normalMax) return { code: 'NORMAL', th: 'ปกติ', en: 'Normal Load', color: C.GREEN, tint: '#DCFCE7', font: '#14532D', pct: pct };
  if (pct <= m.cfg.highMax) return { code: 'HIGH', th: 'งานสูง', en: 'High Load', color: C.ORANGE, tint: '#FEF3C7', font: '#78350F', pct: pct };
  return { code: 'OVER', th: 'เกินกำลัง', en: 'Over Capacity', color: C.RED, tint: '#FECACA', font: '#7F1D1D', pct: pct };
}

/**
 * กำลังการผลิตของทรัพยากรในหนึ่งวัน
 * planned นับเฉพาะนาทีที่ตกในช่วงพร้อมทำงาน (หักพัก) และงานข้ามวันกระจายตามวันจริง
 */
function capacityDay_(m, resId, day) {
  var prof = dayProfile_(m, resId, day);
  var avail = ivTotal_(prof.windows);
  var jobs = m.jobsByRes[resId] || [];
  var base = day * DAY_MIN, end = base + DAY_MIN;
  var out = { resId: resId, day: day, avail: avail, planned: 0, jobs: [], planned_jobs: 0, completed: 0, overdue: 0, conflicts: 0, offCal: 0 };
  var seenPairs = {};
  for (var i = 0; i < jobs.length; i++) {
    var j = jobs[i];
    // ใช้ช่วงเวลาที่ใช้ทรัพยากรจริง (งานเสร็จแล้ว = เวลาจริง) ให้ตรงกับตารางเวลา
    if (j.status === JS.CANCELLED || j.external || j.os === null || j.oe === null || j.oe <= j.os) continue;
    if (!overlaps_(j.os, j.oe, base, end)) continue;
    out.planned += bookedMinutesOnDay_(m, resId, j.os, j.oe, day);
    out.jobs.push(j);
    out.planned_jobs++;
    if (j.status === JS.COMPLETED) out.completed++;
    if (hasFlag_(j, 'OVERDUE')) out.overdue++;
    if (hasFlag_(j, 'OFF_CAL')) out.offCal++;
    var cf = m.conflictsByJob[j.id] || [];
    for (var c = 0; c < cf.length; c++) {
      var p = cf[c];
      var key = p.a < p.b ? p.a + '|' + p.b : p.b + '|' + p.a;
      if (seenPairs[key]) continue;
      if (overlaps_(p.s, p.e, base, end)) { seenPairs[key] = true; out.conflicts++; }
    }
  }
  out.remaining = avail - out.planned;
  out.util = avail > 0 ? out.planned / avail : (out.planned > 0 ? Infinity : 0);
  out.level = loadLevel_(m, out.planned, avail);
  out.recommendedLeft = avail * m.cfg.recommended / 100 - out.planned;
  return out;
}

/** รวมกำลังการผลิตหลายวัน */
function capacityRange_(m, resId, dayFrom, dayTo) {
  var tot = { avail: 0, planned: 0, planned_jobs: 0, completed: 0, overdue: 0, conflicts: 0, offCal: 0, days: [] };
  var jobSeen = {}, doneSeen = {}, odSeen = {};
  for (var d = dayFrom; d <= dayTo; d++) {
    var c = capacityDay_(m, resId, d);
    tot.days.push(c);
    tot.avail += c.avail; tot.planned += c.planned; tot.conflicts += c.conflicts; tot.offCal += c.offCal;
    for (var i = 0; i < c.jobs.length; i++) {
      var j = c.jobs[i];
      if (!jobSeen[j.id]) { jobSeen[j.id] = true; tot.planned_jobs++; }
      if (j.status === JS.COMPLETED && !doneSeen[j.id]) { doneSeen[j.id] = true; tot.completed++; }
      if (hasFlag_(j, 'OVERDUE') && !odSeen[j.id]) { odSeen[j.id] = true; tot.overdue++; }
    }
  }
  tot.remaining = tot.avail - tot.planned;
  tot.util = tot.avail > 0 ? tot.planned / tot.avail : (tot.planned > 0 ? Infinity : 0);
  tot.level = loadLevel_(m, tot.planned, tot.avail);
  tot.recommendedLeft = tot.avail * m.cfg.recommended / 100 - tot.planned;
  return tot;
}

function hasFlag_(j, code) {
  if (!j.flags) return false;
  for (var i = 0; i < j.flags.length; i++) if (j.flags[i].code === code) return true;
  return false;
}

/** หาเวลามาตรฐาน: สินค้า+ผ้าตรง > สินค้าตรง+ผ้า * > สินค้า *+ผ้าตรง > * ทั้งคู่ > ไม่พบ */
function findStandard_(m, productType, fabricType, process) {
  var best = null, bestScore = 0;
  var list = m.standards || [];
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (s.process !== process) continue;
    var pScore = s.productType === productType ? 2 : (s.productType === '*' ? 1 : 0);
    var fScore = s.fabricType === fabricType ? 2 : ((s.fabricType === '*' || s.fabricType === '') ? 1 : 0);
    if (!pScore || !fScore) continue;
    var score = pScore * 3 + fScore;
    if (score > bestScore) { best = s; bestScore = score; }
  }
  return best;
}

function standardMinutes_(std, qty) {
  if (!std) return null;
  return Math.round(num_(std.setupMinutes) + num_(qty) * num_(std.minutesPerPiece));
}


/* ===================== LogicModel.gs ===================== */
/**
 * LogicModel.gs — สร้าง Model จากข้อมูลดิบ (Logic ล้วน ทดสอบนอก Google ได้)
 *  - ยอดสะสมทุกตัวคำนวณจาก Log (DB_OutputLog, DB_SewingTx) ไม่อ่านยอดที่ผู้ใช้พิมพ์
 *  - ธงเตือน (Flags) แยกจากสถานะงาน
 */

function buildModel_(data, nowLM) {
  if (nowLM === undefined || nowLM === null) nowLM = nowLM_();
  var S = data.settings || {};
  var m = { nowLM: nowLM, today: dayOf_(nowLM), settings: S, profileCache: {} };
  m.cfg = {
    slot: setNum_(S, 'SLOT_MINUTES', 30),
    displayStart: parseHHMM_(setStr_(S, 'DISPLAY_START', '08:00')),
    displayEnd: parseHHMM_(setStr_(S, 'DISPLAY_END', '18:00')),
    lowMax: setNum_(S, 'LOAD_LOW_MAX', 60), normalMax: setNum_(S, 'LOAD_NORMAL_MAX', 85),
    highMax: setNum_(S, 'LOAD_HIGH_MAX', 100), recommended: setNum_(S, 'RECOMMENDED_CAPACITY', 85),
    riskDueDays: setNum_(S, 'RISK_DUE_DAYS', 3), materialDays: setNum_(S, 'MATERIAL_ALERT_DAYS', 7),
    inputDays: setNum_(S, 'INPUT_ALERT_DAYS', 2),
    overdueBasis: setStr_(S, 'OVERDUE_DAYS_BASIS', 'CALENDAR').toUpperCase(),
    defaultCal: setStr_(S, 'DEFAULT_CALENDAR', 'STD'),
    leadDays: setNum_(S, 'OUTSOURCE_DEFAULT_LEAD_DAYS', 7),
    showFree: bool_(setStr_(S, 'SHOW_FREE_TEXT', 'TRUE'))
  };
  if (m.cfg.displayStart === null) m.cfg.displayStart = 480;
  if (m.cfg.displayEnd === null || m.cfg.displayEnd <= m.cfg.displayStart) m.cfg.displayEnd = 1080;
  indexCalendars_(m, data.calendars || []);
  indexAvailability_(m, data.availability || []);
  indexResources_(m, data.resources || []);
  indexStandards_(m, data.standards || []);
  indexOrders_(m, data);
  indexJobs_(m, data);
  aggregateLogs_(m, data);
  computeFlows_(m);
  computeConflicts_(m);
  computeJobFlags_(m);
  computeOrders_(m);
  indexPlanHistory_(m, data.planhist || []);
  return m;
}

/** ประวัติการเลื่อนแผน (ล่าสุดก่อน) */
function indexPlanHistory_(m, rows) {
  m.planhist = rows.map(function (h) {
    var os = toLM_(h.oldPlannedStart), oe = toLM_(h.oldPlannedEnd), ns = toLM_(h.newPlannedStart), ne = toLM_(h.newPlannedEnd), at = toLM_(h.changedAt);
    return {
      atLM: at, at: at !== null ? fmtLM_(at, true) : '', jobId: str_(h.jobId), no: num_(h.revisionNo),
      oldTxt: (os !== null ? fmtLM_(os) : '–') + '–' + (oe !== null ? fmtLM_(oe) : '–'), newTxt: (ns !== null ? fmtLM_(ns) : '–') + '–' + (ne !== null ? fmtLM_(ne) : '–'),
      oldRes: str_(h.oldResource), newRes: str_(h.newResource), reason: str_(h.reason), by: str_(h.changedBy)
    };
  }).sort(function (a, b) { return (b.atLM || 0) - (a.atLM || 0); });
}

/* ---------------- Index ---------------- */

function inferProcesses_(type, ext) {
  if (ext) return ['SEW'];
  switch (type) {
    case 'Cutter': return ['CUT'];
    case 'Sewer': return ['SEW'];
    case 'QC': return ['QC'];
    case 'Machine': return ['CUT'];
    default: return ['SEW'];
  }
}

function indexResources_(m, rows) {
  m.res = {}; m.resList = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var id = str_(r.resourceId);
    if (!id) continue;
    var type = str_(r.resourceType);
    var ext = str_(r.internalExternal).toLowerCase() === 'external' || type === 'Subcontractor';
    var procs = str_(r.processes).toUpperCase().split(/[\s,;\/]+/).filter(function (p) { return !!PROCESS[p]; });
    if (!procs.length) procs = inferProcesses_(type, ext);
    var rawActive = r.active;
    var active = (rawActive === '' || rawActive === null || rawActive === undefined) ? true : bool_(rawActive);
    var o = {
      id: id, name: str_(r.resourceName) || id, type: type, external: ext, processes: procs,
      calId: str_(r.workingCalendar), active: active, order: num_(r.displayOrder) || (900 + i),
      contact: str_(r.contact), note: str_(r.note), isDemo: bool_(r.isDemo)
    };
    m.res[id] = o; m.resList.push(o);
  }
  m.resList.sort(function (a, b) { return (a.order - b.order) || (a.name < b.name ? -1 : 1); });
}

function indexStandards_(m, rows) {
  m.standards = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!str_(r.productType) || !str_(r.process)) continue;
    m.standards.push({
      id: str_(r.standardId), productType: str_(r.productType), fabricType: str_(r.fabricType) || '*',
      process: str_(r.process).toUpperCase(), setupMinutes: num_(r.setupMinutes), minutesPerPiece: num_(r.minutesPerPiece),
      unit: str_(r.unit), isEstimate: bool_(r.isEstimate)
    });
  }
}

function dayOrNull_(v) { var lm = toLM_(v); return lm === null ? null : dayOf_(lm); }

function indexOrders_(m, data) {
  m.orders = {}; m.orderList = []; m.lines = {}; m.batches = {};
  var rows = data.orders || [];
  for (var i = 0; i < rows.length; i++) {
    var o = rows[i], id = str_(o.pdnId);
    if (!id) continue;
    var ord = {
      id: id, customer: str_(o.customer), soRef: str_(o.salesOrderRef), orderDay: dayOrNull_(o.orderDate),
      dueDay: dayOrNull_(o.customerDueDate), priority: str_(o.priority) || 'Normal', status: str_(o.orderStatus) || 'Open',
      remark: str_(o.remark), isDemo: bool_(o.isDemo), lines: [], jobs: []
    };
    m.orders[id] = ord; m.orderList.push(ord);
  }
  var lrows = data.lines || [];
  for (var k = 0; k < lrows.length; k++) {
    var l = lrows[k], lid = str_(l.orderLineId);
    if (!lid) continue;
    var line = {
      id: lid, pdnId: str_(l.pdnId), lineNo: num_(l.lineNo), product: str_(l.product), productType: str_(l.productType),
      fabricType: str_(l.fabricType), spec: str_(l.specification), size: str_(l.size), qty: num_(l.orderedQty),
      unit: str_(l.unit) || 'ชิ้น', material: str_(l.materialReadiness) || 'Waiting', materialEtaDay: dayOrNull_(l.materialEta),
      notes: str_(l.productionNotes), isDemo: bool_(l.isDemo), batches: [], jobs: []
    };
    m.lines[lid] = line;
    if (m.orders[line.pdnId]) m.orders[line.pdnId].lines.push(line);
  }
  var brows = data.batches || [];
  for (var b = 0; b < brows.length; b++) {
    var r = brows[b], bid = str_(r.batchId);
    if (!bid) continue;
    var ln = m.lines[str_(r.orderLineId)];
    var batch = {
      id: bid, lineId: str_(r.orderLineId), pdnId: str_(r.pdnId) || (ln ? ln.pdnId : ''), no: num_(r.batchNo),
      qty: num_(r.batchQty), note: str_(r.batchNote), isDemo: bool_(r.isDemo),
      jobs: [], cutJobs: [], sewJobs: [], qcJobs: []
    };
    m.batches[bid] = batch;
    if (ln) ln.batches.push(batch);
  }
}

function normStatus_(v) {
  var s = str_(v);
  for (var i = 0; i < JOB_STATUS_LIST.length; i++) if (JOB_STATUS_LIST[i].toLowerCase() === s.toLowerCase()) return JOB_STATUS_LIST[i];
  return s ? s : JS.PLANNED;
}

function indexJobs_(m, data) {
  m.jobs = {}; m.jobList = []; m.jobsByRes = {};
  var rows = data.jobs || [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i], id = str_(r.jobId);
    if (!id) continue;
    var j = {
      id: id, pdnId: str_(r.pdnId), lineId: str_(r.orderLineId), batchId: str_(r.batchId),
      process: str_(r.process).toUpperCase() || 'CUT', step: str_(r.sewingStep), resId: str_(r.assignedResource),
      sourceType: str_(r.sourceType), predId: str_(r.predecessorJobId),
      s: toLM_(r.plannedStart), e: toLM_(r.plannedEnd), bs: toLM_(r.baselineStart), be: toLM_(r.baselineEnd),
      bRes: str_(r.baselineResource), rev: num_(r.planRevision), as: toLM_(r.actualStart), ae: toLM_(r.actualEnd),
      plannedQty: num_(r.plannedQty), status: normStatus_(r.jobStatus), blockedReason: str_(r.blockedReason),
      issueOwner: str_(r.issueOwner), corrective: str_(r.correctiveAction), revisedLM: toLM_(r.revisedCompletionEstimate),
      expRetDay: dayOrNull_(r.expectedReturnDate), confRetDay: dayOrNull_(r.confirmedReturnDate),
      timeEstimate: bool_(r.timeIsEstimate), note: str_(r.jobNote), prevStatus: str_(r.previousStatus), closeReason: str_(r.closeReason),
      lastUpdatedLM: toLM_(r.lastUpdated), updatedBy: str_(r.updatedBy), isDemo: bool_(r.isDemo),
      flags: [], txs: [], outs: []
    };
    var batch = m.batches[j.batchId];
    if (!j.lineId && batch) j.lineId = batch.lineId;
    var line = m.lines[j.lineId];
    if (!j.pdnId && line) j.pdnId = line.pdnId;
    j.res = m.res[j.resId] || null;
    j.external = j.sourceType === 'External' || (j.res ? j.res.external : false);
    j.active = j.status !== JS.COMPLETED && j.status !== JS.CANCELLED;
    var occ = occupancy_(j);
    j.os = occ[0]; j.oe = occ[1];
    m.jobs[id] = j; m.jobList.push(j);
    if (j.resId) { (m.jobsByRes[j.resId] = m.jobsByRes[j.resId] || []).push(j); }
    if (batch) {
      batch.jobs.push(j);
      if (j.process === 'CUT') batch.cutJobs.push(j);
      else if (j.process === 'SEW') batch.sewJobs.push(j);
      else if (j.process === 'QC') batch.qcJobs.push(j);
    }
    if (line) line.jobs.push(j);
    if (m.orders[j.pdnId]) m.orders[j.pdnId].jobs.push(j);
  }
  // แผนรับคืนรายงวด
  m.retByJob = {};
  var rp = data.retplan || [];
  for (var p = 0; p < rp.length; p++) {
    var x = rp[p], jid = str_(x.sewingJobId);
    if (!jid) continue;
    (m.retByJob[jid] = m.retByJob[jid] || []).push({
      id: str_(x.planId), no: num_(x.installmentNo), day: dayOrNull_(x.plannedReturnDate), qty: num_(x.plannedQty),
      confirmed: str_(x.dateStatus).toUpperCase() === 'CONFIRMED', note: str_(x.note)
    });
  }
  for (var key in m.retByJob) m.retByJob[key].sort(function (a, b) { return (a.day - b.day) || (a.no - b.no); });
}

/**
 * ช่วงเวลาที่งาน "ใช้ทรัพยากรจริง" (ใช้ร่วมกันทั้งตารางเวลา กำลังการผลิต และการตรวจเวลาซ้อน)
 *  - ยกเลิก: ไม่ใช้เวลา · เสร็จแล้ว: เวลาจริง (ถ้ามี) · กำลังทำ: เริ่มจริง → จบตามแผน · อื่น ๆ: ตามแผนล่าสุด
 */
function occupancy_(j) {
  if (j.status === JS.CANCELLED) return [null, null];
  var s = j.s, e = j.e;
  if (j.status === JS.COMPLETED) {
    var a = j.as !== null ? j.as : s, b = j.ae !== null ? j.ae : e;
    if (a !== null && b !== null && b > a) return [a, b];
    return [s, e];
  }
  if (j.status === JS.IN_PROGRESS && j.as !== null) {
    if (e !== null && e > j.as) return [j.as, e];
    var dur = (s !== null && e !== null && e > s) ? e - s : 60;
    return [j.as, j.as + dur];
  }
  return [s, e];
}

/* ---------------- ยอดจาก Log ---------------- */

function emptySewQ_() {
  return { sent: 0, received: 0, reworkSent: 0, reworkReceived: 0, qcPass: 0, qcFail: 0, scrap: 0,
    firstSendLM: null, lastSendLM: null, lastReceiveLM: null, receipts: [] };
}

function aggregateLogs_(m, data) {
  var outs = data.outlog || [], txs = data.sewtx || [];
  var voidOut = {}, voidTx = {};
  for (var i = 0; i < outs.length; i++) if (str_(outs[i].entryType).toUpperCase() === 'VOID') voidOut[str_(outs[i].refEntryId)] = true;
  for (var t = 0; t < txs.length; t++) if (str_(txs[t].transactionType).toUpperCase() === 'VOID') voidTx[str_(txs[t].refTransactionId)] = true;
  m.voidedOut = voidOut; m.voidedTx = voidTx;

  for (var a = 0; a < m.jobList.length; a++) {
    var jj = m.jobList[a];
    jj.out = { good: 0, reject: 0 };
    jj.sq = emptySewQ_();
    jj.qcq = { pass: 0, fail: 0 };
  }
  for (var o = 0; o < outs.length; o++) {
    var e = outs[o], type = str_(e.entryType).toUpperCase(), eid = str_(e.entryId);
    if (type === 'VOID' || voidOut[eid]) continue;
    var j = m.jobs[str_(e.jobId)];
    if (!j) continue;
    var q = num_(e.quantity);
    if (type === 'OUTPUT' || type === 'ADJUST_OUTPUT') j.out.good += q;
    else if (type === 'REJECT') j.out.reject += q;
    j.outs.push({ id: eid, lm: toLM_(e.entryDate), type: type, qty: q, reason: str_(e.reason) });
  }
  for (var x = 0; x < txs.length; x++) {
    var tx = txs[x], tt = str_(tx.transactionType).toUpperCase(), tid = str_(tx.transactionId);
    if (tt === 'VOID' || voidTx[tid]) continue;
    var sj = m.jobs[str_(tx.sewingJobId)];
    if (!sj) continue;
    var qty = num_(tx.quantity), lm = toLM_(tx.transactionDate), s = sj.sq;
    switch (tt) {
      case 'SEND': case 'ADJUST_SEND':
        s.sent += qty;
        if (tt === 'SEND' && lm !== null) {
          s.firstSendLM = s.firstSendLM === null ? lm : Math.min(s.firstSendLM, lm);
          s.lastSendLM = s.lastSendLM === null ? lm : Math.max(s.lastSendLM, lm);
        }
        break;
      case 'RECEIVE': case 'ADJUST_RECEIVE':
        s.received += qty;
        if (tt === 'RECEIVE') {
          s.receipts.push({ lm: lm, qty: qty, id: tid });
          if (lm !== null) s.lastReceiveLM = s.lastReceiveLM === null ? lm : Math.max(s.lastReceiveLM, lm);
        }
        break;
      case 'REWORK_SEND': s.reworkSent += qty; break;
      case 'REWORK_RECEIVE': s.reworkReceived += qty; break;
      case 'QC_PASS': s.qcPass += qty; break;
      case 'QC_FAIL': s.qcFail += qty; break;
      case 'SCRAP': s.scrap += qty; break;
    }
    sj.txs.push({ id: tid, lm: lm, type: tt, qty: qty, reason: str_(tx.reason), remark: str_(tx.remark), qcJobId: str_(tx.qcJobId) });
    var qcJob = m.jobs[str_(tx.qcJobId)];
    if (qcJob && (tt === 'QC_PASS' || tt === 'QC_FAIL')) {
      if (tt === 'QC_PASS') qcJob.qcq.pass += qty; else qcJob.qcq.fail += qty;
    }
  }
  for (var b = 0; b < m.jobList.length; b++) {
    var jb = m.jobList[b];
    if (jb.process === 'SEW') {
      var s2 = jb.sq;
      s2.pendingSew = s2.sent - s2.received;                         // ค้างเย็บ (งานปกติ)
      s2.inRework = s2.reworkSent - s2.reworkReceived;               // อยู่กับช่างเพื่อแก้
      s2.awaitingQC = s2.received + s2.reworkReceived - s2.qcPass - s2.qcFail; // รับคืนแล้วรอตรวจ
      s2.awaitingRework = s2.qcFail - s2.reworkSent - s2.scrap;      // ไม่ผ่าน รอส่งแก้/ตัดสินใจ
      s2.withSewer = s2.pendingSew + s2.inRework;                    // ชิ้นงานที่อยู่กับช่าง/ผู้รับเย็บทั้งหมด
      s2.remainingToSend = Math.max(0, jb.plannedQty - s2.sent);
      jb.completedQty = s2.received;
      jb.rejectedQty = s2.qcFail;
    } else if (jb.process === 'QC') {
      jb.completedQty = jb.qcq.pass + jb.out.good;
      jb.rejectedQty = jb.qcq.fail + jb.out.reject;
    } else {
      jb.completedQty = jb.out.good;
      jb.rejectedQty = jb.out.reject;
    }
    // จำนวนที่ "ทำเสร็จแล้ว" ใช้ตรวจการปิดงานก่อนครบ: เย็บ = รับคืน, QC = ตรวจแล้ว (ผ่าน+ไม่ผ่าน), ตัด = ทำได้
    jb.doneQty = jb.process === 'SEW' ? jb.sq.received : (jb.process === 'QC' ? jb.qcq.pass + jb.qcq.fail + jb.out.good + jb.out.reject : jb.out.good);
  }
}

/* ---------------- การไหลของชิ้นงานในล็อต ---------------- */

function isPlanningJob_(j) { return j.status !== JS.CANCELLED; }

/** งานขั้นถัดไปที่ยัง "มีผล" ต่อการไหลของชิ้นงาน: ไม่ถูกยกเลิก หรือเคยรับชิ้นงานไปแล้ว */
/** ชิ้นงานที่ยังค้างในงานเย็บ (อยู่กับช่าง + กำลังแก้ + รอ QC + รอแก้) — 0 ถ้าไม่ใช่งานเย็บ */
function sewOpenQty_(j) {
  if (!j || j.process !== 'SEW' || !j.sq) return 0;
  return Math.max(0, j.sq.withSewer) + Math.max(0, j.sq.awaitingQC) + Math.max(0, j.sq.awaitingRework);
}

function isLiveSuccessor_(j) { return j.status !== JS.CANCELLED || (j.sq && j.sq.sent > 0); }

function computeFlows_(m) {
  m.successors = {};       // ทุกงานขั้นถัดไป (ใช้รวมยอดที่ส่งต่อ)
  m.liveSuccessors = {};   // เฉพาะที่ยังมีผล (ใช้ตัดสินว่าเป็นขั้นสุดท้ายหรือไม่)
  for (var i = 0; i < m.jobList.length; i++) {
    var j = m.jobList[i];
    var p = j.predId ? m.jobs[j.predId] : null;
    if (j.process === 'SEW' && p && p.process === 'SEW') {
      (m.successors[p.id] = m.successors[p.id] || []).push(j);
      if (isLiveSuccessor_(j)) (m.liveSuccessors[p.id] = m.liveSuccessors[p.id] || []).push(j);
    }
  }
  for (var bid in m.batches) {
    var b = m.batches[bid];
    var line = m.lines[b.lineId];
    b.cutGood = sum_(b.cutJobs, function (x) { return x.out.good; });
    b.cutReject = sum_(b.cutJobs, function (x) { return x.out.reject; });
    var first = b.sewJobs.filter(function (x) { var p = m.jobs[x.predId]; return !(p && p.process === 'SEW'); });
    b.firstSent = sum_(first, function (x) { return x.sq.sent; });
    b.cutAvailable = Math.max(0, b.cutGood - b.firstSent);
    var finals = [];
    for (var k = 0; k < b.sewJobs.length; k++) {
      var sj = b.sewJobs[k];
      sj.isFinal = (m.liveSuccessors[sj.id] || []).length === 0;
      var pred = m.jobs[sj.predId];
      if (pred && pred.process === 'SEW') {
        var sentToSucc = sum_(m.successors[pred.id] || [], function (x) { return x.sq.sent; });
        sj.availableInput = Math.max(0, pred.sq.received - sentToSucc);
        sj.inputFrom = pred.id;
      } else {
        sj.availableInput = b.cutAvailable;
        sj.inputFrom = 'BATCH';
      }
      if (sj.isFinal) finals.push(sj);
    }
    b.finalReceived = sum_(finals, function (x) { return x.sq.received; });
    b.qcPass = sum_(finals, function (x) { return x.sq.qcPass; });
    b.qcFail = sum_(finals, function (x) { return x.sq.qcFail; });
    b.scrap = sum_(finals, function (x) { return x.sq.scrap; });
    b.awaitingQC = sum_(finals, function (x) { return Math.max(0, x.sq.awaitingQC); });
    b.awaitingRework = sum_(finals, function (x) { return Math.max(0, x.sq.awaitingRework); });
    b.inRework = sum_(b.sewJobs, function (x) { return Math.max(0, x.sq.inRework); });
    b.withSewer = sum_(b.sewJobs, function (x) { return Math.max(0, x.sq.withSewer); });
    // แผนจัดสรร (ไม่นับงานที่ยกเลิก)
    b.cutPlanned = sum_(b.cutJobs.filter(isPlanningJob_), function (x) { return x.plannedQty; });
    b.sewPlannedFirst = sum_(first.filter(isPlanningJob_), function (x) { return x.plannedQty; });
    b.qcPlanned = sum_(b.qcJobs.filter(isPlanningJob_), function (x) { return x.plannedQty; });
    // เวลาที่ล็อตจะตัดเสร็จตามแผน (ใช้วางแผนเย็บอนาคต)
    if (b.cutGood >= b.qty && b.qty > 0) b.cutReadyLM = m.nowLM;
    else {
      var ready = null;
      for (var c = 0; c < b.cutJobs.length; c++) {
        var f = expectedFinish_(m, b.cutJobs[c]);
        if (f !== null && (ready === null || f > ready)) ready = f;
      }
      b.cutReadyLM = ready;
    }
    // ชิ้นงานในแต่ละขั้นตอน (แต่ละชิ้นนับครั้งเดียว)
    var qty = b.qty;
    var cutDone = Math.min(b.cutGood, qty);
    var notCut = Math.max(0, qty - cutDone);
    var matReady = !line || line.material === 'Ready';
    b.stage = {
      material: matReady ? 0 : notCut,
      cutting: matReady ? notCut : 0,
      sewing: Math.max(0, cutDone - b.finalReceived) + Math.max(0, b.inRework),
      qc: Math.max(0, b.awaitingQC) + Math.max(0, b.awaitingRework),
      ready: Math.min(b.qcPass, qty)
    };
    b.complete = qty > 0 && b.qcPass >= qty;
    // ชิ้นงานพอสำหรับงานเย็บขั้นแรกหรือไม่: ความต้องการ (ยังไม่ได้ส่ง) เทียบ ชิ้นตัดพร้อม + แผนตัดที่ยังไม่เสร็จ
    var firstLive = first.filter(isPlanningJob_);
    b.sewDemand = sum_(firstLive, function (x) { return Math.max(0, x.plannedQty - x.sq.sent); });
    b.futureCut = sum_(b.cutJobs.filter(function (x) { return x.active; }), function (x) { return Math.max(0, x.plannedQty - x.out.good); });
    b.sewInputShort = Math.max(0, b.sewDemand - (b.cutAvailable + b.futureCut));
  }
  // ชิ้นงานพอสำหรับงานเย็บขั้นถัดไปหรือไม่ (ต่อ 1 งานต้นทาง)
  for (var pid in m.successors) {
    var pj = m.jobs[pid];
    var live = m.successors[pid].filter(isPlanningJob_);
    var demand = sum_(live, function (x) { return Math.max(0, x.plannedQty - x.sq.sent); });
    var sentNext = sum_(m.successors[pid], function (x) { return x.sq.sent; });
    var avail = Math.max(0, pj.sq.received - sentNext);
    var future = pj.active ? Math.max(0, pj.plannedQty - pj.sq.received) : 0;
    pj.succDemand = demand; pj.succSupply = avail + future;
    pj.succShort = Math.max(0, demand - (avail + future));
  }
}

/** เวลาที่คาดว่างานจะเสร็จ (ใช้ตรวจผลกระทบต่องานปลายทางและความเสี่ยงส่งลูกค้า) */
function expectedFinish_(m, j) {
  if (j.status === JS.CANCELLED) return null;
  if (j.status === JS.COMPLETED) return j.ae !== null ? j.ae : j.e;
  var f = j.e;
  if (j.external && j.process === 'SEW') {
    var d = j.confRetDay !== null ? j.confRetDay : j.expRetDay;
    if (d !== null) f = d * DAY_MIN + DAY_MIN - 1;
  }
  if (j.revisedLM !== null && (f === null || j.revisedLM > f)) f = j.revisedLM;
  if (f !== null && f < m.nowLM) f = m.nowLM;
  return f;
}

/* ---------------- เวลาซ้อน ---------------- */

/**
 * ตรวจเวลาซ้อนตาม Resource ID เดียวกันข้ามทุก Process
 * ใช้เวลาเริ่ม–สิ้นสุดจริงที่บันทึก (ละเอียดถึงนาที) ไม่ใช้ช่อง 30 นาที
 * งานที่จบตรงเวลาเริ่มงานถัดไปไม่ถือว่าซ้อน
 */
function computeConflicts_(m) {
  m.conflictsByJob = {}; m.conflictPairs = [];
  for (var rid in m.jobsByRes) {
    var res = m.res[rid];
    if (res && res.external) continue; // ไม่สมมติกำลังการผลิตรายชั่วโมงของผู้รับเย็บภายนอก
    var list = m.jobsByRes[rid].filter(function (j) {
      return (j.status === JS.PLANNED || j.status === JS.IN_PROGRESS || j.status === JS.BLOCKED) &&
        !j.external && j.os !== null && j.oe !== null && j.oe > j.os;
    }).sort(function (a, b) { return a.os - b.os || a.oe - b.oe; });
    for (var i = 0; i < list.length; i++) {
      for (var k = i + 1; k < list.length && list[k].os < list[i].oe; k++) {
        var A = list[i], B = list[k];
        if (!overlaps_(A.os, A.oe, B.os, B.oe)) continue;
        var ps = Math.max(A.os, B.os), pe = Math.min(A.oe, B.oe);
        // ซ้อนจริงเมื่อช่วงที่ทับกันมีเวลาทำงาน (งานข้ามคืน/ข้ามวันหยุดที่ทับกันเฉพาะช่วงไม่ทำงาน ไม่นับว่าซ้อน)
        var wins = windowsBetween_(m, rid, ps, pe);
        if (!ivOverlap_(ps, pe, wins)) continue;
        var ws = null, we = null;
        for (var w = 0; w < wins.length; w++) {
          var a = Math.max(ps, wins[w][0]), b2 = Math.min(pe, wins[w][1]);
          if (b2 > a) { if (ws === null || a < ws) ws = a; if (we === null || b2 > we) we = b2; }
        }
        var pair = { a: A.id, b: B.id, resId: rid, s: ws, e: we };
        m.conflictPairs.push(pair);
        (m.conflictsByJob[A.id] = m.conflictsByJob[A.id] || []).push(pair);
        (m.conflictsByJob[B.id] = m.conflictsByJob[B.id] || []).push(pair);
      }
    }
  }
}

/* ---------------- ธงเตือนรายงาน ---------------- */

function addFlag_(j, f, detail) {
  for (var i = 0; i < j.flags.length; i++) if (j.flags[i].code === f.code) { if (detail && j.flags[i].detail.indexOf(detail) < 0) j.flags[i].detail += ' · ' + detail; return; }
  j.flags.push({ code: f.code, th: f.th, sev: f.sev, detail: detail || '' });
}

function sewDueDay_(j) {
  if (j.confRetDay !== null) return j.confRetDay;
  if (j.expRetDay !== null) return j.expRetDay;
  return j.e !== null ? dayOf_(j.e) : null;
}

/** แผนรับคืนรายงวด + จำนวนรับคืนที่ตัดชำระแบบเข้าก่อนออกก่อน */
function installments_(m, j) {
  var plans = (m.retByJob[j.id] || []).map(function (p) { return { id: p.id, no: p.no, day: p.day, qty: p.qty, confirmed: p.confirmed, note: p.note }; });
  var received = j.sq ? j.sq.received : 0, cum = 0;
  for (var i = 0; i < plans.length; i++) {
    var p = plans[i];
    var before = cum; cum += p.qty;
    p.received = clamp_(received - before, 0, p.qty);
    p.remaining = p.qty - p.received;
    p.overdue = p.remaining > 0 && p.day !== null && m.today > p.day;
    p.dueToday = p.remaining > 0 && p.day === m.today;
  }
  return plans;
}

function computeJobFlags_(m) {
  var today = m.today, now = m.nowLM;
  for (var i = 0; i < m.jobList.length; i++) {
    var j = m.jobList[i];
    var line = m.lines[j.lineId], batch = m.batches[j.batchId];
    j.flags = [];
    j.expFinishLM = expectedFinish_(m, j);
    j.dispStatus = j.status;
    if (j.process === 'CUT' && j.status === JS.PLANNED && line && line.material !== 'Ready') j.dispStatus = 'Waiting Material';
    j.sewStatus = j.process === 'SEW' ? sewStatusOf_(j) : '';
    j.fullyReceived = j.process === 'SEW' && j.plannedQty > 0 && j.sq.received >= j.plannedQty;
    j.dueDay = j.external && j.process === 'SEW' ? sewDueDay_(j) : (j.e !== null ? dayOf_(j.e) : null);
    j.overdueDays = 0;
    if (j.process === 'SEW' && (Math.max(0, j.sq.awaitingRework) > 0 || Math.max(0, j.sq.inRework) > 0)) {
      addFlag_(j, FLAG.REWORK, 'รอแก้ ' + Math.max(0, j.sq.awaitingRework) + ' · กำลังแก้ ' + Math.max(0, j.sq.inRework));
    }
    // ตาข่ายนิรภัย: งานปิดแล้ว (หรือยกเลิก) แต่ยังมีของค้าง / ปิดก่อนครบโดยไม่มีเหตุผล
    if (!j.active && j.process === 'SEW') {
      var open = Math.max(0, j.sq.pendingSew) + Math.max(0, j.sq.inRework) + Math.max(0, j.sq.awaitingRework) + (j.status === JS.CANCELLED ? Math.max(0, j.sq.awaitingQC) : 0);
      if (open > 0) addFlag_(j, FLAG.OPEN_QTY, (j.status === JS.CANCELLED ? 'ยกเลิกแล้ว' : 'ปิดงานแล้ว') + 'แต่ยังมีของค้าง ' + fmtQty_(open) +
        ' (อยู่กับช่าง ' + fmtQty_(Math.max(0, j.sq.pendingSew)) + ' · รอแก้/กำลังแก้ ' + fmtQty_(Math.max(0, j.sq.awaitingRework) + Math.max(0, j.sq.inRework)) + ')');
    }
    if (j.status === JS.COMPLETED && j.plannedQty > 0 && j.doneQty < j.plannedQty && !j.closeReason) {
      addFlag_(j, FLAG.SHORT_CLOSE, 'ทำได้ ' + fmtQty_(j.doneQty) + '/' + fmtQty_(j.plannedQty) + ' แต่ไม่มีเหตุผลการปิดงาน');
    }
    if (!j.active) { j.flags.sort(function (a, b) { return b.sev - a.sev; }); continue; }
    var ord = m.orders[j.pdnId];
    if (ord && ord.status === 'Cancelled') addFlag_(j, FLAG.ORDER_CANCELLED, 'ใบสั่งผลิต ' + ord.id + ' ถูกยกเลิก แต่งานนี้ยังเปิดอยู่');
    if (j.external && j.process === 'SEW' && j.s !== null && j.dueDay !== null && j.dueDay < dayOf_(j.s)) {
      addFlag_(j, FLAG.DATE_ORDER, 'วันคืน ' + fmtDM_(j.dueDay) + ' อยู่ก่อนวันส่ง ' + fmtDM_(dayOf_(j.s)));
    }

    if (!j.resId) addFlag_(j, FLAG.NO_RESOURCE, 'ยังไม่ได้กำหนดช่าง/ผู้รับเย็บ');
    if (!j.external && (j.s === null || j.e === null)) addFlag_(j, FLAG.NO_TIME, 'ยังไม่ได้กำหนดเวลาเริ่ม–สิ้นสุด');

    // เกินกำหนด / ครบกำหนดวันนี้
    if (j.external && j.process === 'SEW') {
      var due = j.dueDay;
      if (!j.fullyReceived) {
        if (due !== null && today > due) {
          j.overdueDays = overdueDays_(m, due, today);
          addFlag_(j, FLAG.OVERDUE, 'เลยวันนัดคืน ' + fmtDM_(due) + ' (' + j.overdueDays + ' วัน) ค้าง ' + fmtQty_(Math.max(0, j.plannedQty - j.sq.received)));
        } else if (j.sq.sent === 0 && j.s !== null && today > dayOf_(j.s)) {
          j.overdueDays = overdueDays_(m, dayOf_(j.s), today);
          addFlag_(j, FLAG.OVERDUE, 'ยังไม่ได้ส่งเย็บตามแผน (' + fmtDM_(dayOf_(j.s)) + ')');
        }
        var inst = installments_(m, j), confirmedInst = false;
        for (var n = 0; n < inst.length; n++) {
          if (inst[n].confirmed) confirmedInst = true;
          if (inst[n].overdue) addFlag_(j, FLAG.OVERDUE, 'งวด ' + inst[n].no + ' นัด ' + fmtDM_(inst[n].day) + ' ยังขาด ' + fmtQty_(inst[n].remaining));
          if (inst[n].dueToday) addFlag_(j, FLAG.DUE_TODAY, 'งวด ' + inst[n].no + ' นัดคืนวันนี้ ' + fmtQty_(inst[n].remaining));
        }
        if (due === today) addFlag_(j, FLAG.DUE_TODAY, 'นัดคืนวันนี้');
        if (j.confRetDay === null && !confirmedInst) addFlag_(j, FLAG.UNCONFIRMED, 'ผู้รับเย็บยังไม่ยืนยันวันคืน');
      }
    } else if (j.e !== null) {
      if (now > j.e) {
        j.overdueDays = overdueDays_(m, dayOf_(j.e), today);
        var lateMin = now - j.e;
        addFlag_(j, FLAG.OVERDUE, 'เลยเวลาจบตามแผน ' + fmtLM_(j.e) + (j.overdueDays > 0 ? ' (' + j.overdueDays + ' วัน)' : ' (' + fmtHours_(lateMin) + ' ชม.)'));
      } else if (dayOf_(j.e) === today) {
        addFlag_(j, FLAG.DUE_TODAY, 'ครบกำหนด ' + fmtHHMM_(minOfDay_(j.e)));
      }
    }

    // ปฏิทินทำงาน
    if (!j.external && j.resId && j.s !== null && j.e !== null) {
      var iss = calendarIssue_(m, j.resId, j.s, j.e);
      if (iss) addFlag_(j, FLAG.OFF_CAL, iss);
    }
    // เวลาซ้อน
    var cf = m.conflictsByJob[j.id] || [];
    for (var c = 0; c < cf.length; c++) {
      var other = cf[c].a === j.id ? cf[c].b : cf[c].a;
      addFlag_(j, FLAG.CONFLICT, 'ซ้อนกับ ' + other + ' ' + fmtHHMM_(minOfDay_(cf[c].s)) + '–' + fmtHHMM_(minOfDay_(cf[c].e)) + ' ' + fmtDM_(dayOf_(cf[c].s)));
    }
    // วัตถุดิบ (งานตัด)
    if (j.process === 'CUT' && line && line.material !== 'Ready' && j.out.good < j.plannedQty) {
      if (j.s === null || dayOf_(j.s) - today <= m.cfg.materialDays) {
        var md = 'วัตถุดิบ' + (MATERIAL_TH[line.material] ? MATERIAL_TH[line.material] : line.material);
        if (line.materialEtaDay !== null) md += ' (คาดพร้อม ' + fmtDM_(line.materialEtaDay) + (j.s !== null && line.materialEtaDay > dayOf_(j.s) ? ' หลังวันเริ่มตัด' : '') + ')';
        addFlag_(j, FLAG.MATERIAL, md);
      }
    }
    // ชิ้นงานจากขั้นก่อน (งานเย็บ)
    if (j.process === 'SEW' && batch) {
      var need = Math.max(0, j.plannedQty - j.sq.sent);
      if (need > 0 && j.availableInput < need) {
        var readyLM = j.inputFrom === 'BATCH' ? batch.cutReadyLM : expectedFinish_(m, m.jobs[j.inputFrom]);
        var srcTxt = j.inputFrom === 'BATCH' ? 'ล็อต ' + batch.id : 'งาน ' + j.inputFrom;
        if (readyLM === null && j.availableInput === 0) addFlag_(j, FLAG.INPUT, srcTxt + ' ยังไม่มีแผนตัด/ขั้นก่อนหน้า');
        else if (readyLM !== null && j.s !== null && readyLM > j.s) addFlag_(j, FLAG.PRED_LATE, srcTxt + ' พร้อมตามแผน ' + fmtLM_(readyLM) + ' หลังเวลาเริ่ม ' + fmtLM_(j.s));
        if (j.availableInput === 0 && (j.s === null || dayOf_(j.s) - today <= m.cfg.inputDays)) {
          addFlag_(j, FLAG.INPUT, 'ยังไม่มีชิ้นงานพร้อม (ต้องใช้ ' + fmtQty_(need) + ')');
        }
      }
      // ชิ้นงานพร้อม + แผนขั้นก่อนที่ยังไม่เสร็จ ไม่พอกับที่งานเย็บต้องใช้ → เตือนจำนวนที่ขาด
      if (need > 0) {
        if (j.inputFrom === 'BATCH' && batch.sewInputShort > 0) {
          addFlag_(j, FLAG.INPUT_SHORT, 'งานเย็บของล็อต ' + batch.id + ' ต้องใช้ ' + fmtQty_(batch.sewDemand) + ' แต่มีชิ้นตัดพร้อม ' + fmtQty_(batch.cutAvailable) +
            ' + แผนตัดที่ยังไม่เสร็จ ' + fmtQty_(batch.futureCut) + ' → ขาด ' + fmtQty_(batch.sewInputShort) + ' (สร้างงานตัดเพิ่มหรือลดจำนวนเย็บ)');
        } else if (j.inputFrom !== 'BATCH' && m.jobs[j.inputFrom] && m.jobs[j.inputFrom].succShort > 0) {
          var pj2 = m.jobs[j.inputFrom];
          addFlag_(j, FLAG.INPUT_SHORT, 'ขั้นถัดจาก ' + pj2.id + ' ต้องใช้ ' + fmtQty_(pj2.succDemand) + ' แต่ได้จากงานต้นทางได้สูงสุด ' + fmtQty_(pj2.succSupply) + ' → ขาด ' + fmtQty_(pj2.succShort));
        }
      }
    }
    // งาน QC: ต้องมีชิ้นงานรับคืนรอตรวจ
    if (j.process === 'QC' && batch) {
      var pred = m.jobs[j.predId];
      var waiting = (pred && pred.process === 'SEW') ? Math.max(0, pred.sq.awaitingQC) : batch.awaitingQC;
      var doneQC = j.qcq.pass + j.qcq.fail + j.out.good + j.out.reject;
      if (doneQC < j.plannedQty && waiting === 0 && (j.s === null || dayOf_(j.s) - today <= m.cfg.inputDays)) {
        addFlag_(j, FLAG.INPUT, 'ยังไม่มีชิ้นงานรอตรวจ QC');
      }
    }
    // งานต้นทางล่าช้า (กรณีระบุ Predecessor)
    var pj = m.jobs[j.predId];
    if (pj && pj.status !== JS.COMPLETED && pj.status !== JS.CANCELLED && j.s !== null) {
      var pf = expectedFinish_(m, pj);
      if (pf !== null && pf > j.s) addFlag_(j, FLAG.PRED_LATE, 'งานต้นทาง ' + pj.id + ' คาดเสร็จ ' + fmtLM_(pf) + ' หลังเวลาเริ่มงานนี้ ' + fmtLM_(j.s));
    }
    // ติดปัญหาแต่ยังไม่มีผู้แก้/แนวทาง
    if (j.status === JS.BLOCKED && (!j.issueOwner || !j.corrective)) {
      addFlag_(j, FLAG.BLOCK_NO_ACTION, (!j.issueOwner ? 'ยังไม่มีผู้รับผิดชอบแก้' : '') + (!j.issueOwner && !j.corrective ? ' · ' : '') + (!j.corrective ? 'ยังไม่มีแนวทางแก้' : ''));
    }
    // จัดสรรเกินจำนวนล็อต
    if (batch) {
      var isFirstSew = j.process === 'SEW' && j.inputFrom === 'BATCH';
      if (j.process === 'CUT' && batch.cutPlanned > batch.qty) addFlag_(j, FLAG.OVER_ALLOC, 'งานตัดรวม ' + fmtQty_(batch.cutPlanned) + ' > ล็อต ' + fmtQty_(batch.qty));
      if (isFirstSew && batch.sewPlannedFirst > batch.qty) addFlag_(j, FLAG.OVER_ALLOC, 'งานเย็บรวม ' + fmtQty_(batch.sewPlannedFirst) + ' > ล็อต ' + fmtQty_(batch.qty));
      if (j.process === 'QC' && batch.qcPlanned > batch.qty) addFlag_(j, FLAG.OVER_ALLOC, 'งาน QC รวม ' + fmtQty_(batch.qcPlanned) + ' > ล็อต ' + fmtQty_(batch.qty));
      if (j.process === 'SEW' && !isFirstSew && m.jobs[j.inputFrom]) {
        var sibs = (m.successors[j.inputFrom] || []).filter(isPlanningJob_);
        var tot = sum_(sibs, function (x) { return x.plannedQty; });
        if (tot > m.jobs[j.inputFrom].plannedQty) addFlag_(j, FLAG.OVER_ALLOC, 'ขั้นต่อจาก ' + j.inputFrom + ' รวม ' + fmtQty_(tot) + ' > ' + fmtQty_(m.jobs[j.inputFrom].plannedQty));
      }
    }
  }
  for (var z = 0; z < m.jobList.length; z++) m.jobList[z].flags.sort(function (a, b) { return b.sev - a.sev; });
}

/** สถานะงานเย็บสำหรับ Sewing Tracker (คำนวณ ไม่ต้องเปลี่ยนเอง) */
function sewStatusOf_(j) {
  if (j.status === JS.CANCELLED) return SEW_STATUS.CANCELLED;
  if (j.status === JS.BLOCKED) return SEW_STATUS.BLOCKED;
  var q = j.sq;
  if (j.plannedQty > 0 && q.received >= j.plannedQty) return SEW_STATUS.FULL;
  if (j.status === JS.COMPLETED && q.sent > 0 && q.received >= q.sent) return SEW_STATUS.FULL;
  if (q.received > 0) return SEW_STATUS.PARTIAL;
  if (q.sent > 0) return j.external ? SEW_STATUS.SENT : SEW_STATUS.IN_PROGRESS;
  if (j.status === JS.IN_PROGRESS) return SEW_STATUS.IN_PROGRESS;
  return j.availableInput > 0 ? SEW_STATUS.READY : SEW_STATUS.WAIT_CUT;
}

/* ---------------- ใบสั่งผลิต: ความคืบหน้าและความเสี่ยง ---------------- */

function computeOrders_(m) {
  for (var i = 0; i < m.orderList.length; i++) {
    var o = m.orderList[i];
    var qty = 0, cut = 0, sew = 0, pass = 0;
    var stage = { material: 0, cutting: 0, sewing: 0, qc: 0, ready: 0 };
    var coverage = [];
    for (var k = 0; k < o.lines.length; k++) {
      var l = o.lines[k];
      l.batchQty = sum_(l.batches, function (b) { return b.qty; });
      l.unbatched = Math.max(0, l.qty - l.batchQty);
      l.cutGood = sum_(l.batches, function (b) { return b.cutGood; });
      l.sewDone = sum_(l.batches, function (b) { return b.finalReceived; });
      l.qcPass = sum_(l.batches, function (b) { return b.qcPass; });
      l.stage = { material: 0, cutting: 0, sewing: 0, qc: 0, ready: 0 };
      for (var b = 0; b < l.batches.length; b++) for (var s in l.stage) l.stage[s] += l.batches[b].stage[s];
      if (l.material === 'Ready') l.stage.cutting += l.unbatched; else l.stage.material += l.unbatched;
      l.progress = l.qty > 0 ? Math.min(l.qcPass, l.qty) / l.qty : 0;
      l.ready = l.qty > 0 && l.qcPass >= l.qty;
      qty += l.qty; cut += Math.min(l.cutGood, l.qty); sew += Math.min(l.sewDone, l.qty); pass += Math.min(l.qcPass, l.qty);
      for (var s2 in stage) stage[s2] += l.stage[s2];
      if (l.unbatched > 0) coverage.push(l.id + ' ยังไม่แบ่งล็อต ' + fmtQty_(l.unbatched));
      for (var bb = 0; bb < l.batches.length; bb++) {
        var bt = l.batches[bb];
        if (bt.cutPlanned + 0 < bt.qty && bt.cutGood < bt.qty) coverage.push(bt.id + ' งานตัดยังไม่ครบ');
        if (bt.sewPlannedFirst < bt.qty && bt.finalReceived < bt.qty) coverage.push(bt.id + ' งานเย็บยังไม่ครบ');
      }
    }
    o.qty = qty; o.cutDone = cut; o.sewDone = sew; o.qcPass = pass; o.stage = stage; o.coverage = coverage;
    o.progress = qty > 0 ? pass / qty : 0;
    o.cutPct = qty > 0 ? cut / qty : 0;
    o.sewPct = qty > 0 ? sew / qty : 0;
    o.ready = o.lines.length > 0 && o.lines.every(function (l) { return l.ready; });
    o.active = o.status !== 'Delivered' && o.status !== 'Cancelled';
    var proj = null, projJob = null;
    for (var j = 0; j < o.jobs.length; j++) {
      var jb = o.jobs[j];
      if (!jb.active) continue;
      var f = jb.expFinishLM;
      if (f !== null && (proj === null || f > proj)) { proj = f; projJob = jb.id; }
    }
    o.projectedLM = proj; o.projectedJob = projJob;
    o.risk = orderRisk_(m, o);
  }
}

function orderRisk_(m, o) {
  if (o.status === 'Cancelled') return { code: 'CANCELLED', th: 'ยกเลิก', sev: -1, reasons: [] };
  if (o.status === 'Delivered') return { code: 'DELIVERED', th: 'ส่งแล้ว', sev: -1, reasons: [] };
  if (o.ready) return { code: 'READY', th: 'พร้อมส่ง', sev: 0, reasons: ['ผ่าน QC ครบทุกรายการแล้ว'] };
  var reasons = [], high = [], watch = [];
  var daysLeft = o.dueDay !== null ? o.dueDay - m.today : null;
  var pct = fmtPct_(o.progress);
  if (o.dueDay !== null && o.projectedLM !== null && o.projectedLM > o.dueDay * DAY_MIN + DAY_MIN - 1) {
    high.push('แผนล่าสุด (' + o.projectedJob + ') คาดเสร็จ ' + fmtLM_(o.projectedLM) + ' หลังกำหนดส่ง ' + fmtDM_(o.dueDay));
  }
  if (daysLeft !== null && daysLeft >= 0 && daysLeft <= m.cfg.riskDueDays) {
    high.push('เหลือ ' + daysLeft + ' วันถึงกำหนดส่ง แต่ผ่าน QC เพียง ' + pct);
  }
  var cnt = { overdue: 0, blocked: 0, material: 0, conflict: 0, unconfirmed: 0 };
  for (var i = 0; i < o.jobs.length; i++) {
    var j = o.jobs[i];
    if (!j.active) continue;
    if (hasFlag_(j, 'OVERDUE')) cnt.overdue++;
    if (j.status === JS.BLOCKED) cnt.blocked++;
    if (hasFlag_(j, 'MATERIAL')) cnt.material++;
    if (hasFlag_(j, 'CONFLICT')) cnt.conflict++;
    if (hasFlag_(j, 'UNCONFIRMED')) cnt.unconfirmed++;
  }
  if (cnt.overdue) watch.push('มีงานเกินกำหนด ' + cnt.overdue + ' งาน');
  if (cnt.blocked) watch.push('มีงานติดปัญหา ' + cnt.blocked + ' งาน');
  if (cnt.material) watch.push('วัตถุดิบไม่พร้อม ' + cnt.material + ' งาน');
  if (cnt.conflict) watch.push('มีงานเวลาซ้อน ' + cnt.conflict + ' งาน');
  if (cnt.unconfirmed) watch.push('ผู้รับเย็บยังไม่ยืนยันวันคืน ' + cnt.unconfirmed + ' งาน');
  if (o.coverage.length) watch.push('วางแผนยังไม่ครบ: ' + o.coverage.slice(0, 2).join(', ') + (o.coverage.length > 2 ? ' …' : ''));
  if (daysLeft !== null && daysLeft < 0) {
    reasons.push('เลยกำหนดส่ง ' + fmtDM_(o.dueDay) + ' มาแล้ว ' + overdueDays_(m, o.dueDay, m.today) + ' วัน ผ่าน QC ' + pct);
    return { code: 'OVERDUE', th: 'เกินกำหนดส่ง', sev: 4, reasons: reasons.concat(high, watch) };
  }
  if (high.length) return { code: 'HIGH', th: 'เสี่ยงสูง', sev: 3, reasons: high.concat(watch) };
  if (watch.length) return { code: 'WATCH', th: 'เฝ้าระวัง', sev: 2, reasons: watch };
  return { code: 'NORMAL', th: 'ปกติ', sev: 1, reasons: ['เป็นไปตามแผน'] };
}

var RISK_COLOR = {
  OVERDUE: { bg: '#FEE2E2', fg: '#991B1B' }, HIGH: { bg: '#FFE4E6', fg: '#BE123C' }, WATCH: { bg: '#FEF3C7', fg: '#92400E' },
  NORMAL: { bg: '#F1F5F9', fg: '#334155' }, READY: { bg: '#DCFCE7', fg: '#166534' }, DELIVERED: { bg: '#E0E7FF', fg: '#3730A3' },
  CANCELLED: { bg: '#F1F5F9', fg: '#94A3B8' }
};

/* ---------------- รายการที่ต้องจัดการ (Attention Required) ---------------- */

/**
 * @return {Array} รายการเตือนพร้อมเงื่อนไขที่ทำให้เตือน (อธิบายได้)
 */
function attentionItems_(m, jobFilter, orderFilter) {
  var items = [];
  var CAT = {
    OVERDUE: ['งานเกินกำหนด', 'เวลาปัจจุบันเลยเวลาจบตามแผนล่าสุด และงานยังไม่ปิด'],
    OUTSOURCE_OVERDUE: ['งานเย็บภายนอกเกินกำหนด', 'เลยวันนัดคืน (ยืนยัน > คาดการณ์ > แผน) และยังรับคืนไม่ครบ'],
    MATERIAL: ['วัตถุดิบไม่พร้อม', 'งานตัดที่ยังไม่ครบ และวัตถุดิบของรายการไม่ใช่ Ready (เริ่มภายใน MATERIAL_ALERT_DAYS วัน)'],
    NO_RESOURCE: ['งานไม่มีผู้รับผิดชอบ', 'งานที่ยังไม่ปิดแต่ช่อง Assigned Resource ว่าง'],
    CONFLICT: ['งานจัดเวลาซ้อน', 'Resource เดียวกันมีงานช่วงเวลาทับกันจริง (ข้ามทุกขั้นตอน)'],
    OFF_CAL: ['งานนอกปฏิทินทำงาน', 'เวลาเริ่ม/จบอยู่นอกเวลาทำงาน หรือทับวันหยุด/วันลา/ช่วงไม่พร้อม'],
    BLOCK_NO_ACTION: ['ติดปัญหาแต่ยังไม่มีผู้แก้หรือแนวทางแก้', 'สถานะ Blocked แต่ช่องผู้แก้ปัญหาหรือแนวทางแก้ยังว่าง'],
    PRED_LATE: ['งานต้นทางล่าช้า กระทบงานถัดไป', 'งานก่อนหน้าคาดเสร็จหลังเวลาเริ่มของงานนี้'],
    INPUT: ['ยังไม่ได้รับชิ้นงานจากขั้นก่อน', 'งานจะเริ่มภายใน INPUT_ALERT_DAYS วัน แต่ยังไม่มีชิ้นงานพร้อม'],
    OVER_ALLOC: ['จัดสรรเกินจำนวนล็อต', 'ผลรวมจำนวนตามแผนของงานขั้นเดียวกันมากกว่าจำนวนในล็อต'],
    DUE_SOON: ['ใกล้กำหนดส่งลูกค้าแต่ยังไม่พร้อม', 'กำหนดส่งภายใน RISK_DUE_DAYS วัน หรือแผนล่าสุดจบหลังกำหนดส่ง และยังผ่าน QC ไม่ครบ'],
    ORDER_OVERDUE: ['ใบสั่งผลิตเลยกำหนดส่งลูกค้า', 'วันนี้เลยกำหนดส่งลูกค้า และยังผ่าน QC ไม่ครบ'],
    OPEN_QTY: ['ปิดงาน/ยกเลิกแล้วแต่ยังมีของค้าง', 'สถานะ Completed หรือ Cancelled แต่ยังมีชิ้นงานอยู่กับช่าง รอแก้ หรือกำลังแก้ (เช่น หลัง VOID หรือแก้ข้อมูลในชีตโดยตรง)'],
    SHORT_CLOSE: ['ปิดงานก่อนครบโดยไม่มีเหตุผล', 'สถานะ Completed แต่จำนวนที่ทำได้น้อยกว่าแผน และไม่มี Close Reason'],
    INPUT_SHORT: ['ชิ้นงานจากขั้นก่อนไม่พอตามแผน', 'จำนวนที่งานเย็บยังต้องใช้ มากกว่าชิ้นงานพร้อมใช้ + แผนตัด/แผนขั้นก่อนที่ยังไม่เสร็จ'],
    ORDER_CANCELLED: ['ใบสั่งผลิตถูกยกเลิกแต่งานยังเปิด', 'Order Status = Cancelled แต่งานของ PDN นี้ยังไม่ปิด'],
    DATE_ORDER: ['วันรับคืนอยู่ก่อนวันส่งเย็บ', 'งานเย็บภายนอกที่วันคืน (ยืนยัน > คาดการณ์) อยู่ก่อนวันวางแผนส่ง']
  };
  function push(cat, sev, j, o, detail, owner, dueTxt) {
    items.push({
      cat: cat, catTh: CAT[cat][0], condition: CAT[cat][1], sev: sev, jobId: j ? j.id : '', pdnId: j ? j.pdnId : (o ? o.id : ''),
      customer: o ? o.customer : (j && m.orders[j.pdnId] ? m.orders[j.pdnId].customer : ''), detail: detail, owner: owner || '', due: dueTxt || ''
    });
  }
  for (var i = 0; i < m.jobList.length; i++) {
    var j = m.jobList[i];
    if (jobFilter && !jobFilter(j)) continue;
    if (!j.active && !hasFlag_(j, 'OPEN_QTY') && !hasFlag_(j, 'SHORT_CLOSE')) continue;
    var resName = j.res ? j.res.name : (j.resId || '—');
    var dueTxt = j.external && j.process === 'SEW' ? (j.dueDay !== null ? fmtDM_(j.dueDay) : '') : (j.e !== null ? fmtLM_(j.e) : '');
    for (var f = 0; f < j.flags.length; f++) {
      var fl = j.flags[f];
      var title = j.id + ' ' + PROCESS_TH[j.process] + ': ' + fl.detail;
      switch (fl.code) {
        case 'OVERDUE': push(j.external ? 'OUTSOURCE_OVERDUE' : 'OVERDUE', 3, j, null, title, resName, dueTxt); break;
        case 'MATERIAL': push('MATERIAL', 2, j, null, title, resName, j.s !== null ? fmtLM_(j.s) : ''); break;
        case 'NO_RESOURCE': push('NO_RESOURCE', 2, j, null, title, 'Production Lead', j.s !== null ? fmtLM_(j.s) : ''); break;
        case 'CONFLICT': push('CONFLICT', 3, j, null, title, resName, j.s !== null ? fmtLM_(j.s) : ''); break;
        case 'OFF_CAL': push('OFF_CAL', 1, j, null, title, resName, j.s !== null ? fmtLM_(j.s) : ''); break;
        case 'BLOCK_NO_ACTION': push('BLOCK_NO_ACTION', 3, j, null, title + (j.blockedReason ? ' — สาเหตุ: ' + j.blockedReason : ''), j.issueOwner || 'Production Lead', dueTxt); break;
        case 'PRED_LATE': push('PRED_LATE', 2, j, null, title, resName, j.s !== null ? fmtLM_(j.s) : ''); break;
        case 'INPUT': push('INPUT', 2, j, null, title, resName, j.s !== null ? fmtLM_(j.s) : ''); break;
        case 'OVER_ALLOC': push('OVER_ALLOC', 1, j, null, title, 'Production Lead', ''); break;
        case 'OPEN_QTY': push('OPEN_QTY', 3, j, null, title, resName, dueTxt); break;
        case 'SHORT_CLOSE': push('SHORT_CLOSE', 2, j, null, title, 'Production Lead', ''); break;
        case 'INPUT_SHORT': push('INPUT_SHORT', 2, j, null, title, 'Production Lead', j.s !== null ? fmtLM_(j.s) : ''); break;
        case 'ORDER_CANCELLED': push('ORDER_CANCELLED', 3, j, null, title, 'Production Lead', ''); break;
        case 'DATE_ORDER': push('DATE_ORDER', 2, j, null, title, resName, dueTxt); break;
      }
    }
  }
  for (var k = 0; k < m.orderList.length; k++) {
    var o = m.orderList[k];
    if (!o.active || o.ready || (orderFilter && !orderFilter(o))) continue;
    if (o.risk.code === 'OVERDUE') push('ORDER_OVERDUE', 4, null, o, o.id + ' ' + o.customer + ': ' + o.risk.reasons[0], 'Production Lead', fmtDM_(o.dueDay));
    else if (o.risk.code === 'HIGH') push('DUE_SOON', 3, null, o, o.id + ' ' + o.customer + ': ' + o.risk.reasons[0], 'Production Lead', fmtDM_(o.dueDay));
  }
  items.sort(function (a, b) { return b.sev - a.sev || (a.pdnId < b.pdnId ? -1 : a.pdnId > b.pdnId ? 1 : 0); });
  return items;
}

/** สรุป Pipeline: ชิ้นงานและจำนวนล็อต/PDN ในแต่ละขั้นตอน (แต่ละชิ้นนับครั้งเดียว) */
function pipelineSummary_(m, orderFilter) {
  var keys = ['material', 'cutting', 'sewing', 'qc', 'ready'];
  var th = { material: 'รอวัตถุดิบ', cutting: 'รอตัด/กำลังตัด', sewing: 'เย็บ', qc: 'รอ QC / รอแก้', ready: 'พร้อมส่ง' };
  var out = keys.map(function (k) { return { key: k, th: th[k], pieces: 0, lines: 0, pdns: {} }; });
  for (var i = 0; i < m.orderList.length; i++) {
    var o = m.orderList[i];
    if (!o.active || (orderFilter && !orderFilter(o))) continue;
    for (var l = 0; l < o.lines.length; l++) {
      var ln = o.lines[l];
      for (var k = 0; k < keys.length; k++) {
        var v = ln.stage[keys[k]];
        if (v > 0) { out[k].pieces += v; out[k].lines++; out[k].pdns[o.id] = true; }
      }
    }
  }
  out.forEach(function (x) { x.pdnCount = Object.keys(x.pdns).length; });
  return out;
}


/* ===================== Repo.gs ===================== */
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
  if (need > sh.getMaxRows()) growRows_(tb, need - sh.getMaxRows() + 50);
  var data = objs.map(function (o) { return toRowArray_(tb, o); });
  sh.getRange(start, 1, data.length, tb.width).setValues(data);
  return { start: start, data: data };
}

/* ---------------- Unit of Work: เก็บ “สิ่งที่จะเขียน” เป็นข้อมูล ----------------
 * ระหว่างคำสั่งจากฟอร์ม (runAction_) การเขียนทุกครั้งถูกเก็บเป็นรายการ (op) ที่อ้างแถวด้วยรหัส ไม่ใช่เลขแถว
 * และ cache ในหน่วยความจำถูกอัปเดตทันที (โค้ดส่วนถัดไปจึงเห็นค่าล่าสุด)
 *  - คำสั่งไม่ผ่านการตรวจ (error ก่อน commit) → ทิ้งรายการทั้งหมด ไม่มีอะไรถูกเขียน
 *  - คำสั่งผ่าน → Journal.gs บันทึกรายการทั้งหมดลง SYS_Requests ก่อน แล้วจึงเขียนจริง (ทำซ้ำได้โดยไม่เกิดข้อมูลซ้ำ)
 * ชนิดของ op: append {t, rows} · update {t, key, changes} · delete {t, keys} · list {name, value}
 */
var __uow = null;

function beginUow_() { __uow = { ops: [], upd: {} }; }
function inUow_() { return __uow !== null; }
function rollbackUow_() { __uow = null; clearTableCache_(); }
/** ดึงรายการเขียนออกจาก Unit of Work (Journal.gs เป็นผู้เขียนจริง) */
function takeUowOps_() { var u = __uow; __uow = null; return u ? u.ops : []; }

/** รหัสแถวที่ใช้อ้างอิงตอนเขียน/เขียนซ้ำ: รหัสของตาราง (ปฏิทินใช้ Calendar ID + Weekday) */
function rowKeyOfObj_(t, o) {
  if (t === 'calendars') return o.calendarId === undefined || o.calendarId === '' ? '' : str_(o.calendarId) + '|' + str_(o.weekday);
  var id = SCHEMA[t].id;
  return id ? str_(o[fieldKey_(id)]) : '';
}
/** เฉพาะฟิลด์ที่อยู่ใน SCHEMA (ใช้เก็บลง Journal) */
function schemaFields_(t, o) {
  var out = {}, f = SCHEMA[t].fields;
  for (var i = 0; i < f.length; i++) { var k = fieldKey_(f[i][0]); if (o[k] !== undefined) out[k] = o[k]; }
  return out;
}
function isSchemaField_(t, k) {
  var f = SCHEMA[t].fields;
  for (var i = 0; i < f.length; i++) if (fieldKey_(f[i][0]) === k) return true;
  return false;
}
/** เพิ่มค่าลงรายการผู้ใช้ใน CFG_Lists (ภายในคำสั่งจากฟอร์ม = เก็บเป็น op รอเขียนพร้อมกัน) */
function queueListAdd_(listName, value) {
  if (__uow) __uow.ops.push({ op: 'list', name: listName, value: value });
  else addToUserListNow_(listName, value);
}

/** เพิ่มแถวว่างท้ายตาราง พร้อมใส่รูปแบบคอลัมน์ให้แถวใหม่ (v1.2.3 — แถวที่ insert อาจไม่รับรูปแบบข้อความ '@' ของคอลัมน์) */
function growRows_(tb, n) {
  var sh = tb.sh, from = sh.getMaxRows() + 1;
  sh.insertRowsAfter(sh.getMaxRows(), n);
  if (tb.t) applyColumnFormats_(tb.t, sh, tb.header, from, n);
}

function appendData_(tb, data) {
  var sh = tb.sh;
  var start = Math.max(sh.getLastRow(), 1) + 1;
  var need = start + data.length - 1;
  if (need > sh.getMaxRows()) growRows_(tb, need - sh.getMaxRows() + 50);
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
    var keyed = objs.map(function (o) {
      if ((SCHEMA[t].id || t === 'calendars') && !rowKeyOfObj_(t, o)) throw new Error('ภายในระบบ: แถวใหม่ของ ' + SCHEMA[t].sheet + ' ไม่มีรหัส');
      return schemaFields_(t, o);
    });
    start = cache.nextRow || (Math.max(tb.sh.getLastRow(), 1) + 1);
    cache.nextRow = start + data.length;
    __uow.ops.push({ op: 'append', t: t, rows: keyed });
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
  var tb = tableOf_(t);
  if (__uow) {
    // เก็บเฉพาะฟิลด์ที่เปลี่ยน อ้างแถวด้วยรหัส — แก้แถวเดิมซ้ำในคำสั่งเดียวกันรวมเป็น op เดียว
    var key = rowKeyOfObj_(t, rowObj);
    if (!key) throw new Error('ภายในระบบ: แก้แถวที่ไม่มีรหัสของ ' + SCHEMA[t].sheet + ' ไม่ได้');
    var uk = t + '|' + key, op = __uow.upd[uk];
    if (!op) { op = { op: 'update', t: t, key: key, changes: {} }; __uow.upd[uk] = op; __uow.ops.push(op); }
    for (var c0 in changes) if (isSchemaField_(t, c0)) op.changes[c0] = changes[c0];
    for (var c1 in changes) if (tb.col[c1] !== undefined) rowObj[c1] = changes[c1];
    return;
  }
  var base = new Array(tb.width);
  for (var k in tb.col) base[tb.col[k]] = rowObj[k];
  var arr = toRowArray_(tb, changes, base);
  for (var c in changes) if (tb.col[c] !== undefined) rowObj[c] = changes[c];
  tb.sh.getRange(rowObj._row, 1, 1, tb.width).setValues([arr]);
}

/** ลบแถว (ใช้กับแผนรับคืนรายงวดและปฏิทินเท่านั้น) — ลบจากล่างขึ้นบน */
function deleteRows_(t, rowObjs) {
  var tb = tableOf_(t);
  var rows = rowObjs.map(function (r) { return r._row; }).sort(function (a, b) { return b - a; });
  var exec = function () { for (var i = 0; i < rows.length; i++) tb.sh.deleteRow(rows[i]); };
  if (__uow) {
    var cache = __tableCache[t];
    var keys = rowObjs.map(function (r) { return rowKeyOfObj_(t, r); });
    if (keys.some(function (k) { return !k; })) throw new Error('ภายในระบบ: ลบแถวที่ไม่มีรหัสของ ' + SCHEMA[t].sheet + ' ไม่ได้');
    cache.nextRow = (cache.nextRow || (Math.max(tb.sh.getLastRow(), 1) + 1)) - rows.length;
    cache.rows = cache.rows.filter(function (r) { return rowObjs.indexOf(r) < 0; });
    __uow.ops.push({ op: 'delete', t: t, keys: keys });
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

/** ดึงแถว Change Log ที่รอเขียน พร้อมออกรหัส LOG- ให้แถวที่ยังไม่มีรหัส (ต้องเรียกภายใต้ Lock) */
function takeLogRows_() {
  if (!__logBuffer.length) return [];
  // ไม่อ่าน Change Log ทั้งแท็บ (อาจยาวมาก) — ใช้ตัวนับ + ตรวจรหัสแถวสุดท้าย
  var tb = openTable_('changelog');
  var existing = {};
  var last = tb.sh.getLastRow();
  if (last >= 2 && tb.col.logId !== undefined) {
    var lastId = str_(tb.sh.getRange(last, tb.col.logId + 1).getValue());
    if (lastId) existing[lastId] = true;
  }
  // แถวที่มีรหัสคงที่อยู่แล้ว (เช่น เหตุการณ์ LOG-M… ของการแก้ไขตรง) ใช้รหัสเดิม · แถวปกติที่ยังไม่มีรหัสออกรหัส LOG- ใหม่ตามเดิม (v1.2.2)
  var rows = __logBuffer.map(function (e) { if (!e.logId) e.logId = nextId_('LOG-', 6, existing); return e; });
  __logBuffer = [];
  return rows;
}

/** เขียน Change Log ที่รอไว้ทันที (ใช้กับ Setup / DEMO / การแก้ไขตรงในชีต — คำสั่งจากฟอร์มเขียนผ่าน Journal) */
function flushLog_() {
  var rows = takeLogRows_();
  if (rows.length) appendWithTable_(openTable_('changelog'), rows);
}

/* กันบันทึกซ้ำ / ทำคำขอที่บันทึกค้างให้ครบ → ดู Journal.gs */

/** เวลาอัปเดตล่าสุดของหน้าจอ */
function setLastRefresh_(view) {
  try { PropertiesService.getDocumentProperties().setProperty('LAST_REFRESH_' + view, String(nowDate_().getTime())); } catch (e) { /* ignore */ }
}


/* ===================== Journal.gs ===================== */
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


/* ===================== Setup.gs ===================== */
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


/* ===================== ActionsCore.gs ===================== */
/**
 * ActionsCore.gs — คำสั่งงานจากฟอร์ม (ส่วนที่ 1): ใบสั่งผลิต ล็อต งานผลิต เลื่อนแผน ยกเลิก แจ้งปัญหา
 * ทุกคำสั่ง: ทำงานใต้ Document Lock → ตรวจข้อมูล → บันทึก → Change Log → คืนผลให้ Sidebar
 * ฟังก์ชันที่ไม่ลงท้ายด้วย _ เรียกได้จาก Sidebar (google.script.run)
 */

/**
 * ตัวรันคำสั่งจากฟอร์ม: Lock → อ่านข้อมูลล่าสุด → ตรวจ → เขียนแบบ Unit of Work (ทั้งหมดหรือไม่เขียนเลย) → Change Log
 * - ถ้ามี error หรือระบบต้องถามยืนยัน (needConfirm) จะไม่มีการเขียนใด ๆ ลงชีต
 * - cardJobId = งานที่แสดงบนการ์ดของฟอร์ม ต้องตรงกับ jobId ที่จะบันทึก (กันบันทึกผิดงาน)
 */
function runAction_(name, p, fn) {
  p = p || {};
  var recovered = [];
  try {
    if (p.cardJobId && p.jobId && str_(p.cardJobId) !== str_(p.jobId)) {
      fail_('ข้อมูลบนฟอร์มแสดงงาน ' + p.cardJobId + ' แต่คำสั่งจะบันทึกที่งาน ' + p.jobId + ' — ระบบไม่บันทึก กรุณาเลือกงานใหม่อีกครั้ง');
    }
    var result = withLock_(function () {
      clearTableCache_();
      __logBuffer = [];
      // 0) ไฟล์ที่อัปเกรดแล้วยังไม่รัน Setup: ปรับรูปแบบคอลัมน์ข้อความก่อนเขียน (เลขอ้างอิงไม่เสียศูนย์นำหน้า)
      //    v1.2.4: รับประกันรูปแบบไม่ได้ = หยุดก่อนเขียนข้อมูลใด ๆ (รวมการทำคำขอค้าง) แล้วแจ้งผู้ใช้ — ลองใหม่ด้วยรหัสเดิมได้ ไม่เกิดรายการซ้ำ
      try { ensureColumnFormats_(); } catch (fe) {
        fail_('ยังบันทึกไม่ได้: ระบบเตรียมรูปแบบคอลัมน์ข้อความไม่สำเร็จ (' + shortErr_(fe) + ') — ยังไม่มีข้อมูลใดถูกบันทึก · กดบันทึกอีกครั้งได้ (ใช้รายการเดิม ไม่เกิดรายการซ้ำ)');
      }
      // 1) คำขอที่ค้างจากครั้งก่อน (ของใครก็ได้) ต้องถูกทำให้ครบก่อน — ไม่บันทึกทับข้อมูลครึ่ง ๆ กลาง ๆ
      var J = readJournal_();
      recovered = recoverPendingRequests_(J);
      drainAuditQueueSafe_(); // ประวัติการแก้ไขตรงที่ค้างในคิว → LOG_Changes ภายใต้ Lock เดียวกับผู้เขียนอื่น
      // 2) กันบันทึกซ้ำจากหลักฐานถาวร (SYS_Requests) และผูก Request ID กับข้อมูลคำขอ (ลายนิ้วมือ)
      //    ตรงกัน = ตอบผลเดิม · ข้อมูลต่าง/หลักฐานรุ่นเก่า = ปฏิเสธชัดเจน (ไม่สร้างรหัสใหม่แทน ไม่บันทึกข้อมูลที่แก้)
      var rid = str_(p.requestId), fp = requestFingerprint_(name, p);
      if (rid) {
        var prev = lookupRequest_(rid, recovered.length ? readJournal_() : J);
        if (prev) {
          var kind = requestMatch_(prev, name, fp);
          var wasRecovered = recovered.some(function (x) { return x.requestId === rid; });
          if (kind === 'same' && prev.status === 'DONE') return duplicateResult_(prev);
          return conflictResult_(prev, kind === 'same' ? 'conflict' : kind, rid, wasRecovered);
        }
      } else {
        rid = 'SRV-' + shortUid_();
      }
      // 3) ตรวจและเตรียมรายการเขียนทั้งหมด (ยังไม่เขียนลงชีต)
      beginUow_();
      var ctx, out;
      try {
        ctx = newCtx_(p);
        out = fn(ctx) || {};
      } catch (inner) {
        rollbackUow_();
        __logBuffer = [];
        throw inner;
      }
      if (out.needConfirm) { rollbackUow_(); __logBuffer = []; out.ok = false; return out; }
      out.ok = true;
      out.warnings = (out.warnings || []).concat(ctx.warnings);
      // 4) เขียนผ่าน Journal: บันทึกคำขอ → เขียนจริง → ปิดคำขอ
      commitRequest_(name, p, rid, out, fp);
      if (recovered.length) {
        out.warnings.push('ระบบทำรายการที่บันทึกค้างก่อนหน้าให้ครบแล้ว: ' + recovered.map(function (x) { return x.action + (x.target ? ' ' + x.target : ''); }).join(', '));
      }
      return out;
    });
    // บันทึกใหม่ หรือคำขอซ้ำที่ทำให้รายการค้างครบในรอบนี้ → หน้าจอต้องรีเฟรช
    if (result.ok && (!result.duplicate || recovered.length)) result.refresh = autoRefreshEnabled_();
    return result;
  } catch (e) {
    __logBuffer = [];
    if (inUow_()) rollbackUow_();
    clearTableCache_();
    var res = { ok: false, message: (e && e.message) ? e.message : String(e) };
    if (e && e.uncertain) { res.uncertain = true; res.requestId = e.requestId; } // ยังยืนยันผลไม่ได้ → ฟอร์มให้ลองรายการเดิมซ้ำ
    return res;
  }
}

function newCtx_(p) {
  var data = loadData_();
  return { p: p, data: data, m: buildModel_(data), user: currentUser_(), now: nowDate_(), warnings: [] };
}

function autoRefreshEnabled_() {
  try { return bool_(readSettings_().AUTO_REFRESH_AFTER_ACTION); } catch (e) { return true; }
}

function fail_(msg) { throw new Error(msg); }

/**
 * ตรวจสถานะใบสั่งผลิตล่าสุด (อ่านใต้ Lock) — ฟอร์มที่เปิดค้างไว้อาจยังแสดงข้อมูลก่อนที่ PDN จะถูกยกเลิก
 * Cancelled = ห้ามงานที่เดินหน้าการผลิต (สร้างงาน แบ่งล็อต เริ่มงาน ส่งชิ้นงาน บันทึกผลผลิตเพิ่ม เลื่อนแผน)
 * แต่ยังรับคืน / ผล QC / ปรับยอดลด / VOID / ยกเลิกงาน เพื่อสะสางของค้างได้ · On Hold / Delivered = เตือน
 */
function assertOrderOpen_(ctx, pdnId, what) {
  var o = ctx.m.orders[str_(pdnId)];
  if (!o) return null;
  if (o.status === 'Cancelled') fail_('ใบสั่งผลิต ' + o.id + ' ถูกยกเลิกแล้ว — ' + what + 'ไม่ได้ (ข้อมูลบนฟอร์มอาจเก่า กรุณาปิดแล้วเปิดฟอร์มใหม่)');
  if (o.status === 'On Hold') ctx.warnings.push('ใบสั่งผลิต ' + o.id + ' อยู่ในสถานะพักไว้ (On Hold)');
  if (o.status === 'Delivered') ctx.warnings.push('ใบสั่งผลิต ' + o.id + ' ส่งลูกค้าแล้ว (Delivered)');
  return o;
}

function req_(v, label) {
  if (v === undefined || v === null || String(v).trim() === '') fail_('กรุณากรอก' + label);
  return v;
}

function pDate_(s) {
  if (s === undefined || s === null || s === '') return null;
  var d = parseLocalDateTime_(String(s).slice(0, 10));
  if (!d) fail_('รูปแบบวันที่ไม่ถูกต้อง: ' + s);
  return d;
}

function pDT_(s) {
  if (s === undefined || s === null || s === '') return null;
  var d = parseLocalDateTime_(String(s));
  if (!d) fail_('รูปแบบวันเวลาไม่ถูกต้อง: ' + s);
  return d;
}

function stamp_(ctx) { return { lastUpdated: ctx.now, updatedBy: ctx.user }; }

function jobRowOrFail_(id) {
  var r = findRow_('jobs', str_(id));
  if (!r) fail_('ไม่พบงาน ' + id);
  return r;
}

function jobOrFail_(ctx, id) {
  var j = ctx.m.jobs[str_(id)];
  if (!j) fail_('ไม่พบงาน ' + id);
  return j;
}

function parseSizes_(v) {
  if (Object.prototype.toString.call(v) === '[object Array]') return v.map(num_).filter(function (x) { return x > 0; });
  return String(v || '').split(/[,\s+;]+/).map(num_).filter(function (x) { return x > 0; });
}

/** เลข PDN อัตโนมัติ เช่น PDN-6911-001 (ปี พ.ศ. 2 หลัก + เดือน + ลำดับในเดือน) */
function genPdnId_(ctx, existing) {
  var S = ctx.data.settings;
  var prefix = setStr_(S, 'PDN_PREFIX', 'PDN-');
  var d = new Date(todayDay_() * 86400000);
  var y = d.getUTCFullYear() + (bool_(setStr_(S, 'USE_BUDDHIST_YEAR_IN_ID', 'TRUE')) ? 543 : 0);
  return nextId_(prefix + pad_(y % 100) + pad_(d.getUTCMonth() + 1) + '-', 3, existing);
}

function addToUserList_(listName, value) {
  value = str_(value);
  if (!value) return;
  queueListAdd_(listName, value);
}

function addToUserListNow_(listName, value) {
  var sh = ss_().getSheetByName(SH.LISTS);
  if (!sh) return;
  var lastCol = Math.max(1, sh.getLastColumn());
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var idx = header.indexOf(listName);
  if (idx < 0) return;
  var last = Math.max(2, sh.getLastRow());
  var vals = sh.getRange(2, idx + 1, last - 1, 1).getValues();
  var firstEmpty = -1;
  for (var i = 0; i < vals.length; i++) {
    var v = String(vals[i][0]).trim();
    if (v.toLowerCase() === value.toLowerCase()) return;
    if (!v && firstEmpty < 0) firstEmpty = i;
  }
  var row = firstEmpty >= 0 ? firstEmpty + 2 : last + 1;
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 20);
  sh.getRange(row, idx + 1).setValue(value);
}

/* ======================= ใบสั่งผลิต ======================= */

/** สร้าง Production Order + รายการสินค้า + ล็อต */
function sfgCreateOrder(p) {
  return runAction_('CREATE_ORDER', p, function (ctx) {
    var customer = str_(req_(p.customer, 'ชื่อลูกค้า'));
    var due = pDate_(req_(p.dueDate, 'กำหนดส่งลูกค้า'));
    var orderDate = pDate_(p.orderDate) || fromLM_(todayDay_() * DAY_MIN);
    var priority = PRIORITY_LIST.indexOf(p.priority) >= 0 ? p.priority : 'Normal';
    var lines = (p.lines || []).filter(function (l) { return str_(l.product) || num_(l.qty); });
    if (!lines.length) fail_('กรุณาเพิ่มรายการสินค้าอย่างน้อย 1 รายการ');
    var existing = idSet_('orders'), lower = {};
    for (var k in existing) lower[k.toLowerCase()] = true;
    var pdnId = str_(p.pdnId);
    if (pdnId) {
      if (lower[pdnId.toLowerCase()]) fail_('เลข PDN ' + pdnId + ' มีอยู่แล้วในระบบ');
    } else pdnId = genPdnId_(ctx, existing);
    if (toLM_(due) < toLM_(orderDate)) ctx.warnings.push('กำหนดส่งลูกค้าอยู่ก่อนวันที่สั่งผลิต');

    var lineRows = [], batchRows = [], st = stamp_(ctx);
    lines.forEach(function (l, i) {
      var n = i + 1;
      var product = str_(req_(l.product, 'ชื่อสินค้า (รายการที่ ' + n + ')'));
      var qty = num_(l.qty);
      if (!(qty > 0)) fail_('จำนวนสินค้า (รายการที่ ' + n + ') ต้องมากกว่า 0');
      var material = MATERIAL_LIST.indexOf(l.material) >= 0 ? l.material : 'Waiting';
      var lineId = pdnId + '-L' + pad_(n, 2);
      lineRows.push({
        orderLineId: lineId, pdnId: pdnId, lineNo: n, product: product, productType: str_(l.productType), fabricType: str_(l.fabricType),
        specification: str_(l.spec), size: str_(l.size), orderedQty: qty, unit: str_(l.unit) || 'ชิ้น', materialReadiness: material,
        materialEta: pDate_(l.materialEta), productionNotes: str_(l.notes), isDemo: false, createdAt: ctx.now,
        lastUpdated: st.lastUpdated, updatedBy: st.updatedBy
      });
      var sizes = parseSizes_(l.batchSizes);
      if (!sizes.length) sizes = [qty];
      var total = sum_(sizes);
      if (total > qty) fail_('รายการที่ ' + n + ': ผลรวมล็อต ' + fmtQty_(total) + ' มากกว่าจำนวนสั่ง ' + fmtQty_(qty));
      if (total < qty) ctx.warnings.push(lineId + ' ยังไม่แบ่งล็อตอีก ' + fmtQty_(qty - total) + ' (แบ่งเพิ่มได้ที่เมนู แบ่ง Batch)');
      sizes.forEach(function (sz, bi) {
        batchRows.push({
          batchId: lineId + '-B' + pad_(bi + 1, 2), orderLineId: lineId, pdnId: pdnId, batchNo: bi + 1, batchQty: sz,
          batchNote: '', isDemo: false, createdAt: ctx.now, createdBy: ctx.user
        });
      });
    });
    appendRows_('orders', [{
      pdnId: pdnId, customer: customer, salesOrderRef: str_(p.soRef), orderDate: orderDate, customerDueDate: due,
      priority: priority, orderStatus: 'Open', remark: str_(p.remark), isDemo: false, createdAt: ctx.now, createdBy: ctx.user,
      lastUpdated: st.lastUpdated, updatedBy: st.updatedBy
    }]);
    appendRows_('lines', lineRows);
    appendRows_('batches', batchRows);
    addToUserList_('Customers', customer);
    logChange_('CREATE_ORDER', 'Order', pdnId, '', '', customer + ' กำหนดส่ง ' + fmtDayTH_(dayOf_(toLM_(due))), str_(p.remark));
    return { message: 'สร้างใบสั่งผลิต ' + pdnId + ' แล้ว (' + lineRows.length + ' รายการ, ' + batchRows.length + ' ล็อต)', pdnId: pdnId };
  });
}

/** แก้ไขใบสั่งผลิต / ความพร้อมวัตถุดิบของรายการ */
function sfgUpdateOrder(p) {
  return runAction_('UPDATE_ORDER', p, function (ctx) {
    var row = findRow_('orders', str_(p.pdnId));
    if (!row) fail_('ไม่พบใบสั่งผลิต ' + p.pdnId);
    var ch = {};
    if (p.customer !== undefined && str_(p.customer)) ch.customer = str_(p.customer);
    if (p.soRef !== undefined) ch.salesOrderRef = str_(p.soRef);
    if (p.dueDate) ch.customerDueDate = pDate_(p.dueDate);
    if (p.priority && PRIORITY_LIST.indexOf(p.priority) >= 0) ch.priority = p.priority;
    if (p.status && ORDER_STATUS_LIST.indexOf(p.status) >= 0) ch.orderStatus = p.status;
    if (p.remark !== undefined) ch.remark = str_(p.remark);
    var important = (ch.customerDueDate && displayVal_(ch.customerDueDate) !== displayVal_(row.customerDueDate)) ||
      (ch.orderStatus && ch.orderStatus !== str_(row.orderStatus));
    if (important && !str_(p.reason)) fail_('การเปลี่ยนกำหนดส่งหรือสถานะใบสั่งผลิต ต้องระบุเหตุผล');
    if (ch.orderStatus === 'Delivered' && !ctx.m.orders[row.pdnId].ready) ctx.warnings.push('ใบสั่งผลิตนี้ยังผ่าน QC ไม่ครบ แต่ถูกบันทึกว่าส่งแล้ว');
    // ยกเลิกใบสั่งผลิต → ยกเลิกงานที่ยังเปิดทั้งหมดของ PDN (ตรวจของค้างทุกงานก่อน)
    var cascade = [];
    var ordM = ctx.m.orders[row.pdnId];
    if (ch.orderStatus === 'Cancelled' && str_(row.orderStatus) !== 'Cancelled') {
      var bl = [];
      ordM.jobs.forEach(function (jj) {
        if (jj.status === JS.CANCELLED) return;
        if (jj.process === 'SEW') {
          var open = Math.max(0, jj.sq.withSewer) + Math.max(0, jj.sq.awaitingQC) + Math.max(0, jj.sq.awaitingRework);
          if (open > 0) bl.push(jj.id + ' (ของค้าง ' + fmtQty_(open) + ')');
        }
        if (jj.active) cascade.push(jj);
      });
      if (bl.length) fail_('ยกเลิกใบสั่งผลิตไม่ได้: ยังมีชิ้นงานค้างที่ช่าง/ผู้รับเย็บหรือรอ QC ใน ' + bl.join(', ') + ' — สะสางให้เรียบร้อยก่อน');
    }
    if (ch.orderStatus && ch.orderStatus !== 'Cancelled' && str_(row.orderStatus) === 'Cancelled') ctx.warnings.push('งานที่ถูกยกเลิกไปพร้อมใบสั่งผลิตจะไม่ถูกเปิดกลับอัตโนมัติ — สร้างงานใหม่ตามต้องการ');
    var lineChanges = [];
    (p.lines || []).forEach(function (l) {
      var lr = findRow_('lines', str_(l.lineId));
      if (!lr) return;
      var lc = {};
      if (l.material && MATERIAL_LIST.indexOf(l.material) >= 0) lc.materialReadiness = l.material;
      if (l.materialEta !== undefined) lc.materialEta = pDate_(l.materialEta);
      if (l.notes !== undefined) lc.productionNotes = str_(l.notes);
      if (l.qty !== undefined && num_(l.qty) > 0 && num_(l.qty) !== num_(lr.orderedQty)) {
        if (!str_(p.reason)) fail_('การแก้จำนวนสั่งต้องระบุเหตุผล');
        lc.orderedQty = num_(l.qty);
        var lm = ctx.m.lines[lr.orderLineId];
        if (lm && lm.batchQty > lc.orderedQty) ctx.warnings.push(lr.orderLineId + ': ล็อตรวม ' + fmtQty_(lm.batchQty) + ' มากกว่าจำนวนสั่งใหม่ ' + fmtQty_(lc.orderedQty) + ' — ตรวจสอบ/ปรับงานที่วางไว้');
      }
      var changed = false;
      for (var k in lc) if (displayVal_(lc[k]) !== displayVal_(lr[k])) changed = true;
      if (changed) lineChanges.push([lr, lc]);
    });
    // ---------- เขียน (ตรวจครบแล้ว) ----------
    var n = 0;
    logDiff_('UPDATE_ORDER', 'Order', row.pdnId, row, ch, str_(p.reason));
    if (Object.keys(ch).length) { var st = stamp_(ctx); ch.lastUpdated = st.lastUpdated; ch.updatedBy = st.updatedBy; updateRow_('orders', row, ch); n++; }
    lineChanges.forEach(function (x) {
      var lr = x[0], lc = x[1];
      logDiff_('UPDATE_LINE', 'OrderLine', lr.orderLineId, lr, lc, str_(p.reason));
      lc.lastUpdated = ctx.now; lc.updatedBy = ctx.user;
      updateRow_('lines', lr, lc); n++;
    });
    cascade.forEach(function (jj) {
      var jr = jobRowOrFail_(jj.id), jc = { jobStatus: JS.CANCELLED, previousStatus: jj.status };
      logDiff_('CANCEL_JOB', 'Job', jj.id, jr, jc, 'ยกเลิกตามใบสั่งผลิต ' + row.pdnId + ': ' + str_(p.reason));
      jc.lastUpdated = ctx.now; jc.updatedBy = ctx.user;
      updateRow_('jobs', jr, jc);
    });
    return { message: (n ? 'บันทึกการแก้ไข ' + p.pdnId + ' แล้ว' : 'ไม่มีข้อมูลที่เปลี่ยน') + (cascade.length ? ' · ยกเลิกงานของ PDN นี้ ' + cascade.length + ' งาน (' + cascade.map(function (x) { return x.id; }).join(', ') + ')' : '') };
  });
}

/** แบ่ง Batch เพิ่มให้รายการสินค้า */
function sfgAddBatches(p) {
  return runAction_('ADD_BATCH', p, function (ctx) {
    var line = ctx.m.lines[str_(p.lineId)];
    if (!line) fail_('ไม่พบรายการสินค้า ' + p.lineId);
    assertOrderOpen_(ctx, line.pdnId, 'แบ่งล็อตเพิ่ม');
    var sizes = parseSizes_(p.sizes);
    if (!sizes.length) fail_('กรุณาระบุจำนวนของล็อต เช่น 300, 200');
    var have = sum_(line.batches, function (b) { return b.qty; });
    var total = have + sum_(sizes);
    if (total > line.qty) {
      if (!p.confirmOver) return { needConfirm: true, message: 'ล็อตรวม ' + fmtQty_(total) + ' จะมากกว่าจำนวนสั่ง ' + fmtQty_(line.qty) + ' — ถ้าตั้งใจผลิตเผื่อ ให้ยืนยันพร้อมเหตุผล' };
      if (!str_(p.reason)) fail_('กรุณาระบุเหตุผลที่แบ่งล็อตเกินจำนวนสั่ง');
    }
    var maxNo = 0;
    line.batches.forEach(function (b) { maxNo = Math.max(maxNo, b.no || 0); });
    var existing = idSet_('batches');
    var rows = sizes.map(function (sz, i) {
      var no = maxNo + i + 1, id = line.id + '-B' + pad_(no, 2);
      while (existing[id]) { no++; id = line.id + '-B' + pad_(no, 2); }
      existing[id] = true;
      return { batchId: id, orderLineId: line.id, pdnId: line.pdnId, batchNo: no, batchQty: sz, batchNote: str_(p.note), isDemo: false, createdAt: ctx.now, createdBy: ctx.user };
    });
    appendRows_('batches', rows);
    rows.forEach(function (r) { logChange_('ADD_BATCH', 'Batch', r.batchId, 'Batch Qty', '', r.batchQty, str_(p.reason)); });
    if (total < line.qty) ctx.warnings.push('ยังเหลือจำนวนที่ไม่ได้แบ่งล็อต ' + fmtQty_(line.qty - total));
    return { message: 'เพิ่มล็อต ' + rows.map(function (r) { return r.batchId; }).join(', ') + ' แล้ว', batchIds: rows.map(function (r) { return r.batchId; }) };
  });
}

/* ======================= งานผลิต ======================= */

/** ยอดที่จัดสรรแล้วของขั้นตอนเดียวกัน (ใช้ตรวจจัดสรรเกินล็อต) */
function allocatedFor_(m, batch, process, predId) {
  var pred = m.jobs[predId];
  if (process === 'SEW' && pred && pred.process === 'SEW') {
    return { used: sum_((m.successors[pred.id] || []).filter(isPlanningJob_), function (x) { return x.plannedQty; }), cap: pred.plannedQty, label: 'จำนวนของงานต้นทาง ' + pred.id };
  }
  if (process === 'CUT') return { used: batch.cutPlanned, cap: batch.qty, label: 'จำนวนในล็อต' };
  if (process === 'SEW') return { used: batch.sewPlannedFirst, cap: batch.qty, label: 'จำนวนในล็อต' };
  return { used: batch.qcPlanned, cap: batch.qty, label: 'จำนวนในล็อต' };
}

/** หางานที่ทับเวลา (Resource เดียวกัน ข้ามทุกขั้นตอน) */
function findOverlaps_(m, resId, s, e, excludeId) {
  var out = [];
  (m.jobsByRes[resId] || []).forEach(function (j) {
    if (j.id === excludeId || !j.active || j.s === null || j.e === null || j.external) return;
    if (overlaps_(s, e, j.s, j.e)) out.push(j);
  });
  return out;
}

/**
 * สร้างงานตัด/เย็บ/QC (แบ่งให้หลายช่างได้: 1 assignment = 1 งาน)
 * p = {batchId, process, step, predId, note, timeEstimate, assignments:[{resId, qty, start, end, expectedReturn, confirmedReturn}], confirmOver, overReason}
 */
function sfgCreateJobs(p) {
  return runAction_('CREATE_JOB', p, function (ctx) {
    var m = ctx.m;
    var batch = m.batches[str_(p.batchId)];
    if (!batch) fail_('กรุณาเลือกล็อต (Batch)');
    assertOrderOpen_(ctx, batch.pdnId, 'สร้างงานใหม่');
    var process = str_(p.process).toUpperCase();
    if (!PROCESS[process]) fail_('กรุณาเลือกขั้นตอน ตัด / เย็บ / QC');
    var asg = (p.assignments || []).filter(function (a) { return num_(a.qty) > 0 || str_(a.resId); });
    if (!asg.length) fail_('กรุณากำหนดช่างและจำนวนอย่างน้อย 1 รายการ');
    var predId = str_(p.predId), pred = predId ? m.jobs[predId] : null;
    if (predId && !pred) fail_('ไม่พบงานก่อนหน้า ' + predId);
    if (pred && pred.batchId !== batch.id) ctx.warnings.push('งานก่อนหน้า ' + predId + ' อยู่คนละล็อต');
    if (pred && process === 'CUT') ctx.warnings.push('งานตัดปกติไม่ต้องมีงานก่อนหน้า');

    var newQty = 0, prepared = [];
    asg.forEach(function (a, i) {
      var label = 'รายการที่ ' + (i + 1);
      var qty = num_(a.qty);
      if (!(qty > 0)) fail_(label + ': จำนวนต้องมากกว่า 0');
      var res = a.resId ? m.res[str_(a.resId)] : null;
      if (a.resId && !res) fail_(label + ': ไม่พบทรัพยากร ' + a.resId);
      if (!res) ctx.warnings.push(label + ': ยังไม่ได้กำหนดผู้รับผิดชอบ');
      if (res && !res.active) ctx.warnings.push(label + ': ' + res.name + ' สถานะไม่ใช้งาน (Inactive)');
      if (res && res.processes.indexOf(process) < 0) ctx.warnings.push(label + ': ' + res.name + ' ไม่ได้ระบุว่าทำขั้นตอน ' + PROCESS_TH[process]);
      var external = !!(res && res.external);
      if (external && process !== 'SEW') fail_(label + ': ผู้รับเย็บภายนอกใช้กับงานเย็บเท่านั้น');
      var s = pDT_(a.start), e = pDT_(a.end), expRet = pDate_(a.expectedReturn), confRet = pDate_(a.confirmedReturn);
      if (external) {
        if (!s) fail_(label + ': กรุณาระบุวันที่วางแผนส่งเย็บ');
        if (!expRet) {
          expRet = fromLM_((dayOf_(toLM_(s)) + m.cfg.leadDays) * DAY_MIN);
          ctx.warnings.push(label + ': ใช้วันคืนคาดการณ์อัตโนมัติ ' + fmtDayTH_(dayOf_(toLM_(expRet))) + ' (+' + m.cfg.leadDays + ' วัน)');
        }
        e = confRet || expRet;
        assertReturnAfterSend_(dayOf_(toLM_(s)), expRet, confRet, label);
      } else {
        if ((s && !e) || (!s && e)) fail_(label + ': กรุณาระบุทั้งเวลาเริ่มและเวลาสิ้นสุด');
        if (s && e && toLM_(e) <= toLM_(s)) fail_(label + ': เวลาสิ้นสุดต้องหลังเวลาเริ่ม');
        if (!s) ctx.warnings.push(label + ': ยังไม่ได้กำหนดเวลา (งานจะยังไม่ขึ้นในตาราง)');
        if (s && e && res) {
          var sl = toLM_(s), el = toLM_(e);
          findOverlaps_(m, res.id, sl, el, null).forEach(function (o) {
            ctx.warnings.push(label + ': เวลาซ้อนกับ ' + o.id + ' (' + PROCESS_TH[o.process] + ' ' + fmtLM_(o.s) + '–' + fmtHHMM_(minOfDay_(o.e)) + ')');
          });
          prepared.forEach(function (q) {
            if (q.resId === res.id && q.s !== null && overlaps_(sl, el, q.s, q.e)) ctx.warnings.push(label + ': เวลาซ้อนกับรายการที่ ' + (q.idx + 1) + ' ในฟอร์มนี้');
          });
          var iss = calendarIssue_(m, res.id, sl, el);
          if (iss) ctx.warnings.push(label + ': ' + iss);
        }
      }
      newQty += qty;
      prepared.push({ idx: i, res: res, resId: res ? res.id : '', external: external, qty: qty, start: s, end: e, s: s ? toLM_(s) : null, e: e ? toLM_(e) : null, expRet: expRet, confRet: confRet });
    });

    var alloc = allocatedFor_(m, batch, process, predId);
    if (alloc.used + newQty > alloc.cap) {
      var msg = 'จัดสรร' + PROCESS_TH[process] + 'รวม ' + fmtQty_(alloc.used + newQty) + ' มากกว่า' + alloc.label + ' ' + fmtQty_(alloc.cap);
      if (!p.confirmOver) return { needConfirm: true, message: msg + ' — ถ้าตั้งใจ (เช่น ผลิตเผื่อ/ทำซ้ำของเสีย) ให้ยืนยันพร้อมเหตุผล' };
      if (!str_(p.overReason)) fail_('กรุณาระบุเหตุผลที่จัดสรรเกินจำนวน');
      ctx.warnings.push(msg + ' (ยืนยันแล้ว: ' + p.overReason + ')');
    }

    var existing = idSet_('jobs'), rows = [];
    prepared.forEach(function (a) {
      var id = nextId_('JOB-', 4, existing);
      rows.push({
        jobId: id, pdnId: batch.pdnId, orderLineId: batch.lineId, batchId: batch.id, process: process,
        sewingStep: process === 'SEW' ? (str_(p.step) || 'เย็บครบทุกขั้นตอน') : '', assignedResource: a.resId,
        sourceType: a.external ? 'External' : 'Internal', predecessorJobId: predId,
        plannedStart: a.start, plannedEnd: a.end, baselineStart: a.start, baselineEnd: a.end, baselineResource: a.resId,
        planRevision: 0, plannedQty: a.qty, completedQty: 0, rejectedQty: 0, jobStatus: JS.PLANNED,
        expectedReturnDate: a.external ? a.expRet : '', confirmedReturnDate: a.external ? (a.confRet || '') : '',
        timeIsEstimate: !!p.timeEstimate, jobNote: str_(p.note), isDemo: false,
        createdAt: ctx.now, createdBy: ctx.user, lastUpdated: ctx.now, updatedBy: ctx.user
      });
      logChange_('CREATE_JOB', 'Job', id, '', '', PROCESS_TH[process] + ' ' + fmtQty_(a.qty) + ' → ' + (a.res ? a.res.name : 'ไม่ระบุ'), p.confirmOver ? str_(p.overReason) : '');
    });
    appendRows_('jobs', rows);
    var ids = rows.map(function (r) { return r.jobId; });
    return { message: 'สร้างงาน ' + ids.join(', ') + ' แล้ว', jobIds: ids };
  });
}

/** เลื่อนแผนงาน (เก็บประวัติแผน ไม่เขียนทับเวลาจริง) */
function sfgReschedule(p) {
  return runAction_('RESCHEDULE', p, function (ctx) {
    var m = ctx.m, j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (!j.active) fail_('งาน ' + j.id + ' ปิดแล้ว (' + j.status + ') เลื่อนแผนไม่ได้');
    assertOrderOpen_(ctx, j.pdnId, 'เลื่อนแผนงาน');
    var reason = str_(req_(p.reason, 'เหตุผลการเลื่อนแผน'));
    var newResId = str_(p.newResId) || j.resId;
    var res = newResId ? m.res[newResId] : null;
    if (newResId && !res) fail_('ไม่พบทรัพยากร ' + newResId);
    if (newResId !== j.resId && j.process === 'SEW' && Math.max(0, j.sq.withSewer) > 0) {
      fail_('เปลี่ยนช่าง/ผู้รับเย็บไม่ได้: ยังมีชิ้นงานอยู่กับ ' + resLabel_(m, j.resId) + ' ' + fmtQty_(j.sq.withSewer) + ' ชิ้น — บันทึกรับคืนก่อน (ชิ้นที่คืนมาโดยยังไม่ได้เย็บ = ปรับยอดส่ง −) แล้วสร้างงานใหม่ให้ผู้รับผิดชอบคนใหม่สำหรับส่วนที่เหลือ');
    }
    var external = !!(res && res.external);
    if (external && j.process !== 'SEW') fail_('ผู้รับเย็บภายนอกใช้กับงานเย็บเท่านั้น');
    var s = pDT_(p.newStart), e = pDT_(p.newEnd);
    var ch = {};
    if (external) {
      var expRet = p.expectedReturn !== undefined ? pDate_(p.expectedReturn) : row.expectedReturnDate;
      var confRet = p.confirmedReturn !== undefined ? pDate_(p.confirmedReturn) : row.confirmedReturnDate;
      if (!s) s = row.plannedStart;
      if (!s) fail_('กรุณาระบุวันที่วางแผนส่งเย็บ');
      e = confRet || expRet || e;
      if (!e) fail_('กรุณาระบุวันคืนคาดการณ์หรือวันที่ผู้รับเย็บยืนยัน');
      var sDay = dayOf_(toLM_(s));
      if (j.sq.firstSendLM !== null) sDay = Math.min(sDay, dayOf_(j.sq.firstSendLM));
      assertReturnAfterSend_(dayOf_(toLM_(s)), expRet, confRet);
      (m.retByJob[j.id] || []).forEach(function (x) {
        if (x.day !== null && x.day < dayOf_(toLM_(s))) fail_('แผนรับคืนงวดที่ ' + x.no + ' (' + fmtDayTH_(x.day) + ') อยู่ก่อนวันส่งใหม่ ' + fmtDayTH_(dayOf_(toLM_(s))) + ' — แก้แผนรับคืนรายงวดก่อน');
      });
      ch.expectedReturnDate = expRet || ''; ch.confirmedReturnDate = confRet || '';
    } else {
      if (!s || !e) fail_('กรุณาระบุเวลาเริ่มและเวลาสิ้นสุดใหม่');
      if (toLM_(e) <= toLM_(s)) fail_('เวลาสิ้นสุดต้องหลังเวลาเริ่ม');
    }
    ch.plannedStart = s; ch.plannedEnd = e; ch.assignedResource = newResId;
    ch.sourceType = external ? 'External' : 'Internal';
    var sl = toLM_(s), el = toLM_(e);
    if (displayVal_(s) === displayVal_(row.plannedStart) && displayVal_(e) === displayVal_(row.plannedEnd) && newResId === j.resId &&
      displayVal_(ch.expectedReturnDate) === displayVal_(row.expectedReturnDate) && displayVal_(ch.confirmedReturnDate) === displayVal_(row.confirmedReturnDate)) {
      fail_('แผนใหม่เหมือนแผนเดิม ไม่มีการเปลี่ยนแปลง');
    }
    if (!external && res) {
      findOverlaps_(m, res.id, sl, el, j.id).forEach(function (o) { ctx.warnings.push('เวลาซ้อนกับ ' + o.id + ' (' + fmtLM_(o.s) + '–' + fmtHHMM_(minOfDay_(o.e)) + ')'); });
      var iss = calendarIssue_(m, res.id, sl, el);
      if (iss) ctx.warnings.push(iss);
    }
    // งานปลายทางที่อาจได้รับผลกระทบ (ให้ Production Lead ตัดสินใจปรับต่อ)
    var newFinish = external ? (dayOf_(el) * DAY_MIN + DAY_MIN - 1) : el;
    var down = m.jobList.filter(function (x) {
      if (!x.active || x.id === j.id || x.s === null) return false;
      var linked = x.predId === j.id || (j.process === 'CUT' && x.process === 'SEW' && x.batchId === j.batchId && x.inputFrom === 'BATCH');
      return linked && x.s < newFinish;
    });
    down.forEach(function (x) { ctx.warnings.push('งานปลายทาง ' + x.id + ' เริ่ม ' + fmtLM_(x.s) + ' ก่อนงานนี้เสร็จตามแผนใหม่ — ควรพิจารณาเลื่อนตาม'); });

    var hist = readRows_('planhist');
    var revNo = num_(row.planRevision) + 1;
    appendRows_('planhist', [{
      revisionId: nextId_('REV-', 5, idSet_('planhist')), jobId: j.id, revisionNo: revNo,
      oldPlannedStart: row.plannedStart, oldPlannedEnd: row.plannedEnd, oldResource: j.resId,
      newPlannedStart: s, newPlannedEnd: e, newResource: newResId, reason: reason, changedBy: ctx.user, changedAt: ctx.now, isDemo: false
    }]);
    ch.planRevision = revNo;
    logDiff_('RESCHEDULE', 'Job', j.id, row, ch, reason);
    ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
    updateRow_('jobs', row, ch);
    return { message: 'เลื่อนแผน ' + j.id + ' แล้ว (ครั้งที่ ' + revNo + ')', affected: down.map(function (x) { return x.id; }), histCount: hist.length + 1 };
  });
}

/** ยกเลิกงาน (ยังเก็บประวัติ ไม่นับใน Active Workload) */
function sfgCancelJob(p) {
  return runAction_('CANCEL_JOB', p, function (ctx) {
    var j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (j.status === JS.CANCELLED) fail_('งานนี้ถูกยกเลิกไปแล้ว');
    if (j.status === JS.COMPLETED) fail_('งานนี้เสร็จแล้ว ยกเลิกไม่ได้');
    var reason = str_(req_(p.reason, 'เหตุผลการยกเลิก'));
    var blockers = cancelBlockers_(ctx.m, j);
    if (blockers.length) fail_('ยกเลิกงาน ' + j.id + ' ไม่ได้: ' + blockers.join(' · '));
    if (j.completedQty > 0) ctx.warnings.push('งานนี้มีผลผลิตบันทึกแล้ว ' + fmtQty_(j.completedQty) + ' (ยอดยังอยู่ในล็อตและในประวัติ)');
    var ch = { jobStatus: JS.CANCELLED, previousStatus: j.status };
    logDiff_('CANCEL_JOB', 'Job', j.id, row, ch, reason);
    ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
    updateRow_('jobs', row, ch);
    return { message: 'ยกเลิกงาน ' + j.id + ' แล้ว' };
  });
}

/**
 * เหตุผลที่ยกเลิกงานไม่ได้ (ว่าง = ยกเลิกได้)
 *  - งานเย็บที่ยังมีชิ้นงานอยู่กับช่าง/ผู้รับเย็บ หรือรอ QC/รอแก้ → ต้องสะสางก่อน (กันของค้างหลุดจากการติดตาม)
 *  - งานที่มีขั้นถัดไปที่ยังไม่ยกเลิก → ยกเลิกขั้นถัดไปก่อน
 */
function cancelBlockers_(m, j) {
  var out = [];
  if (j.process === 'SEW') {
    var q = j.sq;
    if (Math.max(0, q.withSewer) > 0) out.push('ยังมีชิ้นงานอยู่กับช่าง/ผู้รับเย็บ ' + fmtQty_(q.withSewer) + ' ชิ้น — บันทึกรับคืนก่อน (ชิ้นที่คืนมาโดยยังไม่ได้เย็บ = ปรับยอดส่ง − พร้อมเหตุผล · ของที่ยังไม่คืน/หาย ให้แจ้งปัญหาแล้วตามคืน)');
    var atUs = Math.max(0, q.awaitingQC) + Math.max(0, q.awaitingRework);
    if (atUs > 0) out.push('มีชิ้นงานรอ QC/รอแก้ ' + fmtQty_(atUs) + ' ชิ้น — บันทึกผล QC/ส่งแก้/ของเสียก่อน');
  }
  var live = (m.successors[j.id] || []).filter(function (x) { return x.status !== JS.CANCELLED; });
  if (live.length) out.push('มีงานขั้นถัดไปที่ยังไม่ยกเลิก (' + live.map(function (x) { return x.id; }).join(', ') + ') — ยกเลิกหรือเปลี่ยนงานก่อนหน้าของงานเหล่านั้นก่อน');
  return out;
}

/** แจ้งปัญหา / อัปเดตแนวทางแก้ / ปลดสถานะติดปัญหา */
function sfgReportIssue(p) {
  return runAction_('ISSUE', p, function (ctx) {
    var j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (!j.active && j.status !== JS.BLOCKED) fail_('งาน ' + j.id + ' ปิดแล้ว');
    var ch = {};
    if (p.mode === 'resolve') {
      if (j.status !== JS.BLOCKED) fail_('งานนี้ไม่ได้อยู่ในสถานะติดปัญหา');
      var back = str_(row.previousStatus);
      if (back !== JS.PLANNED && back !== JS.IN_PROGRESS) back = j.as !== null ? JS.IN_PROGRESS : JS.PLANNED;
      ch = { jobStatus: back, blockedReason: '', issueOwner: '', correctiveAction: '', previousStatus: '' };
      if (p.eta) ch.revisedCompletionEstimate = pDT_(p.eta);
      logDiff_('RESOLVE_ISSUE', 'Job', j.id, row, ch, str_(p.note) || 'แก้ปัญหาแล้ว');
      ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
      updateRow_('jobs', row, ch);
      // งานเย็บที่รับคืนครบระหว่างติดปัญหา → ปรับสถานะตามยอดจริงทันที
      var st2 = j.process === 'SEW' ? reconcileSewStatus_(ctx, j, row, cloneSewQ_(j.sq), ctx.now) : '';
      return { message: 'ปลดสถานะติดปัญหา ' + j.id + ' แล้ว → ' + (JOB_STATUS_TH[st2 || back] || st2 || back) };
    }
    var text = str_(p.reason), cat = str_(p.category);
    if (!text && !cat) fail_('กรุณาระบุสาเหตุของปัญหา');
    ch.blockedReason = cat && text ? cat + ': ' + text : (cat || text);
    ch.issueOwner = str_(p.owner);
    ch.correctiveAction = str_(p.action);
    ch.revisedCompletionEstimate = p.eta ? pDT_(p.eta) : row.revisedCompletionEstimate;
    if (j.status !== JS.BLOCKED) { ch.previousStatus = j.status; ch.jobStatus = JS.BLOCKED; }
    if (!ch.issueOwner || !ch.correctiveAction) ctx.warnings.push('ยังไม่มีผู้แก้ปัญหาหรือแนวทางแก้ — งานจะขึ้นใน Attention Required จนกว่าจะระบุ');
    logDiff_('REPORT_ISSUE', 'Job', j.id, row, ch, ch.blockedReason);
    ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
    updateRow_('jobs', row, ch);
    return { message: 'บันทึกปัญหา ' + j.id + ' แล้ว' };
  });
}


/* ===================== ActionsQty.gs ===================== */
/**
 * ActionsQty.gs — คำสั่งงานจากฟอร์ม (ส่วนที่ 2): เริ่มงาน บันทึกผล ส่ง–รับคืนงานเย็บ QC ส่งแก้ ยกเลิกรายการผิด แผนรับคืน
 * กฎจำนวน (v1.1):
 *  - ตรวจทุกเงื่อนไขก่อนเขียน และเขียนแบบ Unit of Work (ล้มเหลว = ไม่บันทึกอะไรเลย)
 *  - จำลองผลหลังบันทึกทั้งล็อตก่อนเขียนจริง: ห้ามยอดติดลบ, ส่งเย็บไม่เกินยอดตัด, ส่งต่อขั้นถัดไปไม่เกินยอดรับคืนของขั้นต้นทาง
 *  - สถานะงานเย็บต้องสอดคล้องกับยอดจาก Log: ยังมีของค้าง = ปิดงานไม่ได้ / ถ้าปิดอยู่จะถูกเปิดกลับ
 *  - ปิดงานก่อนครบตามแผนต้องมีเหตุผล (เก็บใน Close Reason)
 *  - งานที่ยกเลิกแล้วยังบันทึกรับคืน/ผล QC/ปรับยอดเพื่อสะสางของค้างได้ แต่ส่งชิ้นงานเพิ่มไม่ได้
 */

function sewBuckets_(q) {
  return {
    pendingSew: q.sent - q.received, inRework: q.reworkSent - q.reworkReceived,
    awaitingQC: q.received + q.reworkReceived - q.qcPass - q.qcFail, awaitingRework: q.qcFail - q.reworkSent - q.scrap
  };
}

function cloneSewQ_(q) {
  return { sent: q.sent, received: q.received, reworkSent: q.reworkSent, reworkReceived: q.reworkReceived, qcPass: q.qcPass, qcFail: q.qcFail, scrap: q.scrap };
}

function applySewQty_(q, type, qty) {
  switch (type) {
    case 'SEND': case 'ADJUST_SEND': q.sent += qty; break;
    case 'RECEIVE': case 'ADJUST_RECEIVE': q.received += qty; break;
    case 'REWORK_SEND': q.reworkSent += qty; break;
    case 'REWORK_RECEIVE': q.reworkReceived += qty; break;
    case 'QC_PASS': q.qcPass += qty; break;
    case 'QC_FAIL': q.qcFail += qty; break;
    case 'SCRAP': q.scrap += qty; break;
  }
  return q;
}

/** ตรวจยอดของงานเดียว (ข้อความเข้าใจง่าย) */
function checkSewQ_(q, jobId) {
  var b = sewBuckets_(q), pre = jobId ? jobId + ': ' : '';
  if (q.sent < 0 || q.received < 0) fail_(pre + 'ยอดส่ง/รับคืนจะติดลบ');
  if (b.pendingSew < 0) fail_(pre + 'รับคืนเกินจำนวนที่ส่ง (ค้างเย็บจะติดลบ ' + b.pendingSew + ')');
  if (b.inRework < 0) fail_(pre + 'รับงานแก้คืนเกินจำนวนที่ส่งแก้');
  if (b.awaitingQC < 0) fail_(pre + 'ผลตรวจ QC เกินจำนวนชิ้นที่รับคืนมารอตรวจ');
  if (b.awaitingRework < 0) fail_(pre + 'ส่งแก้/ตัดของเสียเกินจำนวนที่ไม่ผ่าน QC');
}

/** จำลอง Model หลังเพิ่มรายการ (ยังไม่เขียนจริง) */
function simulateModel_(ctx, add) {
  var d = {};
  for (var k in ctx.data) d[k] = ctx.data[k];
  if (add.sewtx && add.sewtx.length) d.sewtx = ctx.data.sewtx.concat(add.sewtx);
  if (add.outlog && add.outlog.length) d.outlog = ctx.data.outlog.concat(add.outlog);
  return buildModel_(d, ctx.m.nowLM);
}

/**
 * ตรวจความสอดคล้องของยอดทั้งล็อตหลังการเปลี่ยนแปลง — ผิดข้อใดข้อหนึ่ง = ปฏิเสธทั้งคำสั่ง
 *  1) ส่งเย็บขั้นแรกรวม ≤ ยอดตัดได้ของล็อต
 *  2) ทุกงานเย็บ: ยอดทุกถังไม่ติดลบ
 *  3) งานเย็บที่มีขั้นถัดไป: ส่งต่อขั้นถัดไปรวม ≤ ยอดรับคืนของงานนั้น
 */
function assertConsistent_(m2, batchIds) {
  uniq_(batchIds).forEach(function (bid) {
    var b = m2.batches[bid];
    if (!b) return;
    if (b.cutGood < b.firstSent) fail_('ล็อต ' + bid + ': ส่งเย็บไปแล้ว ' + fmtQty_(b.firstSent) + ' ชิ้น มากกว่ายอดตัดที่จะเหลือ ' + fmtQty_(b.cutGood) + ' — ให้แก้รายการปลายทางก่อน');
    // ยอดของแต่ละงานต้องไม่ติดลบ แม้ยอดรวมของล็อตยังไม่ติดลบ (เช่น งาน A −50 กับงาน B +50)
    b.cutJobs.concat(b.qcJobs).forEach(function (j) {
      if (j.out.good < 0) fail_(j.id + ': ยอดทำได้จะเหลือ ' + fmtQty_(j.out.good) + ' (ติดลบ) — ตรวจรายการปรับยอด/ยกเลิกของงานนี้ก่อน');
      if (j.out.reject < 0) fail_(j.id + ': ยอดเสียจะเหลือ ' + fmtQty_(j.out.reject) + ' (ติดลบ)');
      if (j.qcq && (j.qcq.pass < 0 || j.qcq.fail < 0)) fail_(j.id + ': ยอดผลตรวจ QC จะติดลบ');
    });
    b.sewJobs.forEach(function (j) {
      checkSewQ_(j.sq, j.id);
      var succ = m2.successors[j.id] || [];
      var sentNext = sum_(succ, function (x) { return x.sq.sent; });
      if (sentNext > j.sq.received) {
        fail_(j.id + ': ยอดรับคืนจะเหลือ ' + fmtQty_(j.sq.received) + ' แต่ส่งต่อขั้นถัดไป (' + succ.map(function (x) { return x.id; }).join(', ') + ') แล้ว ' + fmtQty_(sentNext) +
          ' — ให้ปรับยอด/ยกเลิกรายการของขั้นถัดไปก่อน');
      }
    });
  });
}

/**
 * ปรับสถานะงานเย็บให้ตรงกับยอดจาก Log (ไม่แตะงาน Blocked/Cancelled)
 *  - ยังมีของค้าง (อยู่กับช่าง/รอแก้/กำลังแก้) → ห้ามเป็น Completed: เปิดงานกลับเป็น In Progress
 *  - ปิดอยู่แต่ยอดรับคืนไม่ครบและไม่มี Close Reason (เช่น หลัง VOID) → เปิดงานกลับ
 *  - รับคืนครบตามแผนและไม่มีของค้าง → Completed
 */
function reconcileSewStatus_(ctx, j, row, q, eventDate) {
  var cur = str_(row.jobStatus) || JS.PLANNED;
  if (cur === JS.CANCELLED || cur === JS.BLOCKED) return '';
  var b = sewBuckets_(q);
  var open = b.pendingSew > 0 || b.inRework > 0 || b.awaitingRework > 0;
  var full = j.plannedQty > 0 && q.received >= j.plannedQty;
  var ch = {}, why = '';
  if (cur === JS.COMPLETED) {
    if (open || (!full && !str_(row.closeReason))) {
      ch.jobStatus = (q.sent > 0 || q.received > 0) ? JS.IN_PROGRESS : JS.PLANNED;
      ch.actualEnd = '';
      why = 'เปิดงานกลับอัตโนมัติ: ' + (open ? 'ยังมีของค้างที่ช่าง/รอแก้ ' + fmtQty_(Math.max(0, b.pendingSew) + Math.max(0, b.inRework) + Math.max(0, b.awaitingRework)) : 'ยอดรับคืนไม่ครบตามแผน');
    }
  } else if (full && !open) {
    ch.jobStatus = JS.COMPLETED; ch.actualEnd = eventDate;
    if (!row.actualStart) ch.actualStart = eventDate;
    why = 'รับคืนครบตามแผนและไม่มีของค้าง';
  } else if (cur === JS.PLANNED && (q.sent > 0 || q.received > 0)) {
    ch.jobStatus = JS.IN_PROGRESS;
    if (!row.actualStart) ch.actualStart = eventDate;
    why = 'เริ่มมีการส่ง/รับคืนชิ้นงาน';
  }
  if (!Object.keys(ch).length) return '';
  logDiff_('AUTO_STATUS', 'Job', j.id, row, ch, why);
  ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
  updateRow_('jobs', row, ch);
  return ch.jobStatus;
}

/** ชื่อเดิม (ใช้ในโค้ดส่วนอื่น) */
function autoSewStatus_(ctx, j, row, q, eventDate) { return reconcileSewStatus_(ctx, j, row, q, eventDate); }

function sewTxRow_(ctx, jobId, type, qty, date, extra) {
  extra = extra || {};
  return {
    sewingJobId: jobId, transactionDate: date, transactionType: type, quantity: qty,
    refTransactionId: extra.ref || '', qcJobId: extra.qcJobId || '', reason: extra.reason || '', remark: extra.remark || '',
    overAllocation: !!extra.over, updatedBy: ctx.user, recordedAt: ctx.now, requestId: ctx.p.requestId || '', isDemo: false
  };
}

function assignTxIds_(rows) {
  var existing = idSet_('sewtx');
  rows.forEach(function (r) { r.transactionId = nextId_('TX-', 6, existing); });
  return rows;
}

/** วันอ้างอิงการส่งเย็บ: วันที่ส่งจริงครั้งแรก (ถ้ามี) ไม่เช่นนั้นวันวางแผนส่ง */
function sendRefDay_(j, row) {
  if (j.sq && j.sq.firstSendLM !== null) return dayOf_(j.sq.firstSendLM);
  var s = toLM_(row ? row.plannedStart : null);
  return s === null ? (j.s !== null ? dayOf_(j.s) : null) : dayOf_(s);
}

/** ตรวจว่าวันคืน (คาดการณ์/ยืนยัน) ไม่อยู่ก่อนวันส่ง */
function assertReturnAfterSend_(sendDay, exp, conf, label) {
  if (sendDay === null) return;
  var chk = function (d, name) {
    if (!d) return;
    var dd = dayOf_(toLM_(d));
    if (dd < sendDay) fail_((label ? label + ': ' : '') + name + ' ' + fmtDayTH_(dd) + ' อยู่ก่อนวันส่งเย็บ ' + fmtDayTH_(sendDay) + ' — กรุณาแก้วันคืนให้ไม่ก่อนวันส่ง');
  };
  chk(exp, 'วันคืน (คาดการณ์)');
  chk(conf, 'วันคืน (ผู้รับเย็บยืนยัน)');
}

/* ======================= เริ่มงาน ======================= */

function sfgStartJob(p) {
  return runAction_('START_JOB', p, function (ctx) {
    var j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    assertOrderOpen_(ctx, j.pdnId, 'เริ่มงาน');
    if (j.status === JS.COMPLETED || j.status === JS.CANCELLED) fail_('งาน ' + j.id + ' ปิดแล้ว (' + j.status + ')');
    if (j.status === JS.BLOCKED) fail_('งานนี้ติดปัญหาอยู่ — ใช้เมนู แจ้งปัญหา > ปลดสถานะติดปัญหา ก่อนเริ่มงาน');
    if (j.status === JS.IN_PROGRESS && row.actualStart) fail_('งานนี้เริ่มไปแล้วเมื่อ ' + fmtLM_(toLM_(row.actualStart)));
    var when = pDT_(p.actualStart) || ctx.now;
    var line = ctx.m.lines[j.lineId];
    if (j.process === 'CUT' && line && line.material !== 'Ready') ctx.warnings.push('วัตถุดิบของรายการนี้ยังไม่พร้อม (' + (MATERIAL_TH[line.material] || line.material) + ')');
    var msg = 'เริ่มงาน ' + j.id + ' แล้ว', txRows = [];
    if (j.process === 'SEW') {
      var sendQty = num_(p.sendQty);
      if (sendQty < 0) fail_('จำนวนต้องไม่ติดลบ');
      if (sendQty > 0) {
        if (sendQty > j.availableInput) fail_('รับชิ้นงานได้สูงสุด ' + fmtQty_(j.availableInput) + ' (ชิ้นงานพร้อมจริงจากขั้นก่อน)');
        var overS = j.sq.sent + sendQty > j.plannedQty;
        if (overS && !p.confirmOver) return { needConfirm: true, message: 'จำนวนส่งรวมจะเกินจำนวนตามแผน ' + fmtQty_(j.plannedQty) + ' — ยืนยันพร้อมเหตุผล' };
        if (overS && !str_(p.reason)) fail_('กรุณาระบุเหตุผลที่ส่งเกินจำนวนตามแผน');
        txRows.push(sewTxRow_(ctx, j.id, 'SEND', sendQty, when, { remark: 'ส่งชิ้นงานตอนเริ่มงาน', reason: str_(p.reason), over: overS }));
        assertConsistent_(simulateModel_(ctx, { sewtx: txRows }), [j.batchId]);
        msg += ' และบันทึกส่งชิ้นงาน ' + fmtQty_(sendQty);
      } else if (j.sq.sent <= 0) {
        // ช่างเริ่มเย็บไม่ได้ถ้ายังไม่มีชิ้นงานอยู่ในมือ — สถานะและเวลาเริ่มจริงต้องตรงกับความพร้อม
        fail_(j.availableInput > 0
          ? 'ยังไม่ได้ส่งชิ้นงานให้ช่าง — ระบุ “จำนวนชิ้นงานที่รับไปเย็บ” (พร้อมแล้ว ' + fmtQty_(j.availableInput) + ' ชิ้น) แล้วจึงเริ่มงานเย็บ'
          : 'ยังไม่มีชิ้นงานพร้อมจากขั้นก่อนหน้า (พร้อม 0 · ยังไม่เคยส่ง) — เริ่มงานเย็บไม่ได้ ให้บันทึกผลงานตัด/ขั้นก่อนหน้าก่อน');
      }
    }
    if (j.process === 'QC') {
      var pred = ctx.m.jobs[j.predId];
      var waiting = pred && pred.process === 'SEW' ? pred.sq.awaitingQC : (ctx.m.batches[j.batchId] ? ctx.m.batches[j.batchId].awaitingQC : 0);
      if (waiting <= 0) ctx.warnings.push('ยังไม่มีชิ้นงานรอตรวจ QC');
    }
    if (txRows.length) appendRows_('sewtx', assignTxIds_(txRows));
    var ch = { jobStatus: JS.IN_PROGRESS };
    if (!row.actualStart) ch.actualStart = when;
    logDiff_('START_JOB', 'Job', j.id, row, ch, '');
    ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
    updateRow_('jobs', row, ch);
    return { message: msg };
  });
}

/* ======================= บันทึกผล / ปิดงาน ======================= */

/**
 * บันทึกผลงานตัด (และงานอื่นที่ไม่ใช่เย็บ) / ผลตรวจ QC / ปิดงาน
 * CUT: {jobId, goodQty, rejectQty, adjustQty, entryDate, close, actualEnd, confirmOver, reason, remark}
 * QC : {jobId, passQty, failQty, sewJobId, entryDate, close, reason}
 * SEW: ส่งต่อให้ sfgRecordSewingTx (RECEIVE หรือปิดงานอย่างเดียวเมื่อจำนวน = 0)
 */
function sfgRecordOutput(p) {
  var probe = null;
  try { clearTableCache_(); var prow = findRow_('jobs', str_(p.jobId)); probe = prow ? str_(prow.process).toUpperCase() : null; } catch (e) { probe = null; }
  if (probe === 'SEW') {
    var q = {}; for (var k in p) q[k] = p[k];
    q.type = 'RECEIVE'; q.qty = p.receiveQty !== undefined ? p.receiveQty : p.goodQty; q.date = p.entryDate;
    return sfgRecordSewingTx(q);
  }
  return runAction_('RECORD_OUTPUT', p, function (ctx) {
    var j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (j.status === JS.CANCELLED) fail_('งานนี้ถูกยกเลิกแล้ว');
    if (j.status === JS.BLOCKED) ctx.warnings.push('งานนี้อยู่ในสถานะติดปัญหา (บันทึกผลได้ แต่สถานะยังคงติดปัญหา)');
    var when = pDT_(p.entryDate) || ctx.now;
    var msgs = [], txs = [], outs = [], target = null, tq = null, doneAfter = j.doneQty;
    // ---------- ตรวจทั้งหมดก่อนเขียน ----------
    if (j.process === 'QC') {
      var pass = num_(p.passQty), failQ = num_(p.failQty);
      if (pass < 0 || failQ < 0) fail_('จำนวนต้องไม่ติดลบ');
      if (pass + failQ > 0) {
        target = ctx.m.jobs[str_(p.sewJobId)] || ctx.m.jobs[j.predId];
        if (!target || target.process !== 'SEW') fail_('กรุณาเลือกงานเย็บที่ตรวจ QC');
        if (!target.isFinal) fail_(target.id + ' เป็นขั้นตอนเย็บกลางทาง ให้ตรวจ QC ที่งานเย็บขั้นสุดท้าย');
        if (target.batchId !== j.batchId) ctx.warnings.push('งานเย็บ ' + target.id + ' อยู่คนละล็อตกับงาน QC');
        if (pass + failQ > target.sq.awaitingQC) fail_('ตรวจได้ไม่เกินจำนวนที่รับคืนมารอตรวจ ' + fmtQty_(Math.max(0, target.sq.awaitingQC)) + ' ชิ้น (' + target.id + ')');
        if (pass > 0) txs.push(sewTxRow_(ctx, target.id, 'QC_PASS', pass, when, { qcJobId: j.id, remark: str_(p.remark) }));
        if (failQ > 0) txs.push(sewTxRow_(ctx, target.id, 'QC_FAIL', failQ, when, { qcJobId: j.id, remark: str_(p.remark), reason: str_(p.failReason) }));
        tq = applySewQty_(applySewQty_(cloneSewQ_(target.sq), 'QC_PASS', pass), 'QC_FAIL', failQ);
        assertConsistent_(simulateModel_(ctx, { sewtx: txs }), [target.batchId]);
        doneAfter = j.doneQty + pass + failQ;
        msgs.push('ผ่าน QC ' + fmtQty_(pass) + ' / ไม่ผ่าน ' + fmtQty_(failQ) + ' (' + target.id + ')');
        if (failQ > 0) ctx.warnings.push('มีชิ้นงานไม่ผ่าน QC ' + fmtQty_(failQ) + ' — บันทึกส่งแก้ได้ที่เมนู บันทึกส่งเย็บ (ประเภท ส่งแก้)');
        if (doneAfter > j.plannedQty && j.plannedQty > 0) ctx.warnings.push('ตรวจรวม ' + fmtQty_(doneAfter) + ' เกินจำนวนตามแผนงาน QC ' + fmtQty_(j.plannedQty));
      } else if (!p.close) fail_('กรุณากรอกจำนวนผ่าน/ไม่ผ่าน QC หรือเลือกปิดงาน');
    } else {
      var good = num_(p.goodQty), rej = num_(p.rejectQty), adj = num_(p.adjustQty);
      if (good < 0 || rej < 0) fail_('จำนวนต้องไม่ติดลบ (ถ้าต้องลดยอดให้ใช้ ปรับยอด พร้อมเหตุผล)');
      if (adj !== 0 && !str_(p.reason)) fail_('การปรับยอดต้องระบุเหตุผล');
      if (j.out.good + adj < 0) fail_('ปรับยอดแล้วยอดทำได้จะติดลบ');
      var newGood = j.out.good + good + adj;
      var over = newGood > j.plannedQty && (good > 0 || adj > 0);
      if (over && !p.confirmOver) return { needConfirm: true, message: 'ยอดทำได้รวม ' + fmtQty_(newGood) + ' จะเกินจำนวนตามแผน ' + fmtQty_(j.plannedQty) + ' — ถ้าผลิตเกินจริงให้ยืนยันพร้อมเหตุผล' };
      if (over && !str_(p.reason)) fail_('กรุณาระบุเหตุผลที่บันทึกเกินจำนวนตามแผน');
      if (good > 0 || adj > 0) assertOrderOpen_(ctx, j.pdnId, 'บันทึกผลผลิตเพิ่ม');
      if (good > 0) outs.push({ type: 'OUTPUT', qty: good });
      if (rej > 0) outs.push({ type: 'REJECT', qty: rej });
      if (adj !== 0) outs.push({ type: 'ADJUST_OUTPUT', qty: adj });
      if (!outs.length && !p.close) fail_('กรุณากรอกจำนวนทำได้/เสีย หรือเลือกปิดงาน');
      outs = outs.map(function (o) {
        return { jobId: j.id, entryDate: when, entryType: o.type, quantity: o.qty, refEntryId: '', reason: str_(p.reason), remark: str_(p.remark),
          overAllocation: over, updatedBy: ctx.user, recordedAt: ctx.now, requestId: p.requestId || '', isDemo: false };
      });
      if (outs.length) assertConsistent_(simulateModel_(ctx, { outlog: outs }), [j.batchId]);
      doneAfter = newGood;
      if (good || rej || adj) msgs.push('ทำได้ ' + fmtQty_(good + adj) + (rej ? ' เสีย ' + fmtQty_(rej) : '') + ' (สะสม ' + fmtQty_(newGood) + '/' + fmtQty_(j.plannedQty) + ')');
      if (!p.close && newGood >= j.plannedQty && j.plannedQty > 0) ctx.warnings.push('ยอดครบตามแผนแล้ว — ถ้าเสร็จงานให้เลือก ปิดงาน');
    }
    var short = p.close && j.plannedQty > 0 && doneAfter < j.plannedQty;
    if (short && !str_(p.reason)) fail_('ปิดงานก่อนครบตามแผน (' + fmtQty_(doneAfter) + '/' + fmtQty_(j.plannedQty) + ') ต้องระบุเหตุผล');
    // ---------- เขียน ----------
    if (txs.length) {
      appendRows_('sewtx', assignTxIds_(txs));
      reconcileSewStatus_(ctx, target, jobRowOrFail_(target.id), tq, when);
    }
    if (outs.length) {
      var existing = idSet_('outlog');
      outs.forEach(function (o) { o.entryId = nextId_('OUT-', 6, existing); });
      appendRows_('outlog', outs);
    }
    var ch = {};
    if (str_(row.jobStatus) === JS.PLANNED) { ch.jobStatus = JS.IN_PROGRESS; if (!row.actualStart) ch.actualStart = when; }
    if (p.close) {
      ch.jobStatus = JS.COMPLETED;
      ch.actualEnd = pDT_(p.actualEnd) || when;
      ch.closeReason = short ? str_(p.reason) : '';
      if (!row.actualStart) ch.actualStart = when;
      msgs.push('ปิดงานแล้ว' + (short ? ' (ก่อนครบ: ' + str_(p.reason) + ')' : ''));
    }
    if (Object.keys(ch).length) {
      logDiff_(p.close ? 'CLOSE_JOB' : 'RECORD_OUTPUT', 'Job', j.id, row, ch, str_(p.reason));
      ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
      updateRow_('jobs', row, ch);
    }
    return { message: j.id + ': ' + (msgs.join(' · ') || 'บันทึกแล้ว') };
  });
}

/* ======================= ส่ง–รับคืนงานเย็บ ======================= */

/**
 * p = {jobId, type, qty, date, reason, remark, confirmOver, qcPass, qcFail, failReason, expectedReturn, confirmedReturn, close, cardJobId}
 * type: SEND / RECEIVE / REWORK_SEND / REWORK_RECEIVE / QC (ผ่าน+ไม่ผ่าน) / QC_PASS / QC_FAIL / SCRAP / ADJUST_SEND / ADJUST_RECEIVE
 * close = true และ qty = 0 → ปิดงานอย่างเดียว (ต้องไม่มีของค้าง)
 */
function sfgRecordSewingTx(p) {
  return runAction_('SEWING_TX', p, function (ctx) {
    var m = ctx.m, j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (j.process !== 'SEW') fail_(j.id + ' ไม่ใช่งานเย็บ');
    var type = str_(p.type).toUpperCase(), qty = num_(p.qty);
    var when = pDT_(p.date) || ctx.now;
    var cancelled = j.status === JS.CANCELLED;
    var closeOnly = !!p.close && qty === 0 && type !== 'QC';
    var q = cloneSewQ_(j.sq), rows = [], over = false;

    // ---------- 1) ตรวจทั้งหมดก่อนเขียน ----------
    if (cancelled) ctx.warnings.push('งานนี้ถูกยกเลิกแล้ว — บันทึกเพื่อสะสางของค้างเท่านั้น');
    if (type === 'QC') {
      var pq = num_(p.qcPass), fq = num_(p.qcFail);
      if (pq < 0 || fq < 0 || pq + fq <= 0) fail_('กรุณากรอกจำนวนผ่าน / ไม่ผ่าน QC');
      if (!j.isFinal) fail_(j.id + ' เป็นขั้นตอนเย็บกลางทาง — QC บันทึกที่งานเย็บขั้นสุดท้าย');
      if (pq + fq > j.sq.awaitingQC) fail_('ตรวจได้ไม่เกินจำนวนที่รับคืนมารอตรวจ ' + fmtQty_(Math.max(0, j.sq.awaitingQC)) + ' ชิ้น');
      if (pq > 0) rows.push(sewTxRow_(ctx, j.id, 'QC_PASS', pq, when, { remark: str_(p.remark), qcJobId: str_(p.qcJobId) }));
      if (fq > 0) rows.push(sewTxRow_(ctx, j.id, 'QC_FAIL', fq, when, { remark: str_(p.remark), reason: str_(p.failReason), qcJobId: str_(p.qcJobId) }));
      applySewQty_(q, 'QC_PASS', pq); applySewQty_(q, 'QC_FAIL', fq);
      if (fq > 0) ctx.warnings.push('ไม่ผ่าน QC ' + fmtQty_(fq) + ' ชิ้น — บันทึกส่งแก้ได้ที่เมนู บันทึกส่งเย็บ (ประเภท ส่งแก้)');
    } else if (!closeOnly) {
      if (SEWTX_TYPES.indexOf(type) < 0 || type === 'VOID') fail_('ประเภทรายการไม่ถูกต้อง');
      var isAdj = type === 'ADJUST_SEND' || type === 'ADJUST_RECEIVE';
      if (isAdj) { if (qty === 0) fail_('กรุณาระบุจำนวนปรับยอด (+/−)'); if (!str_(p.reason)) fail_('การปรับยอดต้องระบุเหตุผล'); }
      else if (!(qty > 0)) fail_('จำนวนต้องมากกว่า 0');
      if (type === 'SCRAP' && !str_(p.reason)) fail_('การตัดเป็นของเสียต้องระบุเหตุผล');
      if ((type === 'QC_PASS' || type === 'QC_FAIL' || type === 'REWORK_SEND' || type === 'SCRAP') && !j.isFinal) {
        fail_(j.id + ' เป็นขั้นตอนเย็บกลางทาง — QC และส่งแก้บันทึกที่งานเย็บขั้นสุดท้าย');
      }
      if (type === 'SEND' || type === 'REWORK_SEND' || (type === 'ADJUST_SEND' && qty > 0)) assertOrderOpen_(ctx, j.pdnId, 'ส่งชิ้นงานเพิ่ม');
      if (cancelled && (type === 'SEND' || type === 'REWORK_SEND' || (type === 'ADJUST_SEND' && qty > 0))) {
        fail_('งานนี้ถูกยกเลิกแล้ว — ส่งชิ้นงานเพิ่มไม่ได้ (บันทึกได้เฉพาะรับคืน ผล QC และปรับยอดเพื่อสะสางของค้าง)');
      }
      if (type === 'SEND' || (type === 'ADJUST_SEND' && qty > 0)) {
        if (qty > j.availableInput) fail_('ส่งได้สูงสุด ' + fmtQty_(j.availableInput) + ' ชิ้น (ชิ้นงานพร้อมจริงจาก' + (j.inputFrom === 'BATCH' ? 'การตัดของล็อต ' + j.batchId : 'งาน ' + j.inputFrom) + ')');
        if (q.sent + qty > j.plannedQty) {
          over = true;
          if (!p.confirmOver) return { needConfirm: true, message: 'ยอดส่งรวม ' + fmtQty_(q.sent + qty) + ' จะเกินจำนวนตามแผน ' + fmtQty_(j.plannedQty) + ' — ยืนยันพร้อมเหตุผล' };
          if (!str_(p.reason)) fail_('กรุณาระบุเหตุผลที่ส่งเกินจำนวนตามแผน');
        }
      }
      applySewQty_(q, type, qty);
      rows.push(sewTxRow_(ctx, j.id, type, qty, when, { reason: str_(p.reason), remark: str_(p.remark), over: over }));
      var qcPass = num_(p.qcPass), qcFail = num_(p.qcFail);
      if ((type === 'RECEIVE' || type === 'REWORK_RECEIVE') && (qcPass > 0 || qcFail > 0)) {
        if (!j.isFinal) fail_('งานเย็บกลางทางไม่ต้องบันทึก QC');
        if (qcPass < 0 || qcFail < 0) fail_('จำนวน QC ต้องไม่ติดลบ');
        applySewQty_(q, 'QC_PASS', qcPass); applySewQty_(q, 'QC_FAIL', qcFail);
        if (qcPass > 0) rows.push(sewTxRow_(ctx, j.id, 'QC_PASS', qcPass, when, { remark: 'ตรวจตอนรับคืน' }));
        if (qcFail > 0) rows.push(sewTxRow_(ctx, j.id, 'QC_FAIL', qcFail, when, { remark: 'ตรวจตอนรับคืน', reason: str_(p.failReason) }));
      }
    }
    // วันคืนต้องไม่อยู่ก่อนวันส่ง (เฉพาะงานภายนอกที่บันทึกส่ง/แก้วันคืน)
    var ch = {};
    if (j.external && (type === 'SEND' || p.expectedReturn || p.confirmedReturn)) {
      var sendDay = type === 'SEND' ? Math.min(dayOf_(toLM_(when)), j.sq.firstSendLM !== null ? dayOf_(j.sq.firstSendLM) : dayOf_(toLM_(when))) : sendRefDay_(j, row);
      var exp = p.expectedReturn ? pDate_(p.expectedReturn) : row.expectedReturnDate;
      var conf = p.confirmedReturn ? pDate_(p.confirmedReturn) : row.confirmedReturnDate;
      if (type === 'SEND' && !exp) {
        exp = fromLM_((dayOf_(toLM_(when)) + m.cfg.leadDays) * DAY_MIN);
        ctx.warnings.push('ตั้งวันคืนคาดการณ์อัตโนมัติ ' + fmtDayTH_(dayOf_(toLM_(exp))) + ' — อัปเดตเมื่อผู้รับเย็บยืนยัน');
      }
      assertReturnAfterSend_(type === 'SEND' ? dayOf_(toLM_(when)) : sendDay, exp, conf);
      if (exp && displayVal_(exp) !== displayVal_(row.expectedReturnDate)) ch.expectedReturnDate = exp;
      if (p.confirmedReturn) ch.confirmedReturnDate = conf;
    }
    if (!rows.length && !p.close) fail_('กรุณาระบุจำนวน');
    // ปิดงาน: ต้องไม่มีของค้าง และถ้าก่อนครบต้องมีเหตุผล (ตรวจก่อนเขียน)
    var shortClose = false;
    if (p.close) {
      if (cancelled) fail_('งานนี้ถูกยกเลิกแล้ว ไม่ต้องปิดงาน');
      var bb = sewBuckets_(q);
      if (bb.pendingSew > 0 || bb.inRework > 0 || bb.awaitingRework > 0) {
        fail_('ยังปิดงานไม่ได้: ชิ้นงานยังอยู่กับช่าง/ผู้รับเย็บ ' + fmtQty_(Math.max(0, bb.pendingSew)) + ' · รอแก้/กำลังแก้ ' + fmtQty_(Math.max(0, bb.awaitingRework) + Math.max(0, bb.inRework)) +
          ' — บันทึกรับคืนก่อน (ชิ้นที่คืนมาโดยยังไม่ได้เย็บ = ปรับยอดส่ง − พร้อมเหตุผล · ของที่ยังไม่คืน/หาย ห้ามปรับยอดเพื่อปิดงาน)');
      }
      shortClose = q.received < j.plannedQty;
      if (shortClose && !str_(p.reason)) fail_('ปิดงานก่อนรับคืนครบตามแผน (' + fmtQty_(q.received) + '/' + fmtQty_(j.plannedQty) + ') ต้องระบุเหตุผล');
    }
    if (rows.length) {
      checkSewQ_(q, j.id);
      assertConsistent_(simulateModel_(ctx, { sewtx: rows }), [j.batchId]);
    }

    // ---------- 2) เขียน (Unit of Work) ----------
    if (rows.length) appendRows_('sewtx', assignTxIds_(rows));
    if (Object.keys(ch).length) {
      logDiff_('UPDATE_RETURN_DATE', 'Job', j.id, row, ch, 'บันทึกพร้อมการส่งเย็บ');
      ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
      updateRow_('jobs', row, ch);
    }
    var newStatus = cancelled ? '' : reconcileSewStatus_(ctx, j, row, q, when);
    if (p.close && str_(row.jobStatus) !== JS.COMPLETED) {
      var cc = { jobStatus: JS.COMPLETED, actualEnd: when, closeReason: shortClose ? str_(p.reason) : '' };
      if (!row.actualStart) cc.actualStart = when;
      logDiff_('CLOSE_JOB', 'Job', j.id, row, cc, str_(p.reason) || 'รับคืนครบ');
      cc.lastUpdated = ctx.now; cc.updatedBy = ctx.user;
      updateRow_('jobs', row, cc);
      newStatus = JS.COMPLETED;
    }
    var b = sewBuckets_(q);
    var head = type === 'QC' ? 'ผล QC' : (closeOnly ? 'ปิดงาน' : (SEWTX_TH[type] + ' ' + fmtQty_(qty)));
    var summary = head + ' · ส่งรวม ' + fmtQty_(q.sent) + ' · รับคืน ' + fmtQty_(q.received) + ' · ค้างเย็บ ' + fmtQty_(b.pendingSew);
    if (b.awaitingQC > 0) summary += ' · รอ QC ' + fmtQty_(b.awaitingQC);
    if (b.awaitingRework > 0 || b.inRework > 0) summary += ' · รอแก้ ' + fmtQty_(Math.max(0, b.awaitingRework)) + ' · กำลังแก้ ' + fmtQty_(Math.max(0, b.inRework));
    if (newStatus) summary += ' · สถานะ → ' + (JOB_STATUS_TH[newStatus] || newStatus);
    return { message: j.id + ': ' + summary, buckets: b };
  });
}

/* ======================= ยกเลิกรายการที่บันทึกผิด ======================= */

/** ยกเลิกรายการ (VOID) แทนการลบแถว — จำลองผลทั้งล็อตก่อน แล้วปรับสถานะงานให้ตรงกับยอดใหม่ */
function sfgVoidEntry(p) {
  return runAction_('VOID', p, function (ctx) {
    var id = str_(req_(p.entryId, 'รหัสรายการที่ต้องการยกเลิก'));
    var reason = str_(req_(p.reason, 'เหตุผลการยกเลิกรายการ'));
    var isTx = id.indexOf('TX-') === 0;
    var table = isTx ? 'sewtx' : 'outlog';
    var row = findRow_(table, id);
    if (!row) fail_('ไม่พบรายการ ' + id);
    var type = str_(isTx ? row.transactionType : row.entryType).toUpperCase();
    if (type === 'VOID') fail_('รายการนี้เป็นรายการยกเลิกอยู่แล้ว');
    if ((isTx ? ctx.m.voidedTx : ctx.m.voidedOut)[id]) fail_('รายการนี้ถูกยกเลิกไปแล้ว');
    var jobId = str_(isTx ? row.sewingJobId : row.jobId);
    var j = ctx.m.jobs[jobId];
    if (!j) fail_('ไม่พบงานของรายการนี้');
    var voidRow;
    if (isTx) voidRow = sewTxRow_(ctx, jobId, 'VOID', num_(row.quantity), ctx.now, { ref: id, reason: reason, remark: 'ยกเลิก ' + type });
    else voidRow = { jobId: jobId, entryDate: ctx.now, entryType: 'VOID', quantity: num_(row.quantity), refEntryId: id, reason: reason, remark: 'ยกเลิก ' + type,
      overAllocation: false, updatedBy: ctx.user, recordedAt: ctx.now, requestId: p.requestId || '', isDemo: false };
    var m2 = simulateModel_(ctx, isTx ? { sewtx: [voidRow] } : { outlog: [voidRow] });
    try { assertConsistent_(m2, [j.batchId]); } catch (e) { fail_('ยกเลิกไม่ได้: ' + e.message); }
    // ---------- เขียน ----------
    if (isTx) appendRows_('sewtx', assignTxIds_([voidRow]));
    else { voidRow.entryId = nextId_('OUT-', 6, idSet_('outlog')); appendRows_('outlog', [voidRow]); }
    var st = '';
    if (j.process === 'SEW' && m2.jobs[jobId]) st = reconcileSewStatus_(ctx, j, jobRowOrFail_(jobId), cloneSewQ_(m2.jobs[jobId].sq), ctx.now);
    logChange_('VOID', isTx ? 'SewingTx' : 'OutputLog', id, 'status', type + ' ' + num_(row.quantity), 'VOID', reason);
    return { message: 'ยกเลิกรายการ ' + id + ' แล้ว (ยอดคำนวณใหม่จาก Log อัตโนมัติ)' + (st ? ' · สถานะงาน → ' + (JOB_STATUS_TH[st] || st) : '') };
  });
}

/* ======================= แผนรับคืนงานเย็บภายนอก ======================= */

/** p = {jobId, expectedReturn, confirmedReturn, installments:[{date, qty, confirmed}], reason} */
function sfgSetReturnPlan(p) {
  return runAction_('RETURN_PLAN', p, function (ctx) {
    var j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (j.process !== 'SEW') fail_('แผนรับคืนใช้กับงานเย็บเท่านั้น');
    var sendDay = sendRefDay_(j, row);
    var inst = (p.installments || []).filter(function (x) { return x.date || num_(x.qty); });
    inst.forEach(function (x, i) {
      if (!x.date) fail_('งวดที่ ' + (i + 1) + ': กรุณาระบุวันนัดรับคืน');
      if (!(num_(x.qty) > 0)) fail_('งวดที่ ' + (i + 1) + ': จำนวนต้องมากกว่า 0');
      if (sendDay !== null && dayOf_(toLM_(pDate_(x.date))) < sendDay) fail_('งวดที่ ' + (i + 1) + ': วันนัดรับคืน ' + fmtDayTH_(dayOf_(toLM_(pDate_(x.date)))) + ' อยู่ก่อนวันส่งเย็บ ' + fmtDayTH_(sendDay));
    });
    var ch = {};
    if (p.expectedReturn !== undefined) ch.expectedReturnDate = pDate_(p.expectedReturn) || '';
    if (p.confirmedReturn !== undefined) ch.confirmedReturnDate = pDate_(p.confirmedReturn) || '';
    assertReturnAfterSend_(sendDay, ch.expectedReturnDate || null, ch.confirmedReturnDate || null);
    var tot = sum_(inst, function (x) { return x.qty; });
    if (inst.length && tot !== j.plannedQty) ctx.warnings.push('ผลรวมแผนรับคืน ' + fmtQty_(tot) + ' ไม่เท่าจำนวนตามแผน ' + fmtQty_(j.plannedQty));
    // ---------- เขียน ----------
    var old = readRows_('retplan').filter(function (r) { return str_(r.sewingJobId) === j.id; });
    var oldTxt = old.map(function (r) { return fmtDM_(dayOrNull_(r.plannedReturnDate)) + '×' + num_(r.plannedQty) + (str_(r.dateStatus) === 'CONFIRMED' ? '✓' : ''); }).join(', ');
    var existing = idSet_('retplan');
    var rows = inst.map(function (x, i) {
      return { planId: nextId_('RP-', 4, existing), sewingJobId: j.id, installmentNo: i + 1, plannedReturnDate: pDate_(x.date), plannedQty: num_(x.qty),
        dateStatus: x.confirmed ? 'CONFIRMED' : 'ESTIMATE', note: str_(x.note), updatedBy: ctx.user, updatedAt: ctx.now, isDemo: false };
    });
    // เขียนแผนใหม่ก่อนแล้วจึงลบแผนเดิม (อ้างด้วยรหัสงวด) — ถ้าล้มกลางทาง แผนเดิมยังอยู่ และคำขอจะถูกทำต่อให้ครบ
    if (rows.length) appendRows_('retplan', rows);
    if (old.length) deleteRows_('retplan', old);
    var newTxt = rows.map(function (r) { return fmtDM_(dayOrNull_(r.plannedReturnDate)) + '×' + r.plannedQty + (r.dateStatus === 'CONFIRMED' ? '✓' : ''); }).join(', ');
    if (oldTxt !== newTxt) logChange_('RETURN_PLAN', 'Job', j.id, 'Return Plan', oldTxt, newTxt, str_(p.reason));
    if (j.external && (ch.confirmedReturnDate || ch.expectedReturnDate)) ch.plannedEnd = ch.confirmedReturnDate || ch.expectedReturnDate;
    var changed = false;
    for (var k in ch) if (displayVal_(ch[k]) !== displayVal_(row[k])) changed = true;
    if (changed) {
      logDiff_('UPDATE_RETURN_DATE', 'Job', j.id, row, ch, str_(p.reason));
      ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
      updateRow_('jobs', row, ch);
    }
    return { message: 'บันทึกวันนัดรับคืน ' + j.id + ' แล้ว' + (rows.length ? ' (' + rows.length + ' งวด)' : '') };
  });
}


/* ===================== ActionsAdmin.gs ===================== */
/**
 * ActionsAdmin.gs — ทรัพยากร วันหยุด/วันลา ค่าตั้งระบบ และข้อมูลสำหรับฟอร์ม (Sidebar)
 */

/** เพิ่มช่าง/ทีม/เครื่อง/ผู้รับเย็บ (ตารางรองรับอัตโนมัติ ไม่ต้องแก้โค้ด) */
function sfgAddResource(p) {
  return runAction_('ADD_RESOURCE', p, function (ctx) {
    var name = str_(req_(p.name, 'ชื่อทรัพยากร'));
    var ext = str_(p.internalExternal) === 'External';
    var procs = (p.processes || []).map(function (x) { return str_(x).toUpperCase(); }).filter(function (x) { return !!PROCESS[x]; });
    if (ext) procs = ['SEW'];
    if (!procs.length) fail_('กรุณาเลือกขั้นตอนที่ทำได้อย่างน้อย 1 ขั้นตอน');
    var existing = idSet_('resources');
    var id = str_(p.resourceId);
    if (id) { if (existing[id]) fail_('รหัส ' + id + ' มีอยู่แล้ว'); }
    else id = nextId_(ext ? 'OUT-' : (procs[0] + '-'), 2, existing);
    var maxOrder = 0;
    ctx.m.resList.forEach(function (r) { maxOrder = Math.max(maxOrder, r.order < 900 ? r.order : 0); });
    var type = str_(p.resourceType) || (ext ? 'Subcontractor' : (procs[0] === 'CUT' ? 'Cutter' : procs[0] === 'QC' ? 'QC' : 'Sewer'));
    appendRows_('resources', [{
      resourceId: id, resourceName: name, resourceType: type, internalExternal: ext ? 'External' : 'Internal',
      processes: procs.join(','), workingCalendar: str_(p.calendar), active: true, displayOrder: num_(p.displayOrder) || (maxOrder + 1),
      contact: str_(p.contact), note: str_(p.note), isDemo: false
    }]);
    logChange_('ADD_RESOURCE', 'Resource', id, '', '', name + ' (' + procs.join(',') + (ext ? ', ภายนอก' : '') + ')', '');
    return { message: 'เพิ่ม ' + name + ' (' + id + ') แล้ว — ตารางจะแสดงคอลัมน์ใหม่หลังรีเฟรช', resourceId: id };
  });
}

/** บันทึกวันหยุด วันลา ช่วงไม่พร้อม หรือ OT */
function sfgAddAvailability(p) {
  return runAction_('ADD_AVAILABILITY', p, function (ctx) {
    var type = str_(p.type).toUpperCase();
    if (AVAIL_TYPES.indexOf(type) < 0) fail_('กรุณาเลือกประเภท');
    var resId = str_(p.resId) || 'ALL';
    if (resId !== 'ALL' && !ctx.m.res[resId]) fail_('ไม่พบทรัพยากร ' + resId);
    var from = pDate_(req_(p.dateFrom, 'วันที่เริ่ม'));
    var to = pDate_(p.dateTo) || from;
    if (toLM_(to) < toLM_(from)) fail_('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
    var tf = str_(p.timeFrom), tt = str_(p.timeTo);
    if ((tf && !tt) || (!tf && tt)) fail_('ระบุเวลาให้ครบทั้งเริ่มและสิ้นสุด (หรือเว้นว่างทั้งคู่ = ทั้งวัน)');
    if (tf && parseHHMM_(tt) <= parseHHMM_(tf)) fail_('เวลาสิ้นสุดต้องหลังเวลาเริ่ม');
    if (type === 'OVERTIME' && !tf) fail_('OT ต้องระบุช่วงเวลา');
    // ลา/ไม่พร้อม ชนะ OT เสมอ: เตือนเมื่อบันทึก OT ทับวันลา หรือบันทึกลาทับ OT ที่มีอยู่
    var dF = dayOf_(toLM_(from)), dT = dayOf_(toLM_(to));
    var tFm = tf ? parseHHMM_(tf) : 0, tTm = tt ? parseHHMM_(tt) : DAY_MIN;
    ctx.m.avail.forEach(function (a) {
      if (a.dayTo < dF || a.dayFrom > dT) return;
      var aF = a.tFrom === null ? 0 : a.tFrom, aT = (a.tFrom === null || a.tTo === null) ? DAY_MIN : a.tTo;
      if (!overlaps_(tFm, tTm, aF, aT)) return;
      var sameRes = resId === 'ALL' || a.resId === 'ALL' || a.resId === resId;
      if (!sameRes) return;
      if (type === 'OVERTIME' && (a.type === 'LEAVE' || a.type === 'UNAVAILABLE')) {
        ctx.warnings.push('OT นี้ทับช่วง' + (AVAIL_TH[a.type] || a.type) + ' (' + a.id + ' ' + fmtDM_(a.dayFrom) + ') — ระบบไม่นับ OT ช่วงที่ลา/ไม่พร้อม จนกว่าจะแก้หรือลบรายการ' + (AVAIL_TH[a.type] || a.type) + 'นั้น');
      }
      if ((type === 'LEAVE' || type === 'UNAVAILABLE') && a.type === 'OVERTIME') {
        ctx.warnings.push('ช่วงนี้มี OT (' + a.id + ' ' + fmtDM_(a.dayFrom) + ') — OT ที่ทับช่วง' + (AVAIL_TH[type] || type) + 'จะไม่ถูกนับเป็นเวลาทำงาน');
      }
    });
    var id = nextId_('AV-', 4, idSet_('availability'));
    appendRows_('availability', [{
      entryId: id, resourceId: resId, type: type, dateFrom: from, dateTo: to, timeFrom: tf, timeTo: tt,
      reason: str_(p.reason), createdBy: ctx.user, createdAt: ctx.now, isDemo: false
    }]);
    if (type !== 'OVERTIME') {
      var s = toLM_(from) + (tf ? parseHHMM_(tf) : 0), e = toLM_(to) + (tt ? parseHHMM_(tt) : DAY_MIN);
      var hit = ctx.m.jobList.filter(function (j) {
        return j.active && !j.external && j.s !== null && (resId === 'ALL' || j.resId === resId) && overlaps_(s, e, j.s, j.e);
      });
      if (hit.length) ctx.warnings.push('มีงานในช่วงนี้ ' + hit.length + ' งาน: ' + hit.slice(0, 6).map(function (j) { return j.id; }).join(', ') + ' — ควรเลื่อนแผน');
    }
    logChange_('ADD_AVAILABILITY', 'Availability', id, '', '', (AVAIL_TH[type] || type) + ' ' + resId + ' ' + fmtDM_(dayOf_(toLM_(from))) + (toLM_(to) !== toLM_(from) ? '–' + fmtDM_(dayOf_(toLM_(to))) : ''), str_(p.reason));
    return { message: 'บันทึก' + (AVAIL_TH[type] || type) + ' แล้ว (' + id + ')' };
  });
}

/** บันทึกค่าตั้งระบบ และเวลาทำงานของปฏิทินมาตรฐาน */
function sfgSaveSettings(p) {
  return runAction_('SAVE_SETTINGS', p, function (ctx) {
    var rows = readRows_('settings'), n = 0;
    var numeric = ['SLOT_MINUTES', 'LOAD_LOW_MAX', 'LOAD_NORMAL_MAX', 'LOAD_HIGH_MAX', 'RECOMMENDED_CAPACITY', 'RISK_DUE_DAYS', 'MATERIAL_ALERT_DAYS', 'INPUT_ALERT_DAYS', 'OUTSOURCE_DEFAULT_LEAD_DAYS'];
    var vals = p.values || {};
    if (vals.SLOT_MINUTES && [15, 30, 60].indexOf(num_(vals.SLOT_MINUTES)) < 0) fail_('ช่วงเวลาแสดงผลต้องเป็น 15, 30 หรือ 60 นาที');
    var lo = num_(vals.LOAD_LOW_MAX || ctx.data.settings.LOAD_LOW_MAX), no = num_(vals.LOAD_NORMAL_MAX || ctx.data.settings.LOAD_NORMAL_MAX), hi = num_(vals.LOAD_HIGH_MAX || ctx.data.settings.LOAD_HIGH_MAX);
    if (!(lo < no && no <= hi)) fail_('เกณฑ์ Load ต้องเรียงจากน้อยไปมาก (Low < Normal ≤ High)');
    rows.forEach(function (r) {
      var key = str_(r.key);
      if (vals[key] === undefined) return;
      var v = str_(vals[key]);
      if (numeric.indexOf(key) >= 0 && !(num_(v) >= 0 && v !== '')) fail_(key + ' ต้องเป็นตัวเลข');
      if ((key === 'DISPLAY_START' || key === 'DISPLAY_END') && parseHHMM_(v) === null) fail_(key + ' ต้องเป็นเวลา HH:MM');
      if (v === str_(r.value)) return;
      logChange_('SAVE_SETTINGS', 'Settings', key, 'Value', r.value, v, str_(p.reason));
      updateRow_('settings', r, { value: v });
      n++;
    });
    var cal = p.stdCalendar;
    if (cal && cal.days && cal.days.length) {
      var st = parseHHMM_(cal.start), en = parseHHMM_(cal.end), bs = parseHHMM_(cal.breakStart), be = parseHHMM_(cal.breakEnd);
      if (st === null || en === null || en <= st) fail_('เวลาเริ่ม–เลิกงานไม่ถูกต้อง');
      if ((bs === null) !== (be === null) || (bs !== null && (be <= bs || bs < st || be > en))) fail_('ช่วงพักต้องอยู่ภายในเวลางาน');
      var calId = setStr_(ctx.data.settings, 'DEFAULT_CALENDAR', 'STD');
      var old = readRows_('calendars').filter(function (r) { return str_(r.calendarId) === calId; });
      var oldTxt = old.map(function (r) { return r.weekday + ':' + str_(r.workStart) + '-' + str_(r.workEnd) + '/' + str_(r.breakStart) + '-' + str_(r.breakEnd); }).join(' ');
      var newRows = cal.days.map(num_).filter(function (d) { return d >= 1 && d <= 7; }).sort().map(function (d) {
        return { calendarId: calId, calendarName: (old[0] && str_(old[0].calendarName)) || 'ปฏิทินมาตรฐาน', weekday: d, workStart: fmtHHMM_(st), workEnd: fmtHHMM_(en),
          breakStart: bs === null ? '' : fmtHHMM_(bs), breakEnd: be === null ? '' : fmtHHMM_(be), break2Start: '', break2End: '', note: 'แก้ผ่านเมนูตั้งค่าระบบ' };
      });
      var newTxt = newRows.map(function (r) { return r.weekday + ':' + r.workStart + '-' + r.workEnd + '/' + r.breakStart + '-' + r.breakEnd; }).join(' ');
      if (newTxt !== oldTxt) {
        // แก้วันเดิม / เพิ่มวันใหม่ / ลบวันที่เลิกใช้ — ไม่ลบปฏิทินทั้งชุดก่อน (ปฏิทินไม่ว่างแม้ล้มกลางทาง)
        var byDay = {};
        old.forEach(function (r) { byDay[str_(r.weekday)] = r; });
        var keep = {};
        newRows.forEach(function (nr) {
          var cur = byDay[str_(nr.weekday)];
          keep[str_(nr.weekday)] = true;
          if (cur) updateRow_('calendars', cur, { calendarName: nr.calendarName, workStart: nr.workStart, workEnd: nr.workEnd, breakStart: nr.breakStart, breakEnd: nr.breakEnd, break2Start: '', break2End: '', note: nr.note });
          else appendRows_('calendars', [nr]);
        });
        var drop = old.filter(function (r) { return !keep[str_(r.weekday)]; });
        if (drop.length) deleteRows_('calendars', drop);
        logChange_('SAVE_SETTINGS', 'Calendar', calId, 'Working Time', oldTxt, newTxt, str_(p.reason));
        n++;
      }
    }
    return { message: n ? 'บันทึกค่าตั้งแล้ว ' + n + ' รายการ' : 'ไม่มีค่าที่เปลี่ยน' };
  });
}

/* ======================= ข้อมูลสำหรับฟอร์ม ======================= */

/** หา Job ID จากเซลล์/แถวที่เลือกอยู่ (ใช้เติมฟอร์มอัตโนมัติ) */
function selectedJobId_() {
  try {
    var sh = ss_().getActiveSheet(), rg = sh.getActiveRange();
    if (!rg) return '';
    var re = /JOB-\d{3,}/;
    var v = String(rg.getCell(1, 1).getDisplayValue());
    var m = re.exec(v);
    if (m) return m[0];
    var row = rg.getRow(), col = rg.getColumn(), name = sh.getName();
    if (row < 1) return '';
    if (name === SH.CUT || name === SH.SEW) {
      // ตารางเวลา: ไล่ขึ้นไปในบล็อกสีเดียวกันจนเจอหัวบล็อกที่มี Job ID
      var top = Math.max(1, row - 80), n = row - top + 1;
      var vals = sh.getRange(top, col, n, 1).getDisplayValues(), bgs = sh.getRange(top, col, n, 1).getBackgrounds();
      var mine = String(bgs[n - 1][0]).toLowerCase();
      if (mine && mine !== '#ffffff' && mine !== C.OFF.toLowerCase() && mine !== C.BREAK.toLowerCase()) {
        for (var k = n - 2; k >= 0; k--) {
          m = re.exec(vals[k][0]);
          if (m) return m[0];
          if (String(bgs[k][0]).toLowerCase() !== mine) break;
        }
      }
      // ตารางรายการใต้ตารางเวลา: Job ID อยู่คอลัมน์ B
      var b = String(sh.getRange(row, 2).getDisplayValue());
      m = /^JOB-\d{3,}$/.exec(b);
      return m ? m[0] : '';
    }
    var rowVals = sh.getRange(row, 1, 1, Math.min(Math.max(1, sh.getLastColumn()), 30)).getDisplayValues()[0];
    for (var i = 0; i < rowVals.length; i++) { m = re.exec(rowVals[i]); if (m) return m[0]; }
  } catch (e) { /* ignore */ }
  return '';
}

function jobLabel_(m, j) {
  var line = m.lines[j.lineId], o = m.orders[j.pdnId];
  return j.id + ' · ' + PROCESS_TH[j.process] + (j.step && j.process === 'SEW' ? '(' + j.step + ')' : '') + ' · ' + (o ? o.customer : '') +
    ' · ' + (line ? line.product : '') + ' ×' + fmtQty_(j.plannedQty) + ' · ' + (j.res ? j.res.name : 'ไม่ระบุช่าง') + ' · ' + (JOB_STATUS_TH[j.status] || j.status);
}

/** ข้อมูลตั้งต้นของ Sidebar */
function sfgGetContext(mode) {
  clearTableCache_();
  var data = loadData_(), m = buildModel_(data), lists = readLists_();
  var openOrders = m.orderList.filter(function (o) { return o.active; });
  var recentCut = m.nowLM - 14 * DAY_MIN;
  return {
    mode: mode || '', now: toInputDT_(nowDate_()), today: dayKey_(m.today), user: currentUser_(),
    slot: m.cfg.slot, leadDays: m.cfg.leadDays, selectedJobId: selectedJobId_(),
    lists: {
      customers: lists['Customers'] || [], productTypes: lists['Product Types'] || [], fabricTypes: lists['Fabric Types'] || [],
      units: lists['Units'] || [], steps: lists['Sewing Steps'] || [], blockReasons: lists['Block Reasons'] || [], resourceTypes: lists['Resource Types'] || []
    },
    resources: m.resList.map(function (r) { return { id: r.id, name: r.name, type: r.type, external: r.external, processes: r.processes, active: r.active, calId: r.calId }; }),
    orders: openOrders.map(function (o) {
      return {
        id: o.id, customer: o.customer, due: o.dueDay !== null ? dayKey_(o.dueDay) : '', status: o.status, priority: o.priority, soRef: o.soRef, remark: o.remark,
        lines: o.lines.map(function (l) {
          return {
            id: l.id, product: l.product, productType: l.productType, fabricType: l.fabricType, qty: l.qty, unit: l.unit, material: l.material,
            materialEta: l.materialEtaDay !== null ? dayKey_(l.materialEtaDay) : '', notes: l.notes, unbatched: l.unbatched,
            batches: l.batches.map(function (b) {
              return { id: b.id, qty: b.qty, cutPlanned: b.cutPlanned, sewPlanned: b.sewPlannedFirst, qcPlanned: b.qcPlanned, cutGood: b.cutGood, cutAvailable: b.cutAvailable };
            })
          };
        })
      };
    }),
    // งานเย็บที่ยังมีของค้าง (รวมงานที่ยกเลิก/ปิดไปแล้ว) ต้องเลือกได้เสมอ เพื่อบันทึกรับคืน/ผล QC/ปรับยอดสะสางของค้าง
    jobs: m.jobList.filter(function (j) { return j.active || (j.ae !== null && j.ae >= recentCut) || sewOpenQty_(j) > 0; })
      .map(function (j) { return { id: j.id, label: jobLabel_(m, j), process: j.process, status: j.status, batchId: j.batchId, resId: j.resId, external: j.external, active: j.active, open: sewOpenQty_(j) }; }),
    calendars: Object.keys(m.cal),
    settings: data.settings,
    stdCalendar: (function () {
      var c = m.cal[m.cfg.defaultCal], days = [], t = null;
      if (c) for (var d = 1; d <= 7; d++) if (c.days[d]) { days.push(d); t = t || c.days[d]; }
      return t ? { days: days, start: fmtHHMM_(t.start), end: fmtHHMM_(t.end), breakStart: t.breaks[0] ? fmtHHMM_(t.breaks[0][0]) : '', breakEnd: t.breaks[0] ? fmtHHMM_(t.breaks[0][1]) : '' } : null;
    })()
  };
}

/** รายละเอียดงานสำหรับการ์ดในฟอร์ม */
function sfgGetJobInfo(jobId) {
  clearTableCache_();
  var data = loadData_(), m = buildModel_(data);
  var j = m.jobs[str_(jobId)];
  if (!j) return { ok: false, message: 'ไม่พบงาน ' + jobId };
  var line = m.lines[j.lineId] || {}, o = m.orders[j.pdnId] || {}, b = m.batches[j.batchId] || {};
  var entries = j.txs.map(function (t) { return { id: t.id, when: t.lm !== null ? fmtLM_(t.lm) : '', type: SEWTX_TH[t.type] || t.type, qty: t.qty }; })
    .concat(j.outs.map(function (t) { return { id: t.id, when: t.lm !== null ? fmtLM_(t.lm) : '', type: OUTPUT_TH[t.type] || t.type, qty: t.qty }; }));
  var qcTargets = [];
  if (j.process === 'QC') {
    (b.sewJobs || []).forEach(function (s) { if (s.isFinal && s.sq.awaitingQC > 0) qcTargets.push({ id: s.id, label: s.id + ' · ' + (s.res ? s.res.name : '') + ' · รอตรวจ ' + fmtQty_(s.sq.awaitingQC), awaiting: s.sq.awaitingQC }); });
  }
  return {
    ok: true, id: j.id, label: jobLabel_(m, j), process: j.process, processTh: PROCESS_TH[j.process], status: j.status, statusTh: JOB_STATUS_TH[j.dispStatus] || j.status,
    sewStatus: j.sewStatus ? (SEW_STATUS_TH[j.sewStatus] || j.sewStatus) : '', pdnId: j.pdnId, customer: o.customer || '', product: line.product || '',
    spec: line.spec || '', size: line.size || '', unit: line.unit || '', batchId: j.batchId, batchQty: b.qty || 0, step: j.step,
    resId: j.resId, resName: j.res ? j.res.name : '', external: j.external, predId: j.predId,
    plannedStart: j.s !== null ? toInputDT_(fromLM_(j.s)) : '', plannedEnd: j.e !== null ? toInputDT_(fromLM_(j.e)) : '',
    baseline: (j.bs !== null ? fmtLM_(j.bs) : '') + (j.be !== null ? ' – ' + fmtLM_(j.be) : ''), revision: j.rev,
    actualStart: j.as !== null ? fmtLM_(j.as) : '', actualEnd: j.ae !== null ? fmtLM_(j.ae) : '',
    plannedQty: j.plannedQty, completedQty: j.completedQty, rejectedQty: j.rejectedQty,
    sq: j.process === 'SEW' ? j.sq : null, availableInput: j.availableInput || 0, isFinal: j.isFinal !== false,
    expectedReturn: j.expRetDay !== null ? dayKey_(j.expRetDay) : '', confirmedReturn: j.confRetDay !== null ? dayKey_(j.confRetDay) : '',
    installments: j.process === 'SEW' ? installments_(m, j).map(function (x) { return { date: x.day !== null ? dayKey_(x.day) : '', qty: x.qty, confirmed: x.confirmed, received: x.received }; }) : [],
    qcTargets: qcTargets, flags: j.flags.map(function (f) { return { th: f.th, detail: f.detail, sev: f.sev }; }),
    blockedReason: j.blockedReason, issueOwner: j.issueOwner, corrective: j.corrective,
    revised: j.revisedLM !== null ? toInputDT_(fromLM_(j.revisedLM)) : '', entries: entries.slice(-10).reverse()
  };
}

/** เสนอเวลาสิ้นสุดจากเวลามาตรฐาน (หรือเวลาที่ผู้วางแผนประมาณ) โดยเดินตามปฏิทินของช่าง */
function sfgSuggestEnd(p) {
  clearTableCache_();
  var data = loadData_(), m = buildModel_(data);
  var b = m.batches[str_(p.batchId)], line = b ? m.lines[b.lineId] : null;
  var startLM = toLM_(parseLocalDateTime_(p.start));
  if (startLM === null) return { ok: false, message: 'กรุณาระบุเวลาเริ่ม' };
  var minutes = num_(p.minutes), std = null, isEstimate = true, source = 'เวลาที่ผู้วางแผนประมาณ';
  if (!(minutes > 0)) {
    std = line ? findStandard_(m, line.productType, line.fabricType, str_(p.process).toUpperCase()) : null;
    if (!std) return { ok: false, message: 'ไม่พบเวลามาตรฐานของสินค้านี้ — กรุณากรอกเวลาประมาณ (นาที)' };
    minutes = standardMinutes_(std, p.qty);
    isEstimate = std.isEstimate;
    source = 'เวลามาตรฐาน ' + std.id + ' (เตรียม ' + std.setupMinutes + ' นาที + ' + std.minutesPerPiece + ' นาที/ชิ้น)' + (std.isEstimate ? ' — ค่าประมาณ' : '');
  }
  var endLM = addWorkingMinutes_(m, str_(p.resId), startLM, minutes);
  if (endLM === null) {
    var rn = m.res[str_(p.resId)] ? m.res[str_(p.resId)].name : str_(p.resId);
    return { ok: false, minutes: minutes, message: 'ไม่พบเวลาทำงานพอ ' + minutes + ' นาที ภายใน ' + WORK_SEARCH_DAYS + ' วันนับจากเวลาเริ่ม — ' + rn +
      ' ลา/ไม่พร้อม หรือไม่มีวันทำงานในช่วงนี้ เลือกช่างอื่น หรือตรวจวันลา/ปฏิทิน (ระบบไม่เสนอเวลาจบ)' };
  }
  return { ok: true, minutes: minutes, end: toInputDT_(fromLM_(endLM)), isEstimate: isEstimate, source: source };
}


/* ===================== ViewCommon.gs ===================== */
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


/* ===================== ViewSchedule.gs ===================== */
/**
 * ViewSchedule.gs — TAB 01 ตารางตัด และ TAB 02 ตารางเย็บ (ภายใน: รายวัน/รายสัปดาห์ + ภายนอก)
 * ตารางแบบ Resource Schedule: แนวตั้ง = เวลา, แนวนอน = ช่าง/ทรัพยากร
 * งานต่อเนื่องแสดงเป็นบล็อกสีเดียวกันหลายช่อง (หัวบล็อกสีเข้ม + ตัวบล็อกสีอ่อน) โดยไม่ต้อง Merge
 */

var GRID_COL_W = 172;

/** งานที่ใช้ทรัพยากรในวันนั้น (ใช้ช่วงเวลาจริงของงานที่เสร็จแล้ว — ตรงกับกำลังการผลิตและการตรวจเวลาซ้อน) */
function onDayOcc_(j, base) {
  return j.status !== JS.CANCELLED && !j.external && j.os !== null && j.oe !== null && j.oe > j.os && overlaps_(j.os, j.oe, base, base + DAY_MIN);
}

/** คอลัมน์ทรัพยากรของตารางรายวัน */
function scheduleColumns_(m, day, focus, filterRes) {
  var base = day * DAY_MIN, cols = [];
  var onDay = function (j) { return onDayOcc_(j, base); };
  m.resList.forEach(function (r) {
    if (r.external || (filterRes && filterRes !== r.id)) return;
    var mine = (m.jobsByRes[r.id] || []).filter(onDay);
    var capable = r.active && r.processes.indexOf(focus) >= 0;
    var hasFocusJob = mine.some(function (j) { return j.process === focus; });
    if (capable || hasFocusJob) cols.push({ resId: r.id, name: r.name, res: r, jobs: mine });
  });
  if (!filterRes) {
    var un = m.jobList.filter(function (j) { return !j.resId && j.process === focus && onDay(j); });
    if (un.length) cols.push({ resId: '', name: 'ยังไม่กำหนดช่าง', res: null, jobs: un });
    var unknown = m.jobList.filter(function (j) { return j.resId && !m.res[j.resId] && j.process === focus && onDay(j); });
    groupByKeys_(unknown, 'resId').forEach(function (g) { cols.push({ resId: g.key, name: g.key + ' (ไม่พบใน Resource Master)', res: null, jobs: g.items }); });
  }
  return cols;
}

function groupByKeys_(arr, key) {
  var g = groupBy_(arr, key), out = [];
  for (var k in g) out.push({ key: k, items: g[k] });
  return out;
}

/** ข้อความช่วงเวลาของงานในวันที่แสดง (งานเสร็จแล้วแสดงเวลาจริง) */
function timeRangeText_(j, day) {
  var base = day * DAY_MIN;
  var sTxt = j.os < base ? fmtLM_(j.os) : fmtHHMM_(minOfDay_(j.os));
  var eTxt = j.oe > base + DAY_MIN ? fmtLM_(j.oe) : fmtHHMM_(minOfDay_(j.oe));
  return sTxt + '–' + eTxt + (j.status === JS.COMPLETED && j.ae !== null ? ' (เวลาจริง)' : '');
}

/** ข้อความในบล็อกงาน แบ่งตามจำนวนช่องที่มี */
function blockLines_(m, j, focus, runLen, cont, day, offcal) {
  var icon = { 'Planned': '○', 'In Progress': '▶', 'Completed': '✓', 'Blocked': '■', 'Waiting Material': '◷', 'Cancelled': '✕' }[j.dispStatus] || '○';
  var proc = j.process !== focus ? '[' + PROCESS_TH[j.process] + '] ' : '';
  var head = (offcal ? '⚠ ' : '') + (cont ? '↳ ' : icon + ' ') + proc + j.id + ' · ' + j.pdnId;
  var lines = [head, customerText_(m, j),
    productText_(m, j) + ' ×' + fmtQty_(j.plannedQty) + ' ' + unitText_(m, j) + (j.process === 'SEW' && j.step && j.step !== 'เย็บครบทุกขั้นตอน' ? ' · ' + j.step : ''),
    timeRangeText_(j, day) + ' · ' + (JOB_STATUS_TH[j.dispStatus] || j.dispStatus).replace(/^\S+\s/, '') + (j.timeEstimate ? ' (เวลาประมาณ)' : '')];
  if (j.process !== 'SEW' && j.completedQty > 0 && j.active) lines[3] += ' · ทำได้ ' + fmtQty_(j.completedQty);
  if (j.process === 'SEW' && j.sq.sent > 0) lines[3] += ' · รับคืน ' + fmtQty_(j.sq.received) + '/' + fmtQty_(j.sq.sent);
  var ft = flagText_(j, 2);
  if (offcal && !ft) ft = '⚠ นอกปฏิทินทำงาน';
  if (ft) lines.splice(3, 0, ft); // ลำดับ: งาน · ลูกค้า · สินค้า · ธงเตือน · เวลา/สถานะ
  if (runLen >= lines.length) return { lines: lines, flagLine: ft ? 3 : -1 };
  if (runLen === 1) return { lines: [lines[0] + ' · ' + lines[1].replace(' (DEMO)', '') + ' · ' + lines[2]], flagLine: -1 };
  var out = lines.slice(0, runLen - 1);
  out.push(lines.slice(runLen - 1).join(' · '));
  return { lines: out, flagLine: ft && runLen - 1 <= 3 ? runLen - 1 : -1 };
}

/**
 * วาดตารางรายวัน — ใช้ข้อมูลชุดเดียวกับส่วนคำนวณ:
 *  - ตำแหน่งงาน = ช่วงเวลาที่ใช้ทรัพยากรจริง (งานเสร็จแล้วใช้เวลาจริง)
 *  - ช่อง "⚠ ซ้อน" แสดงเฉพาะคู่ที่ส่วนคำนวณตรวจพบว่าซ้อนจริง
 *  - ช่วงพัก/วันหยุด/วันลา/นอกเวลา แสดงเป็นเวลาไม่ทำงาน (พร้อมหมายเหตุว่างานใดคร่อมอยู่) ไม่ระบายเป็นเวลาทำงาน
 *  - งานที่วางทั้งหมดอยู่นอกปฏิทิน (เช่น ทั้งงานอยู่ในวันหยุด) ยังมองเห็นเป็นบล็อกสีเตือน
 * @return {number} แถวถัดไปที่ว่าง
 */
function drawDayGrid_(cv, m, top, day, slot, cols, focus) {
  var base = day * DAY_MIN;
  var st = m.cfg.displayStart, en = m.cfg.displayEnd;
  cols.forEach(function (c) {
    var prof = dayProfile_(m, c.resId, day);
    prof.windows.forEach(function (w) { st = Math.min(st, w[0] - base); en = Math.max(en, w[1] - base); });
    c.jobs.forEach(function (j) {
      if (bookedMinutesOnDay_(m, c.resId, j.os, j.oe, day) > 0 || hasFlag_(j, 'OFF_CAL')) {
        st = Math.min(st, Math.max(0, j.os - base)); en = Math.max(en, Math.min(DAY_MIN, j.oe - base));
      }
    });
  });
  st = Math.max(0, Math.floor(st / slot) * slot);
  en = Math.min(DAY_MIN, Math.ceil(en / slot) * slot);
  var nSlots = Math.max(1, (en - st) / slot);
  var isToday = day === m.today;

  // หัวตาราง + สรุปชั่วโมงรายคน
  cv.set(top, 1, 'เวลา', ST.th);
  var sumLabels = ['พร้อมทำงาน (ชม.)', 'จองแล้ว (ชม.)', 'คงเหลือ (ชม.)', 'ใช้กำลังการผลิต', isToday ? 'งานตอนนี้ / ถัดไป' : 'งานแรกของวัน'];
  for (var s = 0; s < sumLabels.length; s++) cv.set(top + 1 + s, 1, sumLabels[s], { fc: C.MUTED, fs: 8, b: true, bg: C.LIGHT, wrap: 'WRAP' });
  cols.forEach(function (c, ci) {
    var col = 2 + ci;
    cv.set(top, col, c.name + (c.resId ? '\n' + c.resId + (c.res && c.res.processes.length > 1 ? ' · ' + c.res.processes.join('+') : '') : ''), ST.th);
    cv.widths[col] = GRID_COL_W;
    if (c.res) {
      var cap = capacityDay_(m, c.resId, day);
      cv.set(top + 1, col, fmtHours_(cap.avail), ST.tdc);
      cv.set(top + 2, col, fmtHours_(cap.planned), ST.tdc);
      cv.set(top + 3, col, fmtHours_(cap.remaining), { fs: 9, ha: 'center', fc: cap.remaining < 0 ? C.RED : C.TEXT, b: cap.remaining < 0 });
      cv.set(top + 4, col, (cap.avail > 0 ? fmtPct_(cap.util) : (cap.planned > 0 ? 'ไม่มีเวลาทำงาน' : '–')) + ' · ' + cap.level.th + (cap.conflicts ? ' · ⚠ซ้อน ' + cap.conflicts : ''),
        { fs: 9, ha: 'center', bg: cap.level.tint, fc: cap.level.font, b: true });
    } else {
      for (var z = 1; z <= 4; z++) cv.set(top + z, col, '–', ST.tdc);
    }
    var sorted = c.jobs.slice().sort(function (a, b) { return a.os - b.os; });
    var txt = '–';
    if (isToday) {
      var cur = sorted.filter(function (j) { return j.os <= m.nowLM && m.nowLM < j.oe && j.active; })[0];
      var nxt = sorted.filter(function (j) { return j.os > m.nowLM && j.active; })[0];
      txt = (cur ? '▶ ' + cur.id : 'ว่าง') + ' / ' + (nxt ? nxt.id + ' ' + fmtHHMM_(minOfDay_(nxt.os)) : '–');
    } else if (sorted.length) txt = sorted[0].id + ' ' + fmtHHMM_(minOfDay_(Math.max(sorted[0].os, base)));
    cv.set(top + 5, col, txt, { fs: 8, ha: 'center', wrap: 'WRAP' });
  });
  cv.heights[top] = 38;
  var g0 = top + 6;

  // คู่ที่ซ้อนจริงตามส่วนคำนวณ
  var pairKey = function (a, b) { return a < b ? a + '|' + b : b + '|' + a; };
  var cpairs = {};
  m.conflictPairs.forEach(function (p) { cpairs[pairKey(p.a, p.b)] = p; });

  // ช่องเวลา
  for (var k = 0; k < nSlots; k++) {
    var mins = st + k * slot;
    cv.set(g0 + k, 1, fmtHHMM_(mins), { fs: 9, ha: 'center', fc: mins % 60 === 0 ? C.TEXT : C.MUTED, b: mins % 60 === 0, bg: C.LIGHT });
  }
  cols.forEach(function (c, ci) {
    var col = 2 + ci, prof = dayProfile_(m, c.resId, day);
    var tpl = prof.template;
    var workToday = {};
    c.jobs.forEach(function (j) { workToday[j.id] = bookedMinutesOnDay_(m, c.resId, j.os, j.oe, day) > 0; });
    var slots = [];
    for (var k2 = 0; k2 < nSlots; k2++) {
      var a = base + st + k2 * slot, b = a + slot;
      var list = c.jobs.filter(function (j) { return overlaps_(j.os, j.oe, a, b); });
      var slotWork = ivOverlap_(a, b, prof.windows) > 0;
      var conflict = null;
      for (var x = 0; x < list.length && !conflict; x++) for (var y = x + 1; y < list.length; y++) {
        var cp = cpairs[pairKey(list[x].id, list[y].id)];
        if (!cp || cp.s === null) continue;
        // เตือนซ้อนเฉพาะช่วงที่สองงานทับกัน “ในเวลาทำงานจริง” ของช่องนี้ — ช่วงพัก/วันหยุดที่อยู่กลางคู่ซ้อนยังแสดงเป็นพัก
        var lo = Math.max(a, list[x].os, list[y].os, cp.s), hi = Math.min(b, list[x].oe, list[y].oe, cp.e);
        if (hi > lo && ivOverlap_(lo, hi, prof.windows) > 0) { conflict = [list[x], list[y]]; break; }
      }
      if (conflict) { slots.push({ type: 'conflict', jobs: conflict }); continue; }
      var shown = list.filter(function (j) { return slotWork || (!workToday[j.id] && hasFlag_(j, 'OFF_CAL')); });
      if (shown.length) {
        var best = null, bestKey = null;
        shown.forEach(function (j) {
          var ov = Math.min(j.oe, b) - Math.max(j.os, a);
          var key = (j.active ? 1 : 0) * 100000 + ov;
          if (bestKey === null || key > bestKey) { best = j; bestKey = key; }
        });
        slots.push({ type: 'job', job: best, others: shown.filter(function (j) { return j !== best; }), offcal: !slotWork });
        continue;
      }
      var note = list.map(function (j) { return (hasFlag_(j, 'OFF_CAL') ? '⚠ ' : '↕ ') + j.id; }).join(', ');
      var warn = list.some(function (j) { return hasFlag_(j, 'OFF_CAL'); });
      if (c.res && c.res.external) { slots.push({ type: 'off', note: note, warn: warn }); continue; }
      if (slotWork) {
        var inTpl = tpl && a >= base + tpl.start && b <= base + tpl.end;
        slots.push({ type: 'free', ot: !inTpl });
        continue;
      }
      var blk = prof.blocks.filter(function (bk) { return overlaps_(a, b, bk.s, bk.e); })[0];
      if (blk) { slots.push({ type: 'block', label: AVAIL_TH[blk.type] || blk.type, reason: blk.reason, note: note, warn: warn }); continue; }
      if (ivOverlap_(a, b, prof.breaks) > 0) { slots.push({ type: 'break', note: note, warn: warn }); continue; }
      slots.push({ type: 'off', note: note, warn: warn });
    }
    // วาดตาม run (ช่องติดกันของงานเดียวกันและชนิดเดียวกัน)
    var seenJob = {};
    for (var i = 0; i < slots.length;) {
      var sl = slots[i], r = g0 + i;
      if (sl.type === 'job') {
        var j = sl.job, len = 1;
        while (i + len < slots.length && slots[i + len].type === 'job' && slots[i + len].job === j && slots[i + len].offcal === sl.offcal) len++;
        var cont = !!seenJob[j.id] || j.os < base + st + i * slot - 1;
        seenJob[j.id] = true;
        var colr = sl.offcal ? STATUS_COLOR['Blocked'] : statusColor_(j);
        var bl = blockLines_(m, j, focus, len, cont, day, sl.offcal);
        for (var q = 0; q < len; q++) {
          var isHead = q === 0;
          var txt2 = q < bl.lines.length ? bl.lines[q] : '';
          var stl = isHead ? { bg: colr.head, fc: C.WHITE, b: true, fs: 9 } : { bg: colr.body, fc: colr.font, fs: 9 };
          if (q === bl.flagLine && !isHead) { stl.fc = hasRed_(j) ? C.RED : '#B45309'; stl.b = true; }
          if (q === len - 1 && sl.others && sl.others.length && !isHead) txt2 = (txt2 ? txt2 + ' · ' : '') + '↓ ' + sl.others.map(function (o) { return o.id + ' ' + fmtHHMM_(minOfDay_(o.os)); }).join(', ');
          cv.set(r + q, col, txt2, stl);
        }
        if (len === 1 && sl.others && sl.others.length) cv.set(r, col, bl.lines.join(' · ') + ' | ต่อด้วย ' + sl.others.map(function (o) { return o.id; }).join(', '), { bg: colr.head, fc: C.WHITE, b: true, fs: 8 });
        i += len;
        continue;
      }
      var noteTxt = sl.note ? ' · ' + sl.note : '';
      var noteFc = sl.warn ? '#B45309' : C.MUTED;
      if (sl.type === 'conflict') {
        var ids = sl.jobs.map(function (x) { return x.id; }).join(' / ');
        cv.set(r, col, '⚠ ซ้อน: ' + ids, { bg: '#FECACA', fc: '#7F1D1D', b: true, fs: 9 });
        sl.jobs.forEach(function (x) { seenJob[x.id] = true; });
      } else if (sl.type === 'free') {
        cv.set(r, col, m.cfg.showFree ? (sl.ot ? 'ว่าง (OT)' : 'ว่าง') : '', { fc: '#94A3B8', fs: 8, ha: 'center', bg: sl.ot ? '#F0F9FF' : C.WHITE });
      } else if (sl.type === 'break') {
        cv.set(r, col, 'พัก' + noteTxt, { bg: C.BREAK, fc: sl.note ? noteFc : C.MUTED, fs: 8, ha: 'center', b: !!sl.warn });
      } else if (sl.type === 'block') {
        cv.set(r, col, sl.label + (sl.reason ? ' · ' + sl.reason : '') + noteTxt, { bg: C.LEAVE, fc: sl.warn ? C.RED : '#92400E', fs: 8, ha: 'center', b: !!sl.warn });
      } else {
        cv.set(r, col, sl.note ? 'นอกเวลา' + noteTxt : '', { bg: C.OFF, fc: noteFc, fs: 8, ha: 'center', b: !!sl.warn });
      }
      i++;
    }
  });
  if (!cols.length) cv.set(g0, 2, 'ไม่มีทรัพยากรที่ตรงกับตัวกรอง — เพิ่มได้ที่เมนู ตั้งค่าระบบ > เพิ่มช่าง/ผู้รับเย็บ', ST.muted);
  cv.border(top, 1, g0 + nSlots - 1, 1 + Math.max(1, cols.length), C.LINE);
  return g0 + nSlots + 1;
}

/** รายการงานแบบตาราง (ใช้ใต้ตารางเวลา) */
function drawJobList_(cv, m, r, title, jobs, focus, width) {
  r = sectionTitle_(cv, r, width, title);
  var headers = ['เวลา', 'Job ID', 'PDN', 'ลูกค้า', 'สินค้า', 'ขั้นตอน', 'จำนวน', 'ผู้รับผิดชอบ', 'สถานะ', 'ธงเตือน / รายละเอียด'];
  r = tableHeader_(cv, r, 1, headers);
  if (!jobs.length) { cv.set(r, 1, 'ไม่มีงาน', ST.muted); return r + 2; }
  jobs.forEach(function (j, i) {
    var colr = statusColor_(j);
    var ls = listStart_(j), le = listEnd_(j);
    var timeTxt = ls !== null ? fmtHHMM_(minOfDay_(ls)) + '–' + fmtHHMM_(minOfDay_(le)) + (dayOf_(le) !== dayOf_(ls) ? ' (' + fmtDM_(dayOf_(le)) + ')' : '') + (j.status === JS.COMPLETED && j.ae !== null ? ' จริง' : '') : 'ไม่กำหนดเวลา';
    var qty = fmtQty_(j.plannedQty) + ' ' + unitText_(m, j) + (j.process === 'SEW' ? (j.sq.sent ? ' (รับคืน ' + fmtQty_(j.sq.received) + ')' : '') : (j.completedQty ? ' (ทำได้ ' + fmtQty_(j.completedQty) + ')' : ''));
    cv.row(r, 1, [timeTxt, j.id, j.pdnId, customerText_(m, j), productText_(m, j), PROCESS_TH[j.process] + (j.process === 'SEW' && j.step ? ' · ' + j.step : ''), qty,
      resLabel_(m, j.resId), JOB_STATUS_TH[j.dispStatus] || j.dispStatus, flagDetail_(j).replace(/\n/g, ' | ')], ST.td);
    zebra_(cv, r, 1, 10, i);
    cv.set(r, 9, JOB_STATUS_TH[j.dispStatus] || j.dispStatus, { bg: colr.body, fc: colr.font, b: true, fs: 9, ha: 'center' });
    if (j.flags.length) cv.cell(r, 10).fc = hasRed_(j) ? C.RED : '#B45309';
    cv.cell(r, 10).wrap = 'OVERFLOW';
    r++;
  });
  return r + 1;
}

function jobsOnDay_(m, day, focus, filterRes) {
  var base = day * DAY_MIN;
  return m.jobList.filter(function (j) {
    // แสดงงานยกเลิกด้วย (เพื่อดูประวัติ) โดยใช้เวลาตามแผน
    var s = j.status === JS.CANCELLED ? j.s : j.os, e = j.status === JS.CANCELLED ? j.e : j.oe;
    return j.process === focus && !j.external && s !== null && e !== null && overlaps_(s, e, base, base + DAY_MIN) && (!filterRes || j.resId === filterRes);
  }).sort(function (a, b) { return listStart_(a) - listStart_(b) || (a.resId < b.resId ? -1 : 1); });
}

/** เวลาเริ่ม/จบสำหรับรายการ: งานยกเลิกใช้แผน, งานอื่นใช้ช่วงเวลาที่ใช้ทรัพยากรจริง */
function listStart_(j) { return j.status === JS.CANCELLED ? j.s : j.os; }
function listEnd_(j) { return j.status === JS.CANCELLED ? j.e : j.oe; }

/* ======================= TAB 01 ตารางตัด ======================= */

function renderCuttingView_(sh, m) {
  var cv = new Canvas_();
  cv.focus = 'CUT';
  var ctl = readControls_(sh, SH.CUT, m);
  var day = ctl.date, slot = ctl.slot;
  var cols = scheduleColumns_(m, day, 'CUT', ctl.resource);
  var width = Math.max(10, cols.length + 1);
  var r = drawHeader_(cv, SH.CUT, '✂ ตารางงานตัด (Cutting Schedule) — ' + fmtDayTH_(day, { weekday: true }) + (day === m.today ? ' (วันนี้)' : ''),
    'ดึงจากงานผลิต (Production Jobs) อัตโนมัติ — เปลี่ยนวันที่/ช่วงเวลา/ช่างในช่องสีฟ้า แล้วตารางจะวาดใหม่ · บันทึกงานผ่านเมนู SFG Production', ctl, width);
  cv.widths[1] = 84;
  r = drawDayGrid_(cv, m, r, day, slot, cols, 'CUT');
  var todays = jobsOnDay_(m, day, 'CUT', ctl.resource);
  r = drawJobList_(cv, m, r, '📋 รายการงานตัด ' + fmtDayTH_(day, { weekday: true }) + ' (' + todays.length + ' งาน)', todays, 'CUT', width);
  var nd = nextCompanyWorkday_(m, day);
  var nexts = jobsOnDay_(m, nd, 'CUT', ctl.resource);
  r = drawJobList_(cv, m, r, '📅 งานตัดวันทำงานถัดไป ' + fmtDayTH_(nd, { weekday: true }) + ' (' + nexts.length + ' งาน)', nexts, 'CUT', width);
  r = drawUnscheduled_(cv, m, r, 'CUT', width);
  for (var c = cols.length + 2; c <= width; c++) cv.widths[c] = c === 10 ? 320 : 120;
  if (cols.length + 1 >= 10) cv.widths[10] = Math.max(cv.widths[10] || 0, GRID_COL_W);
  cv.freezeRows = 5 + 1; cv.freezeCols = 1;
  cv.flush(sh);
}

/** งานที่ยังไม่กำหนดเวลา (ไม่ขึ้นในตาราง) */
function drawUnscheduled_(cv, m, r, focus, width) {
  var list = m.jobList.filter(function (j) { return j.active && j.process === focus && !j.external && (j.s === null || j.e === null); });
  if (!list.length) return r;
  r = sectionTitle_(cv, r, width, '⏳ งาน' + PROCESS_TH[focus] + 'ที่ยังไม่กำหนดเวลา (' + list.length + ')');
  r = tableHeader_(cv, r, 1, ['Job ID', 'PDN', 'ลูกค้า', 'สินค้า', 'จำนวน', 'ผู้รับผิดชอบ', 'สถานะ']);
  list.forEach(function (j) {
    cv.row(r++, 1, [j.id, j.pdnId, customerText_(m, j), productText_(m, j), fmtQty_(j.plannedQty), resLabel_(m, j.resId), JOB_STATUS_TH[j.dispStatus] || j.status], ST.td);
  });
  return r + 1;
}

/* ======================= TAB 02 ตารางเย็บ ======================= */

function renderSewingView_(sh, m) {
  var cv = new Canvas_();
  cv.focus = 'SEW';
  var ctl = readControls_(sh, SH.SEW, m);
  var weekly = ctl.mode === 'รายสัปดาห์';
  var day = ctl.date, slot = ctl.slot;
  var ws = weekStart_(day);
  var cols = weekly ? [] : scheduleColumns_(m, day, 'SEW', ctl.resource);
  var width = Math.max(18, cols.length + 1, weekly ? 9 : 0);
  var title = weekly ? '🧵 ตารางเย็บรายสัปดาห์ — ' + fmtDayTH_(ws) + ' ถึง ' + fmtDayTH_(ws + 6) : '🧵 ตารางเย็บรายวัน (Sewing Schedule) — ' + fmtDayTH_(day, { weekday: true }) + (day === m.today ? ' (วันนี้)' : '');
  var r = drawHeader_(cv, SH.SEW, title, 'ส่วน A = งานเย็บภายใน (ตามช่าง/ทีม) · ส่วน B = งานเย็บภายนอก (ตามผู้รับเย็บ) — ทั้งสองส่วนใช้ข้อมูลจาก Production Jobs และ Sewing Transactions', ctl, width);
  r = sectionTitle_(cv, r, width, 'A. งานเย็บภายใน' + (weekly ? ' (รายสัปดาห์)' : ' (รายวัน · ช่องละ ' + slot + ' นาที)'));
  if (weekly) {
    cv.widths[1] = 150;
    r = drawSewWeek_(cv, m, r, ws, ctl.resource, width);
  } else {
    cv.widths[1] = 84;
    r = drawDayGrid_(cv, m, r, day, slot, cols, 'SEW');
    var todays = jobsOnDay_(m, day, 'SEW', ctl.resource);
    r = drawJobList_(cv, m, r, '📋 รายการงานเย็บภายใน ' + fmtDayTH_(day, { weekday: true }) + ' (' + todays.length + ' งาน)', todays, 'SEW', width);
    var nd = nextCompanyWorkday_(m, day);
    r = drawJobList_(cv, m, r, '📅 งานเย็บภายในวันทำงานถัดไป ' + fmtDayTH_(nd, { weekday: true }), jobsOnDay_(m, nd, 'SEW', ctl.resource), 'SEW', width);
    r = drawUnscheduled_(cv, m, r, 'SEW', width);
  }
  var from = weekly ? ws : day, to = weekly ? ws + 6 : day;
  r = drawOutsource_(cv, m, r + 1, width, from, to, ctl.resource);
  for (var c = 2; c <= width; c++) if (!cv.widths[c]) cv.widths[c] = weekly ? 150 : 118;
  cv.freezeRows = weekly ? 0 : 7; cv.freezeCols = 1;
  cv.flush(sh);
}

/** ตารางเย็บภายในรายสัปดาห์: แถว = ช่าง/ทีม, คอลัมน์ = วัน */
function drawSewWeek_(cv, m, r, ws, filterRes, width) {
  var hdr = ['ช่าง/ทีมเย็บ'];
  for (var d = 0; d < 7; d++) hdr.push(TH_DAYS_FULL[isoWeekday_(ws + d)] + ' ' + fmtDM_(ws + d));
  hdr.push('รวมสัปดาห์');
  r = tableHeader_(cv, r, 1, hdr);
  for (var w = 2; w <= 9; w++) cv.widths[w] = 150;
  var resList = m.resList.filter(function (x) {
    if (x.external || (filterRes && x.id !== filterRes)) return false;
    var has = (m.jobsByRes[x.id] || []).some(function (j) { return j.process === 'SEW' && j.os !== null && overlaps_(j.os, j.oe, ws * DAY_MIN, (ws + 7) * DAY_MIN); });
    return (x.active && x.processes.indexOf('SEW') >= 0) || has;
  });
  resList.forEach(function (res) {
    var maxLines = 2;
    cv.set(r, 1, res.name + '\n' + res.id, { b: true, fs: 9, wrap: 'WRAP', bg: C.LIGHT });
    var tot = capacityRange_(m, res.id, ws, ws + 6);
    for (var d2 = 0; d2 < 7; d2++) {
      var c = tot.days[d2], day = ws + d2;
      var jobs = c.jobs.slice().sort(function (a, b) { return a.os - b.os; });
      var lines = [];
      if (c.avail === 0 && !jobs.length) { cv.set(r, 2 + d2, dayProfile_(m, res.id, day).blocks.length ? AVAIL_TH[dayProfile_(m, res.id, day).blocks[0].type] : 'หยุด', { bg: C.OFF, fc: C.MUTED, fs: 8, ha: 'center' }); continue; }
      lines.push(fmtHours_(c.planned) + '/' + fmtHours_(c.avail) + ' ชม. (' + (c.avail ? fmtPct_(c.util) : '–') + ')' + (c.conflicts ? ' ⚠ซ้อน ' + c.conflicts : ''));
      jobs.forEach(function (j) {
        var pre = j.process !== 'SEW' ? '[' + PROCESS_TH[j.process] + '] ' : '';
        var icon = { 'Planned': '○', 'In Progress': '▶', 'Completed': '✓', 'Blocked': '■', 'Waiting Material': '◷' }[j.dispStatus] || '○';
        var sT = j.os < day * DAY_MIN ? '…' : fmtHHMM_(minOfDay_(j.os)), eT = j.oe > (day + 1) * DAY_MIN ? '…' : fmtHHMM_(minOfDay_(j.oe));
        lines.push(icon + ' ' + sT + '–' + eT + ' ' + pre + j.id + ' ' + customerText_(m, j).replace(' (DEMO)', '') + ' ×' + fmtQty_(j.plannedQty) + (hasRed_(j) ? ' ⚠' : ''));
      });
      maxLines = Math.max(maxLines, lines.length);
      cv.set(r, 2 + d2, lines.join('\n'), { bg: c.conflicts ? '#FECACA' : c.level.tint, fc: c.conflicts ? '#7F1D1D' : C.TEXT, fs: 8, wrap: 'WRAP', va: 'top' });
    }
    cv.set(r, 9, 'จอง ' + fmtHours_(tot.planned) + ' / ' + fmtHours_(tot.avail) + ' ชม.\nว่าง ' + fmtHours_(tot.remaining) + ' ชม.\nใช้ ' + (tot.avail ? fmtPct_(tot.util) : '–') + ' · ' + tot.level.th,
      { bg: tot.level.tint, fc: tot.level.font, fs: 9, b: true, wrap: 'WRAP', va: 'top' });
    cv.heights[r] = Math.min(220, 16 + maxLines * 14);
    r++;
  });
  if (!resList.length) cv.set(r++, 1, 'ไม่มีช่างเย็บที่ตรงกับตัวกรอง', ST.muted);
  cv.set(r, 1, 'สีพื้นหลังตามระดับการใช้กำลังการผลิต (Low / Normal / High / Over) · ⚠ = มีธงเตือน · [ตัด] = งานตัดของช่างคนเดียวกัน', ST.note);
  return r + 2;
}

/** ส่วน B: งานเย็บภายนอก แยกตามผู้รับเย็บ */
function drawOutsource_(cv, m, r, width, from, to, filterRes) {
  r = sectionTitle_(cv, r, width, 'B. งานเย็บภายนอก (ผู้รับเย็บ) — ' + (from === to ? fmtDayTH_(from, { weekday: true }) : fmtDayTH_(from) + ' ถึง ' + fmtDayTH_(to)));
  var lo = from * DAY_MIN, hi = (to + 1) * DAY_MIN;
  var jobs = m.jobList.filter(function (j) {
    if (j.process !== 'SEW' || !j.external || j.status === JS.CANCELLED) return false;
    if (filterRes && j.resId !== filterRes) return false;
    if (j.active && !j.fullyReceived) return true;
    var act = j.txs.some(function (t) { return t.lm !== null && t.lm >= lo && t.lm < hi; });
    return act || (j.dueDay !== null && j.dueDay >= from && j.dueDay <= to);
  }).sort(function (a, b) { return (resLabel_(m, a.resId) < resLabel_(m, b.resId) ? -1 : resLabel_(m, a.resId) > resLabel_(m, b.resId) ? 1 : 0) || ((a.dueDay || 0) - (b.dueDay || 0)); });
  var dueToday = jobs.filter(function (j) { return hasFlag_(j, 'DUE_TODAY'); });
  var overdue = jobs.filter(function (j) { return hasFlag_(j, 'OVERDUE'); });
  cv.set(r, 1, '📥 ต้องรับคืนวันนี้', { b: true, fs: 9, fc: C.BLUE });
  cv.set(r, 2, dueToday.length ? dueToday.map(function (j) { return j.id + ' ' + resLabel_(m, j.resId) + ' ค้าง ' + fmtQty_(Math.max(0, j.sq.pendingSew)); }).join(' · ') : 'ไม่มี', { fs: 9, wrap: 'OVERFLOW' });
  r++;
  cv.set(r, 1, '⛔ เกินกำหนด', { b: true, fs: 9, fc: C.RED });
  cv.set(r, 2, overdue.length ? overdue.map(function (j) { return j.id + ' ' + resLabel_(m, j.resId) + ' (' + j.overdueDays + ' วัน)'; }).join(' · ') : 'ไม่มี', { fs: 9, wrap: 'OVERFLOW', fc: overdue.length ? C.RED : C.TEXT });
  r += 2;
  var headers = ['ผู้รับเย็บ', 'Job ID', 'PDN', 'ลูกค้า', 'สินค้า', 'Batch', 'จำนวนแผน', 'วันวางแผนส่ง', 'วันที่ส่งจริง', 'ส่งแล้ว',
    'วันคืน (คาดการณ์)', 'วันคืน (ผู้รับเย็บยืนยัน)', 'แผนรับคืนรายงวด', 'รับคืนแล้ว', 'ค้าง', 'เกินกำหนด (วัน)', 'ปัญหา / หมายเหตุ', 'สถานะ'];
  r = tableHeader_(cv, r, 1, headers);
  if (!jobs.length) { cv.set(r, 1, 'ไม่มีงานเย็บภายนอกในช่วงนี้', ST.muted); return r + 2; }
  jobs.forEach(function (j, i) {
    var inst = installments_(m, j);
    var instTxt = inst.map(function (x) { return x.no + ') ' + fmtDM_(x.day) + ' ' + fmtQty_(x.qty) + (x.confirmed ? '✓' : '(คาด)') + (x.remaining > 0 ? (x.overdue ? ' ⛔ขาด ' : ' ค้าง ') + fmtQty_(x.remaining) : ' ครบ'); }).join('\n');
    var confirmedTxt = j.confRetDay !== null ? fmtDayTH_(j.confRetDay) : (inst.some(function (x) { return x.confirmed; }) ? 'ตามแผนรายงวด' : 'รอยืนยัน');
    var issue = j.status === JS.BLOCKED ? '■ ' + j.blockedReason : (j.flags.filter(function (f) { return f.code !== 'DUE_TODAY' && f.code !== 'UNCONFIRMED'; }).map(function (f) { return f.th; }).join(', ') || j.note.replace('DEMO', '').trim());
    var vals = [resLabel_(m, j.resId), j.id, j.pdnId, customerText_(m, j), productText_(m, j), j.batchId.replace(j.pdnId + '-', ''), fmtQty_(j.plannedQty),
      j.s !== null ? fmtDayTH_(dayOf_(j.s)) : '–', j.sq.firstSendLM !== null ? fmtDayTH_(dayOf_(j.sq.firstSendLM)) + (j.sq.lastSendLM !== j.sq.firstSendLM ? ' +' : '') : 'ยังไม่ส่ง',
      fmtQty_(j.sq.sent), j.expRetDay !== null ? fmtDayTH_(j.expRetDay) : '–', confirmedTxt, instTxt || '–', fmtQty_(j.sq.received),
      fmtQty_(Math.max(0, j.plannedQty - j.sq.received)), j.overdueDays ? String(j.overdueDays) : '', issue, SEW_STATUS_TH[j.sewStatus] || j.sewStatus];
    cv.row(r, 1, vals, ST.td);
    zebra_(cv, r, 1, headers.length, i);
    if (hasFlag_(j, 'OVERDUE')) cv.style(r, 1, r, headers.length, { bg: '#FEE2E2' });
    else if (hasFlag_(j, 'DUE_TODAY')) cv.style(r, 1, r, headers.length, { bg: '#DBEAFE' });
    if (confirmedTxt === 'รอยืนยัน') cv.set(r, 12, confirmedTxt, { fs: 9, fc: '#B45309', b: true });
    cv.set(r, 18, SEW_STATUS_TH[j.sewStatus] || j.sewStatus, { fs: 9, b: true, ha: 'center', bg: SEW_STATUS_COLOR[j.sewStatus] || C.LIGHT });
    if (j.overdueDays) cv.set(r, 16, String(j.overdueDays), { fs: 9, b: true, fc: C.RED, ha: 'center' });
    cv.cell(r, 13).wrap = 'WRAP';
    cv.heights[r] = Math.max(21, inst.length * 14 + 6);
    r++;
  });
  cv.set(r, 1, 'หมายเหตุ: ระบบไม่สมมติเวลาว่างรายชั่วโมงหรือกำลังการผลิตของผู้รับเย็บภายนอก · วันคืนที่ใช้ตรวจเกินกำหนด: ยืนยัน > คาดการณ์ > แผน · ✓ = ผู้รับเย็บยืนยัน', ST.note);
  return r + 2;
}


/* ===================== ViewPlanning.gs ===================== */
/**
 * ViewPlanning.gs — TAB 03 แผนกำลังการผลิตรายสัปดาห์ (ตัด / เย็บภายใน / QC)
 *  - ชั่วโมงพร้อมทำงานจากปฏิทินของแต่ละ Resource (หักพัก วันหยุด วันลา ช่วงไม่พร้อม + OT)
 *  - งานข้ามวันกระจายชั่วโมงตามวันจริง
 *  - แจ้งเวลาซ้อนแม้ยอดชั่วโมงรวมยังไม่เกินกำลัง
 */

var DEPTS = [
  { key: 'CUT', th: '✂ แผนกตัด', filter: 'ตัด' },
  { key: 'SEW', th: '🧵 แผนกเย็บภายใน', filter: 'เย็บภายใน' },
  { key: 'QC', th: '🔍 QC', filter: 'QC' }
];

/** ทรัพยากรในแผนก: ดู "ทั้งหมด" จัดคนที่ทำหลายขั้นตอนไว้แผนกแรกครั้งเดียว */
function deptResources_(m, dept, all, ws) {
  return m.resList.filter(function (r) {
    if (r.external) return false;
    var inDept = all ? r.processes[0] === dept : r.processes.indexOf(dept) >= 0;
    if (!inDept) return false;
    if (r.active) return true;
    return (m.jobsByRes[r.id] || []).some(function (j) { return j.s !== null && j.status !== JS.CANCELLED && overlaps_(j.s, j.e, ws * DAY_MIN, (ws + 7) * DAY_MIN); });
  });
}

function renderWeeklyView_(sh, m) {
  var cv = new Canvas_();
  var ctl = readControls_(sh, SH.WEEK, m);
  var ws = weekStart_(ctl.date);
  var deptSel = ctl.dept || 'ทั้งหมด';
  var all = deptSel === 'ทั้งหมด';
  var width = 19;
  var r = drawHeader_(cv, SH.WEEK, '📊 แผนกำลังการผลิตรายสัปดาห์ (Weekly Planning) — ' + fmtDayTH_(ws) + ' ถึง ' + fmtDayTH_(ws + 6),
    'ชั่วโมงคำนวณจากปฏิทินทำงานของแต่ละคน หักพัก/วันหยุด/วันลา/ช่วงไม่พร้อม · งานข้ามวันกระจายชั่วโมงตามวันจริง · ' +
    'ค่าแนะนำวางแผนไม่เกิน ' + m.cfg.recommended + '% (ค่าแนะนำเริ่มต้น ไม่ใช่ข้อจำกัดหรือประสิทธิภาพจริงของโรงงาน)', ctl, width, false);
  drawLoadLegend_(cv, 4, 1, m);
  cv.widths[1] = 170; cv.widths[2] = 80;
  for (var d = 0; d < 7; d++) cv.widths[3 + d] = 112;
  [86, 86, 86, 70, 110, 76, 64, 76, 64, 96].forEach(function (w, i) { cv.widths[10 + i] = w; });

  r = sectionTitle_(cv, r, width, 'ภาพรวมรายวัน (จอง/พร้อมทำงาน ชม.) และรวมทั้งสัปดาห์');
  var hdr = ['ทรัพยากร', 'แผนก'];
  for (var d2 = 0; d2 < 7; d2++) hdr.push(TH_DAYS[isoWeekday_(ws + d2)] + ' ' + fmtDM_(ws + d2) + (ws + d2 === m.today ? ' (วันนี้)' : ''));
  hdr = hdr.concat(['พร้อมทำงาน (ชม.)', 'จองแล้ว (ชม.)', 'คงเหลือ (ชม.)', '% ใช้', 'ระดับ', 'งานตามแผน', 'เสร็จ', 'เกินกำหนด', 'เวลาซ้อน', 'เหลือถึง ' + m.cfg.recommended + '% (ชม.)']);
  r = tableHeader_(cv, r, 1, hdr);
  cv.freezeRows = 0; cv.freezeCols = 2;

  var detail = [], warnings = [];
  DEPTS.forEach(function (dp) {
    if (!all && deptSel !== dp.filter) return;
    var list = deptResources_(m, dp.key, all, ws);
    if (!list.length) return;
    cv.style(r, 1, r, width, { bg: '#E2E8F0' });
    cv.set(r, 1, dp.th + ' (' + list.length + ' คน/ทีม)', { bg: '#E2E8F0', b: true, fc: C.NAVY });
    r++;
    var dayTot = [], sumT = { avail: 0, planned: 0, jobs: 0, done: 0, od: 0, cf: 0, rec: 0 };
    for (var z = 0; z < 7; z++) dayTot.push({ avail: 0, planned: 0, cf: 0 });
    list.forEach(function (res, ri) {
      var tot = capacityRange_(m, res.id, ws, ws + 6);
      cv.set(r, 1, res.name + (res.processes.length > 1 ? ' (' + res.processes.map(function (p) { return PROCESS_TH[p]; }).join('+') + ')' : ''), { fs: 9, b: true });
      cv.set(r, 2, res.id, ST.muted);
      for (var k = 0; k < 7; k++) {
        var c = tot.days[k], day = ws + k;
        dayTot[k].avail += c.avail; dayTot[k].planned += c.planned; dayTot[k].cf += c.conflicts;
        var txt, stl;
        if (c.avail === 0 && c.planned === 0 && !c.jobs.length) {
          var bl = dayProfile_(m, res.id, day).blocks;
          txt = bl.length ? AVAIL_TH[bl[0].type] : 'หยุด';
          stl = { bg: C.OFF, fc: C.MUTED, fs: 8, ha: 'center' };
        } else {
          txt = fmtHours_(c.planned) + '/' + fmtHours_(c.avail) + ' (' + (c.avail ? fmtPct_(c.util) : '∞') + ')';
          if (c.conflicts) txt += ' ⚠ซ้อน ' + c.conflicts;
          if (c.offCal) txt += ' ⚠นอกเวลา';
          stl = { bg: c.level.tint, fc: c.conflicts ? C.RED : c.level.font, b: !!c.conflicts, fs: 9, ha: 'center', wrap: 'WRAP' };
        }
        cv.set(r, 3 + k, txt, stl);
        if (c.avail > 0 || c.jobs.length) {
          detail.push({ res: res, day: day, c: c });
          if (c.conflicts || c.util > m.cfg.highMax / 100 || c.offCal) warnings.push({ res: res, day: day, c: c });
        }
      }
      var lv = tot.level;
      cv.row(r, 10, [fmtHours_(tot.avail), fmtHours_(tot.planned), fmtHours_(tot.remaining), tot.avail ? fmtPct_(tot.util) : '–'], ST.tdc);
      cv.set(r, 14, lv.en, { bg: lv.tint, fc: lv.font, b: true, fs: 9, ha: 'center' });
      cv.row(r, 15, [String(tot.planned_jobs), String(tot.completed), String(tot.overdue), String(tot.conflicts)], ST.tdc);
      if (tot.overdue) cv.set(r, 17, String(tot.overdue), { fc: C.RED, b: true, fs: 9, ha: 'center' });
      if (tot.conflicts) cv.set(r, 18, String(tot.conflicts), { fc: C.RED, b: true, fs: 9, ha: 'center', bg: '#FEE2E2' });
      cv.set(r, 19, fmtHours_(tot.recommendedLeft), { fs: 9, ha: 'center', fc: tot.recommendedLeft < 0 ? C.RED : C.TEXT });
      if (tot.remaining < 0) cv.cell(r, 12).fc = C.RED;
      cv.heights[r] = 30;
      sumT.avail += tot.avail; sumT.planned += tot.planned; sumT.jobs += tot.planned_jobs; sumT.done += tot.completed; sumT.od += tot.overdue; sumT.cf += tot.conflicts; sumT.rec += tot.recommendedLeft;
      r++;
    });
    // แถวรวมแผนก
    cv.set(r, 1, 'รวม' + dp.th.replace(/^\S+\s/, ''), { b: true, fs: 9, bg: C.LIGHT });
    cv.set(r, 2, '', { bg: C.LIGHT });
    for (var k2 = 0; k2 < 7; k2++) {
      var t2 = dayTot[k2], lv2 = loadLevel_(m, t2.planned, t2.avail);
      cv.set(r, 3 + k2, t2.avail || t2.planned ? fmtHours_(t2.planned) + '/' + fmtHours_(t2.avail) + ' (' + (t2.avail ? fmtPct_(t2.planned / t2.avail) : '∞') + ')' + (t2.cf ? ' ⚠' + t2.cf : '') : '–',
        { bg: lv2.tint, fc: lv2.font, b: true, fs: 9, ha: 'center' });
    }
    var lvT = loadLevel_(m, sumT.planned, sumT.avail);
    cv.row(r, 10, [fmtHours_(sumT.avail), fmtHours_(sumT.planned), fmtHours_(sumT.avail - sumT.planned), sumT.avail ? fmtPct_(sumT.planned / sumT.avail) : '–'], { b: true, fs: 9, ha: 'center', bg: C.LIGHT });
    cv.set(r, 14, lvT.en, { bg: lvT.tint, fc: lvT.font, b: true, fs: 9, ha: 'center' });
    cv.row(r, 15, [String(sumT.jobs), String(sumT.done), String(sumT.od), String(sumT.cf), fmtHours_(sumT.rec)], { b: true, fs: 9, ha: 'center', bg: C.LIGHT });
    r += 2;
  });

  // แถบความคืบหน้าของการใช้กำลังการผลิต (Progress Bar)
  r = sectionTitle_(cv, r, width, 'แถบการใช้กำลังการผลิตทั้งสัปดาห์ (เส้นเต็ม = 100% · ค่าแนะนำ ' + m.cfg.recommended + '%)');
  r = tableHeader_(cv, r, 1, ['ทรัพยากร', '% ใช้', 'แถบ (0–120%)']);
  var seen = {};
  DEPTS.forEach(function (dp) {
    if (!all && deptSel !== dp.filter) return;
    deptResources_(m, dp.key, all, ws).forEach(function (res) {
      if (seen[res.id]) return;
      seen[res.id] = true;
      var tot = capacityRange_(m, res.id, ws, ws + 6);
      cv.set(r, 1, res.name, { fs: 9 });
      cv.set(r, 2, tot.avail ? fmtPct_(tot.util) : '–', { fs: 9, ha: 'center', b: true, fc: tot.level.font, bg: tot.level.tint });
      cv.set(r, 3, sparkBar_(tot.avail ? tot.util : (tot.planned ? 1.2 : 0), tot.level.color, 1.2));
      r++;
    });
  });
  r++;

  // ตารางรายละเอียด Resource × วัน
  r = sectionTitle_(cv, r, width, 'รายละเอียดรายวัน (Resource × วัน)');
  r = tableHeader_(cv, r, 1, ['ทรัพยากร', 'วันที่', 'Available (ชม.)', 'Planned (ชม.)', 'Remaining (ชม.)', 'Utilization', 'ระดับ', 'Planned Jobs', 'Completed Jobs', 'Overdue Jobs', 'Schedule Conflicts', 'นอกปฏิทิน']);
  detail.sort(function (a, b) { return a.day - b.day || a.res.order - b.res.order; });
  detail.forEach(function (x, i) {
    var c = x.c;
    cv.row(r, 1, [x.res.name, fmtDayTH_(x.day, { weekday: true }), fmtHours_(c.avail), fmtHours_(c.planned), fmtHours_(c.remaining), c.avail ? fmtPct_(c.util) : (c.planned ? '∞' : '–'),
      c.level.en, String(c.planned_jobs), String(c.completed), String(c.overdue), String(c.conflicts), String(c.offCal)], ST.tdc);
    cv.cell(r, 1).ha = 'left';
    zebra_(cv, r, 1, 12, i);
    cv.set(r, 7, c.level.en, { bg: c.level.tint, fc: c.level.font, b: true, fs: 9, ha: 'center' });
    if (c.conflicts) cv.set(r, 11, String(c.conflicts), { fc: C.RED, b: true, fs: 9, ha: 'center', bg: '#FEE2E2' });
    if (c.overdue) cv.set(r, 10, String(c.overdue), { fc: C.RED, b: true, fs: 9, ha: 'center' });
    r++;
  });
  r++;
  r = sectionTitle_(cv, r, width, '⚠ จุดที่ควรปรับแผน (เวลาซ้อน / เกินกำลัง / นอกปฏิทิน)');
  if (!warnings.length) cv.set(r++, 1, 'ไม่มี — แผนสัปดาห์นี้ไม่มีเวลาซ้อนหรือเกินกำลัง', ST.muted);
  warnings.forEach(function (w) {
    var c = w.c, parts = [];
    if (c.conflicts) parts.push('เวลาซ้อน ' + c.conflicts + ' คู่ (แม้ชั่วโมงรวม ' + (c.avail ? fmtPct_(c.util) : '–') + ')');
    if (c.util > m.cfg.highMax / 100) parts.push('จองเกินกำลัง ' + fmtHours_(-c.remaining) + ' ชม.');
    if (c.offCal) parts.push('มีงานนอกปฏิทิน ' + c.offCal + ' งาน');
    cv.set(r, 1, w.res.name, { fs: 9, b: true });
    cv.set(r, 2, fmtDayTH_(w.day, { weekday: true }), { fs: 9 });
    cv.set(r, 3, parts.join(' · ') + ' — งาน: ' + c.jobs.map(function (j) { return j.id; }).join(', '), { fs: 9, fc: C.RED, wrap: 'OVERFLOW' });
    r++;
  });
  cv.flush(sh);
}

function drawLoadLegend_(cv, r, c, m) {
  var items = [
    ['Low ≤' + m.cfg.lowMax + '%', '#E0F2FE', '#075985'], ['Normal ≤' + m.cfg.normalMax + '%', '#DCFCE7', '#14532D'],
    ['High ≤' + m.cfg.highMax + '%', '#FEF3C7', '#78350F'], ['Over >' + m.cfg.highMax + '%', '#FECACA', '#7F1D1D'], ['⚠ ซ้อน = เวลาซ้อน', '#FEE2E2', C.RED]
  ];
  cv.set(r, c, 'ระดับ:', { fc: C.MUTED, fs: 8, b: true });
  for (var i = 0; i < items.length; i++) cv.set(r, c + 2 + i, items[i][0], { bg: items[i][1], fc: items[i][2], fs: 8, b: true, ha: 'center' });
}


/* ===================== ViewTracker.gs ===================== */
/**
 * ViewTracker.gs — TAB 04 ติดตามงานเย็บ (Sewing Tracker)
 *  - ยอดสะสมทั้งหมดคำนวณจาก Sewing Transactions (ไม่มีช่องให้กรอกยอดสะสม)
 *  - สถานะงานเย็บคำนวณอัตโนมัติ / Overdue เป็นธงเตือน ไม่ใช่สถานะ
 */

function trackerJobs_(m, ctl) {
  return m.jobList.filter(function (j) {
    if (j.process !== 'SEW') return false;
    if (ctl.source && ctl.source !== ALL_OPTION && (j.external ? 'External' : 'Internal') !== ctl.source) return false;
    if (ctl.resource && j.resId !== ctl.resource) return false;
    switch (ctl.filter) {
      case 'ครบกำหนดวันนี้': return hasFlag_(j, 'DUE_TODAY');
      case 'เกินกำหนด': return hasFlag_(j, 'OVERDUE');
      case 'ติดปัญหา': return j.status === JS.BLOCKED;
      case 'ทั้งหมด (รวมที่ปิดแล้ว)': return true;
      default: return j.active || Math.max(0, j.sq.awaitingRework) > 0 || Math.max(0, j.sq.inRework) > 0;
    }
  }).sort(function (a, b) {
    return (b.flags.length ? b.flags[0].sev : 0) - (a.flags.length ? a.flags[0].sev : 0) || (a.dueDay || 99999) - (b.dueDay || 99999) || (a.id < b.id ? -1 : 1);
  });
}

function renderTrackerView_(sh, m) {
  var cv = new Canvas_();
  var ctl = readControls_(sh, SH.TRACK, m);
  var width = 31;
  var basis = m.cfg.overdueBasis === 'WORKING' ? 'วันทำงาน' : 'วันปฏิทิน';
  var r = drawHeader_(cv, SH.TRACK, '🧵 ติดตามงานเย็บ (Sewing Tracker) — ส่ง / รับคืน / QC / ส่งแก้',
    'ยอดสะสมคำนวณจาก Transaction Log ทุกครั้ง (ส่ง/รับคืน/ส่งแก้/รับงานแก้คืน/QC) · บันทึกผ่านเมนู บันทึกส่งเย็บ / บันทึกรับคืนงานเย็บ · เกินกำหนดนับเป็น' + basis, ctl, 12, false);
  cv.set(4, 1, 'ค้างเย็บ = ส่ง − รับคืน · รอ QC = รับคืน + รับงานแก้คืน − ผ่าน − ไม่ผ่าน · รอแก้ = ไม่ผ่าน − ส่งแก้ − ของเสีย · ผ่าน QC เท่านั้นที่นับเป็นงานเสร็จ (ไม่นับซ้ำ)', ST.note);
  var all = m.jobList.filter(function (j) { return j.process === 'SEW' && j.status !== JS.CANCELLED; });

  // สรุปตามช่าง/ผู้รับเย็บ
  r = sectionTitle_(cv, r, width, 'สรุปตามช่าง / ผู้รับเย็บ (งานที่ยังไม่ปิด)');
  r = tableHeader_(cv, r, 1, ['ช่าง / ผู้รับเย็บ', 'ภายใน/ภายนอก', 'งานเปิด', 'จำนวนแผน', 'ส่งแล้ว', 'รับคืนแล้ว', 'ค้างที่ช่าง', 'รอ QC', 'ไม่ผ่าน QC (สะสม)', 'รอแก้ / กำลังแก้', 'ครบกำหนดวันนี้', 'เกินกำหนด']);
  var byRes = groupBy_(all, function (j) { return j.resId || '—'; });
  var keys = Object.keys(byRes).sort(function (a, b) { return ((m.res[a] && m.res[a].order) || 999) - ((m.res[b] && m.res[b].order) || 999); });
  var T = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  keys.forEach(function (k, i) {
    var list = byRes[k].filter(function (j) { return j.active || j.sq.withSewer > 0 || j.sq.awaitingRework > 0; });
    if (!list.length) return;
    var v = [list.length, sum_(list, function (j) { return j.plannedQty; }), sum_(list, function (j) { return j.sq.sent; }), sum_(list, function (j) { return j.sq.received; }),
      sum_(list, function (j) { return Math.max(0, j.sq.withSewer); }), sum_(list, function (j) { return Math.max(0, j.sq.awaitingQC); }), sum_(list, function (j) { return j.sq.qcFail; }),
      sum_(list, function (j) { return Math.max(0, j.sq.awaitingRework) + Math.max(0, j.sq.inRework); }),
      list.filter(function (j) { return hasFlag_(j, 'DUE_TODAY'); }).length, list.filter(function (j) { return hasFlag_(j, 'OVERDUE'); }).length];
    for (var t = 0; t < T.length; t++) T[t] += v[t];
    var ext = m.res[k] ? m.res[k].external : false;
    cv.row(r, 1, [resLabel_(m, k === '—' ? '' : k), ext ? 'ภายนอก' : 'ภายใน'].concat(v.map(function (x) { return fmtQty_(x); })), ST.tdc);
    cv.cell(r, 1).ha = 'left';
    zebra_(cv, r, 1, 12, i);
    if (v[9]) cv.set(r, 12, String(v[9]), { fc: C.RED, b: true, fs: 9, ha: 'center', bg: '#FEE2E2' });
    if (v[8]) cv.set(r, 11, String(v[8]), { fc: C.BLUE, b: true, fs: 9, ha: 'center', bg: '#DBEAFE' });
    r++;
  });
  cv.row(r, 1, ['รวม', ''].concat(T.map(function (x) { return fmtQty_(x); })), { b: true, fs: 9, ha: 'center', bg: C.LIGHT });
  r += 2;

  // Kanban
  r = sectionTitle_(cv, r, width, 'มุมมองกระดาน (Kanban) ตามสถานะงานเย็บ — ข้อมูลชุดเดียวกับตารางด้านล่าง');
  var lanes = SEW_STATUS_LIST;
  lanes.forEach(function (s, i) { cv.set(r, 1 + i, SEW_STATUS_TH[s] + '\n(' + s + ')', { bg: SEW_STATUS_COLOR[s], fc: C.NAVY, b: true, fs: 9, ha: 'center', wrap: 'WRAP' }); });
  cv.heights[r] = 36;
  r++;
  var kan = trackerJobs_(m, { filter: 'ทั้งหมด (รวมที่ปิดแล้ว)', source: ctl.source, resource: ctl.resource }).filter(function (j) {
    return j.active || (j.ae !== null && j.ae >= m.nowLM - 7 * DAY_MIN) || j.status === JS.CANCELLED;
  });
  var maxCards = 0;
  lanes.forEach(function (s, i) {
    var cards = kan.filter(function (j) { return j.sewStatus === s; });
    var shown = cards.slice(0, 10);
    shown.forEach(function (j, k) {
      var pend = Math.max(0, j.plannedQty - j.sq.received);
      cv.set(r + k, 1 + i, j.id + ' · ' + resLabel_(m, j.resId).replace(' (DEMO)', '') + '\n' + customerText_(m, j).replace(' (DEMO)', '') + ' · ค้าง ' + fmtQty_(pend) + (hasRed_(j) ? ' ⚠' : ''),
        { bg: hasRed_(j) ? '#FEE2E2' : '#FFFFFF', fc: hasRed_(j) ? '#7F1D1D' : C.TEXT, fs: 8, wrap: 'WRAP', va: 'top' });
      cv.heights[r + k] = 32;
    });
    if (cards.length > 10) cv.set(r + 10, 1 + i, '+' + (cards.length - 10) + ' งาน', ST.muted);
    maxCards = Math.max(maxCards, Math.min(cards.length, 11));
  });
  cv.border(r - 1, 1, r + Math.max(0, maxCards - 1), lanes.length, C.LINE);
  r += Math.max(1, maxCards) + 1;

  // ตารางติดตามหลัก
  var jobs = trackerJobs_(m, ctl);
  r = sectionTitle_(cv, r, width, '📋 ตารางติดตามงานเย็บ — ตัวกรอง: ' + ctl.filter + ' (' + jobs.length + ' งาน)');
  var headers = ['Sewing Job ID', 'PDN', 'Order Line ID', 'Batch ID', 'ลูกค้า', 'สินค้า', 'สเปก', 'ขนาด', 'หน่วย', 'ขั้นตอนเย็บ', 'ช่าง / ผู้รับเย็บ', 'Internal / Outsource',
    'จำนวนแผน', 'ส่งจริง', 'รับคืนจริง', 'ค้างเย็บ', 'รอ QC', 'ไม่ผ่าน QC', 'ส่งแก้ (กำลังแก้)', 'ผ่าน QC', 'วันที่ส่ง', 'วันนัดรับคืน', 'วันที่รับคืนจริง (รายงวด)',
    'เกินกำหนด (' + basis + ')', 'สถานะ', 'ธงเตือน', 'สาเหตุที่ติดปัญหา', 'ผู้แก้ปัญหา', 'แนวทางแก้', 'คาดว่าเสร็จ', 'อัปเดตล่าสุด'];
  r = tableHeader_(cv, r, 1, headers);
  cv.heights[r - 1] = 44;
  var startTable = r;
  jobs.forEach(function (j, i) {
    var line = m.lines[j.lineId] || {};
    var q = j.sq;
    var due = j.external ? (j.confRetDay !== null ? fmtDayTH_(j.confRetDay) + ' ✓' : (j.expRetDay !== null ? fmtDayTH_(j.expRetDay) + ' (คาด) · รอยืนยัน' : 'รอยืนยัน')) : (j.e !== null ? fmtLM_(j.e) : '–');
    var receipts = q.receipts.slice().sort(function (a, b) { return a.lm - b.lm; }).map(function (x) { return fmtDM_(dayOf_(x.lm)) + ': ' + fmtQty_(x.qty); }).join(', ');
    var vals = [j.id, j.pdnId, j.lineId, j.batchId, customerText_(m, j), line.product || '', line.spec || '', line.size || '', line.unit || '', j.step || '',
      resLabel_(m, j.resId), j.external ? 'Outsource' : 'Internal', fmtQty_(j.plannedQty), fmtQty_(q.sent), fmtQty_(q.received), fmtQty_(Math.max(0, q.pendingSew)),
      fmtQty_(Math.max(0, q.awaitingQC)), fmtQty_(q.qcFail), fmtQty_(q.reworkSent) + ' (' + fmtQty_(Math.max(0, q.inRework)) + ')', fmtQty_(q.qcPass),
      q.firstSendLM !== null ? fmtDayTH_(dayOf_(q.firstSendLM)) : '–', due, receipts || '–', j.overdueDays ? String(j.overdueDays) : '',
      SEW_STATUS_TH[j.sewStatus] + ' (' + j.sewStatus + ')', flagText_(j, 4), j.blockedReason, j.issueOwner, j.corrective,
      j.revisedLM !== null ? fmtLM_(j.revisedLM) : (j.expFinishLM !== null && j.active ? fmtLM_(j.expFinishLM) : ''), j.lastUpdatedLM !== null ? fmtLM_(j.lastUpdatedLM) + ' ' + (j.updatedBy || '') : ''];
    cv.row(r, 1, vals, ST.td);
    zebra_(cv, r, 1, headers.length, i);
    for (var c = 13; c <= 20; c++) cv.cell(r, c).ha = 'right';
    cv.set(r, 25, vals[24], { bg: SEW_STATUS_COLOR[j.sewStatus] || C.LIGHT, b: true, fs: 9, ha: 'center' });
    if (j.flags.length) cv.set(r, 26, vals[25], { fs: 9, fc: hasRed_(j) ? C.RED : '#B45309', b: hasRed_(j) });
    if (j.overdueDays) cv.set(r, 24, vals[23], { fs: 9, fc: C.RED, b: true, ha: 'center' });
    if (Math.max(0, q.pendingSew) > 0) cv.cell(r, 16).b = true;
    if (j.status === JS.BLOCKED && (!j.issueOwner || !j.corrective)) cv.style(r, 27, r, 29, { bg: '#FEF3C7' });
    r++;
  });
  if (!jobs.length) cv.set(r++, 1, 'ไม่มีงานตามตัวกรอง', ST.muted);
  cv.freezeRows = 0; cv.freezeCols = 1;
  var w = [120, 110, 130, 150, 160, 160, 120, 80, 50, 120, 150, 90, 70, 70, 70, 70, 70, 70, 90, 70, 100, 160, 180, 80, 170, 220, 200, 120, 200, 110, 160];
  w.forEach(function (x, i) { cv.widths[i + 1] = x; });

  // Log ล่าสุด
  r += 1;
  r = sectionTitle_(cv, r, width, '🧾 Transaction Log ล่าสุด (20 รายการ) — แก้รายการผิดด้วยเมนู ยกเลิกรายการที่บันทึกผิด (VOID)');
  r = tableHeader_(cv, r, 1, ['Transaction ID', 'วันเวลา', 'Sewing Job ID', 'ประเภท', 'จำนวน', 'ช่าง / ผู้รับเย็บ', 'เหตุผล / หมายเหตุ', 'QC Job']);
  var txs = [];
  m.jobList.forEach(function (j) { j.txs.forEach(function (t) { txs.push({ t: t, j: j }); }); });
  txs.sort(function (a, b) { return (b.t.lm || 0) - (a.t.lm || 0); });
  txs.slice(0, 20).forEach(function (x, i) {
    cv.row(r, 1, [x.t.id, x.t.lm !== null ? fmtLM_(x.t.lm, true) : '', x.j.id, SEWTX_TH[x.t.type] || x.t.type, fmtQty_(x.t.qty), resLabel_(m, x.j.resId), [x.t.reason, x.t.remark].filter(String).join(' · '), x.t.qcJobId], ST.td);
    zebra_(cv, r, 1, 8, i);
    r++;
  });
  cv.flush(sh);
}


/* ===================== ViewDashboard.gs ===================== */
/**
 * ViewDashboard.gs — TAB 05 Production Dashboard (CEO / Production Lead / Sales Support)
 *  - KPI แยกหน่วย: PDN (ใบสั่งผลิต) / Jobs (งาน) / ชิ้น
 *  - Pipeline นับชิ้นงานแต่ละชิ้นครั้งเดียวตามขั้นตอนปัจจุบัน (ไม่บวกตัดเสร็จ+เย็บเสร็จ+QC ผ่าน)
 *  - ความคืบหน้า = จำนวนผ่าน QC ÷ จำนวนที่ต้องส่ง
 */

function dashFilters_(m, ctl) {
  var jobOk = function (j) {
    if (ctl.pdn && j.pdnId !== ctl.pdn) return false;
    if (ctl.customer && customerText_(m, j) !== ctl.customer) return false;
    if (ctl.resource && j.resId !== ctl.resource) return false;
    var o = m.orders[j.pdnId];
    if (ctl.risk && ctl.risk !== ALL_OPTION && (!o || o.risk.th !== ctl.risk)) return false;
    return true;
  };
  var orderOk = function (o) {
    if (ctl.pdn && o.id !== ctl.pdn) return false;
    if (ctl.customer && o.customer !== ctl.customer) return false;
    if (ctl.resource && !o.jobs.some(function (j) { return j.resId === ctl.resource; })) return false;
    if (ctl.risk && ctl.risk !== ALL_OPTION && o.risk.th !== ctl.risk) return false;
    return true;
  };
  return { job: jobOk, order: orderOk };
}

function kpiCard_(cv, r, c, label, value, unit, sub, tone) {
  var bg = tone === 'red' ? '#FEF2F2' : tone === 'orange' ? '#FFFBEB' : tone === 'green' ? '#F0FDF4' : tone === 'blue' ? '#EFF6FF' : '#F8FAFC';
  var fc = tone === 'red' ? C.RED : tone === 'orange' ? '#B45309' : tone === 'green' ? C.GREEN : tone === 'blue' ? C.BLUE : C.NAVY;
  cv.style(r, c, r + 2, c + 2, { bg: bg });
  cv.set(r, c, label, { bg: bg, fc: C.MUTED, fs: 9, b: true, wrap: 'OVERFLOW' });
  cv.set(r + 1, c, value, { bg: bg, fc: fc, fs: 22, b: true, wrap: 'OVERFLOW' });
  cv.set(r + 1, c + 2, unit, { bg: bg, fc: C.MUTED, fs: 9, ha: 'right' });
  cv.set(r + 2, c, sub, { bg: bg, fc: C.MUTED, fs: 8, wrap: 'OVERFLOW' });
  cv.border(r, c, r + 2, c + 2, '#CBD5E1');
}

function renderDashboardView_(sh, m) {
  var cv = new Canvas_();
  var ctl = readControls_(sh, SH.DASH, m);
  var F = dashFilters_(m, ctl);
  var width = 12;
  var r = drawHeader_(cv, SH.DASH, '📈 Production Dashboard — SFG', 'ภาพรวมสำหรับผู้บริหาร / Production Lead / ฝ่ายขาย · กรองตาม PDN ลูกค้า ผู้รับผิดชอบ และสถานะ/ความเสี่ยง ในช่องสีฟ้า', ctl, width, false);
  cv.set(4, 1, 'หน่วยนับ: PDN = ใบสั่งผลิต · Jobs = งาน · ชิ้น = จำนวนสินค้า · ข้อมูลอัปเดตเมื่อบันทึกผ่านฟอร์ม เปลี่ยนตัวกรอง หรือกดเมนู รีเฟรช', ST.note);
  for (var w = 1; w <= 11; w++) cv.widths[w] = 112;
  cv.widths[12] = 330;

  var jobs = m.jobList.filter(F.job);
  var orders = m.orderList.filter(F.order);
  var activeOrders = orders.filter(function (o) { return o.active; });
  var act = jobs.filter(function (j) { return j.active; });
  var dueToday = act.filter(function (j) { return hasFlag_(j, 'DUE_TODAY'); });
  var cutIP = act.filter(function (j) { return j.process === 'CUT' && j.status === JS.IN_PROGRESS; });
  var sewIP = act.filter(function (j) { return j.process === 'SEW' && j.status !== JS.BLOCKED && (j.status === JS.IN_PROGRESS || j.sq.sent > 0); });
  var blocked = act.filter(function (j) { return j.status === JS.BLOCKED; });
  var overdue = act.filter(function (j) { return hasFlag_(j, 'OVERDUE'); });
  var readyQC = jobs.filter(function (j) { return j.process === 'SEW' && j.isFinal && j.status !== JS.CANCELLED && j.sq.awaitingQC > 0; });
  var readyDeliver = activeOrders.filter(function (o) { return o.ready; });
  var onHold = activeOrders.filter(function (o) { return o.status === 'On Hold'; }).length;

  r = sectionTitle_(cv, r, width, 'KPI วันนี้ — ' + fmtDayTH_(m.today, { weekday: true }));
  kpiCard_(cv, r, 1, 'ใบสั่งผลิตที่ยังเปิด (Active Production Orders)', String(activeOrders.length), 'PDN', 'นับ PDN ไม่ซ้ำ' + (onHold ? ' · พักไว้ ' + onHold : ''), 'blue');
  kpiCard_(cv, r, 4, 'งานครบกำหนดวันนี้ (Jobs Due Today)', String(dueToday.length), 'Jobs', 'ชิ้นงาน ' + fmtQty_(sum_(dueToday, function (j) { return j.plannedQty; })) + ' ชิ้น', 'blue');
  kpiCard_(cv, r, 7, 'งานตัดกำลังทำ (Cutting in Progress)', String(cutIP.length), 'Jobs', 'ตัดได้แล้ว ' + fmtQty_(sum_(cutIP, function (j) { return j.completedQty; })) + '/' + fmtQty_(sum_(cutIP, function (j) { return j.plannedQty; })) + ' ชิ้น', '');
  kpiCard_(cv, r, 10, 'งานเย็บกำลังทำ (Sewing in Progress)', String(sewIP.length), 'Jobs', 'ค้างที่ช่าง/ผู้รับเย็บ ' + fmtQty_(sum_(sewIP, function (j) { return Math.max(0, j.sq.withSewer); })) + ' ชิ้น', '');
  r += 4;
  kpiCard_(cv, r, 1, 'งานติดปัญหา (Blocked Jobs)', String(blocked.length), 'Jobs', 'ยังไม่มีผู้แก้/แนวทาง ' + blocked.filter(function (j) { return hasFlag_(j, 'BLOCK_NO_ACTION'); }).length + ' งาน', blocked.length ? 'orange' : 'green');
  kpiCard_(cv, r, 4, 'งานเกินกำหนด (Overdue Jobs)', String(overdue.length), 'Jobs', 'ภายนอก ' + overdue.filter(function (j) { return j.external; }).length + ' · ภายใน ' + overdue.filter(function (j) { return !j.external; }).length, overdue.length ? 'red' : 'green');
  kpiCard_(cv, r, 7, 'งานพร้อมตรวจ QC (Jobs Ready for QC)', String(readyQC.length), 'Jobs', 'รอตรวจ ' + fmtQty_(sum_(readyQC, function (j) { return j.sq.awaitingQC; })) + ' ชิ้น', '');
  kpiCard_(cv, r, 10, 'ใบสั่งผลิตพร้อมส่ง (Orders Ready to Deliver)', String(readyDeliver.length), 'PDN', readyDeliver.map(function (o) { return o.id; }).slice(0, 3).join(', ') || 'ผ่าน QC ครบทุกรายการ', readyDeliver.length ? 'green' : '');
  r += 4;

  // Pipeline
  r = sectionTitle_(cv, r, width, 'Production Pipeline (ชิ้นงานแต่ละชิ้นนับครั้งเดียวตามขั้นตอนปัจจุบัน · PDN เดียวอยู่หลายขั้นตอนพร้อมกันได้)');
  var pipe = pipelineSummary_(m, F.order);
  var maxP = Math.max.apply(null, pipe.map(function (p) { return p.pieces; }).concat([1]));
  r = tableHeader_(cv, r, 1, ['ขั้นตอน', '', 'ชิ้นงาน', 'รายการสินค้า', 'PDN', 'สัดส่วน']);
  var pipeColors = { material: C.ORANGE, cutting: C.GREY_D, sewing: C.BLUE, qc: '#7C3AED', ready: C.GREEN };
  pipe.forEach(function (p, i) {
    cv.set(r, 1, (i + 1) + '. ' + p.th + (i < pipe.length - 1 ? '  →' : ''), { b: true, fs: 10, fc: C.NAVY });
    cv.row(r, 3, [fmtQty_(p.pieces), String(p.lines), String(p.pdnCount)], ST.tdc);
    cv.set(r, 6, sparkBar_(p.pieces / maxP, pipeColors[p.key], 1));
    cv.set(r, 7, '', {});
    r++;
  });
  cv.set(r, 1, 'ชิ้นงานที่ตัดเป็นของเสียหลัง QC แสดงแยก ไม่นับในขั้นตอนใด · รายการที่ยังไม่แบ่งล็อตนับอยู่ใน รอวัตถุดิบ/รอตัด', ST.note);
  r += 2;

  // Attention Required
  var att = attentionItems_(m, F.job, F.order);
  r = sectionTitle_(cv, r, width, '🚨 Attention Required — ต้องจัดการ (' + att.length + ' รายการ) · เกณฑ์ปรับได้ที่ CFG_Settings');
  r = tableHeader_(cv, r, 1, ['ระดับ', 'ประเภท', 'Job / PDN', 'ลูกค้า', 'ผู้รับผิดชอบ', 'กำหนด', 'รายละเอียด', '', '', '', '', 'เงื่อนไขที่ทำให้เตือน']);
  var shown = att.slice(0, 40);
  shown.forEach(function (a, i) {
    var sevTxt = a.sev >= 4 ? '🔴 วิกฤต' : a.sev === 3 ? '🔴 สูง' : a.sev === 2 ? '🟠 กลาง' : '🟡 ต่ำ';
    zebra_(cv, r, 1, 12, i);
    cv.set(r, 1, sevTxt, { fs: 9, b: true, fc: a.sev >= 3 ? C.RED : '#B45309' });
    cv.set(r, 2, a.catTh, { fs: 9, b: true, wrap: 'WRAP' });
    cv.set(r, 3, a.jobId || a.pdnId, { fs: 9, b: true, fc: C.BLUE });
    cv.set(r, 4, a.customer, { fs: 9, wrap: 'WRAP' });
    cv.set(r, 5, a.owner, { fs: 9, wrap: 'WRAP' });
    cv.set(r, 6, a.due, { fs: 9 });
    cv.set(r, 7, a.detail.replace(/^\S+ \S+: /, ''), { fs: 9, wrap: 'OVERFLOW' });
    cv.set(r, 12, a.condition, { fs: 8, fc: C.MUTED, wrap: 'WRAP' });
    cv.heights[r] = 34;
    r++;
  });
  if (!att.length) cv.set(r++, 1, '✓ ไม่มีรายการที่ต้องจัดการ', { fc: C.GREEN, b: true });
  if (att.length > shown.length) cv.set(r++, 1, '… และอีก ' + (att.length - shown.length) + ' รายการ (ดูทั้งหมดที่แท็บ 06 จัดการงาน ตัวกรอง "มีธงเตือน")', ST.muted);
  r++;

  // Order Tracking
  r = sectionTitle_(cv, r, width, '📦 Order Tracking — ความคืบหน้า = จำนวนผ่าน QC ÷ จำนวนที่ต้องส่ง (แสดงรายขั้นตอนแยก ไม่บวกรวม)');
  r = tableHeader_(cv, r, 1, ['PDN', 'ลูกค้า', 'สินค้า', 'จำนวนสั่ง', 'ขั้นตอนที่กำลังทำ', 'ความคืบหน้า (QC ผ่าน)', '', 'ตัด / เย็บ / QC', 'กำหนดส่ง', 'เหลือ (วัน)', 'ความเสี่ยง', 'เหตุผลที่ระบบประเมิน']);
  var ol = orders.slice().sort(function (a, b) { return (b.risk.sev - a.risk.sev) || ((a.dueDay || 0) - (b.dueDay || 0)); });
  ol.forEach(function (o, i) {
    if (o.status === 'Delivered' && ctl.risk !== 'ส่งแล้ว' && !ctl.pdn) return;
    var stages = [];
    var thMap = { material: 'รอวัตถุดิบ', cutting: 'ตัด', sewing: 'เย็บ', qc: 'QC', ready: 'พร้อมส่ง' };
    for (var k in o.stage) if (o.stage[k] > 0) stages.push(thMap[k] + ' ' + fmtQty_(o.stage[k]));
    var prod = o.lines.map(function (l) { return l.product; });
    var prodTxt = prod.slice(0, 1).join('') + (prod.length > 1 ? ' +' + (prod.length - 1) + ' รายการ' : '');
    var daysLeft = o.dueDay !== null ? o.dueDay - m.today : null;
    var rc = RISK_COLOR[o.risk.code] || RISK_COLOR.NORMAL;
    cv.row(r, 1, [o.id, o.customer, prodTxt, fmtQty_(o.qty), stages.join(' · ') || (o.status === 'Delivered' ? 'ส่งแล้ว' : '–')], ST.td);
    cv.set(r, 6, fmtPct_(o.progress) + ' (' + fmtQty_(o.qcPass) + '/' + fmtQty_(o.qty) + ')', { fs: 9, b: true, ha: 'right' });
    cv.set(r, 7, sparkBar_(o.progress, o.ready ? C.GREEN : C.BLUE, 1));
    cv.set(r, 8, fmtPct_(o.cutPct) + ' / ' + fmtPct_(o.sewPct) + ' / ' + fmtPct_(o.progress), ST.tdc);
    cv.set(r, 9, o.dueDay !== null ? fmtDayTH_(o.dueDay) : '–', ST.tdc);
    cv.set(r, 10, daysLeft === null ? '–' : String(daysLeft), { fs: 9, ha: 'center', b: daysLeft !== null && daysLeft <= m.cfg.riskDueDays, fc: daysLeft !== null && daysLeft < 0 ? C.RED : C.TEXT });
    cv.set(r, 11, o.risk.th, { bg: rc.bg, fc: rc.fg, b: true, fs: 9, ha: 'center' });
    cv.set(r, 12, o.risk.reasons.join(' · '), { fs: 8, wrap: 'WRAP' });
    cv.cell(r, 5).wrap = 'WRAP';
    zebra_(cv, r, 1, 5, i);
    cv.heights[r] = 32;
    r++;
  });
  if (!ol.length) cv.set(r++, 1, 'ไม่มีใบสั่งผลิตตามตัวกรอง', ST.muted);
  r++;

  // Capacity Overview
  var ws = weekStart_(m.today);
  r = sectionTitle_(cv, r, width, '⚙ Capacity Overview — วันนี้ และสัปดาห์นี้ (' + fmtDayTH_(ws) + '–' + fmtDayTH_(ws + 6) + ')');
  r = tableHeader_(cv, r, 1, ['แผนก', 'วันนี้: พร้อม (ชม.)', 'วันนี้: จอง (ชม.)', 'วันนี้: % ใช้', 'สัปดาห์: พร้อม (ชม.)', 'สัปดาห์: จอง (ชม.)', 'สัปดาห์: % ใช้', 'แถบสัปดาห์', 'เวลาซ้อน (สัปดาห์)']);
  DEPTS.forEach(function (dp) {
    var list = deptResources_(m, dp.key, true, ws);
    if (!list.length) return;
    var tA = 0, tP = 0, wA = 0, wP = 0, cf = 0;
    list.forEach(function (res) {
      var d0 = capacityDay_(m, res.id, m.today), wk = capacityRange_(m, res.id, ws, ws + 6);
      tA += d0.avail; tP += d0.planned; wA += wk.avail; wP += wk.planned; cf += wk.conflicts;
    });
    var lvD = loadLevel_(m, tP, tA), lvW = loadLevel_(m, wP, wA);
    cv.row(r, 1, [dp.th + ' (' + list.length + ')', fmtHours_(tA), fmtHours_(tP)], ST.tdc);
    cv.cell(r, 1).ha = 'left';
    cv.set(r, 4, tA ? fmtPct_(tP / tA) + ' ' + lvD.en : '–', { bg: lvD.tint, fc: lvD.font, b: true, fs: 9, ha: 'center' });
    cv.row(r, 5, [fmtHours_(wA), fmtHours_(wP)], ST.tdc);
    cv.set(r, 7, wA ? fmtPct_(wP / wA) + ' ' + lvW.en : '–', { bg: lvW.tint, fc: lvW.font, b: true, fs: 9, ha: 'center' });
    cv.set(r, 8, sparkBar_(wA ? wP / wA : 0, lvW.color, 1.2));
    cv.set(r, 9, String(cf), { fs: 9, ha: 'center', b: cf > 0, fc: cf ? C.RED : C.TEXT });
    r++;
  });
  r++;
  r = tableHeader_(cv, r, 1, ['ผู้รับเย็บภายนอก', 'งานเปิด', 'ชิ้นค้างที่ผู้รับเย็บ', 'เกินกำหนด (งาน)', 'ครบกำหนดวันนี้', 'รอยืนยันวันคืน', 'วันนัดคืนถัดไป']);
  m.resList.filter(function (x) { return x.external; }).forEach(function (res) {
    var list = (m.jobsByRes[res.id] || []).filter(function (j) { return j.process === 'SEW' && j.active && F.job(j); });
    var nextDue = list.map(function (j) { return j.dueDay; }).filter(function (d) { return d !== null && d >= m.today; }).sort(function (a, b) { return a - b; })[0];
    cv.row(r, 1, [res.name, String(list.length), fmtQty_(sum_(list, function (j) { return Math.max(0, j.sq.withSewer); })),
      String(list.filter(function (j) { return hasFlag_(j, 'OVERDUE'); }).length), String(list.filter(function (j) { return hasFlag_(j, 'DUE_TODAY'); }).length),
      String(list.filter(function (j) { return hasFlag_(j, 'UNCONFIRMED'); }).length), nextDue !== undefined ? fmtDayTH_(nextDue) : '–'], ST.tdc);
    cv.cell(r, 1).ha = 'left';
    if (list.some(function (j) { return hasFlag_(j, 'OVERDUE'); })) cv.set(r, 4, cv.cell(r, 4).v, { fc: C.RED, b: true, fs: 9, ha: 'center', bg: '#FEE2E2' });
    r++;
  });
  r++;
  cv.set(r++, 1, 'นิยาม: Overdue = ธงเตือนที่ระบบคำนวณ (ไม่ใช่สถานะ) · นับวันเกินกำหนดแบบ ' + (m.cfg.overdueBasis === 'WORKING' ? 'วันทำงาน' : 'วันปฏิทิน') +
    ' · ความเสี่ยงส่งลูกค้า: เกินกำหนดส่ง > เสี่ยงสูง (แผนจบหลังกำหนด หรือเหลือ ≤ ' + m.cfg.riskDueDays + ' วันแต่ยังไม่พร้อม) > เฝ้าระวัง (มีงานล่าช้า/ติดปัญหา/วัตถุดิบ/ซ้อน/วางแผนไม่ครบ) > ปกติ', ST.note);
  cv.flush(sh);
}


/* ===================== ViewJobs.gs ===================== */
/**
 * ViewJobs.gs — TAB 06 จัดการงาน (Job Management) — จุดทำงานหลักของ Production Lead
 *  - ตารางงานทั้งหมดพร้อมแผนตั้งต้น/แผนล่าสุด/ผลจริง และธงเตือน
 *  - คลิกแถวงาน แล้วใช้เมนู SFG Production (ระบบดึง Job ID ที่เลือกให้อัตโนมัติ)
 *  - รายการที่ยังวางแผนไม่ครบ (ล็อตที่ยังไม่มีงานตัด/เย็บ/QC ครบจำนวน)
 */

function jobMatches_(m, j, ctl) {
  var st = ctl.status;
  if (st === 'งานที่ยังไม่ปิด' && !j.active) return false;
  if (st === 'มีธงเตือน' && (!j.active || !j.flags.length)) return false;
  if (JOB_STATUS_LIST.indexOf(st) >= 0 && j.status !== st) return false;
  if (ctl.process && ctl.process !== ALL_OPTION && j.process !== ctl.process) return false;
  if (ctl.resource && j.resId !== ctl.resource) return false;
  if (ctl.pdn && j.pdnId !== ctl.pdn) return false;
  var q = str_(ctl.search).toLowerCase();
  if (q) {
    var hay = [j.id, j.pdnId, j.batchId, customerText_(m, j), productText_(m, j), resLabel_(m, j.resId)].join(' ').toLowerCase();
    if (hay.indexOf(q) < 0) return false;
  }
  return true;
}

function renderJobsView_(sh, m) {
  var cv = new Canvas_();
  var ctl = readControls_(sh, SH.JOBS, m);
  var width = 23;
  var r = drawHeader_(cv, SH.JOBS, '🗂 จัดการงาน (Job Management) — สำหรับ Production Lead',
    'วิธีใช้: ① คลิกแถวงาน ② เมนู SFG Production > เลือกคำสั่ง (เริ่มงาน / บันทึกผล / แจ้งปัญหา / ส่งเย็บ / รับคืน / เลื่อนแผน) — ระบบดึง Job ID ที่เลือกให้เอง · ห้ามพิมพ์แก้ในตารางนี้', ctl, width);
  var jobs = m.jobList.filter(function (j) { return jobMatches_(m, j, ctl); }).sort(function (a, b) {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return (a.s === null) - (b.s === null) || (a.s || 0) - (b.s || 0) || (a.id < b.id ? -1 : 1);
  });
  var cnt = { active: 0, flagged: 0 };
  m.jobList.forEach(function (j) { if (j.active) { cnt.active++; if (j.flags.length) cnt.flagged++; } });
  r = sectionTitle_(cv, r, width, 'งานผลิต — แสดง ' + jobs.length + ' งาน (งานที่ยังไม่ปิดทั้งหมด ' + cnt.active + ' · มีธงเตือน ' + cnt.flagged + ')');
  var headers = ['Job ID', 'PDN', 'ลูกค้า', 'สินค้า', 'Batch', 'ขั้นตอน', 'ขั้นตอนเย็บ / งานก่อนหน้า', 'ผู้รับผิดชอบ', 'ภายใน/นอก', 'เริ่ม (แผนล่าสุด)', 'จบ (แผนล่าสุด)',
    'แผนตั้งต้น (Baseline)', 'เลื่อนแผน (ครั้ง)', 'เริ่มจริง', 'จบจริง', 'แผน', 'ทำได้', 'เสีย/ไม่ผ่าน', 'สถานะ', 'ธงเตือน', 'ปัญหา · ผู้แก้ · แนวทาง · คาดเสร็จ', 'อัปเดตล่าสุด', 'โดย'];
  r = tableHeader_(cv, r, 1, headers);
  var top = r;
  jobs.forEach(function (j, i) {
    var colr = statusColor_(j);
    var ext = j.external && j.process === 'SEW';
    var startTxt = j.s !== null ? (ext ? fmtDayTH_(dayOf_(j.s)) : fmtLM_(j.s, true)) : '–';
    var endTxt = ext ? (j.dueDay !== null ? fmtDayTH_(j.dueDay) + (j.confRetDay !== null ? ' ✓' : ' (คาด)') : '–') : (j.e !== null ? fmtLM_(j.e, true) : '–');
    var fmtB = function (x) { return ext ? fmtDM_(dayOf_(x)) : fmtLM_(x); };
    var base = (j.bs !== null ? fmtB(j.bs) : '') + (j.be !== null ? '–' + fmtB(j.be) : '') + (j.bRes && j.bRes !== j.resId ? ' · ' + resLabel_(m, j.bRes) : '');
    var issue = [j.blockedReason, j.issueOwner ? 'ผู้แก้: ' + j.issueOwner : '', j.corrective ? 'แนวทาง: ' + j.corrective : '', j.revisedLM !== null ? 'คาดเสร็จ ' + fmtLM_(j.revisedLM) : ''].filter(String).join(' · ');
    var done = j.process === 'SEW' ? fmtQty_(j.sq.received) + (j.sq.sent ? ' / ส่ง ' + fmtQty_(j.sq.sent) : '') : fmtQty_(j.completedQty);
    var vals = [j.id, j.pdnId, customerText_(m, j), productText_(m, j), j.batchId.replace(j.pdnId + '-', ''), PROCESS_ICON[j.process] + ' ' + PROCESS_TH[j.process],
      (j.process === 'SEW' ? j.step : '') + (j.predId ? (j.process === 'SEW' ? ' · ' : '') + 'ต่อจาก ' + j.predId : ''), resLabel_(m, j.resId), j.external ? 'ภายนอก' : 'ภายใน',
      startTxt, endTxt, base, String(j.rev || 0), j.as !== null ? fmtLM_(j.as) : '', j.ae !== null ? fmtLM_(j.ae) : '', fmtQty_(j.plannedQty), done, fmtQty_(j.rejectedQty),
      JOB_STATUS_TH[j.dispStatus] || j.dispStatus, flagDetail_(j).replace(/\n/g, ' | '), issue, j.lastUpdatedLM !== null ? fmtLM_(j.lastUpdatedLM) : '', j.updatedBy];
    cv.row(r, 1, vals, ST.td);
    zebra_(cv, r, 1, headers.length, i);
    cv.set(r, 1, j.id, { fs: 9, b: true, fc: C.BLUE });
    cv.set(r, 19, vals[18], { bg: colr.body, fc: colr.font, b: true, fs: 9, ha: 'center' });
    if (j.flags.length) cv.set(r, 20, vals[19], { fs: 8, fc: hasRed_(j) ? C.RED : '#B45309', b: hasRed_(j), wrap: 'WRAP' });
    if (j.rev > 0) cv.set(r, 13, vals[12], { fs: 9, ha: 'center', b: true, fc: '#B45309' });
    if (j.status === JS.CANCELLED) cv.style(r, 1, r, headers.length, { fc: '#94A3B8' });
    for (var c = 16; c <= 18; c++) cv.cell(r, c).ha = 'right';
    cv.cell(r, 21).wrap = 'WRAP';
    cv.heights[r] = j.flags.length > 1 || issue.length > 40 ? 34 : 22;
    r++;
  });
  if (!jobs.length) cv.set(r++, 1, 'ไม่มีงานตามตัวกรอง — เพิ่มงานได้ที่เมนู SFG Production > เพิ่มงานผลิต', ST.muted);
  r++;

  // รายการที่ยังวางแผนไม่ครบ
  r = sectionTitle_(cv, r, width, '🧩 ล็อต/รายการที่ยังวางแผนไม่ครบ (สร้างงานได้ที่เมนู เพิ่มงานผลิต)');
  r = tableHeader_(cv, r, 1, ['PDN', 'ลูกค้า', 'สินค้า', 'Batch', 'จำนวนล็อต', 'งานตัด (จัดสรร)', 'ตัดได้', 'งานเย็บ (จัดสรร)', 'รับคืนจากเย็บ', 'งาน QC (จัดสรร)', 'ผ่าน QC', 'วัตถุดิบ', 'สิ่งที่ต้องทำ']);
  var gaps = 0;
  m.orderList.filter(function (o) { return o.active && (!ctl.pdn || o.id === ctl.pdn); }).forEach(function (o) {
    o.lines.forEach(function (l) {
      if (l.unbatched > 0) {
        cv.row(r, 1, [o.id, o.customer, l.product, '(ยังไม่แบ่ง)', fmtQty_(l.unbatched), '', '', '', '', '', '', MATERIAL_TH[l.material] || l.material, 'แบ่ง Batch เพิ่ม ' + fmtQty_(l.unbatched)], ST.td);
        cv.cell(r, 13).fc = '#B45309'; r++; gaps++;
      }
      l.batches.forEach(function (b) {
        var todo = [];
        if (b.cutPlanned < b.qty && b.cutGood < b.qty) todo.push('สร้างงานตัด ' + fmtQty_(b.qty - b.cutPlanned));
        if (b.sewPlannedFirst < b.qty && b.finalReceived < b.qty) todo.push('สร้างงานเย็บ ' + fmtQty_(b.qty - b.sewPlannedFirst));
        if (!todo.length) return;
        cv.row(r, 1, [o.id, o.customer, l.product, b.id.replace(o.id + '-', ''), fmtQty_(b.qty), fmtQty_(b.cutPlanned), fmtQty_(b.cutGood), fmtQty_(b.sewPlannedFirst),
          fmtQty_(b.finalReceived), fmtQty_(b.qcPlanned), fmtQty_(b.qcPass), MATERIAL_TH[l.material] || l.material, todo.join(' · ')], ST.td);
        zebra_(cv, r, 1, 13, gaps);
        cv.set(r, 13, todo.join(' · '), { fs: 9, fc: '#B45309', wrap: 'OVERFLOW' });
        r++; gaps++;
      });
    });
  });
  if (!gaps) cv.set(r++, 1, '✓ ทุกล็อตมีงานครบจำนวนแล้ว', { fc: C.GREEN, b: true });
  r++;

  // ประวัติการเลื่อนแผนล่าสุด
  r = sectionTitle_(cv, r, width, '🕘 การเลื่อนแผนล่าสุด (แผนเดิม → แผนใหม่ · ประวัติทั้งหมดอยู่ที่ DB_PlanHistory)');
  r = tableHeader_(cv, r, 1, ['เวลาเปลี่ยน', 'Job ID', 'ครั้งที่', 'แผนเดิม', 'ผู้รับผิดชอบเดิม', 'แผนใหม่', 'ผู้รับผิดชอบใหม่', 'เหตุผล', 'ผู้เปลี่ยน']);
  var hist = (m.planhist || []).slice(0, 15);
  hist.forEach(function (h, i) {
    cv.row(r, 1, [h.at, h.jobId, String(h.no), h.oldTxt, resLabel_(m, h.oldRes), h.newTxt, resLabel_(m, h.newRes), h.reason, h.by], ST.td);
    zebra_(cv, r, 1, 9, i);
    r++;
  });
  if (!hist.length) cv.set(r++, 1, 'ยังไม่มีการเลื่อนแผน', ST.muted);
  var widths = [92, 120, 160, 170, 76, 64, 150, 130, 64, 112, 112, 190, 64, 96, 96, 64, 96, 70, 104, 280, 260, 96, 140];
  widths.forEach(function (w, i) { cv.widths[i + 1] = w; });
  cv.freezeRows = top - 1; cv.freezeCols = 1;
  cv.flush(sh);
}


/* ===================== Demo.gs ===================== */
/**
 * Demo.gs — ข้อมูลทดลอง (DEMO) แยกจาก Setup และไม่เติมซ้ำ
 *  - ทุกแถวมี Is Demo = TRUE และชื่อมีคำว่า DEMO / Demo
 *  - วันที่อ้างอิงวันติดตั้ง: D0 = วันนี้ (ถ้าวันนี้ไม่ใช่วันทำงาน ใช้วันทำงานก่อนหน้า)
 *  - ครอบคลุม: รอวัตถุดิบ กำลังตัด ตัดเสร็จ กำลังเย็บ รับคืนบางส่วน ล่าช้า เวลาซ้อน ส่งแก้ ผ่าน QC พร้อมส่ง ยกเลิก ติดปัญหา
 */

function loadDemoData() {
  var msg = withLock_(function () { return loadDemo_(); });
  clearTableCache_();
  try { refreshAll_(); } catch (e) { msg += '\nรีเฟรชหน้าจอไม่สำเร็จ: ' + e.message; }
  var ui = safeUi_();
  if (ui) ui.alert('ข้อมูลตัวอย่าง (DEMO)', msg, ui.ButtonSet.OK);
  return msg;
}

function hasDemoRows_() {
  var tables = ['orders', 'jobs', 'resources'];
  for (var i = 0; i < tables.length; i++) {
    var rows = readRows_(tables[i]);
    for (var k = 0; k < rows.length; k++) if (bool_(rows[k].isDemo)) return true;
  }
  return false;
}

function loadDemo_() {
  clearTableCache_();
  __logBuffer = [];
  if (hasDemoRows_()) return 'มีข้อมูล DEMO อยู่แล้ว — ระบบไม่เติมซ้ำ (ถ้าต้องการโหลดใหม่ ให้ลบข้อมูล DEMO ก่อน)';
  var data = loadData_();
  var m0 = buildModel_({ calendars: data.calendars, settings: data.settings, availability: data.availability });
  var today = m0.today;
  var D0 = isCompanyWorkday_(m0, today) ? today : prevCompanyWorkday_(m0, today);
  var HOL = D0 + 7; // วันหยุดบริษัทตัวอย่าง (วันเดียวกันของสัปดาห์หน้า)
  function wd(n) {
    var d = D0, step = n >= 0 ? 1 : -1, left = Math.abs(n);
    while (left > 0) { d += step; if (isCompanyWorkday_(m0, d) && d !== HOL) left--; }
    return d;
  }
  function t(day, hhmm) { return fromLM_(day * DAY_MIN + parseHHMM_(hhmm)); }
  function dt(day) { return fromLM_(day * DAY_MIN); }
  var now = nowDate_(), user = 'DEMO';

  // ---------- Resources ----------
  var resIds = idSet_('resources');
  function rid(base) { return resIds[base] ? 'DEMO-' + base : base; }
  var R = { C1: rid('CUT-01'), C2: rid('CUT-02'), S1: rid('SEW-01'), S2: rid('SEW-02'), S3: rid('SEW-03'), S4: rid('SEW-04'), Q1: rid('QC-01'), O1: rid('OUT-01'), O2: rid('OUT-02') };
  var resources = [
    [R.C1, 'สมชาย (DEMO)', 'Cutter', 'Internal', 'CUT', 1, 'ช่างตัดหลัก'],
    [R.C2, 'วิภา (DEMO)', 'Cutter', 'Internal', 'CUT,SEW', 2, 'ทำได้ทั้งตัดและเย็บ (ใช้ทดสอบเวลาซ้อนข้ามขั้นตอน)'],
    [R.S1, 'มาลี (DEMO)', 'Sewer', 'Internal', 'SEW', 3, ''],
    [R.S2, 'สุดา (DEMO)', 'Sewer', 'Internal', 'SEW', 4, ''],
    [R.S3, 'ประไพ (DEMO)', 'Sewer', 'Internal', 'SEW', 5, ''],
    [R.S4, 'ทีมเย็บ A (DEMO)', 'Team', 'Internal', 'SEW', 6, 'ทีม 2 คน'],
    [R.Q1, 'นภา QC (DEMO)', 'QC', 'Internal', 'QC', 7, ''],
    [R.O1, 'ร้านเย็บบ้านสวน (DEMO)', 'Subcontractor', 'External', 'SEW', 8, 'ผู้รับเย็บภายนอก'],
    [R.O2, 'กลุ่มแม่บ้านบางบัวทอง (DEMO)', 'Subcontractor', 'External', 'SEW', 9, 'ผู้รับเย็บภายนอก']
  ].map(function (r) {
    return { resourceId: r[0], resourceName: r[1], resourceType: r[2], internalExternal: r[3], processes: r[4], workingCalendar: '', active: true, displayOrder: r[5], contact: r[3] === 'External' ? '08x-xxx-xxxx (สมมติ)' : '', note: r[6], isDemo: true };
  });
  appendRows_('resources', resources);

  // ---------- Availability ----------
  var avIds = idSet_('availability');
  var avail = [
    [R.S3, 'LEAVE', wd(1), wd(1), '', '', 'ลาพักร้อน (DEMO)'],
    ['ALL', 'HOLIDAY', HOL, HOL, '', '', 'วันหยุดบริษัท (DEMO)'],
    [R.C2, 'UNAVAILABLE', wd(3), wd(3), '13:00', '15:00', 'อบรมความปลอดภัย (DEMO)'],
    [R.S1, 'OVERTIME', D0, D0, '17:30', '19:00', 'OT เร่งงาน (DEMO)']
  ].map(function (a) {
    return { entryId: nextId_('AV-', 4, avIds), resourceId: a[0], type: a[1], dateFrom: dt(a[2]), dateTo: dt(a[3]), timeFrom: a[4], timeTo: a[5], reason: a[6], createdBy: user, createdAt: now, isDemo: true };
  });
  appendRows_('availability', avail);

  // ---------- Orders / Lines / Batches ----------
  var ordIds = idSet_('orders');
  function pdn(n) { var b = 'DEMO-PDN-' + pad_(n, 2); return ordIds[b] ? b + '-' + Math.floor(Math.random() * 900 + 100) : b; }
  var O = [];
  var orders = [
    // [customer, dueOffset, priority, lines:[product, type, fabric, spec, size, qty, unit, material, etaOffset, batches[]]]
    ['Demo Grand Hotel', 4, 'High', [
      ['Napkin 50x50 cm สีขาว', 'Napkin', 'Polyester Spun', 'เย็บริม 1 ซม.', '50x50 cm', 600, 'ผืน', 'Ready', null, [300, 300]],
      ['ผ้าปูโต๊ะ 180x180 cm', 'ผ้าปูโต๊ะ (Tablecloth)', 'Satin Stripe', 'ลายริ้ว สีครีม', '180x180 cm', 120, 'ผืน', 'Waiting', 2, [120]]]],
    ['Demo Riverside Resort', 3, 'Normal', [['ปลอกหมอน 50x75 cm', 'ปลอกหมอน (Pillowcase)', 'TC Cotton/Poly', 'ปากซอง', '50x75 cm', 400, 'ใบ', 'Ready', null, [400]]]],
    ['Demo City Hotel', 2, 'Urgent', [['ผ้าปูที่นอน 6 ฟุต', 'ผ้าปูที่นอน (Bed Sheet)', 'Cotton 100%', '300 เส้นด้าย', '6 ft', 200, 'ผืน', 'Ready', null, [200]]]],
    ['Demo Beach Villa', 1, 'High', [['ผ้าสเกิร์ตโต๊ะ 6 ม.', 'ผ้าสเกิร์ตโต๊ะ (Skirting)', 'Polyester Spun', 'จีบทวิส', '6 m', 60, 'ผืน', 'Ready', null, [60]]]],
    ['Demo Airport Hotel', 8, 'Normal', [['ปลอกผ้านวม 6 ฟุต', 'ปลอกผ้านวม (Duvet Cover)', 'Microfiber', 'ซิปซ่อน', '6 ft', 150, 'ผืน', 'Waiting', 3, [150]]]],
    ['Demo Lakeside Hotel', 6, 'Normal', [['Napkin 45x45 cm', 'Napkin', 'Cotton 100%', 'เย็บริม', '45x45 cm', 500, 'ผืน', 'Ready', null, [500]]]],
    ['Demo Old Town Inn', 5, 'Normal', [['ปลอกหมอน 50x70 cm', 'ปลอกหมอน (Pillowcase)', 'TC Cotton/Poly', 'ปากซอง', '50x70 cm', 300, 'ใบ', 'Ready', null, [300]]]],
    ['Demo Palace Hotel', 2, 'Normal', [['Napkin 50x50 cm สีแดง', 'Napkin', 'Polyester Spun', 'เย็บริม', '50x50 cm', 200, 'ผืน', 'Ready', null, [200]]]],
    ['Demo Mountain Lodge', -1, 'High', [['ผ้าคลุมโต๊ะ 90x90 cm', 'ผ้าคลุมโต๊ะ (Table Cover)', 'Polyester Spun', 'สีกรม', '90x90 cm', 300, 'ผืน', 'Ready', null, [300]]]],
    ['Demo Garden Resort', 10, 'Normal', [
      ['ผ้าปูโต๊ะกลม 300 cm', 'ผ้าปูโต๊ะ (Tablecloth)', 'Polyester Spun', 'ทรงกลม', 'Ø300 cm', 80, 'ผืน', 'Ready', null, [80]],
      ['Napkin 50x50 cm สีเขียว', 'Napkin', 'Polyester Spun', 'เย็บริม', '50x50 cm', 400, 'ผืน', 'Ready', null, [400]]]]
  ];
  var orderRows = [], lineRows = [], batchRows = [], B = {};
  orders.forEach(function (o, i) {
    var id = pdn(i + 1);
    O.push(id);
    orderRows.push({ pdnId: id, customer: o[0] + ' (DEMO)', salesOrderRef: 'SO-DEMO-' + pad_(i + 1, 3), orderDate: dt(wd(-10)), customerDueDate: dt(wd(o[1])),
      priority: o[2], orderStatus: 'Open', remark: 'ข้อมูลทดลอง (DEMO)', isDemo: true, createdAt: now, createdBy: user, lastUpdated: now, updatedBy: user });
    o[3].forEach(function (l, li) {
      var lid = id + '-L' + pad_(li + 1, 2);
      lineRows.push({ orderLineId: lid, pdnId: id, lineNo: li + 1, product: l[0], productType: l[1], fabricType: l[2], specification: l[3], size: l[4],
        orderedQty: l[5], unit: l[6], materialReadiness: l[7], materialEta: l[8] === null ? '' : dt(wd(l[8])), productionNotes: '', isDemo: true,
        createdAt: now, lastUpdated: now, updatedBy: user });
      l[9].forEach(function (q, bi) {
        var bid = lid + '-B' + pad_(bi + 1, 2);
        B[(i + 1) + '.' + (li + 1) + '.' + (bi + 1)] = { id: bid, line: lid, pdn: id };
        batchRows.push({ batchId: bid, orderLineId: lid, pdnId: id, batchNo: bi + 1, batchQty: q, batchNote: 'DEMO', isDemo: true, createdAt: now, createdBy: user });
      });
    });
  });
  appendRows_('orders', orderRows);
  appendRows_('lines', lineRows);
  appendRows_('batches', batchRows);
  ['Demo Grand Hotel (DEMO)'].forEach(function (c) { addToUserList_('Customers', c); });

  // ---------- Jobs ----------
  var jobIds = idSet_('jobs');
  var J = {};
  // [key, batchKey, process, res, start, end, qty, status, actualStart, actualEnd, predKey, extra]
  var P1 = wd(-1), P2 = wd(-2), P3 = wd(-3), N1 = wd(1), N2 = wd(2), N3 = wd(3);
  var jobs = [
    ['J1', '1.1.1', 'CUT', R.C1, t(P1, '08:30'), t(P1, '12:00'), 300, 'Completed', t(P1, '08:35'), t(P1, '11:50')],
    ['J2', '1.1.2', 'CUT', R.C1, t(D0, '08:30'), t(D0, '12:00'), 300, 'In Progress', t(D0, '08:40'), '', null, { baseS: t(P1, '13:00'), baseE: t(P1, '17:00'), rev: 1 }],
    ['J3', '1.1.1', 'SEW', R.S1, t(D0, '08:30'), t(D0, '12:00'), 300, 'In Progress', t(D0, '08:30'), ''],
    ['J4', '1.1.2', 'SEW', R.S4, t(N1, '08:30'), t(N1, '15:30'), 300, 'Planned'],
    ['J5', '1.2.1', 'CUT', R.C2, t(N2, '08:30'), t(N2, '11:30'), 120, 'Planned'],
    ['J6', '1.1.1', 'QC', R.Q1, t(D0, '13:00'), t(D0, '16:00'), 300, 'Planned', '', '', 'J3'],
    ['J7', '2.1.1', 'CUT', R.C2, t(P3, '08:30'), t(P3, '14:30'), 400, 'Completed', t(P3, '08:30'), t(P3, '14:20')],
    ['J8', '2.1.1', 'SEW', R.O1, t(P3, '15:00'), dt(N1), 400, 'In Progress', t(P3, '15:00'), '', null, { exp: dt(D0), conf: dt(N1) }],
    ['J9', '2.1.1', 'QC', R.Q1, t(D0, '10:00'), t(D0, '11:30'), 400, 'Planned', '', '', 'J8'],
    ['J10', '3.1.1', 'CUT', R.C1, t(wd(-5), '08:30'), t(wd(-5), '12:30'), 200, 'Completed', t(wd(-5), '08:30'), t(wd(-5), '12:10')],
    ['J11', '3.1.1', 'SEW', R.S2, t(P3, '08:30'), t(P2, '17:30'), 200, 'In Progress', t(P3, '08:30'), t(P2, '17:00')],
    ['J12', '3.1.1', 'QC', R.Q1, t(P1, '08:30'), t(P1, '11:30'), 200, 'Completed', t(P1, '08:30'), t(P1, '11:00'), 'J11'],
    ['J13', '4.1.1', 'CUT', R.C2, t(P1, '13:00'), t(P1, '17:00'), 60, 'In Progress', t(P1, '13:10'), ''],
    ['J14', '4.1.1', 'SEW', R.S3, t(D0, '13:00'), t(D0, '17:30'), 60, 'Planned'],
    ['J15', '5.1.1', 'CUT', R.C1, t(N1, '08:30'), t(N1, '12:00'), 150, 'Planned'],
    ['J16', '6.1.1', 'CUT', R.C2, t(D0, '08:30'), t(D0, '11:30'), 500, 'In Progress', t(D0, '08:30'), ''],
    ['J17', '6.1.1', 'SEW', R.S2, t(D0, '13:00'), t(D0, '16:00'), 250, 'Planned'],
    ['J18', '6.1.1', 'SEW', R.S2, t(D0, '15:00'), t(D0, '17:30'), 250, 'Planned'],
    ['J19', '7.1.1', 'SEW', R.C2, t(D0, '10:30'), t(D0, '12:00'), 50, 'Planned'],
    ['J20', '7.1.1', 'CUT', R.C1, t(P2, '13:00'), t(P2, '17:30'), 300, 'Completed', t(P2, '13:00'), t(P2, '17:20')],
    ['J21', '7.1.1', 'SEW', R.S1, t(D0, '13:00'), t(D0, '15:00'), 125, 'Planned'],
    ['J22', '7.1.1', 'SEW', R.S1, t(D0, '15:00'), t(D0, '17:00'), 125, 'Planned'],
    ['J24', '8.1.1', 'CUT', R.C1, t(wd(-6), '08:30'), t(wd(-6), '11:00'), 200, 'Completed', t(wd(-6), '08:30'), t(wd(-6), '10:50')],
    ['J25', '8.1.1', 'SEW', R.O2, t(wd(-5), '09:00'), dt(wd(-2)), 200, 'Completed', t(wd(-5), '09:00'), t(wd(-2), '10:00'), null, { exp: dt(wd(-2)), conf: dt(wd(-2)) }],
    ['J26', '9.1.1', 'CUT', R.C2, t(wd(-8), '08:30'), t(wd(-8), '15:00'), 300, 'Completed', t(wd(-8), '08:30'), t(wd(-8), '14:45')],
    ['J27', '9.1.1', 'SEW', R.O2, t(wd(-7), '09:00'), dt(wd(-2)), 300, 'In Progress', t(wd(-7), '09:00'), '', null, { exp: dt(wd(-3)), conf: dt(wd(-2)) }],
    ['J28', '10.1.1', 'CUT', R.C1, t(N2, '13:00'), t(N3, '11:30'), 80, 'Planned', '', '', null, { note: 'งานข้ามวัน (DEMO)' }],
    ['J29', '10.1.1', 'SEW', R.O1, t(wd(4), '09:00'), dt(wd(9)), 80, 'Planned', '', '', 'J28', { exp: dt(wd(9)) }],
    ['J30', '10.2.1', 'CUT', R.C1, t(N1, '13:00'), t(N1, '16:00'), 400, 'Cancelled', '', '', null, { note: 'ยกเลิก: ลูกค้าเปลี่ยนสเปก (DEMO)' }],
    ['J31', '10.2.1', 'SEW', R.S3, t(N2, '08:30'), t(N2, '17:30'), 400, 'Blocked', '', '', null, { blocked: 'รอสเปก/แบบจากลูกค้า: ยังไม่ยืนยันสีด้าย (DEMO)', prev: 'Planned' }],
    ['J32', '10.1.1', 'QC', '', t(wd(10), '09:00'), t(wd(10), '10:00'), 80, 'Planned', '', '', 'J29']
  ];
  jobs.forEach(function (x) { J[x[0]] = nextId_('JOB-', 4, jobIds); });
  var jobRows = jobs.map(function (x) {
    var b = B[x[1]], extra = x[11] || {}, res = x[3] ? resources.filter(function (r) { return r.resourceId === x[3]; })[0] : null;
    var ext = res && res.internalExternal === 'External';
    return {
      jobId: J[x[0]], pdnId: b.pdn, orderLineId: b.line, batchId: b.id, process: x[2], sewingStep: x[2] === 'SEW' ? 'เย็บครบทุกขั้นตอน' : '',
      assignedResource: x[3], sourceType: ext ? 'External' : 'Internal', predecessorJobId: x[10] ? J[x[10]] : '',
      plannedStart: x[4], plannedEnd: x[5], baselineStart: extra.baseS || x[4], baselineEnd: extra.baseE || x[5], baselineResource: x[3],
      planRevision: extra.rev || 0, actualStart: x[8] || '', actualEnd: x[9] || '', plannedQty: x[6], completedQty: 0, rejectedQty: 0,
      jobStatus: x[7], blockedReason: extra.blocked || '', issueOwner: '', correctiveAction: '', revisedCompletionEstimate: '',
      expectedReturnDate: extra.exp || '', confirmedReturnDate: extra.conf || '', timeIsEstimate: false, jobNote: extra.note || 'DEMO',
      previousStatus: extra.prev || '', isDemo: true, createdAt: now, createdBy: user, lastUpdated: now, updatedBy: user
    };
  });
  appendRows_('jobs', jobRows);

  // ---------- Plan history ----------
  appendRows_('planhist', [{
    revisionId: nextId_('REV-', 5, idSet_('planhist')), jobId: J.J2, revisionNo: 1, oldPlannedStart: t(P1, '13:00'), oldPlannedEnd: t(P1, '17:00'), oldResource: R.C1,
    newPlannedStart: t(D0, '08:30'), newPlannedEnd: t(D0, '12:00'), newResource: R.C1, reason: 'เครื่องตัดเสีย รอช่างซ่อม (DEMO)', changedBy: user, changedAt: t(P1, '12:30'), isDemo: true
  }]);

  // ---------- Output log (งานตัด) ----------
  var outIds = idSet_('outlog');
  var outs = [['J1', P1, '11:50', 'OUTPUT', 300], ['J2', D0, '10:30', 'OUTPUT', 180], ['J7', P3, '14:20', 'OUTPUT', 400], ['J10', wd(-5), '12:10', 'OUTPUT', 200],
    ['J13', P1, '16:30', 'OUTPUT', 40], ['J13', P1, '16:30', 'REJECT', 2], ['J16', D0, '10:00', 'OUTPUT', 250], ['J20', P2, '17:20', 'OUTPUT', 300],
    ['J24', wd(-6), '10:50', 'OUTPUT', 200], ['J26', wd(-8), '14:45', 'OUTPUT', 300]];
  appendRows_('outlog', outs.map(function (o) {
    return { entryId: nextId_('OUT-', 6, outIds), jobId: J[o[0]], entryDate: t(o[1], o[2]), entryType: o[3], quantity: o[4], refEntryId: '', reason: '', remark: 'DEMO',
      overAllocation: false, updatedBy: user, recordedAt: now, requestId: '', isDemo: true };
  }));

  // ---------- Sewing transactions ----------
  var txIds = idSet_('sewtx');
  var txs = [
    ['J3', D0, '08:30', 'SEND', 300], ['J3', D0, '11:00', 'RECEIVE', 120],
    ['J8', P3, '15:00', 'SEND', 400], ['J8', P1, '10:00', 'RECEIVE', 150], ['J8', P1, '15:00', 'QC_PASS', 150], ['J8', D0, '09:30', 'RECEIVE', 100],
    ['J11', P3, '08:30', 'SEND', 200], ['J11', P2, '17:00', 'RECEIVE', 200], ['J11', P1, '09:00', 'QC_PASS', 185, 'J12'], ['J11', P1, '09:00', 'QC_FAIL', 15, 'J12', 'เย็บริมไม่ตรง'],
    ['J11', P1, '10:00', 'REWORK_SEND', 15], ['J11', D0, '09:00', 'REWORK_RECEIVE', 10], ['J11', D0, '10:00', 'QC_PASS', 10],
    ['J25', wd(-5), '09:00', 'SEND', 200], ['J25', wd(-2), '10:00', 'RECEIVE', 200], ['J25', wd(-2), '14:00', 'QC_PASS', 200],
    ['J27', wd(-7), '09:00', 'SEND', 300], ['J27', wd(-3), '11:00', 'RECEIVE', 120], ['J27', wd(-3), '15:00', 'QC_PASS', 120]
  ];
  appendRows_('sewtx', txs.map(function (x) {
    return { transactionId: nextId_('TX-', 6, txIds), sewingJobId: J[x[0]], transactionDate: t(x[1], x[2]), transactionType: x[3], quantity: x[4], refTransactionId: '',
      qcJobId: x[5] ? J[x[5]] : '', reason: x[6] || '', remark: 'DEMO', overAllocation: false, updatedBy: user, recordedAt: now, requestId: '', isDemo: true };
  }));

  // ---------- Return plans (งานเย็บภายนอก) ----------
  var rpIds = idSet_('retplan');
  var rps = [['J8', 1, P1, 150, 'CONFIRMED'], ['J8', 2, D0, 100, 'CONFIRMED'], ['J8', 3, N1, 150, 'CONFIRMED'],
    ['J27', 1, wd(-3), 120, 'CONFIRMED'], ['J27', 2, wd(-2), 180, 'CONFIRMED']];
  appendRows_('retplan', rps.map(function (r) {
    return { planId: nextId_('RP-', 4, rpIds), sewingJobId: J[r[0]], installmentNo: r[1], plannedReturnDate: dt(r[2]), plannedQty: r[3], dateStatus: r[4], note: 'DEMO', updatedBy: user, updatedAt: now, isDemo: true };
  }));

  // ---------- Completed/Rejected Qty cache ----------
  syncJobQtyCache_();

  // ตั้งวันที่ของทุกหน้าจอเป็น D0
  [SH.CUT, SH.SEW, SH.WEEK].forEach(function (name) {
    var sh = ss_().getSheetByName(name);
    if (!sh) return;
    (VIEW_CONTROLS[name] || []).forEach(function (c) { if (c.type === 'date') sh.getRange(c.cell).setValue(D0 === today ? '' : dt(D0)); });
  });
  PropertiesService.getDocumentProperties().setProperty('DEMO_LOADED_AT', String(now.getTime()));
  logChange_('LOAD_DEMO', 'System', 'DEMO', '', '', '10 PDN, ' + jobRows.length + ' งาน, ' + resources.length + ' ทรัพยากร', 'ข้อมูลทดลอง', 'DEMO');
  flushLog_();
  return 'ใส่ข้อมูล DEMO แล้ว: 10 ใบสั่งผลิต, ' + jobRows.length + ' งาน, ' + resources.length + ' ทรัพยากร\nวันอ้างอิง (D0) = ' + fmtDayTH_(D0, { weekday: true }) +
    '\nชื่อทุกรายการมีคำว่า DEMO และลบได้ที่เมนู ผู้ดูแลระบบ > ลบข้อมูล DEMO';
}

/** เขียนยอด Completed/Rejected Qty (คำนวณจาก Log) ลง DB_Jobs */
function syncJobQtyCache_() {
  clearTableCache_();
  syncJobQtyCacheFromModel_(buildModel_(loadData_()));
}

/** เมนู: ลบข้อมูล DEMO (เฉพาะแถวที่ Is Demo = TRUE) */
function removeDemoData() {
  var ui = safeUi_();
  if (ui) {
    var ans = ui.alert('ลบข้อมูล DEMO', 'ระบบจะลบเฉพาะแถวที่ Is Demo = TRUE ในทุกแท็บ (ข้อมูลจริงไม่ถูกลบ) ต้องการดำเนินการต่อหรือไม่?', ui.ButtonSet.YES_NO);
    if (ans !== ui.Button.YES) return 'ยกเลิก';
  }
  var msg = withLock_(function () { return removeDemo_(); });
  clearTableCache_();
  try { refreshAll_(); } catch (e) { /* ignore */ }
  if (ui) ui.alert('ลบข้อมูล DEMO', msg, ui.ButtonSet.OK);
  return msg;
}

function removeDemo_() {
  clearTableCache_();
  __logBuffer = [];
  var total = 0;
  ['sewtx', 'outlog', 'retplan', 'planhist', 'jobs', 'batches', 'lines', 'orders', 'availability', 'resources'].forEach(function (t) {
    var tb = openTable_(t), sh = tb.sh, last = sh.getLastRow();
    if (last < 2 || tb.col.isDemo === undefined) return;
    var vals = sh.getRange(2, 1, last - 1, tb.width).getValues();
    var keep = vals.filter(function (r) { return !bool_(r[tb.col.isDemo]); });
    var removed = vals.length - keep.length;
    if (!removed) return;
    sh.getRange(2, 1, last - 1, tb.width).clearContent();
    if (keep.length) sh.getRange(2, 1, keep.length, tb.width).setValues(keep);
    total += removed;
  });
  PropertiesService.getDocumentProperties().deleteProperty('DEMO_LOADED_AT');
  logChange_('REMOVE_DEMO', 'System', 'DEMO', '', total + ' แถว', '', 'ลบข้อมูลทดลอง', 'DEMO');
  flushLog_();
  return 'ลบข้อมูล DEMO แล้ว ' + total + ' แถว';
}
