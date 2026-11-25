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
