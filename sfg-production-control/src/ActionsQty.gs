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
