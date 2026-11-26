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
