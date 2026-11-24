/**
 * ViewTracker.gs — TAB 04 ติดตามงานเย็บ (Sewing Tracker)
 *  - ยอดสะสมทั้งหมดคำนวณจาก Sewing Transactions (ไม่มีช่องให้กรอกยอดสะสม)
 *  - สถานะงานเย็บคำนวณอัตโนมัติ / Overdue เป็นธงเตือน ไม่ใช่สถานะ
 */

function trackerJobs_(m, ctl) {
  return m.jobList.filter(function (j) {
    if (j.process !== 'SEW') return false;
    if (ctl.source && ctl.source !== ALL_OPTION && (j.external ? 'External' : 'Internal') !== ctl.source) return false;
    if (ctl.resource && j.resId !== ctl.resource) return false;
    switch (ctl.filter) {
      case 'ครบกำหนดวันนี้': return hasFlag_(j, 'DUE_TODAY');
      case 'เกินกำหนด': return hasFlag_(j, 'OVERDUE');
      case 'ติดปัญหา': return j.status === JS.BLOCKED;
      case 'ทั้งหมด (รวมที่ปิดแล้ว)': return true;
      default: return j.active || Math.max(0, j.sq.awaitingRework) > 0 || Math.max(0, j.sq.inRework) > 0;
    }
  }).sort(function (a, b) {
    return (b.flags.length ? b.flags[0].sev : 0) - (a.flags.length ? a.flags[0].sev : 0) || (a.dueDay || 99999) - (b.dueDay || 99999) || (a.id < b.id ? -1 : 1);
  });
}

function renderTrackerView_(sh, m) {
  var cv = new Canvas_();
  var ctl = readControls_(sh, SH.TRACK, m);
  var width = 31;
  var basis = m.cfg.overdueBasis === 'WORKING' ? 'วันทำงาน' : 'วันปฏิทิน';
  var r = drawHeader_(cv, SH.TRACK, '🧵 ติดตามงานเย็บ (Sewing Tracker) — ส่ง / รับคืน / QC / ส่งแก้',
    'ยอดสะสมคำนวณจาก Transaction Log ทุกครั้ง (ส่ง/รับคืน/ส่งแก้/รับงานแก้คืน/QC) · บันทึกผ่านเมนู บันทึกส่งเย็บ / บันทึกรับคืนงานเย็บ · เกินกำหนดนับเป็น' + basis, ctl, 12, false);
  cv.set(4, 1, 'ค้างเย็บ = ส่ง − รับคืน · รอ QC = รับคืน + รับงานแก้คืน − ผ่าน − ไม่ผ่าน · รอแก้ = ไม่ผ่าน − ส่งแก้ − ของเสีย · ผ่าน QC เท่านั้นที่นับเป็นงานเสร็จ (ไม่นับซ้ำ)', ST.note);
  var all = m.jobList.filter(function (j) { return j.process === 'SEW' && j.status !== JS.CANCELLED; });

  // สรุปตามช่าง/ผู้รับเย็บ
  r = sectionTitle_(cv, r, width, 'สรุปตามช่าง / ผู้รับเย็บ (งานที่ยังไม่ปิด)');
  r = tableHeader_(cv, r, 1, ['ช่าง / ผู้รับเย็บ', 'ภายใน/ภายนอก', 'งานเปิด', 'จำนวนแผน', 'ส่งแล้ว', 'รับคืนแล้ว', 'ค้างที่ช่าง', 'รอ QC', 'ไม่ผ่าน QC (สะสม)', 'รอแก้ / กำลังแก้', 'ครบกำหนดวันนี้', 'เกินกำหนด']);
  var byRes = groupBy_(all, function (j) { return j.resId || '—'; });
  var keys = Object.keys(byRes).sort(function (a, b) { return ((m.res[a] && m.res[a].order) || 999) - ((m.res[b] && m.res[b].order) || 999); });
  var T = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  keys.forEach(function (k, i) {
    var list = byRes[k].filter(function (j) { return j.active || j.sq.withSewer > 0 || j.sq.awaitingRework > 0; });
    if (!list.length) return;
    var v = [list.length, sum_(list, function (j) { return j.plannedQty; }), sum_(list, function (j) { return j.sq.sent; }), sum_(list, function (j) { return j.sq.received; }),
      sum_(list, function (j) { return Math.max(0, j.sq.withSewer); }), sum_(list, function (j) { return Math.max(0, j.sq.awaitingQC); }), sum_(list, function (j) { return j.sq.qcFail; }),
      sum_(list, function (j) { return Math.max(0, j.sq.awaitingRework) + Math.max(0, j.sq.inRework); }),
      list.filter(function (j) { return hasFlag_(j, 'DUE_TODAY'); }).length, list.filter(function (j) { return hasFlag_(j, 'OVERDUE'); }).length];
    for (var t = 0; t < T.length; t++) T[t] += v[t];
    var ext = m.res[k] ? m.res[k].external : false;
    cv.row(r, 1, [resLabel_(m, k === '—' ? '' : k), ext ? 'ภายนอก' : 'ภายใน'].concat(v.map(function (x) { return fmtQty_(x); })), ST.tdc);
    cv.cell(r, 1).ha = 'left';
    zebra_(cv, r, 1, 12, i);
    if (v[9]) cv.set(r, 12, String(v[9]), { fc: C.RED, b: true, fs: 9, ha: 'center', bg: '#FEE2E2' });
    if (v[8]) cv.set(r, 11, String(v[8]), { fc: C.BLUE, b: true, fs: 9, ha: 'center', bg: '#DBEAFE' });
    r++;
  });
  cv.row(r, 1, ['รวม', ''].concat(T.map(function (x) { return fmtQty_(x); })), { b: true, fs: 9, ha: 'center', bg: C.LIGHT });
  r += 2;

  // Kanban
  r = sectionTitle_(cv, r, width, 'มุมมองกระดาน (Kanban) ตามสถานะงานเย็บ — ข้อมูลชุดเดียวกับตารางด้านล่าง');
  var lanes = SEW_STATUS_LIST;
  lanes.forEach(function (s, i) { cv.set(r, 1 + i, SEW_STATUS_TH[s] + '\n(' + s + ')', { bg: SEW_STATUS_COLOR[s], fc: C.NAVY, b: true, fs: 9, ha: 'center', wrap: 'WRAP' }); });
  cv.heights[r] = 36;
  r++;
  var kan = trackerJobs_(m, { filter: 'ทั้งหมด (รวมที่ปิดแล้ว)', source: ctl.source, resource: ctl.resource }).filter(function (j) {
    return j.active || (j.ae !== null && j.ae >= m.nowLM - 7 * DAY_MIN) || j.status === JS.CANCELLED;
  });
  var maxCards = 0;
  lanes.forEach(function (s, i) {
    var cards = kan.filter(function (j) { return j.sewStatus === s; });
    var shown = cards.slice(0, 10);
    shown.forEach(function (j, k) {
      var pend = Math.max(0, j.plannedQty - j.sq.received);
      cv.set(r + k, 1 + i, j.id + ' · ' + resLabel_(m, j.resId).replace(' (DEMO)', '') + '\n' + customerText_(m, j).replace(' (DEMO)', '') + ' · ค้าง ' + fmtQty_(pend) + (hasRed_(j) ? ' ⚠' : ''),
        { bg: hasRed_(j) ? '#FEE2E2' : '#FFFFFF', fc: hasRed_(j) ? '#7F1D1D' : C.TEXT, fs: 8, wrap: 'WRAP', va: 'top' });
      cv.heights[r + k] = 32;
    });
    if (cards.length > 10) cv.set(r + 10, 1 + i, '+' + (cards.length - 10) + ' งาน', ST.muted);
    maxCards = Math.max(maxCards, Math.min(cards.length, 11));
  });
  cv.border(r - 1, 1, r + Math.max(0, maxCards - 1), lanes.length, C.LINE);
  r += Math.max(1, maxCards) + 1;

  // ตารางติดตามหลัก
  var jobs = trackerJobs_(m, ctl);
  r = sectionTitle_(cv, r, width, '📋 ตารางติดตามงานเย็บ — ตัวกรอง: ' + ctl.filter + ' (' + jobs.length + ' งาน)');
  var headers = ['Sewing Job ID', 'PDN', 'Order Line ID', 'Batch ID', 'ลูกค้า', 'สินค้า', 'สเปก', 'ขนาด', 'หน่วย', 'ขั้นตอนเย็บ', 'ช่าง / ผู้รับเย็บ', 'Internal / Outsource',
    'จำนวนแผน', 'ส่งจริง', 'รับคืนจริง', 'ค้างเย็บ', 'รอ QC', 'ไม่ผ่าน QC', 'ส่งแก้ (กำลังแก้)', 'ผ่าน QC', 'วันที่ส่ง', 'วันนัดรับคืน', 'วันที่รับคืนจริง (รายงวด)',
    'เกินกำหนด (' + basis + ')', 'สถานะ', 'ธงเตือน', 'สาเหตุที่ติดปัญหา', 'ผู้แก้ปัญหา', 'แนวทางแก้', 'คาดว่าเสร็จ', 'อัปเดตล่าสุด'];
  r = tableHeader_(cv, r, 1, headers);
  cv.heights[r - 1] = 44;
  var startTable = r;
  jobs.forEach(function (j, i) {
    var line = m.lines[j.lineId] || {};
    var q = j.sq;
    var due = j.external ? (j.confRetDay !== null ? fmtDayTH_(j.confRetDay) + ' ✓' : (j.expRetDay !== null ? fmtDayTH_(j.expRetDay) + ' (คาด) · รอยืนยัน' : 'รอยืนยัน')) : (j.e !== null ? fmtLM_(j.e) : '–');
    var receipts = q.receipts.slice().sort(function (a, b) { return a.lm - b.lm; }).map(function (x) { return fmtDM_(dayOf_(x.lm)) + ': ' + fmtQty_(x.qty); }).join(', ');
    var vals = [j.id, j.pdnId, j.lineId, j.batchId, customerText_(m, j), line.product || '', line.spec || '', line.size || '', line.unit || '', j.step || '',
      resLabel_(m, j.resId), j.external ? 'Outsource' : 'Internal', fmtQty_(j.plannedQty), fmtQty_(q.sent), fmtQty_(q.received), fmtQty_(Math.max(0, q.pendingSew)),
      fmtQty_(Math.max(0, q.awaitingQC)), fmtQty_(q.qcFail), fmtQty_(q.reworkSent) + ' (' + fmtQty_(Math.max(0, q.inRework)) + ')', fmtQty_(q.qcPass),
      q.firstSendLM !== null ? fmtDayTH_(dayOf_(q.firstSendLM)) : '–', due, receipts || '–', j.overdueDays ? String(j.overdueDays) : '',
      SEW_STATUS_TH[j.sewStatus] + ' (' + j.sewStatus + ')', flagText_(j, 4), j.blockedReason, j.issueOwner, j.corrective,
      j.revisedLM !== null ? fmtLM_(j.revisedLM) : (j.expFinishLM !== null && j.active ? fmtLM_(j.expFinishLM) : ''), j.lastUpdatedLM !== null ? fmtLM_(j.lastUpdatedLM) + ' ' + (j.updatedBy || '') : ''];
    cv.row(r, 1, vals, ST.td);
    zebra_(cv, r, 1, headers.length, i);
    for (var c = 13; c <= 20; c++) cv.cell(r, c).ha = 'right';
    cv.set(r, 25, vals[24], { bg: SEW_STATUS_COLOR[j.sewStatus] || C.LIGHT, b: true, fs: 9, ha: 'center' });
    if (j.flags.length) cv.set(r, 26, vals[25], { fs: 9, fc: hasRed_(j) ? C.RED : '#B45309', b: hasRed_(j) });
    if (j.overdueDays) cv.set(r, 24, vals[23], { fs: 9, fc: C.RED, b: true, ha: 'center' });
    if (Math.max(0, q.pendingSew) > 0) cv.cell(r, 16).b = true;
    if (j.status === JS.BLOCKED && (!j.issueOwner || !j.corrective)) cv.style(r, 27, r, 29, { bg: '#FEF3C7' });
    r++;
  });
  if (!jobs.length) cv.set(r++, 1, 'ไม่มีงานตามตัวกรอง', ST.muted);
  cv.freezeRows = 0; cv.freezeCols = 1;
  var w = [120, 110, 130, 150, 160, 160, 120, 80, 50, 120, 150, 90, 70, 70, 70, 70, 70, 70, 90, 70, 100, 160, 180, 80, 170, 220, 200, 120, 200, 110, 160];
  w.forEach(function (x, i) { cv.widths[i + 1] = x; });

  // Log ล่าสุด
  r += 1;
  r = sectionTitle_(cv, r, width, '🧾 Transaction Log ล่าสุด (20 รายการ) — แก้รายการผิดด้วยเมนู ยกเลิกรายการที่บันทึกผิด (VOID)');
  r = tableHeader_(cv, r, 1, ['Transaction ID', 'วันเวลา', 'Sewing Job ID', 'ประเภท', 'จำนวน', 'ช่าง / ผู้รับเย็บ', 'เหตุผล / หมายเหตุ', 'QC Job']);
  var txs = [];
  m.jobList.forEach(function (j) { j.txs.forEach(function (t) { txs.push({ t: t, j: j }); }); });
  txs.sort(function (a, b) { return (b.t.lm || 0) - (a.t.lm || 0); });
  txs.slice(0, 20).forEach(function (x, i) {
    cv.row(r, 1, [x.t.id, x.t.lm !== null ? fmtLM_(x.t.lm, true) : '', x.j.id, SEWTX_TH[x.t.type] || x.t.type, fmtQty_(x.t.qty), resLabel_(m, x.j.resId), [x.t.reason, x.t.remark].filter(String).join(' · '), x.t.qcJobId], ST.td);
    zebra_(cv, r, 1, 8, i);
    r++;
  });
  cv.flush(sh);
}
