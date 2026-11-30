# FIX REPORT — SFG Production Planning & Control v1.2.5

> แก้ต่อจาก v1.2.4 (commit `c8927b3`) ตาม **ผลตรวจอิสระ v1.2.4 (30 พ.ย. 2026)** — 1 จุด (P2) · สร้างจากผลรันจริงในรอบนี้ด้วย `node tools/fix-report.js` · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: `evidence/review-kit-run/kit-files.sha256`):**
>   - `sfg-production-v1.2.4-review-20261130.zip` · SHA256 `5492662bc2e3bc0230f5fa6064504025060e006696011566496d7ba96a162061` → `checks/audit-text-migration.cjs` (ใหม่) · `checks/migration-format.cjs` · `checks/check-text-order-reference.cjs` (เลขเอกสาร 5 กรณี) — รันตาม README ของชุดนี้
>   - baseline: `sfg-production-v1.2.1-review-20261127.zip` · SHA256 `4696065a257e063675b63d1b9d561696821263206150aad6982efcb2acebda85` (ซ้อนใน `baseline/` ของชุด v1.2.3 → v1.2.2 → v1.2.1 ที่อยู่ใน ZIP ข้างบน) → `run-review.js`
> - **โค้ดก่อนแก้:** `sfg-production-control-v1.2.4-review.zip` · SHA256 `2be9756f727fbf66b4fa94f1fb0ecfdd022d3cc7e8ef06116fb9de371c2d86bb` (= commit `c8927b3` ที่ส่งตรวจรอบก่อน) · Node.js v22.23.5

## 0. สรุป

| สิ่งที่รัน | v1.2.4 (ก่อนแก้) | v1.2.5 (หลังแก้) |
|---|---|---|
| **`audit-text-migration.cjs` — src** | ❌ exit 1 (2/4) | ✅ exit 0 (4/4) |
| **`audit-text-migration.cjs` — dist** | ❌ exit 1 (2/4) | ✅ exit 0 (4/4) |
| `migration-format.cjs` — src / dist | ✅ exit 0 / ✅ exit 0 | ✅ exit 0 / ✅ exit 0 |
| เลขเอกสาร 5 กรณี — src / dist | ✅ exit 0 / ✅ exit 0 | ✅ exit 0 / ✅ exit 0 |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ✅ exit 0 | ✅ exit 0 |
| ชุดเพิ่มของ Claude `run-regressions-r7.js` | ❌ 1 ผ่าน · 9 ไม่ผ่าน (จุดตรวจ 31/55) | ✅ 10 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 55/55) |
| ชุดทดสอบของโครงการ src + dist (`node tests/run-all.js` รวม Chromium) | — | ✅ exit 0 · รวม: PASS 22 · FAIL 0 · ERROR 0 · NOT RUN 0 |
| dist/ ตรงกับ src/ (`node tools/build.js --check`) | — | ✅ ตรงทั้ง 3 ไฟล์ |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 `audit-text-migration.cjs` รายกรณี (ค่าในประวัติ: `"000777"` = ข้อความ · `777` = ตัวเลข)
| เป้าหมาย | v1.2.4 | v1.2.5 |
|---|---|---|
| src | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **FAIL** fired=1 · หลังคำสั่ง แถว 777 → 1234 คิว 0 · หลังรีเฟรช แถว 777 → 1234 คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **FAIL** fired=1 · หลังคำสั่ง แถว 777 → 1234 คิว 0 · หลังรีเฟรช แถว 777 → 1234 คิว 0 | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 |
| dist | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **FAIL** fired=1 · หลังคำสั่ง แถว 777 → 1234 คิว 0 · หลังรีเฟรช แถว 777 → 1234 คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **FAIL** fired=1 · หลังคำสั่ง แถว 777 → 1234 คิว 0 · หลังรีเฟรช แถว 777 → 1234 คิว 0 | onEdit ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>onEdit ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ควบคุม: **PASS** fired=0 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0<br>คิว→รีเฟรช ล้ม 1 ครั้ง: **PASS** fired=1 · หลังคำสั่ง แถว "000777" → "001234" คิว 0 · หลังรีเฟรช แถว "000777" → "001234" คิว 0 |

### 0.2 ชุดเดิมของผู้ตรวจ
| ชุด | v1.2.4 | v1.2.5 |
|---|---|---|
| migration-format src | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) |
| migration-format dist | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) | ควบคุม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (["001234"] → ลองซ้ำ ["001234"], fired=1) |
| เลขเอกสาร src | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| เลขเอกสาร dist | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| baseline v1.2.1 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 |

## 1. P2 — ค่าในประวัติการแก้ไขตรงเสียศูนย์นำหน้าเมื่อตั้งรูปแบบ LOG_Changes ไม่สำเร็จ

**สาเหตุ:** บนไฟล์อัปเกรดที่คอลัมน์ข้อความของ `LOG_Changes` ยังเป็น General
- `src/Code.gs` `logSheetEdit_` เรียก `columnFormatsReady_()` แล้วเขียนต่อแม้ได้ `false`
- `src/ViewCommon.gs` `refreshAll_` เรียก `drainAuditQueueSafe_()` ต่อหลังตรวจรูปแบบไม่ผ่านเช่นกัน
- `src/Journal.gs` `drainAuditQueue_` ลบเหตุการณ์ออกจากคิวทันทีหลังเขียนแถว — แม้ Sheets แปลง `"000777"` → `777` ไปแล้ว ค่าข้อความต้นฉบับในคิวจึงหายถาวร (รีเฟรชภายหลังกู้ไม่ได้)

**ที่แก้ (หลักการ: “เขียนสำเร็จ” = เขียนลงแถวที่ตั้งรูปแบบข้อความแล้วเท่านั้น):**
- `src/Journal.gs` `appendAuditEventsOnce_` + `prepareAuditRows_` (ใหม่): ก่อนเขียนทุกครั้ง ตั้งรูปแบบคอลัมน์ตามชนิดข้อมูลให้ **แถวที่จะเขียน** (ไม่พึ่ง flag ปรับรูปแบบทั้งไฟล์) — ตั้งไม่ได้ = throw `err.auditFormat` **ก่อนเขียนสิ่งใด** → `drainAuditQueue_` จึงไม่ลบออกจากคิว และเหตุการณ์รอเขียนรอบถัดไปด้วยรหัส LOG-M เดิม · ครอบคลุมทุกคอลัมน์ข้อความ (รวม Entity ID เช่นใบสั่ง `"004567"`)
- `src/Journal.gs` `writeAuditFallback_` (ใหม่) — ทางสำรองเมื่อคิวใช้ไม่ได้จริง: เขียนทันทีด้วยรหัสเดิมตามพฤติกรรม v1.2.2 · ถ้าตั้งรูปแบบไม่ได้ด้วย (ไม่มีคิวให้รอ) **ไม่ทิ้งเหตุการณ์**: บันทึกแถว และเก็บรหัส/ค่าเดิม/ค่าใหม่ตามต้นทางครบทุกหลักในช่อง Reason (ข้อความผสม Sheets ไม่แปลง) แล้วแจ้งผู้ใช้
- `src/Code.gs` `logSheetEdit_`: ทางสำรองใช้ `writeAuditFallback_` · หลังทางสำรองเขียนแล้ว การ drain เหตุการณ์อื่นใช้แบบไม่ล้ม (ไม่แจ้งว่า “ไม่สำเร็จ” ทั้งที่เหตุการณ์นี้ถูกบันทึกแล้ว) · เพิ่มข้อความแจ้งกรณีทางสำรองลดระดับ · ข้อความเดิม (Lock ไม่ว่าง / เขียนล้ม) คงเดิม
- `src/ViewCommon.gs` `refreshAll_`: drain ไม่ขึ้นกับผลปรับรูปแบบทั้งไฟล์อีกต่อไป (ตัวเขียนรับประกันแถวของตัวเอง) · ข้อความรีเฟรชบอกสาเหตุที่ยังค้าง (`__auditDrainErr`)
- ไม่เปลี่ยน: การอ่านคิวกลับเมื่อเขียนคิวแล้วได้ error (v1.2.2) · รหัส LOG-M เดิม + ข้ามรหัสที่มีแล้ว · Log ปกติจากฟอร์ม (คำสั่งจากฟอร์มรับประกันรูปแบบทั้งไฟล์ก่อนเขียนอยู่แล้วตั้งแต่ v1.2.4) · ไฟล์ติดตั้งใหม่

**ตรวจครบทุกทาง:** เขียนทันที (onEdit) · ทางสำรอง (คิวใช้ไม่ได้ / เขียนคิวแล้วได้ error) · ทางรีเฟรช · ทางคำสั่งจากฟอร์ม — ข้อ 0.1 และ R7-G1…G10 (ข้อ 3)

## 2. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- `tests/run-all.js`: เพิ่มชุด `run-regressions-r7.js` (ตรรกะตัดสินผลเหมือนเดิม)
- ไฟล์ใหม่: `tests/run-regressions-r7.js` — 10 กรณีที่สคริปต์ของผู้ตรวจไม่บังคับ: ตั้งรูปแบบล้มต่อเนื่อง (onEdit / รีเฟรช / คำสั่งจากฟอร์ม) · ทางสำรอง 3 แบบ · หลายเหตุการณ์ · Entity ID ขึ้นต้นด้วย 0 · control · ทุก fault ตรวจว่าเกิดจริง · สภาพไฟล์เข้มกว่าชุดตรวจ (คอลัมน์ข้อความทุกคอลัมน์ของ LOG_Changes เป็น General)

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.4</summary>

```diff
diff --git a/sfg-production-control/tests/run-all.js b/sfg-production-control/tests/run-all.js
index b99f86d..80d660e 100644
--- a/sfg-production-control/tests/run-all.js
+++ b/sfg-production-control/tests/run-all.js
@@ -7,6 +7,7 @@
  *   5) ชุดเพิ่มของ Claude รอบ 4 — ลายนิ้วมือ v2 และรหัสคงที่ของประวัติการแก้ไขตรง (run-regressions-r4.js)
  *   5b) ชุดเพิ่มของ Claude รอบ 5 — เลขเอกสารที่หน้าตาเป็นตัวเลข และเลขอ้างอิงเป็นข้อความ (run-regressions-r5.js)
  *   5c) ชุดเพิ่มของ Claude รอบ 6 — ปรับรูปแบบคอลัมน์ตอนอัปเกรดเมื่อบริการผิดพลาด (run-regressions-r6.js)
+ *   5d) ชุดเพิ่มของ Claude รอบ 7 — ประวัติการแก้ไขตรงเก็บค่าข้อความครบเมื่อตั้งรูปแบบ LOG_Changes ไม่สำเร็จ (run-regressions-r7.js)
  *   6) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js, run-ui-tests-r3.js, run-ui-tests-r4.js — ต้องมี Playwright/Chromium)
  *
  * v1.2.1: ตัดสินผลจาก “การรันครั้งนี้” เท่านั้น
@@ -25,8 +26,8 @@ const OUT = path.join(__dirname, 'output');
 fs.mkdirSync(OUT, { recursive: true });
 
 const targets = [
-  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
-  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
+  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', r7: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
+  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', r7: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
 ];
 const suites = [
   { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
@@ -36,6 +37,7 @@ const suites = [
   { key: 'r4', file: 'run-regressions-r4.js', json: (l) => 'regressions-r4-' + l + '.json' },
   { key: 'r5', file: 'run-regressions-r5.js', json: (l) => 'regressions-r5-' + l + '.json' },
   { key: 'r6', file: 'run-regressions-r6.js', json: (l) => 'regressions-r6-' + l + '.json' },
+  { key: 'r7', file: 'run-regressions-r7.js', json: (l) => 'regressions-r7-' + l + '.json' },
   { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' },
   { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' },
   { key: 'ui4', file: 'run-ui-tests-r4.js', json: (l) => 'ui-r4-' + l + '.json' }
```
</details>

## 3. ชุด r7 บน v1.2.4 → v1.2.5
| กรณี | v1.2.4 | v1.2.5 |
|---|---|---|
| **R7-G1** onEdit · ตั้งรูปแบบ LOG_Changes ล้มต่อเนื่อง → ไม่เขียนแถว เก็บในคิว (LOG-M + ข้อความครบ) แจ้งผู้ใช้ · รีเฟรชขณะยังล้มก็ยังไม่เขียน · บริการกลับมา → แถวเดียว "000777" → "001234" | ❌ FAIL | ✅ PASS |
| **R7-G2** ทางรีเฟรช · เหตุการณ์อยู่ในคิวก่อน (Lock ไม่ว่าง) แล้วรีเฟรชขณะตั้งรูปแบบล้มต่อเนื่อง → ไม่เขียน ไม่ล้างคิว · รีเฟรชถัดไป → แถวเดียว ข้อความครบ | ❌ FAIL | ✅ PASS |
| **R7-G3** ทางคำสั่งจากฟอร์ม · ปรับรูปแบบทั้งไฟล์สำเร็จ แต่ตั้งรูปแบบ “แถวที่จะเขียน” ของประวัติไม่ได้ → คำสั่งธุรกิจยังสำเร็จ ประวัติไม่ถูกเขียนผิด ยังอยู่ในคิว · รีเฟรชถัดไปเขียนครบ | ❌ FAIL | ✅ PASS |
| **R7-G4** ทางสำรอง (คิวใช้ไม่ได้จริง) · ตั้งรูปแบบล้มครั้งเดียว → เขียนทันทีด้วยรหัส LOG-M เป็นข้อความครบ ไม่มีหมายเหตุลดระดับ · รีเฟรชแล้วยังแถวเดียว | ❌ FAIL | ✅ PASS |
| **R7-G5** ทางสำรอง (คิวใช้ไม่ได้จริง) · ตั้งรูปแบบล้มต่อเนื่อง → ไม่ทิ้งเหตุการณ์: บันทึก 1 แถว (LOG-M) เก็บค่าตามต้นทางครบทุกหลักในช่อง Reason และแจ้งผู้ใช้ · รีเฟรชแล้วไม่ซ้ำ | ❌ FAIL | ✅ PASS |
| **R7-G6** เขียนคิวแล้วได้ error แต่บันทึกจริง (อ่านคิวกลับได้) · ตั้งรูปแบบล้มต่อเนื่อง → ไม่ใช้ทางสำรอง ไม่เขียนแถวผิด · บริการกลับมา → แถวเดียว รหัสเดิม ข้อความครบ | ❌ FAIL | ✅ PASS |
| **R7-G7** เขียนคิวแล้วได้ error และอ่านคิวกลับไม่ได้ (ทางสำรองทำงานขณะคิวก็มีเหตุการณ์นี้) · ตั้งรูปแบบล้มต่อเนื่อง → แถวเดียว (ค่าตามต้นทางอยู่ใน Reason) · drain ภายหลังไม่เขียนซ้ำ | ❌ FAIL | ✅ PASS |
| **R7-G8** หลายเหตุการณ์ในคิว (Lock ไม่ว่าง 2 ครั้ง) · รีเฟรชขณะตั้งรูปแบบล้มต่อเนื่อง → คงอยู่ทั้งสอง · บริการกลับมา → 2 แถว รหัสเดิมทุกแถว ค่าข้อความตรงกับต้นทาง | ❌ FAIL | ✅ PASS |
| **R7-G9** รหัสข้อมูลเป็นตัวเลขขึ้นต้นด้วย 0 (ใบสั่ง "004567") · ตั้งรูปแบบล้มครั้งเดียว → Entity ID ในประวัติเป็นข้อความ "004567" ไม่ใช่ 4567 | ❌ FAIL | ✅ PASS |
| **R7-G10** ควบคุม · ไฟล์ติดตั้งใหม่ (มี flag และรูปแบบครบ) → onEdit เขียนทันที แถวเดียว ข้อความครบ ไม่มีคำเตือน | ✅ PASS | ✅ PASS |

R7-G10 (control) ผ่านทั้งสองรุ่นโดยตั้งใจ · R7-G3: จุดที่ฉีดความผิดพลาด (ตั้งรูปแบบ “แถวที่จะเขียน”) มีเฉพาะ v1.2.5 — กับ v1.2.4 fault จึงไม่ถูกฉีด (นับเป็น FAIL ไม่ใช่ PASS) และในสถานการณ์นี้ v1.2.4 เขียนแถวได้ถูกต้องเพราะปรับรูปแบบทั้งไฟล์สำเร็จก่อน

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
| รอบ 7 `run-regressions-r7.js` | ✅ 10 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 55/55) | ✅ 10 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 55/55) |
| ฟอร์ม Chromium `run-ui-tests.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| ฟอร์ม Chromium รอบ 3 `run-ui-tests-r3.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) |
| ฟอร์ม Chromium รอบ 4 `run-ui-tests-r4.js` | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง) · ตัวเลขรวม PASS ของ run-all นับเป็น “รายชุด”
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.4 = commit c8927b3)

ไม่รวม `tests/output/` และ `evidence/` · หลักฐานของ v1.2.4 ย้ายไป `evidence/history/v1.2.4/`

```
sfg-production-control/DATA_DICTIONARY.md          |   4 +-
 sfg-production-control/README.md                   |  22 +-
 sfg-production-control/TEST_CASES.md               |  29 ++-
 sfg-production-control/USER_GUIDE_TH.md            |   8 +-
 sfg-production-control/dist/Code.gs                |  78 ++++++-
 sfg-production-control/src/Code.gs                 |  12 +-
 sfg-production-control/src/Config.gs               |   2 +-
 sfg-production-control/src/Journal.gs              |  56 ++++-
 sfg-production-control/src/ViewCommon.gs           |   6 +-
 sfg-production-control/tests/run-all.js            |   6 +-
 sfg-production-control/tests/run-regressions-r7.js | 250 +++++++++++++++++++++
 sfg-production-control/tools/build.js              |   2 +-
 sfg-production-control/tools/fix-report.js         | 138 +++++++-----
 sfg-production-control/tools/test-report.js        |  13 +-
 14 files changed, 528 insertions(+), 98 deletions(-)
```

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M41) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — M40 (สร้างใบสั่ง) และ M41 (ประวัติการแก้ไขตรง) ทำบนสำเนา DEMO ที่ผู้ตรวจเตรียมได้ |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (บังคับให้บริการ Google ผิดพลาดจริงไม่ได้) |
| คิวถาวรใช้ไม่ได้ **และ** ตั้งรูปแบบไม่ได้พร้อมกัน | ออกแบบรองรับแบบลดระดับ | ไม่มีที่เก็บถาวรให้รอเขียนทีหลัง → บันทึกแถว (ไม่ทิ้งเหตุการณ์) แต่ช่อง Old/New อาจเสียศูนย์นำหน้า · ค่าตามต้นทางครบทุกหลักอยู่ในช่อง Reason และผู้ใช้ได้รับแจ้ง (R7-G5, R7-G7) |
| ประวัติที่ v1.2.4 เขียนเสียศูนย์ไปแล้ว | กู้คืนเองไม่ได้ | คิวถูกลบไปตั้งแต่ตอนเขียน · v1.2.4 ใช้เฉพาะ DEMO (ยังไม่อนุมัติใช้งานจริง) |

## 7. วิธีรันซ้ำ

```bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
for t in src dist; do
  node <review-kit-v1.2.4>/checks/audit-text-migration.cjs "$PWD" $t
  node <review-kit-v1.2.4>/checks/migration-format.cjs "$PWD" $t
  node <review-kit-v1.2.4>/checks/check-text-order-reference.cjs "$PWD" $t
done
node <review-kit-v1.2.1>/run-review.js "$PWD"
```
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
