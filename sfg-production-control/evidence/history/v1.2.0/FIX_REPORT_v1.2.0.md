# FIX REPORT — SFG Production Planning & Control v1.2.0

> แก้ตามรายงานตรวจรอบที่ 2 (ผู้ตรวจทดสอบ v1.1.0 = commit `f3b3b2a`) · สร้างจากผลรันจริงด้วย `node tools/fix-report.js`
> หลังแก้รันเมื่อ 2026-11-26T07:06:24.443Z · ก่อนแก้ (v1.1.0) รันเมื่อ 2026-11-26T07:03:32.118Z

## ⚠ สถานะชุดตรวจต้นฉบับของผู้ตรวจ — NOT RUN

ไฟล์ `sfg-production-v1.1-review-20261126.zip` (README.md / REVIEW_V1_1_TH.md / CLAUDE_FIX_V1_2_PROMPT_TH.md / run-review.js / checks/) **ไม่ได้มาถึงเซสชันพัฒนา**
(ลิงก์ที่ส่งมาเป็นคลังไฟล์ของ chatgpt.com ซึ่งต้องล็อกอิน · ค้นในเครื่องและใน Google Drive แล้วไม่พบ) จึง **ไม่ได้อ่านรายงานฉบับเต็มและไม่ได้รัน `run-review.js`**

- ผลทั้งหมดในรายงานนี้มาจาก `tests/run-regressions-r2.js` ที่เขียนจาก **คำอธิบายสถานการณ์ในข้อความของผู้ตรวจ** — ไม่ใช่ชุดตรวจต้นฉบับ และไม่ใช้แทนการรันชุดตรวจต้นฉบับ
- รหัส V11-01 … V11-08 / RISK1 ในรายงานนี้ตั้งตามลำดับหัวข้อในข้อความ (ตาราง “ปัญหาเดิมที่ยังค้าง 5 ข้อ” แล้วตามด้วย “ตรวจต่อพบอีก 3 กลุ่ม”) — **อาจไม่ตรงกับรหัสในชุดตรวจ** ให้เทียบด้วยคำอธิบาย
- เมื่อได้รับไฟล์ชุดตรวจ จะรัน `node <review-kit>/run-review.js .` กับ v1.2.0 และรายงานผลตามจริง (รวมกรณีที่ยังไม่ผ่าน)

## 1. สรุปผลก่อน–หลังแก้ (รันใหม่ทั้งหมดในรอบนี้)

| ชุดทดสอบ | ก่อนแก้ v1.1.0 | หลังแก้ src/ (v1.2.0) | หลังแก้ dist/ (ไฟล์ติดตั้ง) |
|---|---|---|---|
| **ชุดตรวจต้นฉบับของผู้ตรวจ** (`run-review.js`) | ⏭ **NOT RUN** (ไม่ได้รับไฟล์) | ⏭ **NOT RUN** | ⏭ **NOT RUN** |
| ทำซ้ำปัญหารอบ 2 (`run-regressions-r2.js`, เขียนจากคำอธิบาย) | 1 ผ่าน / 17 ไม่ผ่าน (จุดตรวจ 36/77) | 18 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 83/83) | 18 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 83/83) |
| ทำซ้ำปัญหารอบ 1 (`run-regressions.js`) | 16 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 78/78) | 16 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 78/78) | 16 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 78/78) |
| ชุดเดิม 28 กรณี (`run-tests.js`) | 27 ผ่าน / 0 ไม่ผ่าน / 1 ไม่ได้รัน (จุดตรวจ 208/208) | 27 ผ่าน / 0 ไม่ผ่าน / 1 ไม่ได้รัน (จุดตรวจ 208/208) | 27 ผ่าน / 0 ไม่ผ่าน / 1 ไม่ได้รัน (จุดตรวจ 208/208) |
| ฟอร์มในเบราว์เซอร์ Chromium (`run-ui-tests.js`) | 3 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 14/14) | 3 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 14/14) | 3 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| **Google Sheets จริง** | ⏭ NOT RUN | ⏭ **NOT RUN** (ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันนี้) | ⏭ NOT RUN |

- ชุด Chromium **รันได้จริงในเซสชันนี้** (มี Playwright + Chromium) — ผู้ตรวจแจ้งว่าในสภาพแวดล้อมของผู้ตรวจยังรันไม่ได้ ผลข้างบนจึงยืนยันได้เฉพาะในสภาพแวดล้อมนี้
- ชุดรอบ 1 / ชุดเดิม / Chromium ผ่านบน v1.1.0 อยู่แล้ว — แสดงไว้เพื่อยืนยันว่ารอบนี้ไม่ทำให้สิ่งที่ผ่านแล้วกลับมาเสีย และตัวจำลองที่เพิ่มความสามารถไม่ได้เปลี่ยนผลของชุดเดิม
- “ก่อนแก้” ของ K1 ผ่าน เพราะเป็นพฤติกรรมที่ผู้ตรวจยืนยันว่าถูกต้องและต้องคงไว้ (ข้อ 4 ของรายงาน) · ตัวเลขรวม “ก่อนแก้” ของชุดรอบ 2 นับ K3/K4 เป็นไม่ผ่านตามที่รันจริง แม้สองกรณีนี้ตรวจแท็บใหม่ SYS_Requests ที่ v1.1.0 ยังไม่มี (ในตารางข้อ 2 จึงระบุว่าวัดไม่ได้/ไม่เกี่ยว)

## 2. ผลรายประเด็น (ก่อน → หลัง)

| รหัส | ระดับ | ประเด็น | ก่อนแก้ (v1.1.0) | หลังแก้ (src) | หลังแก้ (dist) |
|---|---|---|---|---|---|
| V11-01 | P1 | VOID แล้วผลผลิตรายงานตัดติดลบ (A = −50, B = 50 ระบบยอมรับเพราะยอดรวมล็อตเป็น 0) | ❌ ไม่ผ่าน — พลาด 3 จาก 3 จุดตรวจ | ✅ ผ่าน (3 จุดตรวจ) | ✅ ผ่าน (3 จุดตรวจ) |
| V11-02 | P1 | เริ่มเย็บทั้งที่ยังไม่มีชิ้นงาน (พร้อม 0 · ส่ง 0 → กำลังทำ + เวลาเริ่มจริง) | ❌ ไม่ผ่าน — พลาด 5 จาก 5 จุดตรวจ | ✅ ผ่าน (5 จุดตรวจ) | ✅ ผ่าน (5 จุดตรวจ) |
| V11-03 | P1 | คำขอเดิมสร้างใบสั่งผลิตซ้ำได้เมื่อ cache กันซ้ำหาย | ❌ ไม่ผ่าน — พลาด 3 จาก 4 จุดตรวจ | ✅ ผ่าน (4 จุดตรวจ) | ✅ ผ่าน (4 จุดตรวจ) |
| V11-04 | P2 | รัน Setup ซ้ำแล้วลดระดับการป้องกันชีต (ห้ามแก้ → แค่เตือน) | ❌ ไม่ผ่าน — พลาด 1 จาก 1 จุดตรวจ | ✅ ผ่าน (1 จุดตรวจ) | ✅ ผ่าน (1 จุดตรวจ) |
| V11-05 | P3 | หาเวลาว่างไม่เจอในขอบเขต 120 วัน แต่เสนอเวลาจบในวันลาพร้อมแจ้งสำเร็จ | ❌ ไม่ผ่าน — พลาด 2 จาก 3 จุดตรวจ | ✅ ผ่าน (3 จุดตรวจ) | ✅ ผ่าน (3 จุดตรวจ) |
| V11-06a | P1 | บันทึกล้มกลางทาง: ส่งเย็บ 10 สำเร็จ แต่เขียนสถานะงานล้มเหลว · ส่งซ้ำแล้วไม่ซ่อมสถานะ | ❌ ไม่ผ่าน — พลาด 3 จาก 7 จุดตรวจ | ✅ ผ่าน (7 จุดตรวจ) | ✅ ผ่าน (7 จุดตรวจ) |
| V11-06b | P1 | บันทึกล้มกลางทาง: เปลี่ยนแผนรับคืน ลบแผนเดิมแล้วเขียนแผนใหม่ล้มเหลว → แผนเดิมหาย | ❌ ไม่ผ่าน — พลาด 1 จาก 4 จุดตรวจ | ✅ ผ่าน (4 จุดตรวจ) | ✅ ผ่าน (4 จุดตรวจ) |
| V11-06c | P1 | บันทึกล้มกลางทาง: สร้าง PDN สำเร็จแต่เขียน Change Log ล้มเหลว · ส่งซ้ำได้อีกใบ | ❌ ไม่ผ่าน — พลาด 4 จาก 6 จุดตรวจ | ✅ ผ่าน (6 จุดตรวจ) | ✅ ผ่าน (6 จุดตรวจ) |
| V11-06d | P1 | (ตรวจเพิ่ม) คำขอที่ค้างต้องถูกทำให้ครบก่อนคำสั่งถัดไปของผู้ใช้อื่น | ❌ ไม่ผ่าน — พลาด 1 จาก 5 จุดตรวจ | ✅ ผ่าน (5 จุดตรวจ) | ✅ ผ่าน (5 จุดตรวจ) |
| V11-07 | P1 | ยกเลิกใบสั่งผลิตแล้ว ฟอร์มเก่ายังสร้างและเริ่มงานใหม่ได้ | ❌ ไม่ผ่าน — พลาด 5 จาก 6 จุดตรวจ | ✅ ผ่าน (6 จุดตรวจ) | ✅ ผ่าน (6 จุดตรวจ) |
| V11-08 | P2 | งานสองงานของคนเดียวกันซ้อนกัน 11:30–14:15 → ช่องพัก 12:00 แสดงสีแดง “งานซ้อน” | ❌ ไม่ผ่าน — พลาด 2 จาก 4 จุดตรวจ | ✅ ผ่าน (4 จุดตรวจ) | ✅ ผ่าน (4 จุดตรวจ) |
| RISK1 | P1 | รีเฟรชเขียนข้อมูลร่วมโดยไม่ล็อกครบทุกเส้นทาง (ตรวจว่าทุกการเขียนอยู่ใต้ Lock) | ❌ ไม่ผ่าน — พลาด 4 จาก 6 จุดตรวจ | ✅ ผ่าน (6 จุดตรวจ) | ✅ ผ่าน (6 จุดตรวจ) |
| RISK1b | P1 | (ตรวจเพิ่ม) ขณะผู้ใช้อื่นถือ Lock: บันทึกถูกปฏิเสธโดยไม่เขียนอะไร · Change Log ไม่หาย | ❌ ไม่ผ่าน — พลาด 1 จาก 5 จุดตรวจ | ✅ ผ่าน (5 จุดตรวจ) | ✅ ผ่าน (5 จุดตรวจ) |
| K1 | P2 | (คงพฤติกรรม) ส่ง 100 เย็บ 60 คืน 40 → ปรับยอดส่ง −40 → ส่งอีกช่าง 40 → ผ่านรวม 100 | ✅ ผ่าน (3 จุดตรวจ) | ✅ ผ่าน (3 จุดตรวจ) | ✅ ผ่าน (3 จุดตรวจ) |
| K2 | P2 | (ตรวจเพิ่ม) แก้ปฏิทินมาตรฐาน ล้มกลางทางแล้วปฏิทินไม่ว่าง ลองใหม่ได้ครบ | ❌ ไม่ผ่าน — พลาด 1 จาก 6 จุดตรวจ | ✅ ผ่าน (6 จุดตรวจ) | ✅ ผ่าน (6 จุดตรวจ) |
| K3 | P2 | (ตรวจเพิ่ม) คำขอใหญ่เกิน 1 เซลล์ (PDN 120 รายการ) ล้มกลางทางแล้วลองใหม่ครบไม่ซ้ำ | — วัดไม่ได้ (กรณีนี้ตรวจแท็บ SYS_Requests ซึ่งยังไม่มีใน v1.1.0 จึงหยุดก่อนถึงจุดตรวจหลัก) | ✅ ผ่าน (7 จุดตรวจ) | ✅ ผ่าน (7 จุดตรวจ) |
| K4 | P2 | (ตรวจเพิ่ม) วางโค้ด v1.2 แล้วยังไม่รัน Setup — บันทึกได้ ระบบสร้าง SYS_Requests เอง | — ไม่เกี่ยว (SYS_Requests เป็นแท็บใหม่ของ v1.2) | ✅ ผ่าน (4 จุดตรวจ) | ✅ ผ่าน (4 จุดตรวจ) |
| DOC1 | P3 | คู่มือ: ปรับยอดส่งติดลบใช้เฉพาะของที่คืนจริง/แก้บันทึกที่มีหลักฐาน · ของที่หายห้ามใช้ | ❌ ไม่ผ่าน — พลาด 4 จาก 4 จุดตรวจ | ✅ ผ่าน (4 จุดตรวจ) | ✅ ผ่าน (4 จุดตรวจ) |

## 3. สาเหตุและวิธีแก้

### V11-01 ยอดราย Job ติดลบหลัง VOID
- **สาเหตุ:** `assertConsistent_` ตรวจยอดตัดรวมของล็อต (≥ ยอดส่งเย็บ) และยอดของงานเย็บ แต่ไม่ตรวจยอดของ **งานตัด/QC แต่ละงาน** — A −50 กับ B +50 รวมได้ 0 จึงผ่าน
- **แก้:** ตรวจทุกงานตัด/QC ในล็อตหลังจำลองผล: ยอดทำได้ ยอดเสีย และผลตรวจ QC ของงานนั้นต้องไม่ติดลบ — ใช้กับทุกคำสั่งที่เปลี่ยนยอด (บันทึกผล ปรับยอด VOID)

### V11-02 เริ่มเย็บโดยไม่มีชิ้นงาน
- **สาเหตุ:** `sfgStartJob` แค่เตือนเมื่อชิ้นงานพร้อม = 0 แล้วเปลี่ยนสถานะ + บันทึกเวลาเริ่มจริงต่อ
- **แก้:** งานเย็บเริ่มได้เมื่อ **เคยส่งชิ้นงานแล้ว** หรือ **ส่งพร้อมเริ่ม** (จำนวน > 0 และไม่เกินชิ้นงานพร้อม) — ไม่เช่นนั้นปฏิเสธพร้อมบอกจำนวนที่พร้อม · ฟอร์มเริ่มงานแจ้งล่วงหน้าเมื่อยังไม่มีชิ้นงาน

### V11-03 / V11-06a–d บันทึกล้มกลางทาง และการกันซ้ำที่พึ่ง cache
- **สาเหตุ:** Unit of Work ของ v1.1 เก็บงานเขียนเป็นคิวของฟังก์ชันแล้วเขียนทีละรายการ — ถ้ารายการที่ 2 ล้มเหลว รายการที่ 1 ถูกเขียนไปแล้วและย้อนไม่ได้ · การกันซ้ำดูจาก cache (ถูกลบก่อนเวลาได้) และรหัสคำขอใน DB_SewingTx/OutputLog (ไม่มีในใบสั่งผลิต) · คำขอซ้ำที่พบรหัสใน DB_SewingTx ตอบว่า “บันทึกแล้ว” โดยไม่ตรวจว่าส่วนอื่นเขียนครบหรือไม่
- **แก้ — Request Journal (`src/Journal.gs`, แท็บใหม่ `SYS_Requests`):**
  1. Unit of Work เก็บงานเขียนเป็น **ข้อมูล** ที่อ้างแถวด้วยรหัส (append / update เฉพาะฟิลด์ที่เปลี่ยน / delete / เพิ่มรายการ) ไม่ใช่ฟังก์ชันหรือเลขแถว
  2. คำสั่งผ่านการตรวจ → เขียน “รายการที่จะเขียนทั้งหมด + ผลลัพธ์” ลง SYS_Requests สถานะ **PENDING** ในการเขียนครั้งเดียว (ยาวเกิน 40,000 ตัวอักษรแบ่งเป็นหลายแถว)
  3. เขียนข้อมูลจริง — ทุกรายการทำซ้ำได้: เพิ่มแถวเฉพาะรหัสที่ยังไม่มี · แก้แถวตามรหัส · ลบแถวตามรหัส
  4. ครบแล้ว → **DONE** (ล้างข้อมูลชั่วคราว เก็บผลลัพธ์ไว้ตอบคำขอซ้ำ 7 วัน) · ล้มระหว่างข้อ 3 → คง PENDING และแจ้ง “บันทึกไม่ครบ … กดบันทึกอีกครั้ง”
  5. **ทุกคำสั่งและทุกการรีเฟรช ทำคำขอ PENDING ให้ครบก่อนเสมอ** (ของใครก็ได้) · ทำต่อไม่สำเร็จ → คำสั่งใหม่ถูกปฏิเสธพร้อมรหัสคำขอที่ค้าง (ไม่บันทึกทับข้อมูลครึ่งทาง) · เมนูตรวจความถูกต้องแสดงคำขอที่ค้าง
  6. **กันซ้ำด้วย SYS_Requests** (cache เป็นแค่ทางลัด) → ส่งคำขอเดิมซ้ำได้ผลเดิม เช่น เลข PDN เดิม · ตรวจว่าเป็นคำสั่งและเป้าหมายเดียวกัน (ฟอร์มเปลี่ยนรหัสคำขอเมื่อเปลี่ยนงาน/ฟอร์ม)
  7. เปลี่ยนแผนรับคืน: **เขียนแผนใหม่ก่อนแล้วจึงลบแผนเดิม** · แก้ปฏิทิน: แก้วันเดิม/เพิ่ม/ลบเฉพาะวันที่เลิกใช้ — ล้มกลางทางแล้วข้อมูลเดิมไม่หาย
  8. วางโค้ดใหม่แล้วยังไม่รัน Setup → ระบบสร้าง SYS_Requests ให้เอง (ซ่อนไว้)

### V11-04 Setup ลดระดับการป้องกันชีต
- **สาเหตุ:** `ensureViewSheet_` นำการป้องกันที่มีอยู่มาเรียก `setWarningOnly(true)` และเปลี่ยนคำอธิบายทุกครั้ง
- **แก้:** สร้างการป้องกันแบบเตือนเฉพาะแท็บที่ยังไม่มี · มีอยู่แล้ว = ไม่แตะ (ระดับ คำอธิบาย ผู้แก้ไข) · ปรับช่องตัวกรองเฉพาะการป้องกันแบบเตือนที่ระบบสร้างเอง · แท็บ DB_/LOG_/SYS_ ใช้กฎเดียวกัน

### V11-05 หาเวลาว่างไม่พบแต่เสนอเวลาจบ
- **สาเหตุ:** `addWorkingMinutes_` หาไม่พบใน 120 วันแล้วคืน “เวลาเริ่ม + นาที” แบบไม่สนปฏิทิน
- **แก้:** คืนค่า “ไม่พบ” · `sfgSuggestEnd` ตอบ ok:false พร้อมบอกจำนวนนาที ขอบเขต 120 วัน และให้เลือกช่างอื่น/ตรวจวันลา — ไม่เสนอเวลาจบ

### V11-07 สร้าง/เริ่มงานภายใต้ใบสั่งผลิตที่ยกเลิกแล้ว
- **สาเหตุ:** การยกเลิก PDN ยกเลิกงานที่มีอยู่ ณ ตอนนั้น แต่คำสั่งที่มาภายหลังจากฟอร์มเก่าไม่ได้ตรวจสถานะ PDN ล่าสุด
- **แก้:** `assertOrderOpen_` ตรวจสถานะ PDN ล่าสุดภายใต้ Lock ใน: สร้างงาน · แบ่งล็อต · เริ่มงาน · ส่งเย็บ/ส่งแก้/ปรับยอดส่งเพิ่ม · บันทึกผลตัดเพิ่ม · เลื่อนแผน — Cancelled = ปฏิเสธ (รับคืน/ผล QC/ปรับยอดลด/VOID/ยกเลิกงานยังทำได้เพื่อสะสาง) · On Hold / Delivered = เตือน

### V11-08 สีงานซ้อนทับเวลาพัก
- **สาเหตุ:** ตารางระบาย “ซ้อน” เมื่อช่องเวลาทับ “ช่วงรวม” ของคู่ที่ซ้อน (11:30–14:15) ซึ่งครอบช่วงพัก
- **แก้:** ระบาย “ซ้อน” เฉพาะเมื่อสองงานทับกัน **ในเวลาทำงานจริงของช่องนั้น** — ช่องพักแสดง “พัก · ↕ JOB-…” ตามเดิม ตัวคำนวณกำลังผลิตไม่เปลี่ยน

### RISK1 การเขียนข้อมูลร่วมระหว่างรีเฟรชกับการบันทึก
- **สาเหตุ (พบในโค้ด):** `refreshAll_` (เมนู/หลังบันทึก) เขียนยอดที่คำนวณกลับลง **DB_Jobs** ทั้งคอลัมน์ตามเลขแถว เขียน **SYS_Options** และหน้าจอ 01–06 โดยไม่ล็อก · `onEdit` เขียน **LOG_Changes** ต่อท้ายแบบ “แถวสุดท้าย + 1” โดยไม่ล็อก · `refreshView_` (เปลี่ยนตัวกรอง) วาดหน้าจอโดยไม่ล็อก → ถ้าตรงกับการบันทึกของอีกคน อาจเขียนทับ/เขียนผิดแถว/แถว Log ทับกัน
- **แก้:** `withLock_` เรียกซ้อนได้ (ไม่ปลด Lock ก่อนเวลา) · รีเฟรชทุกแบบทำภายใต้ Document Lock และทำคำขอที่ค้างให้ครบก่อนวาด · เปลี่ยนตัวกรอง/แก้ไขตรงในชีตรอ Lock 8 วินาที (ข้อจำกัดเวลาของ Simple Trigger) · รอไม่ได้ → หน้าจอแจ้งให้รีเฟรชเอง และ Change Log ต่อท้ายด้วย `appendRow` (Google ต่อท้ายแบบ atomic) เพื่อไม่ให้ประวัติหาย
- **หลักฐาน:** ตัวจำลองบันทึกทุกการเขียนพร้อมสถานะ Lock — RISK1 ตรวจว่าไม่มีการเขียน DB_/LOG_/SYS_/หน้าจอ 01–06 นอก Lock ในทุกเส้นทางรีเฟรช/onEdit · RISK1b จำลองผู้ใช้อื่นถือ Lock
- **ยังต้องยืนยันบนชีตจริง:** ผู้ใช้ 2 คนพร้อมกันจริง และการใช้ LockService ใน Simple Trigger ของบัญชีบริษัท (เช็กลิสต์ M25–M26)

### คู่มือ — ปรับยอดส่งติดลบ (ข้อ 4 และ 9 ของรายงาน)
- คงวิธีคำนวณเดิม (K1 ยืนยัน ส่ง 100 เย็บ 60 คืน 40 → ส่งอีกช่าง 40 → ผ่าน 100)
- แก้คู่มือ README ข้อความในฟอร์ม และข้อความแจ้งเตือนของระบบ: **ปรับยอดส่ง (−) ใช้เฉพาะชิ้นงานที่คืนกลับมาจริงโดยยังไม่ได้เย็บ หรือแก้ตัวเลขที่บันทึกผิดโดยมีหลักฐาน** · ของที่ยังไม่คืน/สูญหาย **ห้ามใช้** เพื่อปิดงาน — เพิ่มตารางสถานการณ์ (คืนจริง / บันทึกผิด / ยังไม่คืน / คืนแต่เสียหาย / สูญหาย) ใน USER_GUIDE
- ข้อจำกัดที่บอกตรง ๆ: V1 ยังไม่มีรายการ “สูญหาย” — ชิ้นที่หายจริงยังนับว่าอยู่กับช่างจนกว่าจะตัดสินใจ (เสนอเพิ่มประเภทรายการนี้ในรุ่นถัดไป)

## 4. สิ่งที่เปลี่ยนสำหรับผู้ใช้ (ปรับคู่มือแล้ว)
- ข้อความใหม่ “บันทึกไม่ครบ … กดบันทึกอีกครั้ง” = ระบบจำคำขอไว้ กดบันทึกซ้ำได้โดยไม่เกิดรายการซ้ำ
- ข้อความ “ระบบกำลังบันทึกข้อมูลของผู้ใช้อื่นอยู่” อาจขึ้นตอนรีเฟรช/บันทึกพร้อมกัน → รอครู่หนึ่งแล้วกดใหม่
- เริ่มงานเย็บต้องมีชิ้นงาน · PDN ที่ยกเลิกแล้วสร้าง/เริ่ม/ส่งงานไม่ได้ · ปุ่มคำนวณเวลาจบอาจแจ้ง “ไม่พบเวลาทำงานพอ”
- Setup ไม่แก้การป้องกันชีตที่เจ้าของตั้งไว้แล้ว · แท็บระบบใหม่ SYS_Requests (ซ่อน — ผู้ดูแลดูได้จากเมนูแสดง/ซ่อนแท็บฐานข้อมูล)
- การบันทึกแต่ละครั้งเขียนลงชีตเพิ่มขึ้นเล็กน้อย (บันทึกคำขอ + ปิดคำขอ) — ต้องวัดความเร็วจริงบนชีต (M7)

## 5. การปรับชุดทดสอบ / ตัวจำลอง (เหตุผล + diff)
- **ชุดทดสอบเดิมไม่ถูกแก้ในรอบนี้** — `git diff --stat f3b3b2a` ของ run-tests.js / run-regressions.js / run-ui-tests.js: **ว่าง (ไม่มีการแก้ไข)**
- **ไม่ได้เปลี่ยนผลที่คาดหวังของกรณีใด** — ชุดเดิม/รอบ 1/Chromium ผ่านทั้งบน v1.1.0 และ v1.2.0 ด้วยไฟล์ทดสอบชุดเดียวกัน
- **`tests/gas-mock.js` เพิ่มความสามารถ (ไม่ผ่อนกฎเดิม):** จำลองการเขียนล้มเหลว (`failWrites`) เพื่อทำซ้ำ “บันทึกล้มกลางทาง” · บันทึกสถานะ Lock ของทุกการเขียน และจำลอง Lock ตามจริง (`releaseLock` ปลดทันที, `_lock.busy` = ผู้ใช้อื่นถือ Lock) เพื่อทดสอบ RISK1 · เพิ่มเมธอดจริงของ Apps Script ที่โค้ดใหม่ใช้: `Sheet.appendRow`, `Sheet.deleteRows`, `Protection.getDescription`
- **ไฟล์ทดสอบใหม่:** `tests/reg-kit.js` (ตัวช่วยร่วม) · `tests/run-regressions-r2.js` (ชุดรอบ 2) · `tests/run-all.js` รันชุดรอบ 2 กับทั้ง src และ dist

<details><summary>diff ของ tests/gas-mock.js เทียบ v1.1.0 (f3b3b2a)</summary>

```diff
diff --git a/sfg-production-control/tests/gas-mock.js b/sfg-production-control/tests/gas-mock.js
index d84058b..8fa9a4b 100644
--- a/sfg-production-control/tests/gas-mock.js
+++ b/sfg-production-control/tests/gas-mock.js
@@ -3,6 +3,10 @@
  * หลักการ: implement เฉพาะเมธอดที่มีจริงใน Apps Script และที่ระบบนี้ใช้
  *          เรียกเมธอดที่ไม่มี → TypeError (จับการพิมพ์ชื่อ API ผิดได้)
  * ข้อจำกัด: ไม่คำนวณสูตร (SPARKLINE เก็บเป็นข้อความสูตร) และไม่จำลองสิทธิ์/Quota จริง
+ * เครื่องมือทดสอบ (v1.2):
+ *  - __mock.failWrites({sheet, method, skip, count}) : ทำให้การเขียนลงชีตที่ระบุล้มเหลว (จำลองการบันทึกล้มกลางทาง)
+ *  - __mock.ss._writes : บันทึกการเขียนทุกครั้ง {sheet, method, locked} — ใช้ตรวจว่าเขียนข้อมูลร่วมภายใต้ Document Lock เสมอ
+ *  - Document Lock จำลองตามจริง: tryLock ได้ล็อก, releaseLock ปลดทันที (ไม่นับซ้อน) · ss._lock.busy = true จำลองผู้ใช้อื่นถือ Lock
  */
 'use strict';
 const fs = require('fs');
@@ -98,13 +102,14 @@ class Range {
   getBackgrounds() { const out = []; for (let i = 0; i < this._nr; i++) { const row = []; for (let j = 0; j < this._nc; j++) { const c = this._s._cell(this._r + i, this._c + j, false); row.push(((c && c.bg) || '#ffffff').toLowerCase()); } out.push(row); } return out; }
   setValues(values) {
     this._dims(values, 'setValues');
+    this._s._ss._write(this._s._name, 'setValues');
     this._s._ss._calls++;
     this._each((c, i, j) => { this._s._assign(c, values[i][j]); });
     return this;
   }
   setValue(v) { return new Range(this._s, this._r, this._c, 1, 1).setValues([[v]]); }
   getFormulas() { const out = []; for (let i = 0; i < this._nr; i++) { const row = []; for (let j = 0; j < this._nc; j++) { const c = this._s._cell(this._r + i, this._c + j, false); row.push(c && c.f ? c.f : ''); } out.push(row); } return out; }
-  clearContent() { this._each((c) => { c.v = ''; c.f = null; }); this._s._ss._calls++; return this; }
+  clearContent() { this._s._ss._write(this._s._name, 'clearContent'); this._each((c) => { c.v = ''; c.f = null; }); this._s._ss._calls++; return this; }
   setNumberFormat(f) { return this._setAll('nf', f); }
   setNumberFormats(a) { return this._setProp('nf', a, 'setNumberFormats'); }
   setBackground(v) { return this._setAll('bg', v); }
@@ -140,6 +145,7 @@ class Protection {
   setUnprotectedRanges(r) { this._unprot = r; return this; }
   getUnprotectedRanges() { return this._unprot; }
   isWarningOnly() { return this._warn; }
+  getDescription() { return this._desc; }
   remove() { this._sheet._prots = this._sheet._prots.filter((p) => p !== this); }
 }
 class DVBuilder {
@@ -205,11 +211,21 @@ class Sheet {
   getMaxRows() { return this._maxRows; }
   getMaxColumns() { return this._maxCols; }
   insertRowsAfter(after, n) {
+    this._ss._write(this._name, 'insertRowsAfter');
     if (after < this._maxRows) { const tail = this._rows.splice(after + 1); this._rows.length = after + 1 + n; tail.forEach((row, i) => { this._rows[after + 1 + n + i] = row; }); }
     this._maxRows += n; this._ss._calls++; return this;
   }
   insertColumnsAfter(after, n) { this._maxCols += n; this._ss._calls++; return this; }
-  deleteRow(r) { this._rows.splice(r, 1); this._maxRows--; this._ss._calls++; return this; }
+  appendRow(values) {
+    if (!Array.isArray(values)) throw new Error('Mock: appendRow expects an array');
+    this._ss._write(this._name, 'appendRow');
+    const r = this.getLastRow() + 1;
+    if (r > this._maxRows) this._maxRows = r;
+    values.forEach((v, j) => { this._assign(this._cell(r, j + 1, true), v); });
+    this._ss._calls++; return this;
+  }
+  deleteRow(r) { this._ss._write(this._name, 'deleteRow'); this._rows.splice(r, 1); this._maxRows--; this._ss._calls++; return this; }
+  deleteRows(r, n) { this._ss._write(this._name, 'deleteRows'); this._rows.splice(r, n); this._maxRows -= n; this._ss._calls++; return this; }
   setFrozenRows(n) { this._frozenRows = n; this._ss._calls++; }
   setFrozenColumns(n) { this._frozenCols = n; this._ss._calls++; }
   getFrozenRows() { return this._frozenRows; }
@@ -231,7 +247,22 @@ class Sheet {
 
 /* ---------------- Spreadsheet ---------------- */
 class Spreadsheet {
-  constructor() { this._sheets = []; this._tz = 'America/New_York'; this._activeSheet = null; this._nextId = 1; this._toasts = []; this._calls = 0; this.insertSheet('Sheet1'); }
+  constructor() {
+    this._sheets = []; this._tz = 'America/New_York'; this._activeSheet = null; this._nextId = 1; this._toasts = []; this._calls = 0;
+    this._lock = { held: false }; this._writes = []; this._faults = []; this.insertSheet('Sheet1');
+  }
+  /** ทุกการเขียน: บันทึกว่าถือ Lock อยู่หรือไม่ และทำให้ล้มเหลวตามที่ทดสอบสั่ง */
+  _write(sheet, method) {
+    this._writes.push({ sheet, method, locked: this._lock.held });
+    for (const f of this._faults) {
+      if (f.count <= 0) continue;
+      if (f.sheet && f.sheet !== sheet) continue;
+      if (f.method && f.method !== method) continue;
+      if (f.skip > 0) { f.skip--; continue; }
+      f.count--;
+      throw new Error('Mock: injected write failure (' + sheet + '.' + method + ')');
+    }
+  }
   getId() { return 'mock-spreadsheet-id'; }
   getUrl() { return 'https://docs.google.com/spreadsheets/d/mock'; }
   getName() { return 'SFG Production (mock)'; }
@@ -287,7 +318,11 @@ function createGlobals(opts) {
     Session: { getActiveUser: () => ({ getEmail: () => opts.user || 'lead@sfg.test' }), getEffectiveUser: () => ({ getEmail: () => 'owner@sfg.test' }), getScriptTimeZone: () => TZ },
     PropertiesService: { getDocumentProperties: () => props(store.doc), getScriptProperties: () => props(store.script), getUserProperties: () => props(store.user) },
     CacheService: { getDocumentCache: () => ({ get: (k) => (k in store.cache ? store.cache[k] : null), put: (k, v, s) => { if (s > 21600) throw new Error('Mock: cache max 21600s'); store.cache[k] = String(v); }, remove: (k) => { delete store.cache[k]; } }) },
-    LockService: { getDocumentLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {}, hasLock: () => true }), getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
+    LockService: {
+      // ss._lock.busy = true จำลองว่าผู้ใช้อื่นถือ Lock อยู่ (tryLock ได้ false)
+      getDocumentLock: () => ({ tryLock: () => { if (ss._lock.busy) return false; ss._lock.held = true; return true; }, waitLock: () => { if (ss._lock.busy) throw new Error('Mock: lock timeout'); ss._lock.held = true; }, releaseLock: () => { ss._lock.held = false; }, hasLock: () => ss._lock.held }),
+      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
+    },
     HtmlService: {
       SandboxMode: { IFRAME: 'IFRAME' },
       createTemplateFromFile: (name) => {
@@ -304,7 +339,9 @@ function createGlobals(opts) {
     },
     console
   };
-  G.__mock = { ss, store, alerts, sidebars, dialogs, menus, triggers, localDate, formatDate };
+  const failWrites = (f) => { ss._faults.push(Object.assign({ sheet: null, method: null, skip: 0, count: 1 }, f)); };
+  const clearFaults = () => { ss._faults = []; };
+  G.__mock = { ss, store, alerts, sidebars, dialogs, menus, triggers, localDate, formatDate, failWrites, clearFaults };
   return G;
 }
```
</details>

## 6. ยังไม่ได้ทดสอบ (NOT RUN)
- **ชุดตรวจต้นฉบับของผู้ตรวจ `run-review.js` + `checks/`** — ไม่ได้รับไฟล์
- **Google Sheets จริงทั้งหมด** — เช็กลิสต์ส่วน C ใน TEST_CASES.md (M1–M29) และ T15 ของชุดเดิม โดยเฉพาะของ v1.2:
  - M23 แท็บ SYS_Requests หลังบันทึก (DONE / ข้อมูลชั่วคราวว่าง)
  - M24 การป้องกันแบบ Restrict ของเจ้าของคงเดิมหลัง Setup ซ้ำ
  - M25 ผู้ใช้ 2 คน: รีเฟรชพร้อมบันทึก (Lock จริงของ Google)
  - M26 แก้ไขตรงใน DB_Jobs → มี Change Log (LockService ใน Simple Trigger ของบัญชีบริษัท)
  - M27 ฟอร์มเก่าหลังยกเลิก PDN · M28 เริ่มเย็บไม่มีชิ้นงาน / ลายาวเกิน 120 วัน · M29 สีงานซ้อนคร่อมพักบนตารางจริง
- การเขียนล้มกลางทางบน Google จริงสร้างขึ้นเองไม่ได้ — ทางกู้คืนยืนยันด้วยตัวจำลอง (V11-06a–d, K2–K4) เท่านั้น
- ความเร็วจริงหลังเพิ่ม Journal และ Lock ตอนรีเฟรช (M7)

## 7. ไฟล์ที่แก้ (v1.1.0 → v1.2.0)
`src/Journal.gs` (ใหม่) · `src/Repo.gs` (Unit of Work เป็นข้อมูล, Change Log) · `src/ActionsCore.gs` (runner + Journal, ตรวจ PDN ยกเลิก, ข้อความ) · `src/ActionsQty.gs` (ยอดรายงาน, เริ่มเย็บ, ลำดับแผนรับคืน) · `src/ActionsAdmin.gs` (เวลาจบไม่พบ, ปฏิทินแก้ตามวัน, ข้อความ) · `src/LogicCalendar.gs` (ขอบเขตค้นหา) · `src/ViewSchedule.gs` (ซ้อนเฉพาะเวลาทำงาน) · `src/ViewCommon.gs` (รีเฟรชใต้ Lock) · `src/Code.gs` (onEdit/ตามเวลาใต้ Lock, ตรวจคำขอค้าง) · `src/Utils.gs` (Lock เรียกซ้อนได้) · `src/Setup.gs` (คงการป้องกันเดิม, SYS_) · `src/Config.gs` (v1.2.0, SYS_Requests) · `src/Sidebar.html` (รหัสคำขอ, ฟอร์มเริ่มงาน, ข้อความปรับยอด) · `tools/build.js` · `tools/fix-report.js` · `tools/test-report.js` ·
`tests/gas-mock.js` (เพิ่มความสามารถ) · `tests/run-all.js` · `tests/reg-kit.js` (ใหม่) · `tests/run-regressions-r2.js` (ใหม่) · คู่มือ/README/TEST_CASES/DATA_DICTIONARY
(รายการนี้ตรงกับ `git diff --name-only f3b3b2a` — `src/LogicModel.gs` และชุดทดสอบเดิมไม่ได้แก้ในรอบนี้)

## 8. ประวัติ: รอบที่ 1 (v1.0.0 → v1.1.0) ยังผ่านใน v1.2.0

| ชุดทดสอบ | v1.0.0 | v1.2.0 src | v1.2.0 dist |
|---|---|---|---|
| ทำซ้ำปัญหารอบ 1 (`run-regressions.js`) | 1 ผ่าน / 15 ไม่ผ่าน (จุดตรวจ 25/73) | 16 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 78/78) | 16 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 78/78) |
| ฟอร์มใน Chromium (`run-ui-tests.js`) | 0 ผ่าน / 3 ไม่ผ่าน (จุดตรวจ 6/10) | 3 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 14/14) | 3 ผ่าน / 0 ไม่ผ่าน (จุดตรวจ 14/14) |

R17 (อัปเกรดไฟล์ v1.0) ไม่มีผลก่อนแก้ที่เทียบได้ เพราะ v1.0.0 ไม่มีคอลัมน์ Close Reason · รายละเอียดรายกรณีอยู่ใน TEST_RESULTS.md
