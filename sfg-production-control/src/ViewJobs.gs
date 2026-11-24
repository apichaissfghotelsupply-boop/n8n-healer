/**
 * ViewJobs.gs — TAB 06 จัดการงาน (Job Management) — จุดทำงานหลักของ Production Lead
 *  - ตารางงานทั้งหมดพร้อมแผนตั้งต้น/แผนล่าสุด/ผลจริง และธงเตือน
 *  - คลิกแถวงาน แล้วใช้เมนู SFG Production (ระบบดึง Job ID ที่เลือกให้อัตโนมัติ)
 *  - รายการที่ยังวางแผนไม่ครบ (ล็อตที่ยังไม่มีงานตัด/เย็บ/QC ครบจำนวน)
 */

function jobMatches_(m, j, ctl) {
  var st = ctl.status;
  if (st === 'งานที่ยังไม่ปิด' && !j.active) return false;
  if (st === 'มีธงเตือน' && (!j.active || !j.flags.length)) return false;
  if (JOB_STATUS_LIST.indexOf(st) >= 0 && j.status !== st) return false;
  if (ctl.process && ctl.process !== ALL_OPTION && j.process !== ctl.process) return false;
  if (ctl.resource && j.resId !== ctl.resource) return false;
  if (ctl.pdn && j.pdnId !== ctl.pdn) return false;
  var q = str_(ctl.search).toLowerCase();
  if (q) {
    var hay = [j.id, j.pdnId, j.batchId, customerText_(m, j), productText_(m, j), resLabel_(m, j.resId)].join(' ').toLowerCase();
    if (hay.indexOf(q) < 0) return false;
  }
  return true;
}

function renderJobsView_(sh, m) {
  var cv = new Canvas_();
  var ctl = readControls_(sh, SH.JOBS, m);
  var width = 23;
  var r = drawHeader_(cv, SH.JOBS, '🗂 จัดการงาน (Job Management) — สำหรับ Production Lead',
    'วิธีใช้: ① คลิกแถวงาน ② เมนู SFG Production > เลือกคำสั่ง (เริ่มงาน / บันทึกผล / แจ้งปัญหา / ส่งเย็บ / รับคืน / เลื่อนแผน) — ระบบดึง Job ID ที่เลือกให้เอง · ห้ามพิมพ์แก้ในตารางนี้', ctl, width);
  var jobs = m.jobList.filter(function (j) { return jobMatches_(m, j, ctl); }).sort(function (a, b) {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return (a.s === null) - (b.s === null) || (a.s || 0) - (b.s || 0) || (a.id < b.id ? -1 : 1);
  });
  var cnt = { active: 0, flagged: 0 };
  m.jobList.forEach(function (j) { if (j.active) { cnt.active++; if (j.flags.length) cnt.flagged++; } });
  r = sectionTitle_(cv, r, width, 'งานผลิต — แสดง ' + jobs.length + ' งาน (งานที่ยังไม่ปิดทั้งหมด ' + cnt.active + ' · มีธงเตือน ' + cnt.flagged + ')');
  var headers = ['Job ID', 'PDN', 'ลูกค้า', 'สินค้า', 'Batch', 'ขั้นตอน', 'ขั้นตอนเย็บ / งานก่อนหน้า', 'ผู้รับผิดชอบ', 'ภายใน/นอก', 'เริ่ม (แผนล่าสุด)', 'จบ (แผนล่าสุด)',
    'แผนตั้งต้น (Baseline)', 'เลื่อนแผน (ครั้ง)', 'เริ่มจริง', 'จบจริง', 'แผน', 'ทำได้', 'เสีย/ไม่ผ่าน', 'สถานะ', 'ธงเตือน', 'ปัญหา · ผู้แก้ · แนวทาง · คาดเสร็จ', 'อัปเดตล่าสุด', 'โดย'];
  r = tableHeader_(cv, r, 1, headers);
  var top = r;
  jobs.forEach(function (j, i) {
    var colr = statusColor_(j);
    var ext = j.external && j.process === 'SEW';
    var startTxt = j.s !== null ? (ext ? fmtDayTH_(dayOf_(j.s)) : fmtLM_(j.s, true)) : '–';
    var endTxt = ext ? (j.dueDay !== null ? fmtDayTH_(j.dueDay) + (j.confRetDay !== null ? ' ✓' : ' (คาด)') : '–') : (j.e !== null ? fmtLM_(j.e, true) : '–');
    var fmtB = function (x) { return ext ? fmtDM_(dayOf_(x)) : fmtLM_(x); };
    var base = (j.bs !== null ? fmtB(j.bs) : '') + (j.be !== null ? '–' + fmtB(j.be) : '') + (j.bRes && j.bRes !== j.resId ? ' · ' + resLabel_(m, j.bRes) : '');
    var issue = [j.blockedReason, j.issueOwner ? 'ผู้แก้: ' + j.issueOwner : '', j.corrective ? 'แนวทาง: ' + j.corrective : '', j.revisedLM !== null ? 'คาดเสร็จ ' + fmtLM_(j.revisedLM) : ''].filter(String).join(' · ');
    var done = j.process === 'SEW' ? fmtQty_(j.sq.received) + (j.sq.sent ? ' / ส่ง ' + fmtQty_(j.sq.sent) : '') : fmtQty_(j.completedQty);
    var vals = [j.id, j.pdnId, customerText_(m, j), productText_(m, j), j.batchId.replace(j.pdnId + '-', ''), PROCESS_ICON[j.process] + ' ' + PROCESS_TH[j.process],
      (j.process === 'SEW' ? j.step : '') + (j.predId ? (j.process === 'SEW' ? ' · ' : '') + 'ต่อจาก ' + j.predId : ''), resLabel_(m, j.resId), j.external ? 'ภายนอก' : 'ภายใน',
      startTxt, endTxt, base, String(j.rev || 0), j.as !== null ? fmtLM_(j.as) : '', j.ae !== null ? fmtLM_(j.ae) : '', fmtQty_(j.plannedQty), done, fmtQty_(j.rejectedQty),
      JOB_STATUS_TH[j.dispStatus] || j.dispStatus, flagDetail_(j).replace(/\n/g, ' | '), issue, j.lastUpdatedLM !== null ? fmtLM_(j.lastUpdatedLM) : '', j.updatedBy];
    cv.row(r, 1, vals, ST.td);
    zebra_(cv, r, 1, headers.length, i);
    cv.set(r, 1, j.id, { fs: 9, b: true, fc: C.BLUE });
    cv.set(r, 19, vals[18], { bg: colr.body, fc: colr.font, b: true, fs: 9, ha: 'center' });
    if (j.flags.length) cv.set(r, 20, vals[19], { fs: 8, fc: hasRed_(j) ? C.RED : '#B45309', b: hasRed_(j), wrap: 'WRAP' });
    if (j.rev > 0) cv.set(r, 13, vals[12], { fs: 9, ha: 'center', b: true, fc: '#B45309' });
    if (j.status === JS.CANCELLED) cv.style(r, 1, r, headers.length, { fc: '#94A3B8' });
    for (var c = 16; c <= 18; c++) cv.cell(r, c).ha = 'right';
    cv.cell(r, 21).wrap = 'WRAP';
    cv.heights[r] = j.flags.length > 1 || issue.length > 40 ? 34 : 22;
    r++;
  });
  if (!jobs.length) cv.set(r++, 1, 'ไม่มีงานตามตัวกรอง — เพิ่มงานได้ที่เมนู SFG Production > เพิ่มงานผลิต', ST.muted);
  r++;

  // รายการที่ยังวางแผนไม่ครบ
  r = sectionTitle_(cv, r, width, '🧩 ล็อต/รายการที่ยังวางแผนไม่ครบ (สร้างงานได้ที่เมนู เพิ่มงานผลิต)');
  r = tableHeader_(cv, r, 1, ['PDN', 'ลูกค้า', 'สินค้า', 'Batch', 'จำนวนล็อต', 'งานตัด (จัดสรร)', 'ตัดได้', 'งานเย็บ (จัดสรร)', 'รับคืนจากเย็บ', 'งาน QC (จัดสรร)', 'ผ่าน QC', 'วัตถุดิบ', 'สิ่งที่ต้องทำ']);
  var gaps = 0;
  m.orderList.filter(function (o) { return o.active && (!ctl.pdn || o.id === ctl.pdn); }).forEach(function (o) {
    o.lines.forEach(function (l) {
      if (l.unbatched > 0) {
        cv.row(r, 1, [o.id, o.customer, l.product, '(ยังไม่แบ่ง)', fmtQty_(l.unbatched), '', '', '', '', '', '', MATERIAL_TH[l.material] || l.material, 'แบ่ง Batch เพิ่ม ' + fmtQty_(l.unbatched)], ST.td);
        cv.cell(r, 13).fc = '#B45309'; r++; gaps++;
      }
      l.batches.forEach(function (b) {
        var todo = [];
        if (b.cutPlanned < b.qty && b.cutGood < b.qty) todo.push('สร้างงานตัด ' + fmtQty_(b.qty - b.cutPlanned));
        if (b.sewPlannedFirst < b.qty && b.finalReceived < b.qty) todo.push('สร้างงานเย็บ ' + fmtQty_(b.qty - b.sewPlannedFirst));
        if (!todo.length) return;
        cv.row(r, 1, [o.id, o.customer, l.product, b.id.replace(o.id + '-', ''), fmtQty_(b.qty), fmtQty_(b.cutPlanned), fmtQty_(b.cutGood), fmtQty_(b.sewPlannedFirst),
          fmtQty_(b.finalReceived), fmtQty_(b.qcPlanned), fmtQty_(b.qcPass), MATERIAL_TH[l.material] || l.material, todo.join(' · ')], ST.td);
        zebra_(cv, r, 1, 13, gaps);
        cv.set(r, 13, todo.join(' · '), { fs: 9, fc: '#B45309', wrap: 'OVERFLOW' });
        r++; gaps++;
      });
    });
  });
  if (!gaps) cv.set(r++, 1, '✓ ทุกล็อตมีงานครบจำนวนแล้ว', { fc: C.GREEN, b: true });
  r++;

  // ประวัติการเลื่อนแผนล่าสุด
  r = sectionTitle_(cv, r, width, '🕘 การเลื่อนแผนล่าสุด (แผนเดิม → แผนใหม่ · ประวัติทั้งหมดอยู่ที่ DB_PlanHistory)');
  r = tableHeader_(cv, r, 1, ['เวลาเปลี่ยน', 'Job ID', 'ครั้งที่', 'แผนเดิม', 'ผู้รับผิดชอบเดิม', 'แผนใหม่', 'ผู้รับผิดชอบใหม่', 'เหตุผล', 'ผู้เปลี่ยน']);
  var hist = (m.planhist || []).slice(0, 15);
  hist.forEach(function (h, i) {
    cv.row(r, 1, [h.at, h.jobId, String(h.no), h.oldTxt, resLabel_(m, h.oldRes), h.newTxt, resLabel_(m, h.newRes), h.reason, h.by], ST.td);
    zebra_(cv, r, 1, 9, i);
    r++;
  });
  if (!hist.length) cv.set(r++, 1, 'ยังไม่มีการเลื่อนแผน', ST.muted);
  var widths = [92, 120, 160, 170, 76, 64, 150, 130, 64, 112, 112, 190, 64, 96, 96, 64, 96, 70, 104, 280, 260, 96, 140];
  widths.forEach(function (w, i) { cv.widths[i + 1] = w; });
  cv.freezeRows = top - 1; cv.freezeCols = 1;
  cv.flush(sh);
}
