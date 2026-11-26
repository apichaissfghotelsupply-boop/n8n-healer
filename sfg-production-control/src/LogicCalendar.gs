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
