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
