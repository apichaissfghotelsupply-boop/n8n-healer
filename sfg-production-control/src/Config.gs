/**
 * Config.gs — ค่าคงที่ โครงสร้างตาราง สถานะ สี และค่าตั้งต้นของระบบ
 * SFG Production Planning & Control V1
 *
 * หมายเหตุ: ไฟล์นี้มีเฉพาะค่าคงที่ (ไม่มีโค้ดที่เรียกบริการของ Google ตอนโหลด)
 */

var APP_NAME = 'SFG Production';
var APP_VERSION = '1.2.3';
var SCHEMA_VERSION = 4;

/** ชื่อแท็บทั้งหมด — แท็บ 01–06 คือหน้าจอหลักของพนักงาน */
var SH = {
  CUT: '01 ตารางตัด',
  SEW: '02 ตารางเย็บ',
  WEEK: '03 แผนสัปดาห์',
  TRACK: '04 ติดตามงานเย็บ',
  DASH: '05 Dashboard',
  JOBS: '06 จัดการงาน',
  ORDERS: 'DB_Orders',
  LINES: 'DB_OrderLines',
  BATCHES: 'DB_Batches',
  JOBDB: 'DB_Jobs',
  SEWTX: 'DB_SewingTx',
  OUTLOG: 'DB_OutputLog',
  RETPLAN: 'DB_ReturnPlans',
  PLANHIST: 'DB_PlanHistory',
  RES: 'CFG_Resources',
  CAL: 'CFG_Calendars',
  AVAIL: 'CFG_Availability',
  STD: 'CFG_Standards',
  SET: 'CFG_Settings',
  LISTS: 'CFG_Lists',
  LOG: 'LOG_Changes',
  REQ: 'SYS_Requests'
};

var VIEW_SHEETS = [SH.CUT, SH.SEW, SH.WEEK, SH.TRACK, SH.DASH, SH.JOBS];

/**
 * โครงสร้างตาราง: [หัวคอลัมน์ (ชื่อฟิลด์), ชนิด, คำอธิบายภาษาไทย, เจ้าของข้อมูล]
 * เจ้าของข้อมูล: USER = ผู้ใช้กรอก (ผ่านฟอร์ม/แท็บตั้งค่า), SYS = ระบบบันทึกให้, CALC = ระบบคำนวณจาก Log
 * key ของฟิลด์สร้างอัตโนมัติจากหัวคอลัมน์ เช่น 'PDN ID' -> pdnId
 */
var SCHEMA = {
  orders: {
    sheet: SH.ORDERS, id: 'PDN ID', title: 'Production Orders (ใบสั่งผลิต)',
    fields: [
      ['PDN ID', 'id', 'เลขที่ใบสั่งผลิต ไม่ซ้ำและไม่เปลี่ยน (กรอกเองหรือให้ระบบออกเลข)', 'USER'],
      ['Customer', 'text', 'ชื่อลูกค้า/โรงแรม', 'USER'],
      ['Sales Order Ref', 'text', 'เลขอ้างอิงใบสั่งขาย/ใบเสนอราคา', 'USER'],
      ['Order Date', 'date', 'วันที่รับคำสั่งผลิต', 'USER'],
      ['Customer Due Date', 'date', 'กำหนดส่งลูกค้า', 'USER'],
      ['Priority', 'list', 'ความเร่งด่วน Low / Normal / High / Urgent', 'USER'],
      ['Order Status', 'list', 'Open / On Hold / Delivered / Cancelled', 'USER'],
      ['Remark', 'text', 'หมายเหตุ', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง (DEMO)', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้างรายการ (บันทึกจริง)', 'SYS'],
      ['Created By', 'text', 'ผู้สร้างรายการ', 'SYS'],
      ['Last Updated', 'datetime', 'เวลาแก้ไขล่าสุด', 'SYS'],
      ['Updated By', 'text', 'ผู้แก้ไขล่าสุด', 'SYS']
    ]
  },
  lines: {
    sheet: SH.LINES, id: 'Order Line ID', title: 'Production Order Lines (รายการสินค้า)',
    fields: [
      ['Order Line ID', 'id', 'รหัสรายการสินค้า = PDN + L01, L02 ...', 'SYS'],
      ['PDN ID', 'ref', 'อ้างอิงใบสั่งผลิต', 'USER'],
      ['Line No', 'number', 'ลำดับรายการในใบสั่งผลิต', 'SYS'],
      ['Product', 'text', 'ชื่อสินค้า เช่น Napkin 50x50 cm', 'USER'],
      ['Product Type', 'list', 'ประเภทสินค้า (ใช้หาเวลามาตรฐาน)', 'USER'],
      ['Fabric Type', 'list', 'ชนิดผ้า', 'USER'],
      ['Specification', 'text', 'สเปก เช่น สี ลาย การเย็บขอบ', 'USER'],
      ['Size', 'text', 'ขนาด', 'USER'],
      ['Ordered Qty', 'number', 'จำนวนที่ต้องส่งลูกค้า', 'USER'],
      ['Unit', 'list', 'หน่วยนับ', 'USER'],
      ['Material Readiness', 'list', 'Ready / Partial / Waiting', 'USER'],
      ['Material ETA', 'date', 'วันที่คาดว่าวัตถุดิบพร้อม', 'USER'],
      ['Production Notes', 'text', 'หมายเหตุการผลิต', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้าง', 'SYS'],
      ['Last Updated', 'datetime', 'เวลาแก้ไขล่าสุด', 'SYS'],
      ['Updated By', 'text', 'ผู้แก้ไขล่าสุด', 'SYS']
    ]
  },
  batches: {
    sheet: SH.BATCHES, id: 'Batch ID', title: 'Batches (ล็อตผลิต)',
    fields: [
      ['Batch ID', 'id', 'รหัสล็อต = Order Line ID + B01, B02 ...', 'SYS'],
      ['Order Line ID', 'ref', 'อ้างอิงรายการสินค้า', 'USER'],
      ['PDN ID', 'ref', 'สำเนาเลข PDN เพื่อกรองข้อมูล (ระบบเติมให้)', 'SYS'],
      ['Batch No', 'number', 'ลำดับล็อตในรายการสินค้า', 'SYS'],
      ['Batch Qty', 'number', 'จำนวนชิ้นในล็อต', 'USER'],
      ['Batch Note', 'text', 'หมายเหตุล็อต', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้าง', 'SYS'],
      ['Created By', 'text', 'ผู้สร้าง', 'SYS']
    ]
  },
  jobs: {
    sheet: SH.JOBDB, id: 'Job ID', title: 'Production Jobs (งานผลิต)',
    fields: [
      ['Job ID', 'id', 'รหัสงาน JOB-0001 ไม่ซ้ำ ไม่เปลี่ยน', 'SYS'],
      ['PDN ID', 'ref', 'สำเนาเลข PDN (ระบบเติมให้)', 'SYS'],
      ['Order Line ID', 'ref', 'อ้างอิงรายการสินค้า', 'USER'],
      ['Batch ID', 'ref', 'อ้างอิงล็อต', 'USER'],
      ['Process', 'list', 'ขั้นตอน CUT (ตัด) / SEW (เย็บ) / QC', 'USER'],
      ['Sewing Step', 'list', 'ขั้นตอนเย็บย่อย (กรณีแยกหลายขั้นตอน)', 'USER'],
      ['Assigned Resource', 'ref', 'Resource ID ของช่าง/ทีม/ผู้รับเย็บ', 'USER'],
      ['Source Type', 'list', 'Internal / External (ระบบเติมตาม Resource)', 'SYS'],
      ['Predecessor Job ID', 'ref', 'งานก่อนหน้าที่ต้องส่งชิ้นงานมาให้', 'USER'],
      ['Planned Start', 'datetime', 'เวลาเริ่มตามแผนล่าสุด (งานภายนอก = วันวางแผนส่ง)', 'USER'],
      ['Planned End', 'datetime', 'เวลาเสร็จตามแผนล่าสุด', 'USER'],
      ['Baseline Start', 'datetime', 'เวลาเริ่มตามแผนตั้งต้น (ไม่เปลี่ยนเมื่อเลื่อนแผน)', 'SYS'],
      ['Baseline End', 'datetime', 'เวลาเสร็จตามแผนตั้งต้น', 'SYS'],
      ['Baseline Resource', 'ref', 'ผู้รับผิดชอบตามแผนตั้งต้น', 'SYS'],
      ['Plan Revision', 'number', 'จำนวนครั้งที่เลื่อนแผน (ดูรายละเอียดที่ DB_PlanHistory)', 'SYS'],
      ['Actual Start', 'datetime', 'เวลาเริ่มจริง (บันทึกตอนกดเริ่มงาน)', 'SYS'],
      ['Actual End', 'datetime', 'เวลาเสร็จจริง (บันทึกตอนปิดงาน)', 'SYS'],
      ['Planned Qty', 'number', 'จำนวนที่จัดสรรให้งานนี้', 'USER'],
      ['Completed Qty', 'number', 'จำนวนทำได้ (คำนวณจาก Log ห้ามแก้เอง)', 'CALC'],
      ['Rejected Qty', 'number', 'จำนวนเสีย/ไม่ผ่าน (คำนวณจาก Log ห้ามแก้เอง)', 'CALC'],
      ['Job Status', 'list', 'Planned / In Progress / Completed / Blocked / Cancelled', 'USER'],
      ['Blocked Reason', 'text', 'สาเหตุที่ติดปัญหา', 'USER'],
      ['Issue Owner', 'text', 'ผู้รับผิดชอบแก้ปัญหา', 'USER'],
      ['Corrective Action', 'text', 'แนวทางแก้ไข', 'USER'],
      ['Revised Completion Estimate', 'datetime', 'วันเวลาที่คาดว่าจะเสร็จหลังติดปัญหา', 'USER'],
      ['Expected Return Date', 'date', 'งานภายนอก: วันคืนที่คาดการณ์ (ฝั่ง SFG)', 'USER'],
      ['Confirmed Return Date', 'date', 'งานภายนอก: วันคืนที่ผู้รับเย็บยืนยัน (ว่าง = รอยืนยัน)', 'USER'],
      ['Time Is Estimate', 'bool', 'TRUE = เวลาที่ใช้เป็นค่าประมาณของผู้วางแผน (ไม่มีเวลามาตรฐาน)', 'USER'],
      ['Job Note', 'text', 'หมายเหตุงาน', 'USER'],
      ['Close Reason', 'text', 'เหตุผลการปิดงานก่อนครบจำนวน (บังคับเมื่อปิดงานก่อนครบ)', 'USER'],
      ['Previous Status', 'text', 'สถานะก่อนติดปัญหา (ใช้คืนสถานะเมื่อแก้ปัญหาแล้ว)', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่สร้าง', 'SYS'],
      ['Created By', 'text', 'ผู้สร้าง', 'SYS'],
      ['Last Updated', 'datetime', 'เวลาแก้ไขล่าสุด', 'SYS'],
      ['Updated By', 'text', 'ผู้แก้ไขล่าสุด', 'SYS']
    ]
  },
  sewtx: {
    sheet: SH.SEWTX, id: 'Transaction ID', title: 'Sewing Transactions (ธุรกรรมงานเย็บ)',
    fields: [
      ['Transaction ID', 'id', 'รหัสธุรกรรม TX-000001', 'SYS'],
      ['Sewing Job ID', 'ref', 'งานเย็บที่เกี่ยวข้อง', 'USER'],
      ['Transaction Date', 'datetime', 'วันเวลาที่เกิดเหตุการณ์จริง', 'USER'],
      ['Transaction Type', 'list', 'SEND / RECEIVE / REWORK_SEND / REWORK_RECEIVE / QC_PASS / QC_FAIL / SCRAP / ADJUST_SEND / ADJUST_RECEIVE / VOID', 'USER'],
      ['Quantity', 'number', 'จำนวน (ADJUST เป็นบวกหรือลบได้)', 'USER'],
      ['Ref Transaction ID', 'ref', 'อ้างอิงธุรกรรมเดิม (เช่น VOID ยกเลิกรายการไหน / ส่งแก้จากการตรวจครั้งไหน)', 'USER'],
      ['QC Job ID', 'ref', 'งาน QC ที่บันทึกผลตรวจนี้ (ถ้ามี)', 'SYS'],
      ['Reason', 'text', 'เหตุผล (บังคับสำหรับ ADJUST / VOID / บันทึกเกินจำนวน)', 'USER'],
      ['Remark', 'text', 'หมายเหตุ', 'USER'],
      ['Over Allocation', 'bool', 'TRUE = ยืนยันบันทึกเกินจำนวนที่จัดสรร', 'SYS'],
      ['Updated By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Recorded At', 'datetime', 'เวลาที่บันทึกเข้าระบบ (บันทึกจริง)', 'SYS'],
      ['Request ID', 'text', 'รหัสคำขอจากฟอร์ม ใช้กันบันทึกซ้ำ', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  outlog: {
    sheet: SH.OUTLOG, id: 'Entry ID', title: 'Output Log (บันทึกผลผลิตงานตัด/งานอื่น)',
    fields: [
      ['Entry ID', 'id', 'รหัสรายการ OUT-000001', 'SYS'],
      ['Job ID', 'ref', 'งานที่บันทึกผล', 'USER'],
      ['Entry Date', 'datetime', 'วันเวลาที่เกิดผลผลิตจริง', 'USER'],
      ['Entry Type', 'list', 'OUTPUT (ทำได้) / REJECT (เสีย) / ADJUST_OUTPUT (ปรับยอด) / VOID', 'USER'],
      ['Quantity', 'number', 'จำนวน', 'USER'],
      ['Ref Entry ID', 'ref', 'อ้างอิงรายการเดิม (สำหรับ VOID)', 'USER'],
      ['Reason', 'text', 'เหตุผล (บังคับสำหรับ ADJUST / VOID / เกินจำนวน)', 'USER'],
      ['Remark', 'text', 'หมายเหตุ', 'USER'],
      ['Over Allocation', 'bool', 'TRUE = ยืนยันบันทึกเกินจำนวนที่จัดสรร', 'SYS'],
      ['Updated By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Recorded At', 'datetime', 'เวลาที่บันทึกเข้าระบบ', 'SYS'],
      ['Request ID', 'text', 'รหัสคำขอจากฟอร์ม ใช้กันบันทึกซ้ำ', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  retplan: {
    sheet: SH.RETPLAN, id: 'Plan ID', title: 'Return Plans (แผนรับคืนงานเย็บภายนอกรายงวด)',
    fields: [
      ['Plan ID', 'id', 'รหัสแผนรับคืน RP-0001', 'SYS'],
      ['Sewing Job ID', 'ref', 'งานเย็บภายนอก', 'USER'],
      ['Installment No', 'number', 'งวดที่', 'SYS'],
      ['Planned Return Date', 'date', 'วันนัดรับคืนงวดนี้', 'USER'],
      ['Planned Qty', 'number', 'จำนวนที่นัดรับคืนงวดนี้', 'USER'],
      ['Date Status', 'list', 'ESTIMATE (คาดการณ์) / CONFIRMED (ผู้รับเย็บยืนยัน)', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER'],
      ['Updated By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Updated At', 'datetime', 'เวลาที่บันทึก', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  planhist: {
    sheet: SH.PLANHIST, id: 'Revision ID', title: 'Plan History (ประวัติการเลื่อนแผน)',
    fields: [
      ['Revision ID', 'id', 'รหัสการแก้แผน REV-00001', 'SYS'],
      ['Job ID', 'ref', 'งานที่เลื่อนแผน', 'SYS'],
      ['Revision No', 'number', 'ครั้งที่แก้แผน', 'SYS'],
      ['Old Planned Start', 'datetime', 'เวลาเริ่มเดิม', 'SYS'],
      ['Old Planned End', 'datetime', 'เวลาเสร็จเดิม', 'SYS'],
      ['Old Resource', 'ref', 'ผู้รับผิดชอบเดิม', 'SYS'],
      ['New Planned Start', 'datetime', 'เวลาเริ่มใหม่', 'SYS'],
      ['New Planned End', 'datetime', 'เวลาเสร็จใหม่', 'SYS'],
      ['New Resource', 'ref', 'ผู้รับผิดชอบใหม่', 'SYS'],
      ['Reason', 'text', 'เหตุผลการเลื่อนแผน', 'USER'],
      ['Changed By', 'text', 'ผู้เปลี่ยน', 'SYS'],
      ['Changed At', 'datetime', 'เวลาที่เปลี่ยน', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  resources: {
    sheet: SH.RES, id: 'Resource ID', title: 'Resource Master (ช่าง ทีม เครื่อง ผู้รับเย็บ)',
    fields: [
      ['Resource ID', 'id', 'รหัสทรัพยากร เช่น CUT-01, SEW-01, OUT-01', 'USER'],
      ['Resource Name', 'text', 'ชื่อที่แสดงในตาราง', 'USER'],
      ['Resource Type', 'list', 'Cutter / Sewer / QC / Subcontractor / Team / Machine', 'USER'],
      ['Internal/External', 'list', 'Internal = ภายใน, External = ผู้รับเย็บภายนอก', 'USER'],
      ['Processes', 'text', 'ขั้นตอนที่ทำได้ คั่นด้วยจุลภาค เช่น CUT หรือ CUT,SEW', 'USER'],
      ['Working Calendar', 'ref', 'รหัสปฏิทินใน CFG_Calendars (ว่าง = ค่าเริ่มต้น)', 'USER'],
      ['Active', 'bool', 'TRUE = ใช้งาน, FALSE = ไม่แสดงในตาราง (ประวัติยังอยู่)', 'USER'],
      ['Display Order', 'number', 'ลำดับคอลัมน์ในตาราง', 'USER'],
      ['Contact', 'text', 'ผู้ติดต่อ/เบอร์โทร (ผู้รับเย็บ)', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  calendars: {
    sheet: SH.CAL, id: null, title: 'Working Calendars (ปฏิทินทำงานรายวันในสัปดาห์)',
    fields: [
      ['Calendar ID', 'text', 'รหัสปฏิทิน เช่น STD', 'USER'],
      ['Calendar Name', 'text', 'ชื่อปฏิทิน', 'USER'],
      ['Weekday', 'number', 'วันในสัปดาห์ 1=จันทร์ ... 7=อาทิตย์ (1 แถวต่อ 1 วันทำงาน)', 'USER'],
      ['Work Start', 'time', 'เวลาเริ่มงาน HH:MM', 'USER'],
      ['Work End', 'time', 'เวลาเลิกงาน HH:MM', 'USER'],
      ['Break Start', 'time', 'เริ่มพัก HH:MM', 'USER'],
      ['Break End', 'time', 'สิ้นสุดพัก HH:MM', 'USER'],
      ['Break2 Start', 'time', 'เริ่มพักช่วงที่ 2 (ถ้ามี)', 'USER'],
      ['Break2 End', 'time', 'สิ้นสุดพักช่วงที่ 2', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER']
    ]
  },
  availability: {
    sheet: SH.AVAIL, id: 'Entry ID', title: 'Availability (วันหยุด วันลา ช่วงไม่พร้อม และ OT)',
    fields: [
      ['Entry ID', 'id', 'รหัสรายการ AV-0001', 'SYS'],
      ['Resource ID', 'ref', 'Resource ID หรือ ALL = ทั้งบริษัท', 'USER'],
      ['Type', 'list', 'HOLIDAY (วันหยุด) / LEAVE (ลา) / UNAVAILABLE (ไม่พร้อม) / OVERTIME (ทำงานเพิ่ม)', 'USER'],
      ['Date From', 'date', 'วันที่เริ่ม', 'USER'],
      ['Date To', 'date', 'วันที่สิ้นสุด (ว่าง = วันเดียว)', 'USER'],
      ['Time From', 'time', 'เวลาเริ่ม HH:MM (ว่าง = ทั้งวัน)', 'USER'],
      ['Time To', 'time', 'เวลาสิ้นสุด HH:MM', 'USER'],
      ['Reason', 'text', 'เหตุผล', 'USER'],
      ['Created By', 'text', 'ผู้บันทึก', 'SYS'],
      ['Created At', 'datetime', 'เวลาที่บันทึก', 'SYS'],
      ['Is Demo', 'bool', 'TRUE = ข้อมูลตัวอย่าง', 'SYS']
    ]
  },
  standards: {
    sheet: SH.STD, id: 'Standard ID', title: 'Production Standards (เวลามาตรฐาน)',
    fields: [
      ['Standard ID', 'id', 'รหัส STD-001', 'USER'],
      ['Product Type', 'list', 'ประเภทสินค้า', 'USER'],
      ['Fabric Type', 'text', 'ชนิดผ้า (* = ทุกชนิด)', 'USER'],
      ['Process', 'list', 'CUT / SEW / QC', 'USER'],
      ['Setup Minutes', 'number', 'เวลาเตรียมงานต่อครั้ง (นาที)', 'USER'],
      ['Minutes Per Piece', 'number', 'เวลามาตรฐานต่อชิ้น (นาที)', 'USER'],
      ['Unit', 'list', 'หน่วยนับ', 'USER'],
      ['Is Estimate', 'bool', 'TRUE = ค่าประมาณ ยังไม่ได้จับเวลาจริง', 'USER'],
      ['Last Updated', 'datetime', 'วันที่ปรับปรุงล่าสุด', 'USER'],
      ['Note', 'text', 'หมายเหตุ', 'USER']
    ]
  },
  settings: {
    sheet: SH.SET, id: 'Key', title: 'Settings (ค่าตั้งระบบ)',
    fields: [
      ['Key', 'text', 'ชื่อค่าตั้ง (ห้ามแก้)', 'SYS'],
      ['Value', 'text', 'ค่าที่ใช้ (แก้ได้)', 'USER'],
      ['Description', 'text', 'คำอธิบาย', 'SYS'],
      ['Group', 'text', 'หมวด', 'SYS']
    ]
  },
  changelog: {
    sheet: SH.LOG, id: 'Log ID', title: 'Change Log (ประวัติการเปลี่ยนแปลงสำคัญ)',
    fields: [
      ['Log ID', 'id', 'รหัส LOG-000001', 'SYS'],
      ['Timestamp', 'datetime', 'เวลาที่เปลี่ยน (บันทึกจริง)', 'SYS'],
      ['User', 'text', 'ผู้เปลี่ยน', 'SYS'],
      ['Action', 'text', 'คำสั่งที่ทำ', 'SYS'],
      ['Entity', 'text', 'ชนิดข้อมูล', 'SYS'],
      ['Entity ID', 'text', 'รหัสข้อมูล', 'SYS'],
      ['Field', 'text', 'ฟิลด์ที่เปลี่ยน', 'SYS'],
      ['Old Value', 'text', 'ค่าเดิม', 'SYS'],
      ['New Value', 'text', 'ค่าใหม่', 'SYS'],
      ['Reason', 'text', 'เหตุผล', 'SYS'],
      ['Source', 'text', 'ช่องทาง FORM / SHEET_EDIT / SETUP / DEMO', 'SYS']
    ]
  },
  requests: {
    sheet: SH.REQ, id: null, title: 'Request Journal (บันทึกคำขอจากฟอร์ม: กันบันทึกซ้ำ และทำรายการที่บันทึกค้างให้ครบ)',
    fields: [
      ['Request ID', 'id', 'รหัสคำขอจากฟอร์ม — ส่งคำขอเดิมซ้ำจะได้ผลเดิม ไม่บันทึกซ้ำ', 'SYS'],
      ['Part', 'number', '0 = แถวหลักของคำขอ · 1, 2, … = ส่วนต่อของข้อมูลที่จะเขียน (ลบทิ้งเมื่อทำครบ)', 'SYS'],
      ['Status', 'id', 'PENDING = เขียนยังไม่ครบ (ระบบจะทำต่อให้ครบ) · DONE = ครบแล้ว · ABORTED = ไม่ได้เขียนอะไร · ABANDONED = ผู้ดูแลสั่งไม่ทำต่อ', 'SYS'],
      ['Parts', 'number', 'จำนวนส่วนของข้อมูลที่จะเขียน', 'SYS'],
      ['Action', 'id', 'ชื่อคำสั่ง เช่น SEWING_TX, CREATE_ORDER', 'SYS'],
      ['Target', 'id', 'งาน/ใบสั่งผลิต/รายการที่คำขออ้างถึง', 'SYS'],
      ['User', 'id', 'ผู้บันทึก', 'SYS'],
      ['Started At', 'id', 'เวลาเริ่ม (ข้อความ yyyy-mm-ddThh:mm)', 'SYS'],
      ['Finished At', 'id', 'เวลาที่ทำครบ', 'SYS'],
      ['Attempts', 'number', 'จำนวนครั้งที่พยายามเขียน', 'SYS'],
      ['Last Error', 'id', 'ข้อผิดพลาดล่าสุดระหว่างเขียน', 'SYS'],
      ['Result', 'json', 'ผลลัพธ์ที่ตอบกลับฟอร์ม (ใช้ตอบคำขอซ้ำ)', 'SYS'],
      ['Payload', 'json', 'ข้อมูลที่จะเขียนทั้งหมดของคำขอ (ลบเมื่อทำครบ)', 'SYS'],
      ['Fingerprint', 'id', 'ลายนิ้วมือข้อมูลคำขอ (SHA-256 ของคำสั่ง + ข้อมูลธุรกิจที่ normalize แล้ว) — Request ID เดิมต้องมีข้อมูลตรงกันจึงตอบผลเดิม ไม่ตรง = ปฏิเสธ (v1.2.1) · รูปแบบ v2: แยก “ไม่ส่งฟิลด์” กับ “ส่งค่าว่าง” (v1.2.2) · v3: ข้อความตัวเลขรูปแบบไม่มาตรฐาน (เช่น 12345.10) คงเป็นข้อความ (v1.2.3) · รุ่นก่อนหน้า = หลักฐานรุ่นเก่า', 'SYS']
    ]
  }
};

/** ค่าคงที่ของสถานะ (ระบบใช้ใน Logic — ห้ามเปลี่ยนชื่อ) */
var PROCESS = { CUT: 'CUT', SEW: 'SEW', QC: 'QC' };
var PROCESS_TH = { CUT: 'ตัด', SEW: 'เย็บ', QC: 'QC' };
var PROCESS_ICON = { CUT: '✂', SEW: '🧵', QC: '🔍' };

var JS = { PLANNED: 'Planned', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', BLOCKED: 'Blocked', CANCELLED: 'Cancelled' };
var JOB_STATUS_LIST = ['Planned', 'In Progress', 'Completed', 'Blocked', 'Cancelled'];
var JOB_STATUS_TH = {
  'Planned': '○ วางแผนแล้ว', 'In Progress': '▶ กำลังทำ', 'Completed': '✓ เสร็จแล้ว',
  'Blocked': '■ ติดปัญหา', 'Cancelled': '✕ ยกเลิก', 'Waiting Material': '◷ รอวัตถุดิบ'
};

/** สถานะงานเย็บใน Sewing Tracker (คำนวณจากสถานะงาน + Transaction Log) */
var SEW_STATUS = {
  WAIT_CUT: 'Waiting for Cutting', READY: 'Ready to Send', SENT: 'Sent to Sewing', IN_PROGRESS: 'In Progress',
  PARTIAL: 'Partial Received', FULL: 'Fully Received', BLOCKED: 'Blocked', CANCELLED: 'Cancelled'
};
var SEW_STATUS_LIST = ['Waiting for Cutting', 'Ready to Send', 'Sent to Sewing', 'In Progress', 'Partial Received', 'Fully Received', 'Blocked', 'Cancelled'];
var SEW_STATUS_TH = {
  'Waiting for Cutting': 'รอตัด', 'Ready to Send': 'พร้อมส่งเย็บ', 'Sent to Sewing': 'ส่งเย็บแล้ว',
  'In Progress': 'กำลังเย็บ', 'Partial Received': 'รับคืนบางส่วน', 'Fully Received': 'รับคืนครบ',
  'Blocked': 'ติดปัญหา', 'Cancelled': 'ยกเลิก'
};

var PRIORITY_LIST = ['Low', 'Normal', 'High', 'Urgent'];
var PRIORITY_TH = { 'Low': 'ต่ำ', 'Normal': 'ปกติ', 'High': 'สูง', 'Urgent': 'ด่วนมาก' };
var ORDER_STATUS_LIST = ['Open', 'On Hold', 'Delivered', 'Cancelled'];
var ORDER_STATUS_TH = { 'Open': 'กำลังผลิต', 'On Hold': 'พักไว้', 'Delivered': 'ส่งแล้ว', 'Cancelled': 'ยกเลิก' };
var MATERIAL_LIST = ['Ready', 'Partial', 'Waiting'];
var MATERIAL_TH = { 'Ready': 'พร้อม', 'Partial': 'พร้อมบางส่วน', 'Waiting': 'ยังไม่พร้อม' };
var SOURCE_LIST = ['Internal', 'External'];
var SEWTX_TYPES = ['SEND', 'RECEIVE', 'REWORK_SEND', 'REWORK_RECEIVE', 'QC_PASS', 'QC_FAIL', 'SCRAP', 'ADJUST_SEND', 'ADJUST_RECEIVE', 'VOID'];
var SEWTX_TH = {
  SEND: 'ส่งเย็บ', RECEIVE: 'รับคืน', REWORK_SEND: 'ส่งแก้', REWORK_RECEIVE: 'รับงานแก้คืน',
  QC_PASS: 'ผ่าน QC', QC_FAIL: 'ไม่ผ่าน QC', SCRAP: 'ตัดเป็นของเสีย', ADJUST_SEND: 'ปรับยอดส่ง',
  ADJUST_RECEIVE: 'ปรับยอดรับคืน', VOID: 'ยกเลิกรายการที่บันทึกผิด'
};
var OUTPUT_TYPES = ['OUTPUT', 'REJECT', 'ADJUST_OUTPUT', 'VOID'];
var OUTPUT_TH = { OUTPUT: 'ทำได้', REJECT: 'เสีย', ADJUST_OUTPUT: 'ปรับยอด', VOID: 'ยกเลิกรายการที่บันทึกผิด' };
var AVAIL_TYPES = ['HOLIDAY', 'LEAVE', 'UNAVAILABLE', 'OVERTIME'];
var AVAIL_TH = { HOLIDAY: 'วันหยุด', LEAVE: 'ลา', UNAVAILABLE: 'ไม่พร้อมทำงาน', OVERTIME: 'ทำงานล่วงเวลา' };
var DATE_STATUS_LIST = ['ESTIMATE', 'CONFIRMED'];

/** ธงเตือน (คำนวณ ไม่ใช่สถานะ) */
var FLAG = {
  OVERDUE: { code: 'OVERDUE', th: 'เกินกำหนด', sev: 3 },
  CONFLICT: { code: 'CONFLICT', th: 'เวลาซ้อน', sev: 3 },
  OFF_CAL: { code: 'OFF_CAL', th: 'นอกปฏิทินทำงาน', sev: 2 },
  MATERIAL: { code: 'MATERIAL', th: 'วัตถุดิบไม่พร้อม', sev: 2 },
  NO_RESOURCE: { code: 'NO_RESOURCE', th: 'ยังไม่มีผู้รับผิดชอบ', sev: 2 },
  NO_TIME: { code: 'NO_TIME', th: 'ยังไม่กำหนดเวลา', sev: 1 },
  INPUT: { code: 'INPUT', th: 'ยังไม่ได้รับชิ้นงานจากขั้นก่อน', sev: 2 },
  PRED_LATE: { code: 'PRED_LATE', th: 'งานต้นทางล่าช้า', sev: 2 },
  BLOCK_NO_ACTION: { code: 'BLOCK_NO_ACTION', th: 'ติดปัญหาแต่ยังไม่มีผู้แก้/แนวทาง', sev: 3 },
  OVER_ALLOC: { code: 'OVER_ALLOC', th: 'จัดสรรเกินจำนวนล็อต', sev: 2 },
  DUE_TODAY: { code: 'DUE_TODAY', th: 'ครบกำหนดวันนี้', sev: 1 },
  UNCONFIRMED: { code: 'UNCONFIRMED', th: 'รอยืนยันวันคืน', sev: 1 },
  REWORK: { code: 'REWORK', th: 'มีงานแก้ค้าง', sev: 1 },
  OPEN_QTY: { code: 'OPEN_QTY', th: 'ปิดงานแล้วแต่ยังมีของค้าง', sev: 3 },
  SHORT_CLOSE: { code: 'SHORT_CLOSE', th: 'ปิดงานก่อนครบโดยไม่มีเหตุผล', sev: 2 },
  INPUT_SHORT: { code: 'INPUT_SHORT', th: 'ชิ้นงานจากขั้นก่อนไม่พอตามแผน', sev: 2 },
  ORDER_CANCELLED: { code: 'ORDER_CANCELLED', th: 'ใบสั่งผลิตถูกยกเลิกแต่งานยังเปิด', sev: 3 },
  DATE_ORDER: { code: 'DATE_ORDER', th: 'วันคืนอยู่ก่อนวันส่ง', sev: 2 }
};

/** สี (ตาม Color Palette ที่กำหนด) */
var C = {
  NAVY: '#0F172A', BLUE: '#2563EB', LIGHT: '#F1F5F9', WHITE: '#FFFFFF',
  GREEN: '#16A34A', ORANGE: '#F59E0B', RED: '#DC2626',
  GREY: '#94A3B8', GREY_D: '#64748B', LINE: '#E2E8F0', MUTED: '#64748B', TEXT: '#0F172A',
  T_GREY: '#E2E8F0', T_BLUE: '#DBEAFE', T_GREEN: '#DCFCE7', T_ORANGE: '#FEF3C7', T_RED: '#FEE2E2',
  OFF: '#F8FAFC', BREAK: '#E9EEF5', LEAVE: '#FDE7C2', NAVY_2: '#1E293B', BLUE_D: '#1D4ED8'
};

/** สีตามสถานะ: head = หัวบล็อก (เข้ม), body = ตัวบล็อก (อ่อน) */
var STATUS_COLOR = {
  'Planned': { head: '#64748B', body: '#E2E8F0', font: '#0F172A' },
  'In Progress': { head: '#2563EB', body: '#DBEAFE', font: '#0F172A' },
  'Completed': { head: '#16A34A', body: '#DCFCE7', font: '#0F172A' },
  'Blocked': { head: '#D97706', body: '#FEF3C7', font: '#0F172A' },
  'Waiting Material': { head: '#D97706', body: '#FEF3C7', font: '#0F172A' },
  'Cancelled': { head: '#CBD5E1', body: '#F1F5F9', font: '#64748B' },
  'Conflict': { head: '#DC2626', body: '#FEE2E2', font: '#7F1D1D' }
};

var SEW_STATUS_COLOR = {
  'Waiting for Cutting': '#FEF3C7', 'Ready to Send': '#E2E8F0', 'Sent to Sewing': '#DBEAFE', 'In Progress': '#DBEAFE',
  'Partial Received': '#E0E7FF', 'Fully Received': '#DCFCE7', 'Blocked': '#FED7AA', 'Cancelled': '#F1F5F9'
};

/** ค่าตั้งต้น (แก้ไขได้ที่แท็บ CFG_Settings) [Key, Value, คำอธิบาย, หมวด] */
var DEFAULT_SETTINGS = [
  ['TIMEZONE', 'Asia/Bangkok', 'เขตเวลาของระบบ (ไม่แนะนำให้เปลี่ยน)', 'ทั่วไป'],
  ['DEFAULT_CALENDAR', 'STD', 'ปฏิทินทำงานเริ่มต้นของทรัพยากรที่ไม่ได้ระบุปฏิทิน (ดูแท็บ CFG_Calendars)', 'ปฏิทิน'],
  ['SLOT_MINUTES', '30', 'ช่วงเวลาแสดงผลเริ่มต้นของตารางรายวัน (นาที) เลือก 15 / 30 / 60', 'การแสดงผล'],
  ['DISPLAY_START', '08:00', 'เวลาเริ่มแสดงตารางรายวัน (ระบบขยายเองถ้ามีงานนอกช่วง)', 'การแสดงผล'],
  ['DISPLAY_END', '18:00', 'เวลาสิ้นสุดแสดงตารางรายวัน', 'การแสดงผล'],
  ['SHOW_FREE_TEXT', 'TRUE', 'แสดงคำว่า "ว่าง" ในช่องเวลาที่ยังไม่มีงาน', 'การแสดงผล'],
  ['LOAD_LOW_MAX', '60', 'Low Load: ใช้กำลังการผลิตไม่เกินกี่ %', 'กำลังการผลิต'],
  ['LOAD_NORMAL_MAX', '85', 'Normal Load: มากกว่า Low ถึงกี่ %', 'กำลังการผลิต'],
  ['LOAD_HIGH_MAX', '100', 'High Load: มากกว่า Normal ถึงกี่ % (เกินนี้ = Over Capacity)', 'กำลังการผลิต'],
  ['RECOMMENDED_CAPACITY', '85', 'Recommended Planning Capacity (%) — ค่าแนะนำเริ่มต้น ไม่ใช่ข้อจำกัดตายตัว', 'กำลังการผลิต'],
  ['RISK_DUE_DAYS', '3', 'เตือนงานที่ต้องส่งลูกค้าภายในกี่วันแต่ยังไม่พร้อม', 'เกณฑ์เตือน'],
  ['MATERIAL_ALERT_DAYS', '7', 'เตือนวัตถุดิบไม่พร้อมสำหรับงานตัดที่เริ่มภายในกี่วัน', 'เกณฑ์เตือน'],
  ['INPUT_ALERT_DAYS', '2', 'เตือนงานเย็บที่เริ่มภายในกี่วันแต่ชิ้นงานจากขั้นก่อนยังไม่พร้อม', 'เกณฑ์เตือน'],
  ['OVERDUE_DAYS_BASIS', 'CALENDAR', 'นับวันเกินกำหนดแบบ CALENDAR (วันปฏิทิน) หรือ WORKING (วันทำงานตามปฏิทินเริ่มต้น)', 'เกณฑ์เตือน'],
  ['OUTSOURCE_DEFAULT_LEAD_DAYS', '7', 'จำนวนวันคาดการณ์รับคืนจากผู้รับเย็บ (ใช้เติมวันคาดการณ์เมื่อยังไม่ได้กรอก)', 'เย็บภายนอก'],
  ['AUTO_REFRESH_AFTER_ACTION', 'TRUE', 'รีเฟรชทุกหน้าจออัตโนมัติหลังบันทึกผ่านฟอร์ม', 'ระบบ'],
  ['PDN_PREFIX', 'PDN-', 'คำนำหน้าเลข PDN ที่ระบบออกให้', 'รหัส'],
  ['USE_BUDDHIST_YEAR_IN_ID', 'TRUE', 'ใช้ปี พ.ศ. 2 หลักในเลข PDN ที่ระบบออกให้', 'รหัส']
];

/** ปฏิทินเริ่มต้น (ทดลอง — ยังไม่ใช่การยืนยันปฏิทินจริงของบริษัท) */
var DEFAULT_CALENDAR_ROWS = [
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 1, '08:30', '17:30', '12:00', '13:00', '', '', 'ค่าตั้งต้น ปรับได้'],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 2, '08:30', '17:30', '12:00', '13:00', '', '', ''],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 3, '08:30', '17:30', '12:00', '13:00', '', '', ''],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 4, '08:30', '17:30', '12:00', '13:00', '', '', ''],
  ['STD', 'ปฏิทินมาตรฐาน (ทดลอง)', 5, '08:30', '17:30', '12:00', '13:00', '', '', '']
];

/** รายการ Dropdown — คอลัมน์ที่ผู้ใช้แก้ได้ (USER) และที่ระบบกำหนด (SYS) */
var LIST_COLUMNS = [
  { name: 'Customers', owner: 'USER', values: [] },
  { name: 'Product Types', owner: 'USER', values: ['ผ้าปูโต๊ะ (Tablecloth)', 'Napkin', 'ผ้าสเกิร์ตโต๊ะ (Skirting)', 'ผ้าคลุมโต๊ะ (Table Cover)', 'ผ้าปูที่นอน (Bed Sheet)', 'ปลอกหมอน (Pillowcase)', 'ปลอกผ้านวม (Duvet Cover)', 'ผ้าขนหนู (Towel)', 'สั่งทำพิเศษ (Custom)'] },
  { name: 'Fabric Types', owner: 'USER', values: ['Polyester Spun', 'Cotton 100%', 'TC Cotton/Poly', 'Microfiber', 'Satin Stripe', 'Jacquard', 'Terry'] },
  { name: 'Units', owner: 'USER', values: ['ผืน', 'ชิ้น', 'ใบ', 'ชุด', 'เมตร'] },
  { name: 'Sewing Steps', owner: 'USER', values: ['เย็บครบทุกขั้นตอน', 'เย็บริม/พับขอบ', 'เย็บต่อผืน', 'ติดยางยืด', 'ติดป้าย/ปัก', 'เย็บประกอบปลอก'] },
  { name: 'Block Reasons', owner: 'USER', values: ['วัตถุดิบไม่พร้อม', 'เครื่องจักรเสีย', 'รอสเปก/แบบจากลูกค้า', 'คนไม่พอ/ลา', 'งานไม่ผ่าน QC', 'รอผู้รับเย็บ', 'อื่นๆ'] },
  { name: 'Resource Types', owner: 'USER', values: ['Cutter', 'Sewer', 'QC', 'Subcontractor', 'Team', 'Machine'] },
  { name: 'Processes', owner: 'SYS', values: ['CUT', 'SEW', 'QC'] },
  { name: 'Job Status', owner: 'SYS', values: JOB_STATUS_LIST },
  { name: 'Priority', owner: 'SYS', values: PRIORITY_LIST },
  { name: 'Order Status', owner: 'SYS', values: ORDER_STATUS_LIST },
  { name: 'Material Readiness', owner: 'SYS', values: MATERIAL_LIST },
  { name: 'Source Type', owner: 'SYS', values: SOURCE_LIST },
  { name: 'Sewing Tx Types', owner: 'SYS', values: SEWTX_TYPES },
  { name: 'Output Types', owner: 'SYS', values: OUTPUT_TYPES },
  { name: 'Availability Types', owner: 'SYS', values: AVAIL_TYPES },
  { name: 'Date Status', owner: 'SYS', values: DATE_STATUS_LIST },
  { name: 'Booleans', owner: 'SYS', values: ['TRUE', 'FALSE'] }
];

/** Data Validation ของคอลัมน์ในแท็บฐานข้อมูล: [table, field header, list name] */
var COLUMN_LISTS = [
  ['orders', 'Priority', 'Priority'], ['orders', 'Order Status', 'Order Status'],
  ['lines', 'Product Type', 'Product Types'], ['lines', 'Fabric Type', 'Fabric Types'], ['lines', 'Unit', 'Units'],
  ['lines', 'Material Readiness', 'Material Readiness'],
  ['jobs', 'Process', 'Processes'], ['jobs', 'Sewing Step', 'Sewing Steps'], ['jobs', 'Source Type', 'Source Type'],
  ['jobs', 'Job Status', 'Job Status'],
  ['sewtx', 'Transaction Type', 'Sewing Tx Types'], ['outlog', 'Entry Type', 'Output Types'],
  ['retplan', 'Date Status', 'Date Status'],
  ['resources', 'Resource Type', 'Resource Types'], ['resources', 'Internal/External', 'Source Type'],
  ['availability', 'Type', 'Availability Types'], ['standards', 'Process', 'Processes'], ['standards', 'Unit', 'Units']
];

/** ตำแหน่งช่องควบคุม (ตัวกรอง) ของแต่ละหน้าจอ — แถว 3 */
var VIEW_CONTROLS = {};
VIEW_CONTROLS[SH.CUT] = [
  { key: 'date', label: 'วันที่ (ว่าง=วันนี้)', cell: 'B3', type: 'date' },
  { key: 'slot', label: 'ช่วงเวลา (นาที)', cell: 'D3', type: 'list', values: ['15', '30', '60'] },
  { key: 'resource', label: 'ช่าง/ทรัพยากร', cell: 'F3', type: 'resource', process: 'CUT' }
];
VIEW_CONTROLS[SH.SEW] = [
  { key: 'mode', label: 'มุมมอง', cell: 'B3', type: 'list', values: ['รายวัน', 'รายสัปดาห์'] },
  { key: 'date', label: 'วันที่ (ว่าง=วันนี้)', cell: 'D3', type: 'date' },
  { key: 'slot', label: 'ช่วงเวลา (นาที)', cell: 'F3', type: 'list', values: ['15', '30', '60'] },
  { key: 'resource', label: 'ช่าง/ทีมเย็บ', cell: 'H3', type: 'resource', process: 'SEW' }
];
VIEW_CONTROLS[SH.WEEK] = [
  { key: 'date', label: 'สัปดาห์ของวันที่ (ว่าง=สัปดาห์นี้)', cell: 'B3', type: 'date' },
  { key: 'dept', label: 'แผนก', cell: 'D3', type: 'list', values: ['ทั้งหมด', 'ตัด', 'เย็บภายใน', 'QC'] }
];
VIEW_CONTROLS[SH.TRACK] = [
  { key: 'filter', label: 'ตัวกรอง', cell: 'B3', type: 'list', values: ['งานที่ยังไม่ปิด', 'ครบกำหนดวันนี้', 'เกินกำหนด', 'ติดปัญหา', 'ทั้งหมด (รวมที่ปิดแล้ว)'] },
  { key: 'source', label: 'ภายใน/ภายนอก', cell: 'D3', type: 'list', values: ['ทั้งหมด', 'Internal', 'External'] },
  { key: 'resource', label: 'ช่าง/ผู้รับเย็บ', cell: 'F3', type: 'resource', process: 'SEW', includeExternal: true }
];
VIEW_CONTROLS[SH.DASH] = [
  { key: 'pdn', label: 'PDN', cell: 'B3', type: 'pdn' },
  { key: 'customer', label: 'ลูกค้า', cell: 'D3', type: 'customer' },
  { key: 'resource', label: 'ผู้รับผิดชอบ', cell: 'F3', type: 'resource', process: '', includeExternal: true },
  { key: 'risk', label: 'สถานะ/ความเสี่ยง', cell: 'H3', type: 'list', values: ['ทั้งหมด', 'เกินกำหนดส่ง', 'เสี่ยงสูง', 'เฝ้าระวัง', 'ปกติ', 'พร้อมส่ง'] }
];
VIEW_CONTROLS[SH.JOBS] = [
  { key: 'status', label: 'สถานะ', cell: 'B3', type: 'list', values: ['งานที่ยังไม่ปิด', 'มีธงเตือน', 'Planned', 'In Progress', 'Blocked', 'Completed', 'Cancelled', 'ทั้งหมด'] },
  { key: 'process', label: 'ขั้นตอน', cell: 'D3', type: 'list', values: ['ทั้งหมด', 'CUT', 'SEW', 'QC'] },
  { key: 'resource', label: 'ผู้รับผิดชอบ', cell: 'F3', type: 'resource', process: '', includeExternal: true },
  { key: 'pdn', label: 'PDN', cell: 'H3', type: 'pdn' },
  { key: 'search', label: 'ค้นหา (Job/ลูกค้า/สินค้า)', cell: 'J3', type: 'text' }
];

var ALL_OPTION = 'ทั้งหมด';
var DEMO_TAG = 'DEMO';
