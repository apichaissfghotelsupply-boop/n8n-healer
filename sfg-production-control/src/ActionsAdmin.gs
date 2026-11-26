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
