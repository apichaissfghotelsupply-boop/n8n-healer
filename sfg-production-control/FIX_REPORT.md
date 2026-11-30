# FIX REPORT — SFG Production Planning & Control v1.2.6

> แก้ต่อจาก v1.2.5 (commit `e5906d6`) ตาม **ผลตรวจอิสระ v1.2.5 (30 พ.ย. 2026)** — 1 จุด (P2) · สร้างจากผลรันจริงในรอบนี้ด้วย `node tools/fix-report.js` · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: `evidence/review-kit-run/kit-files.sha256`):**
>   - `sfg-production-v1.2.5-review-20261130.zip` · SHA256 `747b9fec9873e28bb182d0bf75d5a50e139147905cad0efe379b0042996b2249` → `checks/audit-fallback-recovery.cjs` (ใหม่) · `checks/audit-text-migration.cjs` · `checks/migration-format.cjs` · `checks/check-text-order-reference.cjs` (เลขเอกสาร 5 กรณี) — รันตาม README ของชุดนี้
>   - baseline: `sfg-production-v1.2.1-review-20261127.zip` · SHA256 `4696065a257e063675b63d1b9d561696821263206150aad6982efcb2acebda85` (ซ้อนใน `baseline/` ของชุด v1.2.4 → v1.2.3 → v1.2.2 → v1.2.1 ที่อยู่ใน ZIP ข้างบน) → `run-review.js`
> - **โค้ดก่อนแก้:** `sfg-production-control-v1.2.5-review.zip` · SHA256 `626f119c2406b51d59da4687a0801689b5023525131835946dc9a0dd55452a53` (= commit `e5906d6` ที่ส่งตรวจรอบก่อน) · Node.js v22.23.5

## 0. สรุป

| สิ่งที่รัน | v1.2.5 (ก่อนแก้) | v1.2.6 (หลังแก้) |
|---|---|---|
| **`audit-fallback-recovery.cjs` — src** | ❌ exit 1 (3/5) | ✅ exit 0 (5/5) |
| **`audit-fallback-recovery.cjs` — dist** | ❌ exit 1 (3/5) | ✅ exit 0 (5/5) |
| `audit-text-migration.cjs` — src / dist | ✅ exit 0 (4/4) / ✅ exit 0 (4/4) | ✅ exit 0 (4/4) / ✅ exit 0 (4/4) |
| `migration-format.cjs` — src / dist | ✅ exit 0 / ✅ exit 0 | ✅ exit 0 / ✅ exit 0 |
| เลขเอกสาร 5 กรณี — src / dist | ✅ exit 0 / ✅ exit 0 | ✅ exit 0 / ✅ exit 0 |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ✅ exit 0 | ✅ exit 0 |
| ชุดเพิ่มของ Claude `run-regressions-r8.js` (ใหม่) | ❌ 2 ผ่าน · 7 ไม่ผ่าน (จุดตรวจ 14/29) | ✅ 9 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 31/31) |
| ชุดเพิ่มของ Claude `run-regressions-r7.js` (G5/G7 ตรวจช่องหลักหลังซ่อม) | ❌ 8 ผ่าน · 2 ไม่ผ่าน (จุดตรวจ 56/58) | ✅ 10 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 58/58) |
| ชุดทดสอบของโครงการ src + dist (`node tests/run-all.js` รวม Chromium) | — | ✅ exit 0 · รวม: PASS 24 · FAIL 0 · ERROR 0 · NOT RUN 0 |
| dist/ ตรงกับ src/ (`node tools/build.js --check`) | — | ✅ ตรงทั้ง 3 ไฟล์ |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 `audit-fallback-recovery.cjs` รายกรณี (ค่าดิบ Entity ID / Old / New หลังคืนบริการและรีเฟรช 2 ครั้ง: `"004567"` = ข้อความ · `4567` = ตัวเลข)
| เป้าหมาย | v1.2.5 | v1.2.6 |
|---|---|---|
| src | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **FAIL** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง 4567 / 777 / 1234 แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **FAIL** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง 4567 / 777 / 1234 แถว 1 คิว 0 | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0 |
| dist | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **FAIL** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง 4567 / 777 / 1234 แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **FAIL** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง 4567 / 777 / 1234 แถว 1 คิว 0 | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0 |

### 0.2 ชุดเดิมของผู้ตรวจ
| ชุด | v1.2.5 | v1.2.6 |
|---|---|---|
| audit-text-migration src | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 |
| audit-text-migration dist | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 |
| migration-format src | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) |
| migration-format dist | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) |
| เลขเอกสาร src | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| เลขเอกสาร dist | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| baseline v1.2.1 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 |

## 1. P2 — ทางสำรองของประวัติ: ช่องหลักไม่ถูกซ่อมหลังบริการกลับมา

**สาเหตุ:** เมื่อคิวใช้ไม่ได้ (หรือบันทึกแล้วยืนยันไม่ได้) **พร้อมกับ** ตั้งรูปแบบ LOG_Changes ไม่ได้ `writeAuditFallback_` (v1.2.5) บันทึกแถวด้วย `unformatted` และเก็บค่าตามต้นทางเป็นข้อความใน Reason เท่านั้น — ไม่มีขั้นใดนำค่านั้นกลับไปใส่ช่อง Entity ID / Old / New · กรณีคิวบันทึกจริงแต่ยืนยันไม่ได้ `appendAuditEventsOnce_` ข้ามรหัสที่มีแถวแล้ว `drainAuditQueue_` จึงลบสำเนาในคิวทั้งที่ช่องหลักยังเป็นตัวเลข · R7-G5/G7 เดิมตรวจแค่ Reason กับจำนวนแถว จึงผ่าน

**ที่แก้ (หลักการ: แถวลดระดับเป็นที่เก็บถาวรของข้อมูลกู้คืน และถูกซ่อมเมื่อบริการกลับมา):**
- `src/Journal.gs` `writeAuditFallback_`: ต่อท้าย Reason ด้วย `[[SFG-RAW]]` + JSON ค่าตามต้นทาง `{id, r, e, f, o, n}` (รหัส LOG-M · Reason เดิม · รหัส · ฟิลด์ · ค่าเดิม · ค่าใหม่) — ข้อความผสม Sheets ไม่แปลง และอยู่ในแถวเดียวกับเหตุการณ์ (ไม่พึ่งคิวที่ใช้ไม่ได้)
- `src/Journal.gs` `repairDegradedAuditRows_` / `degradedAuditRows_` / `auditRawOf_` (ใหม่): ค้นช่วงท้าย `AUDIT_REPAIR_TAIL` = 500 แถว (อ่านเฉพาะคอลัมน์ Reason) → ต่อแถว: ตั้งรูปแบบแถว (ล้ม = throw auditFormat — ข้อมูลกู้คืนยังอยู่) → เขียน Entity ID / Field / Old / New ตามต้นทาง → **อ่านกลับเทียบทุกตัวอักษร** → ตรงแล้วจึงคืน Reason เดิม + หมายเหตุว่าซ่อมแล้ว (ทิ้งข้อมูลกู้คืน) · ยังไม่ตรง = เก็บไว้ลองรอบหน้า · ข้อมูลกู้คืนเสีย/รหัสไม่ตรงแถว = ไม่แตะ · ค่าของผู้ใช้ที่มีข้อความเหมือน tag ก็ยังอ่านถูก (ลองทุกตำแหน่งจนได้ JSON สมบูรณ์)
- `drainAuditQueue_`: ซ่อมก่อนเสมอ แล้วจึงเขียน/ลบคิว — ซ่อมไม่ได้ = throw ก่อนลบคิว (สำเนาในคิวของเหตุการณ์เดียวกันยังอยู่) · ครอบคลุมทุกเส้นทางที่ drain: รีเฟรช · คำสั่งจากฟอร์ม · แก้ไขตรงครั้งถัดไป
- `src/ViewCommon.gs` ข้อความรีเฟรชแจ้ง “ซ่อมค่าข้อความของประวัติที่บันทึกแบบลดระดับ … รายการ” · `src/Code.gs` ข้อความแจ้งตอนบันทึกแบบลดระดับบอกว่าจะซ่อมให้เอง · เมนูตรวจความถูกต้องแสดงแถวที่ยังรอซ่อม
- ไม่เปลี่ยน: ทางปกติ / ทางคิว / ทางสำรองที่ตั้งรูปแบบได้ · รหัส LOG-M · จำนวนแถว · เวลา/ผู้แก้ของแถว

**จุดจำลองความผิดพลาด:** ไม่เปลี่ยน — ชุดตรวจของผู้ตรวจยังทำให้คิวและการตั้งรูปแบบล้มจริงในช่วงรับเหตุการณ์ (ข้อ 0.1 แสดงตัวนับ fault ทุกกรณี) และตรวจค่าดิบสามช่องหลังรีเฟรชสองครั้งตามเดิม

## 2. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- `tests/run-regressions-r7.js`: R7-G5 / G7 ตรวจเพิ่ม (เข้มขึ้น ไม่ได้ผ่อนเกณฑ์) — หลังรีเฟรช Entity ID / Old / New ต้องเป็นข้อความตรงทุกหลัก และไม่เหลือข้อมูลกู้คืน
- ไฟล์ใหม่: `tests/run-regressions-r8.js` — 9 กรณี: ซ่อมไม่ได้ต้องเก็บข้อมูลกู้คืน · สำเนาในคิวไม่ถูกลบก่อนซ่อมได้ · ซ่อมผ่านคำสั่งจากฟอร์ม / แก้ไขตรงครั้งถัดไป · หลายแถว · ข้อมูลกู้คืนเสีย · เมนูตรวจ · control · ค่าที่มีข้อความเหมือน tag
- `tests/run-all.js`: เพิ่มชุด `run-regressions-r8.js` (ตรรกะตัดสินผลเหมือนเดิม)

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.5</summary>

```diff
diff --git a/sfg-production-control/tests/run-all.js b/sfg-production-control/tests/run-all.js
index 80d660e..751162b 100644
--- a/sfg-production-control/tests/run-all.js
+++ b/sfg-production-control/tests/run-all.js
@@ -8,6 +8,7 @@
  *   5b) ชุดเพิ่มของ Claude รอบ 5 — เลขเอกสารที่หน้าตาเป็นตัวเลข และเลขอ้างอิงเป็นข้อความ (run-regressions-r5.js)
  *   5c) ชุดเพิ่มของ Claude รอบ 6 — ปรับรูปแบบคอลัมน์ตอนอัปเกรดเมื่อบริการผิดพลาด (run-regressions-r6.js)
  *   5d) ชุดเพิ่มของ Claude รอบ 7 — ประวัติการแก้ไขตรงเก็บค่าข้อความครบเมื่อตั้งรูปแบบ LOG_Changes ไม่สำเร็จ (run-regressions-r7.js)
+ *   5e) ชุดเพิ่มของ Claude รอบ 8 — ซ่อมแถวประวัติที่ทางสำรองบันทึกแบบลดระดับหลังบริการกลับมา (run-regressions-r8.js)
  *   6) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js, run-ui-tests-r3.js, run-ui-tests-r4.js — ต้องมี Playwright/Chromium)
  *
  * v1.2.1: ตัดสินผลจาก “การรันครั้งนี้” เท่านั้น
@@ -26,8 +27,8 @@ const OUT = path.join(__dirname, 'output');
 fs.mkdirSync(OUT, { recursive: true });
 
 const targets = [
-  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', r7: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
-  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', r7: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
+  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', r7: 'after', r8: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
+  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', r7: 'dist', r8: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
 ];
 const suites = [
   { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
@@ -38,6 +39,7 @@ const suites = [
   { key: 'r5', file: 'run-regressions-r5.js', json: (l) => 'regressions-r5-' + l + '.json' },
   { key: 'r6', file: 'run-regressions-r6.js', json: (l) => 'regressions-r6-' + l + '.json' },
   { key: 'r7', file: 'run-regressions-r7.js', json: (l) => 'regressions-r7-' + l + '.json' },
+  { key: 'r8', file: 'run-regressions-r8.js', json: (l) => 'regressions-r8-' + l + '.json' },
   { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' },
   { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' },
   { key: 'ui4', file: 'run-ui-tests-r4.js', json: (l) => 'ui-r4-' + l + '.json' }
```
</details>

## 3. ชุด r8 และ r7 บน v1.2.5 → v1.2.6
| กรณี | v1.2.5 | v1.2.6 |
|---|---|---|
| **R8-H1** ซ่อมไม่ได้ระหว่างรูปแบบยังล้ม → ข้อมูลกู้คืนยังอยู่ครบ (แถวเดิม) · บริการกลับมา → รีเฟรชซ่อมเป็นข้อความตรงทุกหลัก · รีเฟรชซ้ำคงรหัสเดิมแถวเดียว | ❌ FAIL | ✅ PASS |
| **R8-H2** คิวบันทึกจริงแต่ยืนยันไม่ได้ + ตั้งรูปแบบล้ม → แถวแบบลดระดับ และสำเนาในคิวต้องยังไม่ถูกลบจนกว่าจะซ่อมได้ · บริการกลับมา → ซ่อมแล้วคิวว่าง แถวเดียว | ❌ FAIL | ✅ PASS |
| **R8-H3** ทางคำสั่งจากฟอร์ม · มีแถวแบบลดระดับ แล้วบันทึกคำสั่งใด ๆ หลังบริการกลับมา → คำสั่งซ่อมแถวให้ทันที (ไม่ต้องรีเฟรช) | ❌ FAIL | ✅ PASS |
| **R8-H4** ทางแก้ไขตรงครั้งถัดไป · มีแถวแบบลดระดับ แล้วแก้ช่องอื่นตรงในชีตหลังบริการกลับมา → ซ่อมแถวเดิม + บันทึกแถวใหม่เป็นข้อความ (คนละรหัส) | ❌ FAIL | ✅ PASS |
| **R8-H5** หลายแถวแบบลดระดับ (แก้ 2 ครั้งขณะคิว + รูปแบบใช้ไม่ได้) → รีเฟรชครั้งเดียวซ่อมครบทุกแถว ด้วยรหัสและค่าของแต่ละแถว | ❌ FAIL | ✅ PASS |
| **R8-H6** ข้อมูลกู้คืนเสีย (JSON พัง) หรือรหัสไม่ตรงกับแถว → ไม่แตะแถวนั้น ไม่ล้มทั้งรีเฟรช และเมนูตรวจความถูกต้องยังทำงาน | ✅ PASS | ✅ PASS |
| **R8-H7** เมนูตรวจความถูกต้องแสดงแถวที่รอซ่อมก่อนซ่อม และไม่แสดงหลังซ่อม | ❌ FAIL | ✅ PASS |
| **R8-H8** ควบคุม · ไม่มีแถวแบบลดระดับ → รีเฟรชไม่เขียนอะไรลง LOG_Changes และ Reason ของแถวปกติไม่เปลี่ยน | ✅ PASS | ✅ PASS |
| **R8-H9** ค่าที่ผู้ใช้แก้มีข้อความเหมือนเครื่องหมายข้อมูลกู้คืน ([[SFG-RAW]] + JSON) → ยังซ่อมด้วยข้อมูลกู้คืนจริงของแถว ค่าตรงทุกตัวอักษร | ❌ FAIL | ✅ PASS |
| **R7-G1** onEdit · ตั้งรูปแบบ LOG_Changes ล้มต่อเนื่อง → ไม่เขียนแถว เก็บในคิว (LOG-M + ข้อความครบ) แจ้งผู้ใช้ · รีเฟรชขณะยังล้มก็ยังไม่เขียน · บริการกลับมา → แถวเดียว "000777" → "001234" | ✅ PASS | ✅ PASS |
| **R7-G2** ทางรีเฟรช · เหตุการณ์อยู่ในคิวก่อน (Lock ไม่ว่าง) แล้วรีเฟรชขณะตั้งรูปแบบล้มต่อเนื่อง → ไม่เขียน ไม่ล้างคิว · รีเฟรชถัดไป → แถวเดียว ข้อความครบ | ✅ PASS | ✅ PASS |
| **R7-G3** ทางคำสั่งจากฟอร์ม · ปรับรูปแบบทั้งไฟล์สำเร็จ แต่ตั้งรูปแบบ “แถวที่จะเขียน” ของประวัติไม่ได้ → คำสั่งธุรกิจยังสำเร็จ ประวัติไม่ถูกเขียนผิด ยังอยู่ในคิว · รีเฟรชถัดไปเขียนครบ | ✅ PASS | ✅ PASS |
| **R7-G4** ทางสำรอง (คิวใช้ไม่ได้จริง) · ตั้งรูปแบบล้มครั้งเดียว → เขียนทันทีด้วยรหัส LOG-M เป็นข้อความครบ ไม่มีหมายเหตุลดระดับ · รีเฟรชแล้วยังแถวเดียว | ✅ PASS | ✅ PASS |
| **R7-G5** ทางสำรอง (คิวใช้ไม่ได้จริง) · ตั้งรูปแบบล้มต่อเนื่อง → ไม่ทิ้งเหตุการณ์: บันทึก 1 แถว (LOG-M) เก็บค่าตามต้นทางครบทุกหลักในช่อง Reason และแจ้งผู้ใช้ · v1.2.6: บริการกลับมาแล้วรีเฟรช → ช่อง Entity ID / Old / New เป็นข้อความตรงทุกหลัก ไม่ซ้ำ | ❌ FAIL | ✅ PASS |
| **R7-G6** เขียนคิวแล้วได้ error แต่บันทึกจริง (อ่านคิวกลับได้) · ตั้งรูปแบบล้มต่อเนื่อง → ไม่ใช้ทางสำรอง ไม่เขียนแถวผิด · บริการกลับมา → แถวเดียว รหัสเดิม ข้อความครบ | ✅ PASS | ✅ PASS |
| **R7-G7** เขียนคิวแล้วได้ error และอ่านคิวกลับไม่ได้ (ทางสำรองทำงานขณะคิวก็มีเหตุการณ์นี้) · ตั้งรูปแบบล้มต่อเนื่อง → แถวเดียว (ค่าตามต้นทางอยู่ใน Reason) · drain ภายหลังไม่เขียนซ้ำ · v1.2.6: ช่องหลักถูกซ่อมเป็นข้อความตรงทุกหลัก | ❌ FAIL | ✅ PASS |
| **R7-G8** หลายเหตุการณ์ในคิว (Lock ไม่ว่าง 2 ครั้ง) · รีเฟรชขณะตั้งรูปแบบล้มต่อเนื่อง → คงอยู่ทั้งสอง · บริการกลับมา → 2 แถว รหัสเดิมทุกแถว ค่าข้อความตรงกับต้นทาง | ✅ PASS | ✅ PASS |
| **R7-G9** รหัสข้อมูลเป็นตัวเลขขึ้นต้นด้วย 0 (ใบสั่ง "004567") · ตั้งรูปแบบล้มครั้งเดียว → Entity ID ในประวัติเป็นข้อความ "004567" ไม่ใช่ 4567 | ✅ PASS | ✅ PASS |
| **R7-G10** ควบคุม · ไฟล์ติดตั้งใหม่ (มี flag และรูปแบบครบ) → onEdit เขียนทันที แถวเดียว ข้อความครบ ไม่มีคำเตือน | ✅ PASS | ✅ PASS |

R8-H6 (ข้อมูลกู้คืนเสีย → ไม่แตะ) และ R8-H8 (control) ผ่านกับ v1.2.5 โดยตั้งใจ เพราะ v1.2.5 ไม่มีขั้นซ่อมจึงไม่แตะแถวใด · R7 ข้ออื่นผ่านทั้งสองรุ่น

## 4. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี `run-tests.js` | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) |
| รอบ 1 `run-regressions.js` | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) |
| รอบ 2 `run-regressions-r2.js` | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) |
| รอบ 3 `run-regressions-r3.js` | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) |
| รอบ 4 `run-regressions-r4.js` | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 26/26) | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 26/26) |
| รอบ 5 `run-regressions-r5.js` | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 20/20) | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 20/20) |
| รอบ 6 `run-regressions-r6.js` | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 31/31) | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 31/31) |
| รอบ 7 `run-regressions-r7.js` | ✅ 10 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 58/58) | ✅ 10 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 58/58) |
| รอบ 8 `run-regressions-r8.js` | ✅ 9 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 31/31) | ✅ 9 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 31/31) |
| ฟอร์ม Chromium `run-ui-tests.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| ฟอร์ม Chromium รอบ 3 `run-ui-tests-r3.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) |
| ฟอร์ม Chromium รอบ 4 `run-ui-tests-r4.js` | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง) · ตัวเลขรวม PASS ของ run-all นับเป็น “รายชุด”
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.5 = commit e5906d6)

ไม่รวม `tests/output/` และ `evidence/` · หลักฐานของ v1.2.5 ย้ายไป `evidence/history/v1.2.5/`

```
sfg-production-control/DATA_DICTIONARY.md          |   4 +-
 sfg-production-control/README.md                   |  22 ++-
 sfg-production-control/TEST_CASES.md               |  30 ++-
 sfg-production-control/USER_GUIDE_TH.md            |   6 +-
 sfg-production-control/dist/Code.gs                | 101 +++++++++-
 sfg-production-control/src/Code.gs                 |   6 +-
 sfg-production-control/src/Config.gs               |   2 +-
 sfg-production-control/src/Journal.gs              |  89 ++++++++-
 sfg-production-control/src/ViewCommon.gs           |   2 +
 sfg-production-control/tests/run-all.js            |   6 +-
 sfg-production-control/tests/run-regressions-r7.js |  10 +-
 sfg-production-control/tests/run-regressions-r8.js | 214 +++++++++++++++++++++
 sfg-production-control/tools/build.js              |   2 +-
 sfg-production-control/tools/fix-report.js         | 117 ++++++-----
 sfg-production-control/tools/test-report.js        |   8 +-
 15 files changed, 537 insertions(+), 82 deletions(-)
```

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M41) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — M40 (สร้างใบสั่ง) และ M41 (ประวัติการแก้ไขตรง) ทำบนสำเนา DEMO ที่ผู้ตรวจเตรียมได้ |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (บังคับให้บริการ Google ผิดพลาดจริงไม่ได้) |
| แถวที่ v1.2.5 บันทึกแบบลดระดับ | ซ่อมเองไม่ได้ | ไม่มีข้อมูลกู้คืนแบบ JSON (ค่าจริงยังอ่านได้จากข้อความใน Reason) · v1.2.5 ใช้เฉพาะ DEMO |
| ช่วงค้นแถวรอซ่อม | 500 แถวท้าย LOG_Changes | แถวลดระดับเกิดได้เฉพาะช่วงที่ตั้งรูปแบบ LOG_Changes ไม่ได้ (คำสั่งจากฟอร์มก็บันทึกไม่ได้ในช่วงนั้น) และทุกเส้นทางที่เขียน LOG_Changes ซ่อมก่อนเขียนแถวของตัวเอง → แถวรอซ่อมอยู่ท้ายตารางเสมอ |
| เขียนซ่อมแล้วอ่านกลับไม่ตรง | เก็บข้อมูลกู้คืนไว้ | ไม่ทิ้งข้อมูลกู้คืนจนกว่าจะอ่านกลับได้ตรงทุกตัวอักษร (ลองใหม่ทุกครั้งที่ drain) |

## 7. วิธีรันซ้ำ

```bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
for t in src dist; do
  node <review-kit-v1.2.5>/checks/audit-fallback-recovery.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/audit-text-migration.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/migration-format.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/check-text-order-reference.cjs "$PWD" $t
done
node <review-kit-v1.2.1>/run-review.js "$PWD"
```
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
