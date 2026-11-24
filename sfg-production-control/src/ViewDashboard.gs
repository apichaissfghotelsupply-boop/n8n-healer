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
