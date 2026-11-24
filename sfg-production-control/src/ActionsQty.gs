/**
 * ActionsQty.gs — คำสั่งงานจากฟอร์ม (ส่วนที่ 2): เริ่มงาน บันทึกผล ส่ง–รับคืนงานเย็บ QC ส่งแก้ ยกเลิกรายการผิด แผนรับคืน
 * กฎจำนวน:
 *  - ห้ามจำนวนติดลบ / ส่งเย็บได้ไม่เกินชิ้นงานที่พร้อมจริง / รับคืนได้ไม่เกินจำนวนที่ค้างอยู่กับช่าง
 *  - บันทึกเกินจำนวนที่จัดสรรต้องยืนยันพร้อมเหตุผล (เก็บธง Over Allocation)
 *  - ยอดสะสมคำนวณจาก Log เสมอ (ไม่ให้ผู้ใช้กรอกยอดสะสม)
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

function checkSewQ_(q) {
  var b = sewBuckets_(q);
  if (q.sent < 0 || q.received < 0) fail_('ยอดส่ง/รับคืนจะติดลบ');
  if (b.pendingSew < 0) fail_('รับคืนเกินจำนวนที่ส่ง (ค้างเย็บจะติดลบ ' + b.pendingSew + ')');
  if (b.inRework < 0) fail_('รับงานแก้คืนเกินจำนวนที่ส่งแก้');
  if (b.awaitingQC < 0) fail_('ผลตรวจ QC เกินจำนวนชิ้นที่รับคืนมารอตรวจ');
  if (b.awaitingRework < 0) fail_('ส่งแก้/ตัดของเสียเกินจำนวนที่ไม่ผ่าน QC');
}

/** ปรับสถานะงานเย็บอัตโนมัติจากยอดใน Log (ไม่แตะงาน Blocked/Cancelled) */
function autoSewStatus_(ctx, j, row, q, eventDate) {
  if (j.status === JS.CANCELLED || j.status === JS.BLOCKED) return '';
  var b = sewBuckets_(q);
  var done = j.plannedQty > 0 && q.received >= j.plannedQty && b.inRework <= 0 && b.awaitingRework <= 0;
  var cur = str_(row.jobStatus) || JS.PLANNED, ch = {};
  if (done && cur !== JS.COMPLETED) {
    ch.jobStatus = JS.COMPLETED; ch.actualEnd = eventDate;
    if (!row.actualStart) ch.actualStart = eventDate;
  } else if (!done && cur === JS.COMPLETED && (b.inRework > 0 || b.awaitingRework > 0)) {
    ch.jobStatus = JS.IN_PROGRESS;
  } else if (cur === JS.PLANNED && (q.sent > 0 || q.received > 0)) {
    ch.jobStatus = JS.IN_PROGRESS;
    if (!row.actualStart) ch.actualStart = eventDate;
  }
  if (!Object.keys(ch).length) return '';
  logDiff_('AUTO_STATUS', 'Job', j.id, row, ch, 'ปรับอัตโนมัติจากยอดส่ง–รับคืน');
  ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
  updateRow_('jobs', row, ch);
  return ch.jobStatus;
}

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

/* ======================= เริ่มงาน ======================= */

function sfgStartJob(p) {
  return runAction_('START_JOB', p, function (ctx) {
    var j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (j.status === JS.COMPLETED || j.status === JS.CANCELLED) fail_('งาน ' + j.id + ' ปิดแล้ว (' + j.status + ')');
    if (j.status === JS.BLOCKED) fail_('งานนี้ติดปัญหาอยู่ — ใช้เมนู แจ้งปัญหา > ปลดสถานะติดปัญหา ก่อนเริ่มงาน');
    if (j.status === JS.IN_PROGRESS && row.actualStart) fail_('งานนี้เริ่มไปแล้วเมื่อ ' + fmtLM_(toLM_(row.actualStart)));
    var when = pDT_(p.actualStart) || ctx.now;
    var line = ctx.m.lines[j.lineId];
    if (j.process === 'CUT' && line && line.material !== 'Ready') ctx.warnings.push('วัตถุดิบของรายการนี้ยังไม่พร้อม (' + (MATERIAL_TH[line.material] || line.material) + ')');
    var msg = 'เริ่มงาน ' + j.id + ' แล้ว';
    if (j.process === 'SEW') {
      var sendQty = num_(p.sendQty);
      if (sendQty > 0) {
        if (sendQty > j.availableInput) fail_('รับชิ้นงานได้สูงสุด ' + fmtQty_(j.availableInput) + ' (ชิ้นงานพร้อมจริงจากขั้นก่อน)');
        if (j.sq.sent + sendQty > j.plannedQty && !p.confirmOver) return { needConfirm: true, message: 'จำนวนส่งรวมจะเกินจำนวนตามแผน ' + fmtQty_(j.plannedQty) + ' — ยืนยันพร้อมเหตุผล' };
        if (j.sq.sent + sendQty > j.plannedQty && !str_(p.reason)) fail_('กรุณาระบุเหตุผลที่ส่งเกินจำนวนตามแผน');
        appendRows_('sewtx', assignTxIds_([sewTxRow_(ctx, j.id, 'SEND', sendQty, when, { remark: 'ส่งชิ้นงานตอนเริ่มงาน', reason: str_(p.reason), over: j.sq.sent + sendQty > j.plannedQty })]));
        msg += ' และบันทึกส่งชิ้นงาน ' + fmtQty_(sendQty);
      } else if (j.availableInput <= 0 && j.sq.sent <= 0) ctx.warnings.push('ยังไม่มีชิ้นงานพร้อมจากขั้นก่อนหน้า');
    }
    if (j.process === 'QC') {
      var pred = ctx.m.jobs[j.predId];
      var waiting = pred && pred.process === 'SEW' ? pred.sq.awaitingQC : (ctx.m.batches[j.batchId] ? ctx.m.batches[j.batchId].awaitingQC : 0);
      if (waiting <= 0) ctx.warnings.push('ยังไม่มีชิ้นงานรอตรวจ QC');
    }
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
 * QC : {jobId, passQty, failQty, sewJobId, entryDate, close}
 * SEW: ส่งต่อให้ sfgRecordSewingTx (RECEIVE)
 */
function sfgRecordOutput(p) {
  var probe = null;
  try { clearTableCache_(); var row = findRow_('jobs', str_(p.jobId)); probe = row ? str_(row.process).toUpperCase() : null; } catch (e) { probe = null; }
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
    var msgs = [];
    if (j.process === 'QC') {
      var pass = num_(p.passQty), failQ = num_(p.failQty);
      if (pass < 0 || failQ < 0) fail_('จำนวนต้องไม่ติดลบ');
      if (pass + failQ > 0) {
        var target = ctx.m.jobs[str_(p.sewJobId)] || ctx.m.jobs[j.predId];
        if (!target || target.process !== 'SEW') fail_('กรุณาเลือกงานเย็บที่ตรวจ QC');
        if (!target.isFinal) fail_(target.id + ' เป็นขั้นตอนเย็บกลางทาง ให้ตรวจ QC ที่งานเย็บขั้นสุดท้าย');
        if (target.batchId !== j.batchId) ctx.warnings.push('งานเย็บ ' + target.id + ' อยู่คนละล็อตกับงาน QC');
        if (pass + failQ > target.sq.awaitingQC) fail_('ตรวจได้ไม่เกินจำนวนที่รับคืนมารอตรวจ ' + fmtQty_(target.sq.awaitingQC) + ' ชิ้น (' + target.id + ')');
        var txs = [];
        if (pass > 0) txs.push(sewTxRow_(ctx, target.id, 'QC_PASS', pass, when, { qcJobId: j.id, remark: str_(p.remark) }));
        if (failQ > 0) txs.push(sewTxRow_(ctx, target.id, 'QC_FAIL', failQ, when, { qcJobId: j.id, remark: str_(p.remark), reason: str_(p.failReason) }));
        appendRows_('sewtx', assignTxIds_(txs));
        var tq = applySewQty_(applySewQty_(cloneSewQ_(target.sq), 'QC_PASS', pass), 'QC_FAIL', failQ);
        autoSewStatus_(ctx, target, jobRowOrFail_(target.id), tq, when);
        msgs.push('ผ่าน QC ' + fmtQty_(pass) + ' / ไม่ผ่าน ' + fmtQty_(failQ) + ' (' + target.id + ')');
        if (failQ > 0) ctx.warnings.push('มีชิ้นงานไม่ผ่าน QC ' + fmtQty_(failQ) + ' — บันทึกส่งแก้ได้ที่เมนู บันทึกส่งเย็บ (ประเภท ส่งแก้)');
        var doneAfter = j.qcq.pass + j.qcq.fail + pass + failQ;
        if (doneAfter > j.plannedQty && j.plannedQty > 0) ctx.warnings.push('ตรวจรวม ' + fmtQty_(doneAfter) + ' เกินจำนวนตามแผนงาน QC ' + fmtQty_(j.plannedQty));
      }
    } else {
      var good = num_(p.goodQty), rej = num_(p.rejectQty), adj = num_(p.adjustQty);
      if (good < 0 || rej < 0) fail_('จำนวนต้องไม่ติดลบ (ถ้าต้องลดยอดให้ใช้ ปรับยอด พร้อมเหตุผล)');
      if (adj !== 0 && !str_(p.reason)) fail_('การปรับยอดต้องระบุเหตุผล');
      if (j.out.good + adj < 0) fail_('ปรับยอดแล้วยอดทำได้จะติดลบ');
      var newGood = j.out.good + good + adj;
      var over = newGood > j.plannedQty && (good > 0 || adj > 0);
      if (over && !p.confirmOver) return { needConfirm: true, message: 'ยอดทำได้รวม ' + fmtQty_(newGood) + ' จะเกินจำนวนตามแผน ' + fmtQty_(j.plannedQty) + ' — ถ้าผลิตเกินจริงให้ยืนยันพร้อมเหตุผล' };
      if (over && !str_(p.reason)) fail_('กรุณาระบุเหตุผลที่บันทึกเกินจำนวนตามแผน');
      if (j.process === 'CUT' && adj < 0) {
        var b = ctx.m.batches[j.batchId];
        if (b && b.cutGood + adj < b.firstSent) fail_('ลดยอดตัดไม่ได้ เพราะส่งเย็บไปแล้ว ' + fmtQty_(b.firstSent) + ' ชิ้น');
      }
      var outs = [];
      if (good > 0) outs.push({ type: 'OUTPUT', qty: good });
      if (rej > 0) outs.push({ type: 'REJECT', qty: rej });
      if (adj !== 0) outs.push({ type: 'ADJUST_OUTPUT', qty: adj });
      if (!outs.length && !p.close) fail_('กรุณากรอกจำนวนทำได้/เสีย หรือเลือกปิดงาน');
      var existing = idSet_('outlog');
      appendRows_('outlog', outs.map(function (o) {
        return { entryId: nextId_('OUT-', 6, existing), jobId: j.id, entryDate: when, entryType: o.type, quantity: o.qty, refEntryId: '',
          reason: str_(p.reason), remark: str_(p.remark), overAllocation: over, updatedBy: ctx.user, recordedAt: ctx.now, requestId: p.requestId || '', isDemo: false };
      }));
      if (good || rej || adj) msgs.push('ทำได้ ' + fmtQty_(good + adj) + (rej ? ' เสีย ' + fmtQty_(rej) : '') + ' (สะสม ' + fmtQty_(newGood) + '/' + fmtQty_(j.plannedQty) + ')');
      if (!p.close && newGood >= j.plannedQty && j.plannedQty > 0) ctx.warnings.push('ยอดครบตามแผนแล้ว — ถ้าเสร็จงานให้เลือก ปิดงาน');
    }
    var ch = {};
    if (str_(row.jobStatus) === JS.PLANNED) { ch.jobStatus = JS.IN_PROGRESS; if (!row.actualStart) ch.actualStart = when; }
    if (p.close) {
      ch.jobStatus = JS.COMPLETED;
      ch.actualEnd = pDT_(p.actualEnd) || when;
      if (!row.actualStart) ch.actualStart = when;
      msgs.push('ปิดงานแล้ว');
    }
    if (Object.keys(ch).length) {
      logDiff_(p.close ? 'CLOSE_JOB' : 'RECORD_OUTPUT', 'Job', j.id, row, ch, str_(p.reason));
      ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
      updateRow_('jobs', row, ch);
    }
    return { message: j.id + ': ' + msgs.join(' · ') };
  });
}

/* ======================= ส่ง–รับคืนงานเย็บ ======================= */

/**
 * p = {jobId, type, qty, date, reason, remark, confirmOver, qcPass, qcFail, expectedReturn, confirmedReturn, close}
 * type: SEND / RECEIVE / REWORK_SEND / REWORK_RECEIVE / QC_PASS / QC_FAIL / SCRAP / ADJUST_SEND / ADJUST_RECEIVE
 */
function sfgRecordSewingTx(p) {
  return runAction_('SEWING_TX', p, function (ctx) {
    var m = ctx.m, j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (j.process !== 'SEW') fail_(j.id + ' ไม่ใช่งานเย็บ');
    if (j.status === JS.CANCELLED) fail_('งานนี้ถูกยกเลิกแล้ว');
    var type = str_(p.type).toUpperCase();
    if (type === 'QC') {
      // ผลตรวจ QC ครั้งเดียว: ผ่าน + ไม่ผ่าน
      var pq = num_(p.qcPass), fq = num_(p.qcFail);
      if (pq < 0 || fq < 0 || pq + fq <= 0) fail_('กรุณากรอกจำนวนผ่าน / ไม่ผ่าน QC');
      if (!j.isFinal) fail_(j.id + ' เป็นขั้นตอนเย็บกลางทาง — QC บันทึกที่งานเย็บขั้นสุดท้าย');
      if (pq + fq > j.sq.awaitingQC) fail_('ตรวจได้ไม่เกินจำนวนที่รับคืนมารอตรวจ ' + fmtQty_(Math.max(0, j.sq.awaitingQC)) + ' ชิ้น');
      var whenQ = pDT_(p.date) || ctx.now, qrows = [];
      if (pq > 0) qrows.push(sewTxRow_(ctx, j.id, 'QC_PASS', pq, whenQ, { remark: str_(p.remark), qcJobId: str_(p.qcJobId) }));
      if (fq > 0) qrows.push(sewTxRow_(ctx, j.id, 'QC_FAIL', fq, whenQ, { remark: str_(p.remark), reason: str_(p.failReason), qcJobId: str_(p.qcJobId) }));
      var qq = applySewQty_(applySewQty_(cloneSewQ_(j.sq), 'QC_PASS', pq), 'QC_FAIL', fq);
      checkSewQ_(qq);
      appendRows_('sewtx', assignTxIds_(qrows));
      var ns = autoSewStatus_(ctx, j, row, qq, whenQ);
      if (fq > 0) ctx.warnings.push('ไม่ผ่าน QC ' + fmtQty_(fq) + ' ชิ้น — บันทึกส่งแก้ได้ที่เมนู บันทึกส่งเย็บ (ประเภท ส่งแก้)');
      return { message: j.id + ': ผ่าน QC ' + fmtQty_(pq) + ' · ไม่ผ่าน ' + fmtQty_(fq) + ' · รอตรวจคงเหลือ ' + fmtQty_(sewBuckets_(qq).awaitingQC) + (ns ? ' · สถานะ → ' + (JOB_STATUS_TH[ns] || ns) : '') };
    }
    if (SEWTX_TYPES.indexOf(type) < 0 || type === 'VOID') fail_('ประเภทรายการไม่ถูกต้อง');
    var qty = num_(p.qty);
    var isAdj = type === 'ADJUST_SEND' || type === 'ADJUST_RECEIVE';
    if (isAdj) { if (qty === 0) fail_('กรุณาระบุจำนวนปรับยอด (+/−)'); if (!str_(p.reason)) fail_('การปรับยอดต้องระบุเหตุผล'); }
    else if (!(qty > 0)) fail_('จำนวนต้องมากกว่า 0');
    if (type === 'SCRAP' && !str_(p.reason)) fail_('การตัดเป็นของเสียต้องระบุเหตุผล');
    if ((type === 'QC_PASS' || type === 'QC_FAIL' || type === 'REWORK_SEND' || type === 'SCRAP') && !j.isFinal) {
      fail_(j.id + ' เป็นขั้นตอนเย็บกลางทาง — QC และส่งแก้บันทึกที่งานเย็บขั้นสุดท้าย');
    }
    var when = pDT_(p.date) || ctx.now;
    var q = cloneSewQ_(j.sq), over = false;
    if (type === 'SEND' || (type === 'ADJUST_SEND' && qty > 0)) {
      if (qty > j.availableInput) fail_('ส่งได้สูงสุด ' + fmtQty_(j.availableInput) + ' ชิ้น (ชิ้นงานพร้อมจริงจาก' + (j.inputFrom === 'BATCH' ? 'การตัดของล็อต ' + j.batchId : 'งาน ' + j.inputFrom) + ')');
      if (q.sent + qty > j.plannedQty) {
        over = true;
        if (!p.confirmOver) return { needConfirm: true, message: 'ยอดส่งรวม ' + fmtQty_(q.sent + qty) + ' จะเกินจำนวนตามแผน ' + fmtQty_(j.plannedQty) + ' — ยืนยันพร้อมเหตุผล' };
        if (!str_(p.reason)) fail_('กรุณาระบุเหตุผลที่ส่งเกินจำนวนตามแผน');
      }
    }
    applySewQty_(q, type, qty);
    var rows = [sewTxRow_(ctx, j.id, type, qty, when, { reason: str_(p.reason), remark: str_(p.remark), over: over })];
    var qcPass = num_(p.qcPass), qcFail = num_(p.qcFail);
    if ((type === 'RECEIVE' || type === 'REWORK_RECEIVE') && (qcPass > 0 || qcFail > 0)) {
      if (!j.isFinal) fail_('งานเย็บกลางทางไม่ต้องบันทึก QC');
      if (qcPass < 0 || qcFail < 0) fail_('จำนวน QC ต้องไม่ติดลบ');
      applySewQty_(q, 'QC_PASS', qcPass); applySewQty_(q, 'QC_FAIL', qcFail);
      if (qcPass > 0) rows.push(sewTxRow_(ctx, j.id, 'QC_PASS', qcPass, when, { remark: 'ตรวจตอนรับคืน' }));
      if (qcFail > 0) rows.push(sewTxRow_(ctx, j.id, 'QC_FAIL', qcFail, when, { remark: 'ตรวจตอนรับคืน', reason: str_(p.failReason) }));
    }
    checkSewQ_(q);
    appendRows_('sewtx', assignTxIds_(rows));

    var ch = {};
    if (type === 'SEND' && j.external) {
      if (p.expectedReturn) ch.expectedReturnDate = pDate_(p.expectedReturn);
      else if (!row.expectedReturnDate) {
        ch.expectedReturnDate = fromLM_((dayOf_(toLM_(when)) + m.cfg.leadDays) * DAY_MIN);
        ctx.warnings.push('ตั้งวันคืนคาดการณ์อัตโนมัติ ' + fmtDayTH_(dayOf_(toLM_(ch.expectedReturnDate))) + ' — อัปเดตเมื่อผู้รับเย็บยืนยัน');
      }
    }
    if (p.confirmedReturn) ch.confirmedReturnDate = pDate_(p.confirmedReturn);
    if (Object.keys(ch).length) {
      logDiff_('UPDATE_RETURN_DATE', 'Job', j.id, row, ch, 'บันทึกพร้อมการส่งเย็บ');
      ch.lastUpdated = ctx.now; ch.updatedBy = ctx.user;
      updateRow_('jobs', row, ch);
    }
    var newStatus = autoSewStatus_(ctx, j, row, q, when);
    if (p.close && str_(row.jobStatus) !== JS.COMPLETED) {
      if (!str_(p.reason) && q.received < j.plannedQty) fail_('ปิดงานก่อนรับคืนครบต้องระบุเหตุผล');
      var cc = { jobStatus: JS.COMPLETED, actualEnd: when };
      logDiff_('CLOSE_JOB', 'Job', j.id, row, cc, str_(p.reason) || 'รับคืนครบ');
      cc.lastUpdated = ctx.now; cc.updatedBy = ctx.user;
      updateRow_('jobs', row, cc);
      newStatus = JS.COMPLETED;
    }
    var b = sewBuckets_(q);
    var summary = SEWTX_TH[type] + ' ' + fmtQty_(qty) + ' · ส่งรวม ' + fmtQty_(q.sent) + ' · รับคืน ' + fmtQty_(q.received) + ' · ค้างเย็บ ' + fmtQty_(b.pendingSew);
    if (b.awaitingQC > 0) summary += ' · รอ QC ' + fmtQty_(b.awaitingQC);
    if (b.awaitingRework > 0 || b.inRework > 0) summary += ' · รอแก้ ' + fmtQty_(Math.max(0, b.awaitingRework)) + ' · กำลังแก้ ' + fmtQty_(Math.max(0, b.inRework));
    if (newStatus) summary += ' · สถานะ → ' + (JOB_STATUS_TH[newStatus] || newStatus);
    return { message: j.id + ': ' + summary, buckets: b };
  });
}

/* ======================= ยกเลิกรายการที่บันทึกผิด ======================= */

/** ยกเลิกรายการ (VOID) แทนการลบแถว — ตรวจว่าไม่ทำให้ยอดปลายทางติดลบ */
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
    // จำลองผลหลังยกเลิก แล้วตรวจยอดทุกขั้นตอน
    var data2 = {};
    for (var k in ctx.data) data2[k] = ctx.data[k];
    var voidRow = isTx ? { transactionType: 'VOID', refTransactionId: id } : { entryType: 'VOID', refEntryId: id };
    data2[table] = ctx.data[table].concat([voidRow]);
    var m2 = buildModel_(data2, ctx.m.nowLM);
    var jobId = str_(isTx ? row.sewingJobId : row.jobId);
    var j2 = m2.jobs[jobId];
    if (j2 && j2.process === 'SEW') {
      try { checkSewQ_(j2.sq); } catch (e) { fail_('ยกเลิกไม่ได้: ' + e.message + ' — ให้ยกเลิกรายการที่เกิดทีหลังก่อน'); }
    }
    for (var bid in m2.batches) {
      var b2 = m2.batches[bid];
      if (b2.cutGood < b2.firstSent) fail_('ยกเลิกไม่ได้: ล็อต ' + bid + ' ส่งเย็บไปแล้วมากกว่ายอดตัดที่จะเหลือ');
    }
    for (var sid in m2.successors) {
      var pj = m2.jobs[sid];
      var sentNext = sum_(m2.successors[sid], function (x) { return x.sq.sent; });
      if (pj && pj.sq.received < sentNext) fail_('ยกเลิกไม่ได้: งาน ' + sid + ' ส่งต่อขั้นถัดไปแล้วมากกว่ายอดรับคืนที่จะเหลือ');
    }
    if (isTx) {
      var vr = sewTxRow_(ctx, jobId, 'VOID', num_(row.quantity), ctx.now, { ref: id, reason: reason, remark: 'ยกเลิก ' + type });
      appendRows_('sewtx', assignTxIds_([vr]));
      if (j2 && j2.process === 'SEW') autoSewStatus_(ctx, ctx.m.jobs[jobId], jobRowOrFail_(jobId), cloneSewQ_(j2.sq), ctx.now);
    } else {
      appendRows_('outlog', [{
        entryId: nextId_('OUT-', 6, idSet_('outlog')), jobId: jobId, entryDate: ctx.now, entryType: 'VOID', quantity: num_(row.quantity),
        refEntryId: id, reason: reason, remark: 'ยกเลิก ' + type, overAllocation: false, updatedBy: ctx.user, recordedAt: ctx.now,
        requestId: p.requestId || '', isDemo: false
      }]);
    }
    logChange_('VOID', isTx ? 'SewingTx' : 'OutputLog', id, 'status', type + ' ' + num_(row.quantity), 'VOID', reason);
    return { message: 'ยกเลิกรายการ ' + id + ' แล้ว (ยอดคำนวณใหม่จาก Log อัตโนมัติ)' };
  });
}

/* ======================= แผนรับคืนงานเย็บภายนอก ======================= */

/** p = {jobId, expectedReturn, confirmedReturn, installments:[{date, qty, confirmed}], reason} */
function sfgSetReturnPlan(p) {
  return runAction_('RETURN_PLAN', p, function (ctx) {
    var j = jobOrFail_(ctx, p.jobId), row = jobRowOrFail_(p.jobId);
    if (j.process !== 'SEW') fail_('แผนรับคืนใช้กับงานเย็บเท่านั้น');
    var inst = (p.installments || []).filter(function (x) { return x.date || num_(x.qty); });
    inst.forEach(function (x, i) {
      if (!x.date) fail_('งวดที่ ' + (i + 1) + ': กรุณาระบุวันนัดรับคืน');
      if (!(num_(x.qty) > 0)) fail_('งวดที่ ' + (i + 1) + ': จำนวนต้องมากกว่า 0');
    });
    var tot = sum_(inst, function (x) { return x.qty; });
    if (inst.length && tot !== j.plannedQty) ctx.warnings.push('ผลรวมแผนรับคืน ' + fmtQty_(tot) + ' ไม่เท่าจำนวนตามแผน ' + fmtQty_(j.plannedQty));
    var old = readRows_('retplan').filter(function (r) { return str_(r.sewingJobId) === j.id; });
    var oldTxt = old.map(function (r) { return fmtDM_(dayOrNull_(r.plannedReturnDate)) + '×' + num_(r.plannedQty) + (str_(r.dateStatus) === 'CONFIRMED' ? '✓' : ''); }).join(', ');
    if (old.length) deleteRows_('retplan', old);
    var existing = idSet_('retplan');
    var rows = inst.map(function (x, i) {
      return { planId: nextId_('RP-', 4, existing), sewingJobId: j.id, installmentNo: i + 1, plannedReturnDate: pDate_(x.date), plannedQty: num_(x.qty),
        dateStatus: x.confirmed ? 'CONFIRMED' : 'ESTIMATE', note: str_(x.note), updatedBy: ctx.user, updatedAt: ctx.now, isDemo: false };
    });
    if (rows.length) appendRows_('retplan', rows);
    var newTxt = rows.map(function (r) { return fmtDM_(dayOrNull_(r.plannedReturnDate)) + '×' + r.plannedQty + (r.dateStatus === 'CONFIRMED' ? '✓' : ''); }).join(', ');
    if (oldTxt !== newTxt) logChange_('RETURN_PLAN', 'Job', j.id, 'Return Plan', oldTxt, newTxt, str_(p.reason));
    var ch = {};
    if (p.expectedReturn !== undefined) ch.expectedReturnDate = pDate_(p.expectedReturn) || '';
    if (p.confirmedReturn !== undefined) ch.confirmedReturnDate = pDate_(p.confirmedReturn) || '';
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
