# DATA DICTIONARY — SFG Production Planning & Control V1

> สร้างอัตโนมัติจาก `src/Config.gs` ด้วย `node tools/build.js` (ฉบับ v1.0.0) — โครงสร้างในเอกสารนี้ตรงกับโค้ดเสมอ

## 1. ภาพรวมความสัมพันธ์ของข้อมูล

```
DB_Orders (PDN ID) 1 ──< DB_OrderLines (Order Line ID) 1 ──< DB_Batches (Batch ID) 1 ──< DB_Jobs (Job ID)
                                                                                      │
      CFG_Resources (Resource ID) 1 ──< DB_Jobs.Assigned Resource                     ├──< DB_OutputLog (งานตัด: ทำได้/เสีย)
      CFG_Calendars (Calendar ID) 1 ──< CFG_Resources.Working Calendar               ├──< DB_SewingTx (งานเย็บ: ส่ง/รับคืน/QC/ส่งแก้)
      CFG_Availability ──> Resource ID หรือ ALL                                       ├──< DB_ReturnPlans (แผนรับคืนรายงวด)
      CFG_Standards ──> Product Type + Fabric Type + Process                          └──< DB_PlanHistory (ประวัติเลื่อนแผน)
DB_Jobs.Predecessor Job ID ──> DB_Jobs.Job ID (เชื่อมงานเย็บหลายขั้นตอน / งาน QC)
LOG_Changes ──> ทุกตาราง (Entity + Entity ID)
```

**หลักการสำคัญ**
- รหัสทุกตัวเป็นค่าคงที่ (ไม่ใช่สูตร) จึงไม่เปลี่ยนเมื่อเรียงลำดับหรือแทรกแถว ระบบออกรหัสใต้ Document Lock และตรวจซ้ำกับรหัสที่มีอยู่จริง
- ระบบจับคู่คอลัมน์ด้วย **ชื่อหัวคอลัมน์** (ย้ายลำดับคอลัมน์ได้ แต่ห้ามเปลี่ยนชื่อหัวคอลัมน์)
- **ยอดสะสมทั้งหมดคำนวณจาก Log** (DB_OutputLog, DB_SewingTx) — ช่อง Completed Qty / Rejected Qty ใน DB_Jobs เป็นสำเนาที่ระบบเขียนให้ตอนรีเฟรช ห้ามแก้เอง
- แก้รายการที่บันทึกผิดด้วยรายการ **VOID** (ไม่ลบแถว) เพื่อเก็บประวัติ
- **แผนตั้งต้น** (Baseline) / **แผนล่าสุด** (Planned) / **ผลจริง** (Actual) แยกคอลัมน์กัน และการเลื่อนแผนเก็บใน DB_PlanHistory
- เวลาทั้งหมดเป็นเขตเวลา Asia/Bangkok

**เจ้าของข้อมูล:** ผู้ใช้ = Production Lead กรอกผ่านฟอร์มเมนู SFG Production หรือแท็บ CFG_* · ระบบบันทึกให้ = ห้ามแก้ · ระบบคำนวณ = ได้จาก Log

## 2. DB_Orders — Production Orders (ใบสั่งผลิต)

คีย์หลัก: **PDN ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| PDN ID | `pdnId` | รหัส (ข้อความ) | เลขที่ใบสั่งผลิต ไม่ซ้ำและไม่เปลี่ยน (กรอกเองหรือให้ระบบออกเลข) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Customer | `customer` | ข้อความ | ชื่อลูกค้า/โรงแรม | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Sales Order Ref | `salesOrderRef` | ข้อความ | เลขอ้างอิงใบสั่งขาย/ใบเสนอราคา | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Order Date | `orderDate` | วันที่ | วันที่รับคำสั่งผลิต | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Customer Due Date | `customerDueDate` | วันที่ | กำหนดส่งลูกค้า | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Priority | `priority` | รายการ (Dropdown) | ความเร่งด่วน Low / Normal / High / Urgent | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Order Status | `orderStatus` | รายการ (Dropdown) | Open / On Hold / Delivered / Cancelled | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Remark | `remark` | ข้อความ | หมายเหตุ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง (DEMO) | ระบบบันทึกให้ |
| Created At | `createdAt` | วันเวลา | เวลาที่สร้างรายการ (บันทึกจริง) | ระบบบันทึกให้ |
| Created By | `createdBy` | ข้อความ | ผู้สร้างรายการ | ระบบบันทึกให้ |
| Last Updated | `lastUpdated` | วันเวลา | เวลาแก้ไขล่าสุด | ระบบบันทึกให้ |
| Updated By | `updatedBy` | ข้อความ | ผู้แก้ไขล่าสุด | ระบบบันทึกให้ |

Dropdown: Priority ← CFG_Lists[Priority] · Order Status ← CFG_Lists[Order Status]

## 3. DB_OrderLines — Production Order Lines (รายการสินค้า)

คีย์หลัก: **Order Line ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Order Line ID | `orderLineId` | รหัส (ข้อความ) | รหัสรายการสินค้า = PDN + L01, L02 ... | ระบบบันทึกให้ |
| PDN ID | `pdnId` | อ้างอิงรหัส | อ้างอิงใบสั่งผลิต | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Line No | `lineNo` | ตัวเลข | ลำดับรายการในใบสั่งผลิต | ระบบบันทึกให้ |
| Product | `product` | ข้อความ | ชื่อสินค้า เช่น Napkin 50x50 cm | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Product Type | `productType` | รายการ (Dropdown) | ประเภทสินค้า (ใช้หาเวลามาตรฐาน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Fabric Type | `fabricType` | รายการ (Dropdown) | ชนิดผ้า | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Specification | `specification` | ข้อความ | สเปก เช่น สี ลาย การเย็บขอบ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Size | `size` | ข้อความ | ขนาด | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Ordered Qty | `orderedQty` | ตัวเลข | จำนวนที่ต้องส่งลูกค้า | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Unit | `unit` | รายการ (Dropdown) | หน่วยนับ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Material Readiness | `materialReadiness` | รายการ (Dropdown) | Ready / Partial / Waiting | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Material ETA | `materialEta` | วันที่ | วันที่คาดว่าวัตถุดิบพร้อม | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Production Notes | `productionNotes` | ข้อความ | หมายเหตุการผลิต | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |
| Created At | `createdAt` | วันเวลา | เวลาที่สร้าง | ระบบบันทึกให้ |
| Last Updated | `lastUpdated` | วันเวลา | เวลาแก้ไขล่าสุด | ระบบบันทึกให้ |
| Updated By | `updatedBy` | ข้อความ | ผู้แก้ไขล่าสุด | ระบบบันทึกให้ |

Dropdown: Product Type ← CFG_Lists[Product Types] · Fabric Type ← CFG_Lists[Fabric Types] · Unit ← CFG_Lists[Units] · Material Readiness ← CFG_Lists[Material Readiness]

## 4. DB_Batches — Batches (ล็อตผลิต)

คีย์หลัก: **Batch ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Batch ID | `batchId` | รหัส (ข้อความ) | รหัสล็อต = Order Line ID + B01, B02 ... | ระบบบันทึกให้ |
| Order Line ID | `orderLineId` | อ้างอิงรหัส | อ้างอิงรายการสินค้า | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| PDN ID | `pdnId` | อ้างอิงรหัส | สำเนาเลข PDN เพื่อกรองข้อมูล (ระบบเติมให้) | ระบบบันทึกให้ |
| Batch No | `batchNo` | ตัวเลข | ลำดับล็อตในรายการสินค้า | ระบบบันทึกให้ |
| Batch Qty | `batchQty` | ตัวเลข | จำนวนชิ้นในล็อต | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Batch Note | `batchNote` | ข้อความ | หมายเหตุล็อต | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |
| Created At | `createdAt` | วันเวลา | เวลาที่สร้าง | ระบบบันทึกให้ |
| Created By | `createdBy` | ข้อความ | ผู้สร้าง | ระบบบันทึกให้ |

## 5. DB_Jobs — Production Jobs (งานผลิต)

คีย์หลัก: **Job ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Job ID | `jobId` | รหัส (ข้อความ) | รหัสงาน JOB-0001 ไม่ซ้ำ ไม่เปลี่ยน | ระบบบันทึกให้ |
| PDN ID | `pdnId` | อ้างอิงรหัส | สำเนาเลข PDN (ระบบเติมให้) | ระบบบันทึกให้ |
| Order Line ID | `orderLineId` | อ้างอิงรหัส | อ้างอิงรายการสินค้า | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Batch ID | `batchId` | อ้างอิงรหัส | อ้างอิงล็อต | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Process | `process` | รายการ (Dropdown) | ขั้นตอน CUT (ตัด) / SEW (เย็บ) / QC | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Sewing Step | `sewingStep` | รายการ (Dropdown) | ขั้นตอนเย็บย่อย (กรณีแยกหลายขั้นตอน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Assigned Resource | `assignedResource` | อ้างอิงรหัส | Resource ID ของช่าง/ทีม/ผู้รับเย็บ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Source Type | `sourceType` | รายการ (Dropdown) | Internal / External (ระบบเติมตาม Resource) | ระบบบันทึกให้ |
| Predecessor Job ID | `predecessorJobId` | อ้างอิงรหัส | งานก่อนหน้าที่ต้องส่งชิ้นงานมาให้ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Planned Start | `plannedStart` | วันเวลา | เวลาเริ่มตามแผนล่าสุด (งานภายนอก = วันวางแผนส่ง) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Planned End | `plannedEnd` | วันเวลา | เวลาเสร็จตามแผนล่าสุด | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Baseline Start | `baselineStart` | วันเวลา | เวลาเริ่มตามแผนตั้งต้น (ไม่เปลี่ยนเมื่อเลื่อนแผน) | ระบบบันทึกให้ |
| Baseline End | `baselineEnd` | วันเวลา | เวลาเสร็จตามแผนตั้งต้น | ระบบบันทึกให้ |
| Baseline Resource | `baselineResource` | อ้างอิงรหัส | ผู้รับผิดชอบตามแผนตั้งต้น | ระบบบันทึกให้ |
| Plan Revision | `planRevision` | ตัวเลข | จำนวนครั้งที่เลื่อนแผน (ดูรายละเอียดที่ DB_PlanHistory) | ระบบบันทึกให้ |
| Actual Start | `actualStart` | วันเวลา | เวลาเริ่มจริง (บันทึกตอนกดเริ่มงาน) | ระบบบันทึกให้ |
| Actual End | `actualEnd` | วันเวลา | เวลาเสร็จจริง (บันทึกตอนปิดงาน) | ระบบบันทึกให้ |
| Planned Qty | `plannedQty` | ตัวเลข | จำนวนที่จัดสรรให้งานนี้ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Completed Qty | `completedQty` | ตัวเลข | จำนวนทำได้ (คำนวณจาก Log ห้ามแก้เอง) | ระบบคำนวณจาก Log |
| Rejected Qty | `rejectedQty` | ตัวเลข | จำนวนเสีย/ไม่ผ่าน (คำนวณจาก Log ห้ามแก้เอง) | ระบบคำนวณจาก Log |
| Job Status | `jobStatus` | รายการ (Dropdown) | Planned / In Progress / Completed / Blocked / Cancelled | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Blocked Reason | `blockedReason` | ข้อความ | สาเหตุที่ติดปัญหา | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Issue Owner | `issueOwner` | ข้อความ | ผู้รับผิดชอบแก้ปัญหา | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Corrective Action | `correctiveAction` | ข้อความ | แนวทางแก้ไข | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Revised Completion Estimate | `revisedCompletionEstimate` | วันเวลา | วันเวลาที่คาดว่าจะเสร็จหลังติดปัญหา | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Expected Return Date | `expectedReturnDate` | วันที่ | งานภายนอก: วันคืนที่คาดการณ์ (ฝั่ง SFG) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Confirmed Return Date | `confirmedReturnDate` | วันที่ | งานภายนอก: วันคืนที่ผู้รับเย็บยืนยัน (ว่าง = รอยืนยัน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Time Is Estimate | `timeIsEstimate` | TRUE/FALSE | TRUE = เวลาที่ใช้เป็นค่าประมาณของผู้วางแผน (ไม่มีเวลามาตรฐาน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Job Note | `jobNote` | ข้อความ | หมายเหตุงาน | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Previous Status | `previousStatus` | ข้อความ | สถานะก่อนติดปัญหา (ใช้คืนสถานะเมื่อแก้ปัญหาแล้ว) | ระบบบันทึกให้ |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |
| Created At | `createdAt` | วันเวลา | เวลาที่สร้าง | ระบบบันทึกให้ |
| Created By | `createdBy` | ข้อความ | ผู้สร้าง | ระบบบันทึกให้ |
| Last Updated | `lastUpdated` | วันเวลา | เวลาแก้ไขล่าสุด | ระบบบันทึกให้ |
| Updated By | `updatedBy` | ข้อความ | ผู้แก้ไขล่าสุด | ระบบบันทึกให้ |

Dropdown: Process ← CFG_Lists[Processes] · Sewing Step ← CFG_Lists[Sewing Steps] · Source Type ← CFG_Lists[Source Type] · Job Status ← CFG_Lists[Job Status]

## 6. DB_SewingTx — Sewing Transactions (ธุรกรรมงานเย็บ)

คีย์หลัก: **Transaction ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Transaction ID | `transactionId` | รหัส (ข้อความ) | รหัสธุรกรรม TX-000001 | ระบบบันทึกให้ |
| Sewing Job ID | `sewingJobId` | อ้างอิงรหัส | งานเย็บที่เกี่ยวข้อง | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Transaction Date | `transactionDate` | วันเวลา | วันเวลาที่เกิดเหตุการณ์จริง | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Transaction Type | `transactionType` | รายการ (Dropdown) | SEND / RECEIVE / REWORK_SEND / REWORK_RECEIVE / QC_PASS / QC_FAIL / SCRAP / ADJUST_SEND / ADJUST_RECEIVE / VOID | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Quantity | `quantity` | ตัวเลข | จำนวน (ADJUST เป็นบวกหรือลบได้) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Ref Transaction ID | `refTransactionId` | อ้างอิงรหัส | อ้างอิงธุรกรรมเดิม (เช่น VOID ยกเลิกรายการไหน / ส่งแก้จากการตรวจครั้งไหน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| QC Job ID | `qcJobId` | อ้างอิงรหัส | งาน QC ที่บันทึกผลตรวจนี้ (ถ้ามี) | ระบบบันทึกให้ |
| Reason | `reason` | ข้อความ | เหตุผล (บังคับสำหรับ ADJUST / VOID / บันทึกเกินจำนวน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Remark | `remark` | ข้อความ | หมายเหตุ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Over Allocation | `overAllocation` | TRUE/FALSE | TRUE = ยืนยันบันทึกเกินจำนวนที่จัดสรร | ระบบบันทึกให้ |
| Updated By | `updatedBy` | ข้อความ | ผู้บันทึก | ระบบบันทึกให้ |
| Recorded At | `recordedAt` | วันเวลา | เวลาที่บันทึกเข้าระบบ (บันทึกจริง) | ระบบบันทึกให้ |
| Request ID | `requestId` | ข้อความ | รหัสคำขอจากฟอร์ม ใช้กันบันทึกซ้ำ | ระบบบันทึกให้ |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |

Dropdown: Transaction Type ← CFG_Lists[Sewing Tx Types]

## 7. DB_OutputLog — Output Log (บันทึกผลผลิตงานตัด/งานอื่น)

คีย์หลัก: **Entry ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Entry ID | `entryId` | รหัส (ข้อความ) | รหัสรายการ OUT-000001 | ระบบบันทึกให้ |
| Job ID | `jobId` | อ้างอิงรหัส | งานที่บันทึกผล | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Entry Date | `entryDate` | วันเวลา | วันเวลาที่เกิดผลผลิตจริง | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Entry Type | `entryType` | รายการ (Dropdown) | OUTPUT (ทำได้) / REJECT (เสีย) / ADJUST_OUTPUT (ปรับยอด) / VOID | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Quantity | `quantity` | ตัวเลข | จำนวน | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Ref Entry ID | `refEntryId` | อ้างอิงรหัส | อ้างอิงรายการเดิม (สำหรับ VOID) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Reason | `reason` | ข้อความ | เหตุผล (บังคับสำหรับ ADJUST / VOID / เกินจำนวน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Remark | `remark` | ข้อความ | หมายเหตุ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Over Allocation | `overAllocation` | TRUE/FALSE | TRUE = ยืนยันบันทึกเกินจำนวนที่จัดสรร | ระบบบันทึกให้ |
| Updated By | `updatedBy` | ข้อความ | ผู้บันทึก | ระบบบันทึกให้ |
| Recorded At | `recordedAt` | วันเวลา | เวลาที่บันทึกเข้าระบบ | ระบบบันทึกให้ |
| Request ID | `requestId` | ข้อความ | รหัสคำขอจากฟอร์ม ใช้กันบันทึกซ้ำ | ระบบบันทึกให้ |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |

Dropdown: Entry Type ← CFG_Lists[Output Types]

## 8. DB_ReturnPlans — Return Plans (แผนรับคืนงานเย็บภายนอกรายงวด)

คีย์หลัก: **Plan ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Plan ID | `planId` | รหัส (ข้อความ) | รหัสแผนรับคืน RP-0001 | ระบบบันทึกให้ |
| Sewing Job ID | `sewingJobId` | อ้างอิงรหัส | งานเย็บภายนอก | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Installment No | `installmentNo` | ตัวเลข | งวดที่ | ระบบบันทึกให้ |
| Planned Return Date | `plannedReturnDate` | วันที่ | วันนัดรับคืนงวดนี้ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Planned Qty | `plannedQty` | ตัวเลข | จำนวนที่นัดรับคืนงวดนี้ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Date Status | `dateStatus` | รายการ (Dropdown) | ESTIMATE (คาดการณ์) / CONFIRMED (ผู้รับเย็บยืนยัน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Note | `note` | ข้อความ | หมายเหตุ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Updated By | `updatedBy` | ข้อความ | ผู้บันทึก | ระบบบันทึกให้ |
| Updated At | `updatedAt` | วันเวลา | เวลาที่บันทึก | ระบบบันทึกให้ |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |

Dropdown: Date Status ← CFG_Lists[Date Status]

## 9. DB_PlanHistory — Plan History (ประวัติการเลื่อนแผน)

คีย์หลัก: **Revision ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Revision ID | `revisionId` | รหัส (ข้อความ) | รหัสการแก้แผน REV-00001 | ระบบบันทึกให้ |
| Job ID | `jobId` | อ้างอิงรหัส | งานที่เลื่อนแผน | ระบบบันทึกให้ |
| Revision No | `revisionNo` | ตัวเลข | ครั้งที่แก้แผน | ระบบบันทึกให้ |
| Old Planned Start | `oldPlannedStart` | วันเวลา | เวลาเริ่มเดิม | ระบบบันทึกให้ |
| Old Planned End | `oldPlannedEnd` | วันเวลา | เวลาเสร็จเดิม | ระบบบันทึกให้ |
| Old Resource | `oldResource` | อ้างอิงรหัส | ผู้รับผิดชอบเดิม | ระบบบันทึกให้ |
| New Planned Start | `newPlannedStart` | วันเวลา | เวลาเริ่มใหม่ | ระบบบันทึกให้ |
| New Planned End | `newPlannedEnd` | วันเวลา | เวลาเสร็จใหม่ | ระบบบันทึกให้ |
| New Resource | `newResource` | อ้างอิงรหัส | ผู้รับผิดชอบใหม่ | ระบบบันทึกให้ |
| Reason | `reason` | ข้อความ | เหตุผลการเลื่อนแผน | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Changed By | `changedBy` | ข้อความ | ผู้เปลี่ยน | ระบบบันทึกให้ |
| Changed At | `changedAt` | วันเวลา | เวลาที่เปลี่ยน | ระบบบันทึกให้ |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |

## 10. CFG_Resources — Resource Master (ช่าง ทีม เครื่อง ผู้รับเย็บ)

คีย์หลัก: **Resource ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Resource ID | `resourceId` | รหัส (ข้อความ) | รหัสทรัพยากร เช่น CUT-01, SEW-01, OUT-01 | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Resource Name | `resourceName` | ข้อความ | ชื่อที่แสดงในตาราง | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Resource Type | `resourceType` | รายการ (Dropdown) | Cutter / Sewer / QC / Subcontractor / Team / Machine | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Internal/External | `internalExternal` | รายการ (Dropdown) | Internal = ภายใน, External = ผู้รับเย็บภายนอก | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Processes | `processes` | ข้อความ | ขั้นตอนที่ทำได้ คั่นด้วยจุลภาค เช่น CUT หรือ CUT,SEW | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Working Calendar | `workingCalendar` | อ้างอิงรหัส | รหัสปฏิทินใน CFG_Calendars (ว่าง = ค่าเริ่มต้น) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Active | `active` | TRUE/FALSE | TRUE = ใช้งาน, FALSE = ไม่แสดงในตาราง (ประวัติยังอยู่) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Display Order | `displayOrder` | ตัวเลข | ลำดับคอลัมน์ในตาราง | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Contact | `contact` | ข้อความ | ผู้ติดต่อ/เบอร์โทร (ผู้รับเย็บ) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Note | `note` | ข้อความ | หมายเหตุ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |

Dropdown: Resource Type ← CFG_Lists[Resource Types] · Internal/External ← CFG_Lists[Source Type]

## 11. CFG_Calendars — Working Calendars (ปฏิทินทำงานรายวันในสัปดาห์)

ไม่มีคีย์หลัก (1 แถว = 1 วันทำงานของปฏิทิน)

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Calendar ID | `calendarId` | ข้อความ | รหัสปฏิทิน เช่น STD | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Calendar Name | `calendarName` | ข้อความ | ชื่อปฏิทิน | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Weekday | `weekday` | ตัวเลข | วันในสัปดาห์ 1=จันทร์ ... 7=อาทิตย์ (1 แถวต่อ 1 วันทำงาน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Work Start | `workStart` | เวลา HH:MM (ข้อความ) | เวลาเริ่มงาน HH:MM | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Work End | `workEnd` | เวลา HH:MM (ข้อความ) | เวลาเลิกงาน HH:MM | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Break Start | `breakStart` | เวลา HH:MM (ข้อความ) | เริ่มพัก HH:MM | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Break End | `breakEnd` | เวลา HH:MM (ข้อความ) | สิ้นสุดพัก HH:MM | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Break2 Start | `break2Start` | เวลา HH:MM (ข้อความ) | เริ่มพักช่วงที่ 2 (ถ้ามี) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Break2 End | `break2End` | เวลา HH:MM (ข้อความ) | สิ้นสุดพักช่วงที่ 2 | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Note | `note` | ข้อความ | หมายเหตุ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |

## 12. CFG_Availability — Availability (วันหยุด วันลา ช่วงไม่พร้อม และ OT)

คีย์หลัก: **Entry ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Entry ID | `entryId` | รหัส (ข้อความ) | รหัสรายการ AV-0001 | ระบบบันทึกให้ |
| Resource ID | `resourceId` | อ้างอิงรหัส | Resource ID หรือ ALL = ทั้งบริษัท | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Type | `type` | รายการ (Dropdown) | HOLIDAY (วันหยุด) / LEAVE (ลา) / UNAVAILABLE (ไม่พร้อม) / OVERTIME (ทำงานเพิ่ม) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Date From | `dateFrom` | วันที่ | วันที่เริ่ม | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Date To | `dateTo` | วันที่ | วันที่สิ้นสุด (ว่าง = วันเดียว) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Time From | `timeFrom` | เวลา HH:MM (ข้อความ) | เวลาเริ่ม HH:MM (ว่าง = ทั้งวัน) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Time To | `timeTo` | เวลา HH:MM (ข้อความ) | เวลาสิ้นสุด HH:MM | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Reason | `reason` | ข้อความ | เหตุผล | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Created By | `createdBy` | ข้อความ | ผู้บันทึก | ระบบบันทึกให้ |
| Created At | `createdAt` | วันเวลา | เวลาที่บันทึก | ระบบบันทึกให้ |
| Is Demo | `isDemo` | TRUE/FALSE | TRUE = ข้อมูลตัวอย่าง | ระบบบันทึกให้ |

Dropdown: Type ← CFG_Lists[Availability Types]

## 13. CFG_Standards — Production Standards (เวลามาตรฐาน)

คีย์หลัก: **Standard ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Standard ID | `standardId` | รหัส (ข้อความ) | รหัส STD-001 | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Product Type | `productType` | รายการ (Dropdown) | ประเภทสินค้า | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Fabric Type | `fabricType` | ข้อความ | ชนิดผ้า (* = ทุกชนิด) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Process | `process` | รายการ (Dropdown) | CUT / SEW / QC | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Setup Minutes | `setupMinutes` | ตัวเลข | เวลาเตรียมงานต่อครั้ง (นาที) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Minutes Per Piece | `minutesPerPiece` | ตัวเลข | เวลามาตรฐานต่อชิ้น (นาที) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Unit | `unit` | รายการ (Dropdown) | หน่วยนับ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Is Estimate | `isEstimate` | TRUE/FALSE | TRUE = ค่าประมาณ ยังไม่ได้จับเวลาจริง | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Last Updated | `lastUpdated` | วันเวลา | วันที่ปรับปรุงล่าสุด | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Note | `note` | ข้อความ | หมายเหตุ | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |

Dropdown: Process ← CFG_Lists[Processes] · Unit ← CFG_Lists[Units]

## 14. CFG_Settings — Settings (ค่าตั้งระบบ)

คีย์หลัก: **Key**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Key | `key` | ข้อความ | ชื่อค่าตั้ง (ห้ามแก้) | ระบบบันทึกให้ |
| Value | `value` | ข้อความ | ค่าที่ใช้ (แก้ได้) | ผู้ใช้ (ฟอร์ม/แท็บตั้งค่า) |
| Description | `description` | ข้อความ | คำอธิบาย | ระบบบันทึกให้ |
| Group | `group` | ข้อความ | หมวด | ระบบบันทึกให้ |

## 15. LOG_Changes — Change Log (ประวัติการเปลี่ยนแปลงสำคัญ)

คีย์หลัก: **Log ID**

| คอลัมน์ (Field) | key ในโค้ด | ชนิด | ความหมาย | เจ้าของข้อมูล |
|---|---|---|---|---|
| Log ID | `logId` | รหัส (ข้อความ) | รหัส LOG-000001 | ระบบบันทึกให้ |
| Timestamp | `timestamp` | วันเวลา | เวลาที่เปลี่ยน (บันทึกจริง) | ระบบบันทึกให้ |
| User | `user` | ข้อความ | ผู้เปลี่ยน | ระบบบันทึกให้ |
| Action | `action` | ข้อความ | คำสั่งที่ทำ | ระบบบันทึกให้ |
| Entity | `entity` | ข้อความ | ชนิดข้อมูล | ระบบบันทึกให้ |
| Entity ID | `entityId` | ข้อความ | รหัสข้อมูล | ระบบบันทึกให้ |
| Field | `field` | ข้อความ | ฟิลด์ที่เปลี่ยน | ระบบบันทึกให้ |
| Old Value | `oldValue` | ข้อความ | ค่าเดิม | ระบบบันทึกให้ |
| New Value | `newValue` | ข้อความ | ค่าใหม่ | ระบบบันทึกให้ |
| Reason | `reason` | ข้อความ | เหตุผล | ระบบบันทึกให้ |
| Source | `source` | ข้อความ | ช่องทาง FORM / SHEET_EDIT / SETUP / DEMO | ระบบบันทึกให้ |

## 16. CFG_Lists — รายการ Dropdown

| คอลัมน์ | เจ้าของ | ค่าเริ่มต้น |
|---|---|---|
| Customers | ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง) | (ว่าง — ระบบเพิ่มชื่อลูกค้าให้อัตโนมัติ) |
| Product Types | ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง) | ผ้าปูโต๊ะ (Tablecloth), Napkin, ผ้าสเกิร์ตโต๊ะ (Skirting), ผ้าคลุมโต๊ะ (Table Cover), ผ้าปูที่นอน (Bed Sheet), ปลอกหมอน (Pillowcase), ปลอกผ้านวม (Duvet Cover), ผ้าขนหนู (Towel), สั่งทำพิเศษ (Custom) |
| Fabric Types | ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง) | Polyester Spun, Cotton 100%, TC Cotton/Poly, Microfiber, Satin Stripe, Jacquard, Terry |
| Units | ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง) | ผืน, ชิ้น, ใบ, ชุด, เมตร |
| Sewing Steps | ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง) | เย็บครบทุกขั้นตอน, เย็บริม/พับขอบ, เย็บต่อผืน, ติดยางยืด, ติดป้าย/ปัก, เย็บประกอบปลอก |
| Block Reasons | ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง) | วัตถุดิบไม่พร้อม, เครื่องจักรเสีย, รอสเปก/แบบจากลูกค้า, คนไม่พอ/ลา, งานไม่ผ่าน QC, รอผู้รับเย็บ, อื่นๆ |
| Resource Types | ผู้ใช้เพิ่ม/แก้ได้ (Setup เติมเฉพาะเมื่อว่าง) | Cutter, Sewer, QC, Subcontractor, Team, Machine |
| Processes | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | CUT, SEW, QC |
| Job Status | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | Planned, In Progress, Completed, Blocked, Cancelled |
| Priority | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | Low, Normal, High, Urgent |
| Order Status | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | Open, On Hold, Delivered, Cancelled |
| Material Readiness | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | Ready, Partial, Waiting |
| Source Type | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | Internal, External |
| Sewing Tx Types | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | SEND, RECEIVE, REWORK_SEND, REWORK_RECEIVE, QC_PASS, QC_FAIL, SCRAP, ADJUST_SEND, ADJUST_RECEIVE, VOID |
| Output Types | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | OUTPUT, REJECT, ADJUST_OUTPUT, VOID |
| Availability Types | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | HOLIDAY, LEAVE, UNAVAILABLE, OVERTIME |
| Date Status | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | ESTIMATE, CONFIRMED |
| Booleans | ระบบ (เขียนทับทุกครั้งที่ Setup — ห้ามแก้) | TRUE, FALSE |

## 17. CFG_Settings — ค่าตั้งเริ่มต้น (แก้ได้)

| Key | ค่าเริ่มต้น | ความหมาย | หมวด |
|---|---|---|---|
| TIMEZONE | Asia/Bangkok | เขตเวลาของระบบ (ไม่แนะนำให้เปลี่ยน) | ทั่วไป |
| DEFAULT_CALENDAR | STD | ปฏิทินทำงานเริ่มต้นของทรัพยากรที่ไม่ได้ระบุปฏิทิน (ดูแท็บ CFG_Calendars) | ปฏิทิน |
| SLOT_MINUTES | 30 | ช่วงเวลาแสดงผลเริ่มต้นของตารางรายวัน (นาที) เลือก 15 / 30 / 60 | การแสดงผล |
| DISPLAY_START | 08:00 | เวลาเริ่มแสดงตารางรายวัน (ระบบขยายเองถ้ามีงานนอกช่วง) | การแสดงผล |
| DISPLAY_END | 18:00 | เวลาสิ้นสุดแสดงตารางรายวัน | การแสดงผล |
| SHOW_FREE_TEXT | TRUE | แสดงคำว่า "ว่าง" ในช่องเวลาที่ยังไม่มีงาน | การแสดงผล |
| LOAD_LOW_MAX | 60 | Low Load: ใช้กำลังการผลิตไม่เกินกี่ % | กำลังการผลิต |
| LOAD_NORMAL_MAX | 85 | Normal Load: มากกว่า Low ถึงกี่ % | กำลังการผลิต |
| LOAD_HIGH_MAX | 100 | High Load: มากกว่า Normal ถึงกี่ % (เกินนี้ = Over Capacity) | กำลังการผลิต |
| RECOMMENDED_CAPACITY | 85 | Recommended Planning Capacity (%) — ค่าแนะนำเริ่มต้น ไม่ใช่ข้อจำกัดตายตัว | กำลังการผลิต |
| RISK_DUE_DAYS | 3 | เตือนงานที่ต้องส่งลูกค้าภายในกี่วันแต่ยังไม่พร้อม | เกณฑ์เตือน |
| MATERIAL_ALERT_DAYS | 7 | เตือนวัตถุดิบไม่พร้อมสำหรับงานตัดที่เริ่มภายในกี่วัน | เกณฑ์เตือน |
| INPUT_ALERT_DAYS | 2 | เตือนงานเย็บที่เริ่มภายในกี่วันแต่ชิ้นงานจากขั้นก่อนยังไม่พร้อม | เกณฑ์เตือน |
| OVERDUE_DAYS_BASIS | CALENDAR | นับวันเกินกำหนดแบบ CALENDAR (วันปฏิทิน) หรือ WORKING (วันทำงานตามปฏิทินเริ่มต้น) | เกณฑ์เตือน |
| OUTSOURCE_DEFAULT_LEAD_DAYS | 7 | จำนวนวันคาดการณ์รับคืนจากผู้รับเย็บ (ใช้เติมวันคาดการณ์เมื่อยังไม่ได้กรอก) | เย็บภายนอก |
| AUTO_REFRESH_AFTER_ACTION | TRUE | รีเฟรชทุกหน้าจออัตโนมัติหลังบันทึกผ่านฟอร์ม | ระบบ |
| PDN_PREFIX | PDN- | คำนำหน้าเลข PDN ที่ระบบออกให้ | รหัส |
| USE_BUDDHIST_YEAR_IN_ID | TRUE | ใช้ปี พ.ศ. 2 หลักในเลข PDN ที่ระบบออกให้ | รหัส |

## 18. แท็บระบบ

| แท็บ | หน้าที่ |
|---|---|
| SYS_Options (ซ่อน) | ตัวเลือก Dropdown ของช่องตัวกรอง (ทรัพยากร/PDN/ลูกค้า) ระบบเขียนใหม่ทุกครั้งที่รีเฟรช |
| Document Properties | ตัวนับรหัส (SEQ_*), ขนาด/เลย์เอาต์หน้าจอล่าสุด (SIZE_*, LAYOUT_*), เวลารีเฟรชล่าสุด, เวอร์ชันโครงสร้าง |

## 19. นิยามการคำนวณ (Calculated Fields)

### 19.1 ยอดงานเย็บต่อ 1 งาน (จาก DB_SewingTx ที่ไม่ถูก VOID)

| ชื่อ | สูตร | ความหมาย |
|---|---|---|
| ส่งแล้ว (sent) | Σ SEND + Σ ADJUST_SEND | ชิ้นงานที่ส่งให้ช่าง/ผู้รับเย็บ |
| รับคืนแล้ว (received) | Σ RECEIVE + Σ ADJUST_RECEIVE | ชิ้นงานที่รับคืน (งานปกติ) |
| ค้างเย็บ (pendingSew) | ส่ง − รับคืน | งานปกติที่ยังอยู่กับช่าง |
| กำลังแก้ (inRework) | ส่งแก้ − รับงานแก้คืน | ชิ้นที่ส่งกลับไปแก้ |
| รอ QC (awaitingQC) | รับคืน + รับงานแก้คืน − ผ่าน − ไม่ผ่าน | รับคืนแล้วยังไม่ตรวจ |
| รอแก้ (awaitingRework) | ไม่ผ่าน − ส่งแก้ − ของเสีย | ไม่ผ่าน QC รอส่งแก้/ตัดสินใจ |
| ผ่าน QC (qcPass) | Σ QC_PASS | **ชิ้นที่นับเป็นงานเสร็จ** (ไม่นับซ้ำแม้ส่งแก้หลายรอบ) |
| อยู่กับช่างทั้งหมด (withSewer) | ค้างเย็บ + กำลังแก้ | ใช้ใน Capacity Overview ของผู้รับเย็บ |

สมดุลที่ระบบรักษา: **รับคืน = ผ่าน + ของเสีย + รอ QC + รอแก้ + กำลังแก้** → ชิ้นเดิมไม่ถูกนับเสร็จซ้ำ

### 19.2 ชิ้นงานพร้อมใช้ (Available Input)
- งานเย็บขั้นแรกของล็อต: ตัดได้ทั้งล็อต − ส่งให้งานเย็บขั้นแรกทุกงานของล็อต
- งานเย็บขั้นต่อไป (มี Predecessor เป็นงานเย็บ): รับคืนของงานก่อนหน้า − ส่งให้งานขั้นถัดไปทุกงาน
- ส่งเย็บได้ไม่เกินค่านี้ (ป้องกันส่งชิ้นที่ยังไม่มีจริง)

### 19.3 Pipeline (ต่อ 1 ล็อต — แต่ละชิ้นอยู่ได้ขั้นตอนเดียว)
| ขั้นตอน | สูตร |
|---|---|
| รอวัตถุดิบ / รอตัด | จำนวนล็อต − ตัดได้ (แยกตามความพร้อมวัตถุดิบของรายการ) |
| เย็บ | ตัดได้ − รับคืนจากเย็บขั้นสุดท้าย + กำลังแก้ |
| รอ QC / รอแก้ | รอ QC + รอแก้ |
| พร้อมส่ง | ผ่าน QC (ไม่เกินจำนวนล็อต) |

### 19.4 ความคืบหน้าและความเสี่ยงของใบสั่งผลิต
- **ความคืบหน้า = จำนวนผ่าน QC ÷ จำนวนที่ต้องส่ง** (ตัด % และ เย็บ % แสดงแยก ไม่บวกรวม)
- พร้อมส่ง = ทุกรายการผ่าน QC ครบ
- ความเสี่ยง: เกินกำหนดส่ง (วันนี้เลยกำหนด) > เสี่ยงสูง (แผนล่าสุดจบหลังกำหนดส่ง หรือเหลือ ≤ RISK_DUE_DAYS วันแต่ยังไม่พร้อม) > เฝ้าระวัง (มีงานเกินกำหนด/ติดปัญหา/วัตถุดิบไม่พร้อม/เวลาซ้อน/ผู้รับเย็บยังไม่ยืนยัน/วางแผนไม่ครบ) > ปกติ

### 19.5 กำลังการผลิต
- ชั่วโมงพร้อมทำงาน = เวลาตามปฏิทิน (CFG_Calendars) − พัก − วันหยุด/วันลา/ช่วงไม่พร้อม (CFG_Availability) + OT
- ชั่วโมงที่จอง = ส่วนของงานที่ทับช่วงพร้อมทำงานในแต่ละวัน (งานข้ามวันกระจายตามวันจริง ไม่นับเวลาพัก)
- Utilization = จอง ÷ พร้อมทำงาน · ระดับ Low/Normal/High/Over ตาม LOAD_*_MAX · ไม่นับงาน Cancelled
- ผู้รับเย็บภายนอก: ไม่คำนวณชั่วโมง (แสดงเฉพาะจำนวนชิ้นค้าง/กำหนดคืน)

### 19.6 ธงเตือน (คำนวณ ไม่ใช่สถานะ)
| ธง | เงื่อนไข |
|---|---|
| เกินกำหนด | งานภายใน: เวลาปัจจุบัน > จบตามแผนล่าสุด และยังไม่ปิด · งานภายนอก: วันนี้ > วันคืน (ยืนยัน > คาดการณ์ > แผน) และยังรับคืนไม่ครบ หรือเลยวันวางแผนส่งแต่ยังไม่ส่ง หรือมีงวดที่เลยวันนัดแต่ยังขาด |
| เวลาซ้อน | Resource เดียวกัน (ข้ามทุกขั้นตอน) มีช่วงเวลาทับกันจริง [เริ่ม, จบ) — งานที่จบตรงเวลาเริ่มงานถัดไปไม่ถือว่าซ้อน · ไม่ตรวจผู้รับเย็บภายนอก |
| นอกปฏิทินทำงาน | เวลาเริ่ม/จบอยู่นอกช่วงทำงาน หรือทับวันหยุด/วันลา/ช่วงไม่พร้อม |
| วัตถุดิบไม่พร้อม | งานตัดที่ยังไม่ครบ และ Material Readiness ≠ Ready (เริ่มภายใน MATERIAL_ALERT_DAYS วัน) |
| ยังไม่ได้รับชิ้นงานจากขั้นก่อน | งานเย็บ/QC ที่จะเริ่มภายใน INPUT_ALERT_DAYS วัน แต่ชิ้นงานพร้อมใช้ = 0 |
| งานต้นทางล่าช้า | งานก่อนหน้า (หรือการตัดของล็อต) คาดเสร็จหลังเวลาเริ่มของงานนี้ |
| ติดปัญหาแต่ยังไม่มีผู้แก้/แนวทาง | สถานะ Blocked และ Issue Owner หรือ Corrective Action ว่าง |
| จัดสรรเกินจำนวนล็อต | ผลรวม Planned Qty ของงานขั้นเดียวกัน > จำนวนล็อต |
| ครบกำหนดวันนี้ / รอยืนยันวันคืน / มีงานแก้ค้าง | ตามชื่อ |

**จำนวนวันเกินกำหนด**: นับแบบวันปฏิทินเป็นค่าเริ่มต้น (OVERDUE_DAYS_BASIS = CALENDAR) หรือวันทำงานตามปฏิทินเริ่มต้นและวันหยุด ALL (WORKING) — ใช้หลักเดียวกันทุกหน้าจอ
