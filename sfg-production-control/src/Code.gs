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
