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
