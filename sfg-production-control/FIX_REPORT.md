# FIX REPORT — SFG Production Planning & Control v1.2.7

> แก้ต่อจาก v1.2.6 (commit `4705bcb`) ตาม **ผลตรวจอิสระ v1.2.6 (30 พ.ย. 2026)** — 2 จุด (P2 + P3) · สร้างจากผลรันจริงในรอบนี้ด้วย `node tools/fix-report.js` · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: `evidence/review-kit-run/kit-files.sha256`):**
>   - `sfg-production-v1.2.6-review-20261130.zip` · SHA256 `3772d3e9b030023421f46461f3d46cdad08b93451ae4aa6326440ac52045e93f` → `checks/audit-repair-coverage.cjs` (ใหม่)
>   - `sfg-production-v1.2.5-review-20261130.zip` (ซ้อนใน `baseline/` ของชุดข้างบน) · SHA256 `747b9fec9873e28bb182d0bf75d5a50e139147905cad0efe379b0042996b2249` → `audit-fallback-recovery.cjs` · `audit-text-migration.cjs` · `migration-format.cjs` · `check-text-order-reference.cjs`
>   - baseline: `sfg-production-v1.2.1-review-20261127.zip` · SHA256 `4696065a257e063675b63d1b9d561696821263206150aad6982efcb2acebda85` (ซ้อนต่อกันใน `baseline/` v1.2.5 → v1.2.4 → v1.2.3 → v1.2.2 → v1.2.1) → `run-review.js`
> - **โค้ดก่อนแก้:** `sfg-production-control-v1.2.6-review.zip` · SHA256 `021ba258aa3745989e77414a9b5925828bb1beaaf5697d4e043d2c780f75f8b1` (= commit `4705bcb` ที่ส่งตรวจรอบก่อน) · Node.js v22.23.5

## 0. สรุป

| สิ่งที่รัน | v1.2.6 (ก่อนแก้) | v1.2.7 (หลังแก้) |
|---|---|---|
| **`audit-repair-coverage.cjs` — src** | ❌ exit 1 (1/3) | ✅ exit 0 (3/3) |
| **`audit-repair-coverage.cjs` — dist** | ❌ exit 1 (1/3) | ✅ exit 0 (3/3) |
| `audit-fallback-recovery.cjs` — src / dist | ✅ exit 0 (5/5) / ✅ exit 0 (5/5) | ✅ exit 0 (5/5) / ✅ exit 0 (5/5) |
| `audit-text-migration.cjs` — src / dist | ✅ exit 0 (4/4) / ✅ exit 0 (4/4) | ✅ exit 0 (4/4) / ✅ exit 0 (4/4) |
| `migration-format.cjs` — src / dist | ✅ exit 0 / ✅ exit 0 | ✅ exit 0 / ✅ exit 0 |
| เลขเอกสาร 5 กรณี — src / dist | ✅ exit 0 / ✅ exit 0 | ✅ exit 0 / ✅ exit 0 |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ✅ exit 0 | ✅ exit 0 |
| ชุดเพิ่มของ Claude `run-regressions-r9.js` (ใหม่) | ❌ 1 ผ่าน · 6 ไม่ผ่าน (จุดตรวจ 20/28) | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 28/28) |
| ชุดทดสอบของโครงการ src + dist (`node tests/run-all.js` รวม Chromium) | — | ✅ exit 0 · รวม: PASS 26 · FAIL 0 · ERROR 0 · NOT RUN 0 |
| dist/ ตรงกับ src/ (`node tools/build.js --check`) | — | ✅ ตรงทั้ง 3 ไฟล์ |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 `audit-repair-coverage.cjs` รายกรณี
| เป้าหมาย | v1.2.6 | v1.2.7 |
|---|---|---|
| src | tail 500: **PASS** · fault {"queueRejected":500,"formatRejected":1500,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=true · หลังรีเฟรช 4 ครั้ง ผิด 0 · ข้อมูลกู้คืนเหลือ 0 · คิว 0 · แถวแรก ["004567","000777","001234"] · ผิดรายรอบ 0/0/0/0<br>tail 501: **FAIL** · fault {"queueRejected":501,"formatRejected":1503,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=false · หลังรีเฟรช 4 ครั้ง ผิด 1 · ข้อมูลกู้คืนเหลือ 1 · คิว 0 · แถวแรก [4567,777,1234] · ผิดรายรอบ 1/1/1/1<br>อ่านค่ากลับไม่ตรง: **FAIL** · fault {"queueRejected":1,"formatRejected":3,"readRejected":1} · changed=1 · ระหว่างนั้น ข้อมูลกู้คืน 1 · คิว 0 · รอบถัดไป ผิด 0 · ข้อมูลกู้คืน 0 · คิว 0 | tail 500: **PASS** · fault {"queueRejected":500,"formatRejected":1500,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=true · หลังรีเฟรช 4 ครั้ง ผิด 0 · ข้อมูลกู้คืนเหลือ 0 · คิว 0 · แถวแรก ["004567","000777","001234"] · ผิดรายรอบ 0/0/0/0<br>tail 501: **PASS** · fault {"queueRejected":501,"formatRejected":1503,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=true · หลังรีเฟรช 4 ครั้ง ผิด 0 · ข้อมูลกู้คืนเหลือ 0 · คิว 0 · แถวแรก ["004567","000777","001234"] · ผิดรายรอบ 0/0/0/0<br>อ่านค่ากลับไม่ตรง: **PASS** · fault {"queueRejected":1,"formatRejected":3,"readRejected":1} · changed=1 · ระหว่างนั้น ข้อมูลกู้คืน 1 · คิว 1 · รอบถัดไป ผิด 0 · ข้อมูลกู้คืน 0 · คิว 0 |
| dist | tail 500: **PASS** · fault {"queueRejected":500,"formatRejected":1500,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=true · หลังรีเฟรช 4 ครั้ง ผิด 0 · ข้อมูลกู้คืนเหลือ 0 · คิว 0 · แถวแรก ["004567","000777","001234"] · ผิดรายรอบ 0/0/0/0<br>tail 501: **FAIL** · fault {"queueRejected":501,"formatRejected":1503,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=false · หลังรีเฟรช 4 ครั้ง ผิด 1 · ข้อมูลกู้คืนเหลือ 1 · คิว 0 · แถวแรก [4567,777,1234] · ผิดรายรอบ 1/1/1/1<br>อ่านค่ากลับไม่ตรง: **FAIL** · fault {"queueRejected":1,"formatRejected":3,"readRejected":1} · changed=1 · ระหว่างนั้น ข้อมูลกู้คืน 1 · คิว 0 · รอบถัดไป ผิด 0 · ข้อมูลกู้คืน 0 · คิว 0 | tail 500: **PASS** · fault {"queueRejected":500,"formatRejected":1500,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=true · หลังรีเฟรช 4 ครั้ง ผิด 0 · ข้อมูลกู้คืนเหลือ 0 · คิว 0 · แถวแรก ["004567","000777","001234"] · ผิดรายรอบ 0/0/0/0<br>tail 501: **PASS** · fault {"queueRejected":501,"formatRejected":1503,"readRejected":0} · ก่อนซ่อม แถวแรกในรายการรอซ่อม=true · หลังรีเฟรช 4 ครั้ง ผิด 0 · ข้อมูลกู้คืนเหลือ 0 · คิว 0 · แถวแรก ["004567","000777","001234"] · ผิดรายรอบ 0/0/0/0<br>อ่านค่ากลับไม่ตรง: **PASS** · fault {"queueRejected":1,"formatRejected":3,"readRejected":1} · changed=1 · ระหว่างนั้น ข้อมูลกู้คืน 1 · คิว 1 · รอบถัดไป ผิด 0 · ข้อมูลกู้คืน 0 · คิว 0 |

### 0.2 ชุดเดิมของผู้ตรวจ
| ชุด | v1.2.6 | v1.2.7 |
|---|---|---|
| audit-fallback-recovery src | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0 | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0 |
| audit-fallback-recovery dist | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0 | Normal: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":0} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Formatting unavailable only: **PASS** · fault {"attempts":1,"acknowledgedAsError":0,"queueStored":true,"readFailures":0,"formatFailures":2} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":false,"readFailures":0,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0<br>Queue stored but unconfirmed and formatting unavailable: **PASS** · fault {"attempts":1,"acknowledgedAsError":1,"queueStored":true,"readFailures":1,"formatFailures":3} · หลังรีเฟรช 2 ครั้ง "004567" / "000777" / "001234" แถว 1 คิว 0 |
| audit-text-migration src | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 |
| audit-text-migration dist | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 |
| migration-format src | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) |
| migration-format dist | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) |
| เลขเอกสาร src | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| เลขเอกสาร dist | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| baseline v1.2.1 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 |

## 1. P2 — แถวรอซ่อมที่เก่ากว่า 500 แถวล่าสุดหลุดทั้งจากการซ่อมและจากรายงาน

**สาเหตุ:** `degradedAuditRows_` (v1.2.6) อ่านเฉพาะ 500 แถวท้ายของคอลัมน์ Reason และทั้งการซ่อมกับเมนูตรวจใช้ฟังก์ชันเดียวกัน — ระหว่างบริการมีปัญหา การแก้ตรงแต่ละครั้งเพิ่มแถวลดระดับหนึ่งแถว เมื่อถึง 501 แถว แถวแรกจึงพ้นช่วงค้น

**ที่แก้ (`src/Journal.gs`) — การค้นพบไม่มีขอบเขตตายตัว:**
- **ไล่ย้อนจากท้ายตาราง** ทีละ `AUDIT_SCAN_CHUNK` = 500 แถว *ตราบที่ช่วงนั้นยังพบข้อมูลกู้คืน* — แถวลดระดับของช่วงที่บริการมีปัญหาเกิดต่อกันที่ท้ายตาราง (ระหว่างนั้นคำสั่งจากฟอร์มบันทึกไม่ได้ และหลังบริการกลับมาทุกเส้นทางที่เขียน LOG_Changes ซ่อมก่อนเขียนแถวของตัวเอง) จึงพบครบไม่ว่ากี่แถว ไม่ใช่การขยายช่วงท้ายให้ใหญ่ขึ้น
- **จุดที่จำไว้** (Document Property `SFG_AUDIT_RAW_FROM` = แถวแรกที่ยังรอซ่อม): บันทึกตอนเขียนแบบลดระดับ ก่อนเริ่มซ่อมทุกรอบ และหลังรอบที่ยังเหลือแถว (เช่น ตรวจค่ากลับไม่ผ่านแล้วมีแถวใหม่ต่อท้าย) → รอบถัดไปค้นตั้งแต่จุดนั้น (เผื่อ 500 แถว) · ไม่มีแถวรอซ่อมแล้ว = ล้าง
- **ค้นทั้งตารางครั้งแรกหลังอัปเกรด** (`SFG_AUDIT_RAW_SCANNED`) — รองรับข้อมูลกู้คืนที่ v1.2.6 เขียนไว้ที่ใดก็ได้ในตาราง (รูปแบบข้อมูลกู้คืนเดิม) · อ่าน Properties ไม่ได้ = ค้นทั้งตารางทุกครั้ง (ถูกต้องไว้ก่อน)
- **เมนูตรวจความถูกต้อง** ค้นทั้งตารางทุกครั้ง แสดงทุกแถวที่รอซ่อม และตั้งจุดที่จำไว้คืนถ้าหาย
- ซ่อมเป็นช่วงแถว: ตั้งรูปแบบครั้งเดียวทั้งช่วง · เขียน/อ่านกลับครั้งเดียวต่อช่วงแถวติดกัน · ตรวจค่าและชนิดทุกช่องของทุกเหตุการณ์ · สูงสุด `AUDIT_REPAIR_BATCH` = 2,000 แถวต่อรอบ ที่เหลือทำต่อรอบถัดไป (ข้อความรีเฟรชแจ้ง “ยังรอซ่อม … รายการ”)

## 2. P3 — สำเนาในคิวถูกลบแม้รอบนั้นยังยืนยันค่าที่เขียนไม่ได้

**สาเหตุ:** (v1.2.6) แถวที่ตรวจค่ากลับไม่ผ่านถูกข้ามโดยไม่ส่งสถานะค้างกลับ แล้ว `drainAuditQueue_` ลบรายการในคิวของรหัสที่มีแถวอยู่แล้วทุกรายการ

**ที่แก้:** `repairDegradedAuditRows_` คืน `pending` (รหัสที่ยังรอซ่อม/ยืนยันไม่ได้) · `appendAuditCore_` คืน `unconfirmed` (รหัสที่อยู่ใน pending หรือมีแถวอยู่แล้วแต่แถวยังมีข้อมูลกู้คืน) · `drainAuditQueue_` ลบสำเนาในคิว **เฉพาะรหัสที่แถวยืนยันค่าได้ครบแล้ว** — รหัสอื่นเก็บไว้ทั้งข้อมูลกู้คืนในแถวและสำเนาในคิว

**จุดจำลองความผิดพลาด:** วิธีอ่านค่ากลับยังเป็นช่วง Entity ID → New Value ของแถว (แถวเดียว = 1 × 4 เหมือน v1.2.6) ชุดตรวจของผู้ตรวจจึงจำลองที่จุดเดิมได้ — ข้อ 0.1 แสดง `changed=1` (ค่าที่อ่านกลับผิดจริงและไปถึงการตรวจยืนยัน)

## 3. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- ไฟล์ใหม่: `tests/run-regressions-r9.js` — 7 กรณี: ไล่ย้อนข้ามหลายช่วงอ่าน · จุดที่จำไว้ · ข้อมูลของ v1.2.6 ที่อยู่ลึก (ค้นทั้งตารางครั้งแรก) · เก็บสำเนาในคิวเมื่ออ่านค่ากลับไม่ตรง · เมนูตรวจค้นทั้งตาราง · ซ่อมหลายรอบ · control (ใช้ช่วงอ่าน/ขนาดรอบที่เล็กลงเพื่อข้ามขอบเขตด้วยข้อมูลน้อย — ตรรกะเดียวกับค่าจริง)
- `tests/run-all.js`: เพิ่มชุด `run-regressions-r9.js` (ตรรกะตัดสินผลเหมือนเดิม)

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.6</summary>

```diff
diff --git a/sfg-production-control/tests/run-all.js b/sfg-production-control/tests/run-all.js
index 751162b..699b7c7 100644
--- a/sfg-production-control/tests/run-all.js
+++ b/sfg-production-control/tests/run-all.js
@@ -9,6 +9,7 @@
  *   5c) ชุดเพิ่มของ Claude รอบ 6 — ปรับรูปแบบคอลัมน์ตอนอัปเกรดเมื่อบริการผิดพลาด (run-regressions-r6.js)
  *   5d) ชุดเพิ่มของ Claude รอบ 7 — ประวัติการแก้ไขตรงเก็บค่าข้อความครบเมื่อตั้งรูปแบบ LOG_Changes ไม่สำเร็จ (run-regressions-r7.js)
  *   5e) ชุดเพิ่มของ Claude รอบ 8 — ซ่อมแถวประวัติที่ทางสำรองบันทึกแบบลดระดับหลังบริการกลับมา (run-regressions-r8.js)
+ *   5f) ชุดเพิ่มของ Claude รอบ 9 — ค้นพบแถวรอซ่อมแบบไม่จำกัดขอบเขต และเก็บสำเนาในคิวจนยืนยันค่าได้ (run-regressions-r9.js)
  *   6) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js, run-ui-tests-r3.js, run-ui-tests-r4.js — ต้องมี Playwright/Chromium)
  *
  * v1.2.1: ตัดสินผลจาก “การรันครั้งนี้” เท่านั้น
@@ -27,8 +28,8 @@ const OUT = path.join(__dirname, 'output');
 fs.mkdirSync(OUT, { recursive: true });
 
 const targets = [
-  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', r7: 'after', r8: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
-  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', r7: 'dist', r8: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
+  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', r7: 'after', r8: 'after', r9: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
+  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', r7: 'dist', r8: 'dist', r9: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
 ];
 const suites = [
   { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
@@ -40,6 +41,7 @@ const suites = [
   { key: 'r6', file: 'run-regressions-r6.js', json: (l) => 'regressions-r6-' + l + '.json' },
   { key: 'r7', file: 'run-regressions-r7.js', json: (l) => 'regressions-r7-' + l + '.json' },
   { key: 'r8', file: 'run-regressions-r8.js', json: (l) => 'regressions-r8-' + l + '.json' },
+  { key: 'r9', file: 'run-regressions-r9.js', json: (l) => 'regressions-r9-' + l + '.json' },
   { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' },
   { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' },
   { key: 'ui4', file: 'run-ui-tests-r4.js', json: (l) => 'ui-r4-' + l + '.json' }
```
</details>

## 3.1 ชุด r9 บน v1.2.6 → v1.2.7
| กรณี | v1.2.6 | v1.2.7 |
|---|---|---|
| **R9-J1** แถวลดระดับต่อกันข้ามหลายช่วงอ่าน (ช่วงอ่าน 5 แถว · 13 เหตุการณ์) → รีเฟรชครั้งเดียวซ่อมครบทุกเหตุการณ์ · เมนูตรวจเห็นครบก่อนซ่อม · รีเฟรชซ้ำคงเดิม | ✅ PASS | ✅ PASS |
| **R9-J2** จุดที่จำไว้ · ตรวจค่ากลับไม่ผ่าน (แถวยังรอซ่อม) แล้วมีประวัติปกติต่อท้ายเกินหลายช่วงอ่าน → รอบถัดไปยังค้นพบและซ่อมได้ | ❌ FAIL | ✅ PASS |
| **R9-J3** ข้อมูลกู้คืนที่ v1.2.6 เขียนไว้ลึกกว่าช่วงท้าย (ไม่มีจุดที่จำไว้) → อัปเกรดเป็น v1.2.7 รีเฟรชครั้งแรกค้นทั้งตารางหนึ่งครั้งและซ่อมได้ | ❌ FAIL | ✅ PASS |
| **R9-J4** คิวบันทึกจริงแต่ยืนยันไม่ได้ + ตั้งรูปแบบล้ม → ซ่อมแล้วตรวจค่ากลับไม่ผ่าน → ต้องเก็บสำเนาในคิวไว้ · รอบถัดไปยืนยันได้ จึงล้างคิว | ❌ FAIL | ✅ PASS |
| **R9-J5** เมนูตรวจความถูกต้องค้นทั้งตาราง: เห็นแถวรอซ่อมที่อยู่ลึก แม้จุดที่จำไว้หาย และตั้งจุดที่จำไว้คืนให้การซ่อมรอบถัดไป | ❌ FAIL | ✅ PASS |
| **R9-J6** ซ่อมหลายรอบ (ขนาดรอบ 3 · 7 เหตุการณ์) → เดินหน้าทุกรอบจนครบ รหัสและจำนวนแถวไม่เปลี่ยน · รีเฟรชซ้ำคงเดิม | ❌ FAIL | ✅ PASS |
| **R9-J7** ควบคุม · ไฟล์ปกติไม่มีแถวรอซ่อม → ไม่มีจุดที่จำไว้ ค้นทั้งตารางเพียงครั้งแรก และรีเฟรชไม่เขียน LOG_Changes | ❌ FAIL | ✅ PASS |

R9-J1 ผ่านกับ v1.2.6 ด้วย เพราะ v1.2.6 ไม่มีพารามิเตอร์ช่วงอ่าน (13 แถวอยู่ในกรอบ 500 แถวของมัน) — ขอบเขตจริงที่ 501 แถวพิสูจน์ด้วยชุดของผู้ตรวจ (ข้อ 0.1) · R9-J7 ตรวจกลไกใหม่ของ v1.2.7 จึงไม่ผ่านกับ v1.2.6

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
| รอบ 9 `run-regressions-r9.js` | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 28/28) | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 28/28) |
| ฟอร์ม Chromium `run-ui-tests.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| ฟอร์ม Chromium รอบ 3 `run-ui-tests-r3.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) |
| ฟอร์ม Chromium รอบ 4 `run-ui-tests-r4.js` | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง) · ตัวเลขรวม PASS ของ run-all นับเป็น “รายชุด”
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.6 = commit 4705bcb)

ไม่รวม `tests/output/` และ `evidence/` · หลักฐานของ v1.2.6 ย้ายไป `evidence/history/v1.2.6/`

```
sfg-production-control/DATA_DICTIONARY.md          |   4 +-
 sfg-production-control/README.md                   |  21 +-
 sfg-production-control/TEST_CASES.md               |  25 ++-
 sfg-production-control/USER_GUIDE_TH.md            |   4 +-
 sfg-production-control/dist/Code.gs                | 230 +++++++++++++++------
 sfg-production-control/src/Config.gs               |   2 +-
 sfg-production-control/src/Journal.gs              | 225 ++++++++++++++------
 sfg-production-control/src/ViewCommon.gs           |   1 +
 sfg-production-control/tests/run-all.js            |   6 +-
 sfg-production-control/tests/run-regressions-r9.js | 202 ++++++++++++++++++
 sfg-production-control/tools/build.js              |   2 +-
 sfg-production-control/tools/fix-report.js         | 124 ++++++-----
 sfg-production-control/tools/test-report.js        |  10 +-
 13 files changed, 666 insertions(+), 190 deletions(-)
```

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M41) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — M40 / M41 ทำบนสำเนา DEMO A / B ที่ผู้ตรวจเตรียมได้ (ใช้ dist รุ่นนี้) |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น |
| ความเร็วของการซ่อมจำนวนมากบน Google จริง | ยังไม่ได้วัด | ใน mock 501 แถวซ่อมในรอบเดียว (ตั้งรูปแบบ 1 ชุด + เขียน/อ่าน 1 ครั้งต่อช่วงแถวติดกัน) · บน Google จริงจำกัด 2,000 แถวต่อรอบเพื่อไม่ชนเวลาสูงสุดของสคริปต์ |
| แถวรอซ่อมที่ถูกแยกจากท้ายตารางโดยแถวปกติ ≥ 500 แถว **และ** บันทึกจุดที่จำไว้ไม่ได้ (Properties เขียนไม่ได้แต่อ่านได้) | ครอบคลุมด้วยเมนูตรวจ | เมนูตรวจความถูกต้องค้นทั้งตารางเสมอและตั้งจุดที่จำไว้คืน · ถ้า Properties อ่านไม่ได้ การซ่อมค้นทั้งตารางทุกครั้งอยู่แล้ว |

## 7. วิธีรันซ้ำ

```bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
for t in src dist; do
  node <review-kit-v1.2.6>/checks/audit-repair-coverage.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/audit-fallback-recovery.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/audit-text-migration.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/migration-format.cjs "$PWD" $t
  node <review-kit-v1.2.5>/checks/check-text-order-reference.cjs "$PWD" $t
done
node <review-kit-v1.2.1>/run-review.js "$PWD"
```
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
