/**
 * Demo.gs — ข้อมูลทดลอง (DEMO) แยกจาก Setup และไม่เติมซ้ำ
 *  - ทุกแถวมี Is Demo = TRUE และชื่อมีคำว่า DEMO / Demo
 *  - วันที่อ้างอิงวันติดตั้ง: D0 = วันนี้ (ถ้าวันนี้ไม่ใช่วันทำงาน ใช้วันทำงานก่อนหน้า)
 *  - ครอบคลุม: รอวัตถุดิบ กำลังตัด ตัดเสร็จ กำลังเย็บ รับคืนบางส่วน ล่าช้า เวลาซ้อน ส่งแก้ ผ่าน QC พร้อมส่ง ยกเลิก ติดปัญหา
 */

function loadDemoData() {
  var msg = withLock_(function () { return loadDemo_(); });
  clearTableCache_();
  try { refreshAll_(); } catch (e) { msg += '\nรีเฟรชหน้าจอไม่สำเร็จ: ' + e.message; }
  var ui = safeUi_();
  if (ui) ui.alert('ข้อมูลตัวอย่าง (DEMO)', msg, ui.ButtonSet.OK);
  return msg;
}

function hasDemoRows_() {
  var tables = ['orders', 'jobs', 'resources'];
  for (var i = 0; i < tables.length; i++) {
    var rows = readRows_(tables[i]);
    for (var k = 0; k < rows.length; k++) if (bool_(rows[k].isDemo)) return true;
  }
  return false;
}

function loadDemo_() {
  clearTableCache_();
  __logBuffer = [];
  if (hasDemoRows_()) return 'มีข้อมูล DEMO อยู่แล้ว — ระบบไม่เติมซ้ำ (ถ้าต้องการโหลดใหม่ ให้ลบข้อมูล DEMO ก่อน)';
  var data = loadData_();
  var m0 = buildModel_({ calendars: data.calendars, settings: data.settings, availability: data.availability });
  var today = m0.today;
  var D0 = isCompanyWorkday_(m0, today) ? today : prevCompanyWorkday_(m0, today);
  var HOL = D0 + 7; // วันหยุดบริษัทตัวอย่าง (วันเดียวกันของสัปดาห์หน้า)
  function wd(n) {
    var d = D0, step = n >= 0 ? 1 : -1, left = Math.abs(n);
    while (left > 0) { d += step; if (isCompanyWorkday_(m0, d) && d !== HOL) left--; }
    return d;
  }
  function t(day, hhmm) { return fromLM_(day * DAY_MIN + parseHHMM_(hhmm)); }
  function dt(day) { return fromLM_(day * DAY_MIN); }
  var now = nowDate_(), user = 'DEMO';

  // ---------- Resources ----------
  var resIds = idSet_('resources');
  function rid(base) { return resIds[base] ? 'DEMO-' + base : base; }
  var R = { C1: rid('CUT-01'), C2: rid('CUT-02'), S1: rid('SEW-01'), S2: rid('SEW-02'), S3: rid('SEW-03'), S4: rid('SEW-04'), Q1: rid('QC-01'), O1: rid('OUT-01'), O2: rid('OUT-02') };
  var resources = [
    [R.C1, 'สมชาย (DEMO)', 'Cutter', 'Internal', 'CUT', 1, 'ช่างตัดหลัก'],
    [R.C2, 'วิภา (DEMO)', 'Cutter', 'Internal', 'CUT,SEW', 2, 'ทำได้ทั้งตัดและเย็บ (ใช้ทดสอบเวลาซ้อนข้ามขั้นตอน)'],
    [R.S1, 'มาลี (DEMO)', 'Sewer', 'Internal', 'SEW', 3, ''],
    [R.S2, 'สุดา (DEMO)', 'Sewer', 'Internal', 'SEW', 4, ''],
    [R.S3, 'ประไพ (DEMO)', 'Sewer', 'Internal', 'SEW', 5, ''],
    [R.S4, 'ทีมเย็บ A (DEMO)', 'Team', 'Internal', 'SEW', 6, 'ทีม 2 คน'],
    [R.Q1, 'นภา QC (DEMO)', 'QC', 'Internal', 'QC', 7, ''],
    [R.O1, 'ร้านเย็บบ้านสวน (DEMO)', 'Subcontractor', 'External', 'SEW', 8, 'ผู้รับเย็บภายนอก'],
    [R.O2, 'กลุ่มแม่บ้านบางบัวทอง (DEMO)', 'Subcontractor', 'External', 'SEW', 9, 'ผู้รับเย็บภายนอก']
  ].map(function (r) {
    return { resourceId: r[0], resourceName: r[1], resourceType: r[2], internalExternal: r[3], processes: r[4], workingCalendar: '', active: true, displayOrder: r[5], contact: r[3] === 'External' ? '08x-xxx-xxxx (สมมติ)' : '', note: r[6], isDemo: true };
  });
  appendRows_('resources', resources);

  // ---------- Availability ----------
  var avIds = idSet_('availability');
  var avail = [
    [R.S3, 'LEAVE', wd(1), wd(1), '', '', 'ลาพักร้อน (DEMO)'],
    ['ALL', 'HOLIDAY', HOL, HOL, '', '', 'วันหยุดบริษัท (DEMO)'],
    [R.C2, 'UNAVAILABLE', wd(3), wd(3), '13:00', '15:00', 'อบรมความปลอดภัย (DEMO)'],
    [R.S1, 'OVERTIME', D0, D0, '17:30', '19:00', 'OT เร่งงาน (DEMO)']
  ].map(function (a) {
    return { entryId: nextId_('AV-', 4, avIds), resourceId: a[0], type: a[1], dateFrom: dt(a[2]), dateTo: dt(a[3]), timeFrom: a[4], timeTo: a[5], reason: a[6], createdBy: user, createdAt: now, isDemo: true };
  });
  appendRows_('availability', avail);

  // ---------- Orders / Lines / Batches ----------
  var ordIds = idSet_('orders');
  function pdn(n) { var b = 'DEMO-PDN-' + pad_(n, 2); return ordIds[b] ? b + '-' + Math.floor(Math.random() * 900 + 100) : b; }
  var O = [];
  var orders = [
    // [customer, dueOffset, priority, lines:[product, type, fabric, spec, size, qty, unit, material, etaOffset, batches[]]]
    ['Demo Grand Hotel', 4, 'High', [
      ['Napkin 50x50 cm สีขาว', 'Napkin', 'Polyester Spun', 'เย็บริม 1 ซม.', '50x50 cm', 600, 'ผืน', 'Ready', null, [300, 300]],
      ['ผ้าปูโต๊ะ 180x180 cm', 'ผ้าปูโต๊ะ (Tablecloth)', 'Satin Stripe', 'ลายริ้ว สีครีม', '180x180 cm', 120, 'ผืน', 'Waiting', 2, [120]]]],
    ['Demo Riverside Resort', 3, 'Normal', [['ปลอกหมอน 50x75 cm', 'ปลอกหมอน (Pillowcase)', 'TC Cotton/Poly', 'ปากซอง', '50x75 cm', 400, 'ใบ', 'Ready', null, [400]]]],
    ['Demo City Hotel', 2, 'Urgent', [['ผ้าปูที่นอน 6 ฟุต', 'ผ้าปูที่นอน (Bed Sheet)', 'Cotton 100%', '300 เส้นด้าย', '6 ft', 200, 'ผืน', 'Ready', null, [200]]]],
    ['Demo Beach Villa', 1, 'High', [['ผ้าสเกิร์ตโต๊ะ 6 ม.', 'ผ้าสเกิร์ตโต๊ะ (Skirting)', 'Polyester Spun', 'จีบทวิส', '6 m', 60, 'ผืน', 'Ready', null, [60]]]],
    ['Demo Airport Hotel', 8, 'Normal', [['ปลอกผ้านวม 6 ฟุต', 'ปลอกผ้านวม (Duvet Cover)', 'Microfiber', 'ซิปซ่อน', '6 ft', 150, 'ผืน', 'Waiting', 3, [150]]]],
    ['Demo Lakeside Hotel', 6, 'Normal', [['Napkin 45x45 cm', 'Napkin', 'Cotton 100%', 'เย็บริม', '45x45 cm', 500, 'ผืน', 'Ready', null, [500]]]],
    ['Demo Old Town Inn', 5, 'Normal', [['ปลอกหมอน 50x70 cm', 'ปลอกหมอน (Pillowcase)', 'TC Cotton/Poly', 'ปากซอง', '50x70 cm', 300, 'ใบ', 'Ready', null, [300]]]],
    ['Demo Palace Hotel', 2, 'Normal', [['Napkin 50x50 cm สีแดง', 'Napkin', 'Polyester Spun', 'เย็บริม', '50x50 cm', 200, 'ผืน', 'Ready', null, [200]]]],
    ['Demo Mountain Lodge', -1, 'High', [['ผ้าคลุมโต๊ะ 90x90 cm', 'ผ้าคลุมโต๊ะ (Table Cover)', 'Polyester Spun', 'สีกรม', '90x90 cm', 300, 'ผืน', 'Ready', null, [300]]]],
    ['Demo Garden Resort', 10, 'Normal', [
      ['ผ้าปูโต๊ะกลม 300 cm', 'ผ้าปูโต๊ะ (Tablecloth)', 'Polyester Spun', 'ทรงกลม', 'Ø300 cm', 80, 'ผืน', 'Ready', null, [80]],
      ['Napkin 50x50 cm สีเขียว', 'Napkin', 'Polyester Spun', 'เย็บริม', '50x50 cm', 400, 'ผืน', 'Ready', null, [400]]]]
  ];
  var orderRows = [], lineRows = [], batchRows = [], B = {};
  orders.forEach(function (o, i) {
    var id = pdn(i + 1);
    O.push(id);
    orderRows.push({ pdnId: id, customer: o[0] + ' (DEMO)', salesOrderRef: 'SO-DEMO-' + pad_(i + 1, 3), orderDate: dt(wd(-10)), customerDueDate: dt(wd(o[1])),
      priority: o[2], orderStatus: 'Open', remark: 'ข้อมูลทดลอง (DEMO)', isDemo: true, createdAt: now, createdBy: user, lastUpdated: now, updatedBy: user });
    o[3].forEach(function (l, li) {
      var lid = id + '-L' + pad_(li + 1, 2);
      lineRows.push({ orderLineId: lid, pdnId: id, lineNo: li + 1, product: l[0], productType: l[1], fabricType: l[2], specification: l[3], size: l[4],
        orderedQty: l[5], unit: l[6], materialReadiness: l[7], materialEta: l[8] === null ? '' : dt(wd(l[8])), productionNotes: '', isDemo: true,
        createdAt: now, lastUpdated: now, updatedBy: user });
      l[9].forEach(function (q, bi) {
        var bid = lid + '-B' + pad_(bi + 1, 2);
        B[(i + 1) + '.' + (li + 1) + '.' + (bi + 1)] = { id: bid, line: lid, pdn: id };
        batchRows.push({ batchId: bid, orderLineId: lid, pdnId: id, batchNo: bi + 1, batchQty: q, batchNote: 'DEMO', isDemo: true, createdAt: now, createdBy: user });
      });
    });
  });
  appendRows_('orders', orderRows);
  appendRows_('lines', lineRows);
  appendRows_('batches', batchRows);
  ['Demo Grand Hotel (DEMO)'].forEach(function (c) { addToUserList_('Customers', c); });

  // ---------- Jobs ----------
  var jobIds = idSet_('jobs');
  var J = {};
  // [key, batchKey, process, res, start, end, qty, status, actualStart, actualEnd, predKey, extra]
  var P1 = wd(-1), P2 = wd(-2), P3 = wd(-3), N1 = wd(1), N2 = wd(2), N3 = wd(3);
  var jobs = [
    ['J1', '1.1.1', 'CUT', R.C1, t(P1, '08:30'), t(P1, '12:00'), 300, 'Completed', t(P1, '08:35'), t(P1, '11:50')],
    ['J2', '1.1.2', 'CUT', R.C1, t(D0, '08:30'), t(D0, '12:00'), 300, 'In Progress', t(D0, '08:40'), '', null, { baseS: t(P1, '13:00'), baseE: t(P1, '17:00'), rev: 1 }],
    ['J3', '1.1.1', 'SEW', R.S1, t(D0, '08:30'), t(D0, '12:00'), 300, 'In Progress', t(D0, '08:30'), ''],
    ['J4', '1.1.2', 'SEW', R.S4, t(N1, '08:30'), t(N1, '15:30'), 300, 'Planned'],
    ['J5', '1.2.1', 'CUT', R.C2, t(N2, '08:30'), t(N2, '11:30'), 120, 'Planned'],
    ['J6', '1.1.1', 'QC', R.Q1, t(D0, '13:00'), t(D0, '16:00'), 300, 'Planned', '', '', 'J3'],
    ['J7', '2.1.1', 'CUT', R.C2, t(P3, '08:30'), t(P3, '14:30'), 400, 'Completed', t(P3, '08:30'), t(P3, '14:20')],
    ['J8', '2.1.1', 'SEW', R.O1, t(P3, '15:00'), dt(N1), 400, 'In Progress', t(P3, '15:00'), '', null, { exp: dt(D0), conf: dt(N1) }],
    ['J9', '2.1.1', 'QC', R.Q1, t(D0, '10:00'), t(D0, '11:30'), 400, 'Planned', '', '', 'J8'],
    ['J10', '3.1.1', 'CUT', R.C1, t(wd(-5), '08:30'), t(wd(-5), '12:30'), 200, 'Completed', t(wd(-5), '08:30'), t(wd(-5), '12:10')],
    ['J11', '3.1.1', 'SEW', R.S2, t(P3, '08:30'), t(P2, '17:30'), 200, 'In Progress', t(P3, '08:30'), t(P2, '17:00')],
    ['J12', '3.1.1', 'QC', R.Q1, t(P1, '08:30'), t(P1, '11:30'), 200, 'Completed', t(P1, '08:30'), t(P1, '11:00'), 'J11'],
    ['J13', '4.1.1', 'CUT', R.C2, t(P1, '13:00'), t(P1, '17:00'), 60, 'In Progress', t(P1, '13:10'), ''],
    ['J14', '4.1.1', 'SEW', R.S3, t(D0, '13:00'), t(D0, '17:30'), 60, 'Planned'],
    ['J15', '5.1.1', 'CUT', R.C1, t(N1, '08:30'), t(N1, '12:00'), 150, 'Planned'],
    ['J16', '6.1.1', 'CUT', R.C2, t(D0, '08:30'), t(D0, '11:30'), 500, 'In Progress', t(D0, '08:30'), ''],
    ['J17', '6.1.1', 'SEW', R.S2, t(D0, '13:00'), t(D0, '16:00'), 250, 'Planned'],
    ['J18', '6.1.1', 'SEW', R.S2, t(D0, '15:00'), t(D0, '17:30'), 250, 'Planned'],
    ['J19', '7.1.1', 'SEW', R.C2, t(D0, '10:30'), t(D0, '12:00'), 50, 'Planned'],
    ['J20', '7.1.1', 'CUT', R.C1, t(P2, '13:00'), t(P2, '17:30'), 300, 'Completed', t(P2, '13:00'), t(P2, '17:20')],
    ['J21', '7.1.1', 'SEW', R.S1, t(D0, '13:00'), t(D0, '15:00'), 125, 'Planned'],
    ['J22', '7.1.1', 'SEW', R.S1, t(D0, '15:00'), t(D0, '17:00'), 125, 'Planned'],
    ['J24', '8.1.1', 'CUT', R.C1, t(wd(-6), '08:30'), t(wd(-6), '11:00'), 200, 'Completed', t(wd(-6), '08:30'), t(wd(-6), '10:50')],
    ['J25', '8.1.1', 'SEW', R.O2, t(wd(-5), '09:00'), dt(wd(-2)), 200, 'Completed', t(wd(-5), '09:00'), t(wd(-2), '10:00'), null, { exp: dt(wd(-2)), conf: dt(wd(-2)) }],
    ['J26', '9.1.1', 'CUT', R.C2, t(wd(-8), '08:30'), t(wd(-8), '15:00'), 300, 'Completed', t(wd(-8), '08:30'), t(wd(-8), '14:45')],
    ['J27', '9.1.1', 'SEW', R.O2, t(wd(-7), '09:00'), dt(wd(-2)), 300, 'In Progress', t(wd(-7), '09:00'), '', null, { exp: dt(wd(-3)), conf: dt(wd(-2)) }],
    ['J28', '10.1.1', 'CUT', R.C1, t(N2, '13:00'), t(N3, '11:30'), 80, 'Planned', '', '', null, { note: 'งานข้ามวัน (DEMO)' }],
    ['J29', '10.1.1', 'SEW', R.O1, t(wd(4), '09:00'), dt(wd(9)), 80, 'Planned', '', '', 'J28', { exp: dt(wd(9)) }],
    ['J30', '10.2.1', 'CUT', R.C1, t(N1, '13:00'), t(N1, '16:00'), 400, 'Cancelled', '', '', null, { note: 'ยกเลิก: ลูกค้าเปลี่ยนสเปก (DEMO)' }],
    ['J31', '10.2.1', 'SEW', R.S3, t(N2, '08:30'), t(N2, '17:30'), 400, 'Blocked', '', '', null, { blocked: 'รอสเปก/แบบจากลูกค้า: ยังไม่ยืนยันสีด้าย (DEMO)', prev: 'Planned' }],
    ['J32', '10.1.1', 'QC', '', t(wd(10), '09:00'), t(wd(10), '10:00'), 80, 'Planned', '', '', 'J29']
  ];
  jobs.forEach(function (x) { J[x[0]] = nextId_('JOB-', 4, jobIds); });
  var jobRows = jobs.map(function (x) {
    var b = B[x[1]], extra = x[11] || {}, res = x[3] ? resources.filter(function (r) { return r.resourceId === x[3]; })[0] : null;
    var ext = res && res.internalExternal === 'External';
    return {
      jobId: J[x[0]], pdnId: b.pdn, orderLineId: b.line, batchId: b.id, process: x[2], sewingStep: x[2] === 'SEW' ? 'เย็บครบทุกขั้นตอน' : '',
      assignedResource: x[3], sourceType: ext ? 'External' : 'Internal', predecessorJobId: x[10] ? J[x[10]] : '',
      plannedStart: x[4], plannedEnd: x[5], baselineStart: extra.baseS || x[4], baselineEnd: extra.baseE || x[5], baselineResource: x[3],
      planRevision: extra.rev || 0, actualStart: x[8] || '', actualEnd: x[9] || '', plannedQty: x[6], completedQty: 0, rejectedQty: 0,
      jobStatus: x[7], blockedReason: extra.blocked || '', issueOwner: '', correctiveAction: '', revisedCompletionEstimate: '',
      expectedReturnDate: extra.exp || '', confirmedReturnDate: extra.conf || '', timeIsEstimate: false, jobNote: extra.note || 'DEMO',
      previousStatus: extra.prev || '', isDemo: true, createdAt: now, createdBy: user, lastUpdated: now, updatedBy: user
    };
  });
  appendRows_('jobs', jobRows);

  // ---------- Plan history ----------
  appendRows_('planhist', [{
    revisionId: nextId_('REV-', 5, idSet_('planhist')), jobId: J.J2, revisionNo: 1, oldPlannedStart: t(P1, '13:00'), oldPlannedEnd: t(P1, '17:00'), oldResource: R.C1,
    newPlannedStart: t(D0, '08:30'), newPlannedEnd: t(D0, '12:00'), newResource: R.C1, reason: 'เครื่องตัดเสีย รอช่างซ่อม (DEMO)', changedBy: user, changedAt: t(P1, '12:30'), isDemo: true
  }]);

  // ---------- Output log (งานตัด) ----------
  var outIds = idSet_('outlog');
  var outs = [['J1', P1, '11:50', 'OUTPUT', 300], ['J2', D0, '10:30', 'OUTPUT', 180], ['J7', P3, '14:20', 'OUTPUT', 400], ['J10', wd(-5), '12:10', 'OUTPUT', 200],
    ['J13', P1, '16:30', 'OUTPUT', 40], ['J13', P1, '16:30', 'REJECT', 2], ['J16', D0, '10:00', 'OUTPUT', 250], ['J20', P2, '17:20', 'OUTPUT', 300],
    ['J24', wd(-6), '10:50', 'OUTPUT', 200], ['J26', wd(-8), '14:45', 'OUTPUT', 300]];
  appendRows_('outlog', outs.map(function (o) {
    return { entryId: nextId_('OUT-', 6, outIds), jobId: J[o[0]], entryDate: t(o[1], o[2]), entryType: o[3], quantity: o[4], refEntryId: '', reason: '', remark: 'DEMO',
      overAllocation: false, updatedBy: user, recordedAt: now, requestId: '', isDemo: true };
  }));

  // ---------- Sewing transactions ----------
  var txIds = idSet_('sewtx');
  var txs = [
    ['J3', D0, '08:30', 'SEND', 300], ['J3', D0, '11:00', 'RECEIVE', 120],
    ['J8', P3, '15:00', 'SEND', 400], ['J8', P1, '10:00', 'RECEIVE', 150], ['J8', P1, '15:00', 'QC_PASS', 150], ['J8', D0, '09:30', 'RECEIVE', 100],
    ['J11', P3, '08:30', 'SEND', 200], ['J11', P2, '17:00', 'RECEIVE', 200], ['J11', P1, '09:00', 'QC_PASS', 185, 'J12'], ['J11', P1, '09:00', 'QC_FAIL', 15, 'J12', 'เย็บริมไม่ตรง'],
    ['J11', P1, '10:00', 'REWORK_SEND', 15], ['J11', D0, '09:00', 'REWORK_RECEIVE', 10], ['J11', D0, '10:00', 'QC_PASS', 10],
    ['J25', wd(-5), '09:00', 'SEND', 200], ['J25', wd(-2), '10:00', 'RECEIVE', 200], ['J25', wd(-2), '14:00', 'QC_PASS', 200],
    ['J27', wd(-7), '09:00', 'SEND', 300], ['J27', wd(-3), '11:00', 'RECEIVE', 120], ['J27', wd(-3), '15:00', 'QC_PASS', 120]
  ];
  appendRows_('sewtx', txs.map(function (x) {
    return { transactionId: nextId_('TX-', 6, txIds), sewingJobId: J[x[0]], transactionDate: t(x[1], x[2]), transactionType: x[3], quantity: x[4], refTransactionId: '',
      qcJobId: x[5] ? J[x[5]] : '', reason: x[6] || '', remark: 'DEMO', overAllocation: false, updatedBy: user, recordedAt: now, requestId: '', isDemo: true };
  }));

  // ---------- Return plans (งานเย็บภายนอก) ----------
  var rpIds = idSet_('retplan');
  var rps = [['J8', 1, P1, 150, 'CONFIRMED'], ['J8', 2, D0, 100, 'CONFIRMED'], ['J8', 3, N1, 150, 'CONFIRMED'],
    ['J27', 1, wd(-3), 120, 'CONFIRMED'], ['J27', 2, wd(-2), 180, 'CONFIRMED']];
  appendRows_('retplan', rps.map(function (r) {
    return { planId: nextId_('RP-', 4, rpIds), sewingJobId: J[r[0]], installmentNo: r[1], plannedReturnDate: dt(r[2]), plannedQty: r[3], dateStatus: r[4], note: 'DEMO', updatedBy: user, updatedAt: now, isDemo: true };
  }));

  // ---------- Completed/Rejected Qty cache ----------
  syncJobQtyCache_();

  // ตั้งวันที่ของทุกหน้าจอเป็น D0
  [SH.CUT, SH.SEW, SH.WEEK].forEach(function (name) {
    var sh = ss_().getSheetByName(name);
    if (!sh) return;
    (VIEW_CONTROLS[name] || []).forEach(function (c) { if (c.type === 'date') sh.getRange(c.cell).setValue(D0 === today ? '' : dt(D0)); });
  });
  PropertiesService.getDocumentProperties().setProperty('DEMO_LOADED_AT', String(now.getTime()));
  logChange_('LOAD_DEMO', 'System', 'DEMO', '', '', '10 PDN, ' + jobRows.length + ' งาน, ' + resources.length + ' ทรัพยากร', 'ข้อมูลทดลอง', 'DEMO');
  flushLog_();
  return 'ใส่ข้อมูล DEMO แล้ว: 10 ใบสั่งผลิต, ' + jobRows.length + ' งาน, ' + resources.length + ' ทรัพยากร\nวันอ้างอิง (D0) = ' + fmtDayTH_(D0, { weekday: true }) +
    '\nชื่อทุกรายการมีคำว่า DEMO และลบได้ที่เมนู ผู้ดูแลระบบ > ลบข้อมูล DEMO';
}

/** เขียนยอด Completed/Rejected Qty (คำนวณจาก Log) ลง DB_Jobs */
function syncJobQtyCache_() {
  clearTableCache_();
  syncJobQtyCacheFromModel_(buildModel_(loadData_()));
}

/** เมนู: ลบข้อมูล DEMO (เฉพาะแถวที่ Is Demo = TRUE) */
function removeDemoData() {
  var ui = safeUi_();
  if (ui) {
    var ans = ui.alert('ลบข้อมูล DEMO', 'ระบบจะลบเฉพาะแถวที่ Is Demo = TRUE ในทุกแท็บ (ข้อมูลจริงไม่ถูกลบ) ต้องการดำเนินการต่อหรือไม่?', ui.ButtonSet.YES_NO);
    if (ans !== ui.Button.YES) return 'ยกเลิก';
  }
  var msg = withLock_(function () { return removeDemo_(); });
  clearTableCache_();
  try { refreshAll_(); } catch (e) { /* ignore */ }
  if (ui) ui.alert('ลบข้อมูล DEMO', msg, ui.ButtonSet.OK);
  return msg;
}

function removeDemo_() {
  clearTableCache_();
  __logBuffer = [];
  var total = 0;
  ['sewtx', 'outlog', 'retplan', 'planhist', 'jobs', 'batches', 'lines', 'orders', 'availability', 'resources'].forEach(function (t) {
    var tb = openTable_(t), sh = tb.sh, last = sh.getLastRow();
    if (last < 2 || tb.col.isDemo === undefined) return;
    var vals = sh.getRange(2, 1, last - 1, tb.width).getValues();
    var keep = vals.filter(function (r) { return !bool_(r[tb.col.isDemo]); });
    var removed = vals.length - keep.length;
    if (!removed) return;
    sh.getRange(2, 1, last - 1, tb.width).clearContent();
    if (keep.length) sh.getRange(2, 1, keep.length, tb.width).setValues(keep);
    total += removed;
  });
  PropertiesService.getDocumentProperties().deleteProperty('DEMO_LOADED_AT');
  logChange_('REMOVE_DEMO', 'System', 'DEMO', '', total + ' แถว', '', 'ลบข้อมูลทดลอง', 'DEMO');
  flushLog_();
  return 'ลบข้อมูล DEMO แล้ว ' + total + ' แถว';
}
