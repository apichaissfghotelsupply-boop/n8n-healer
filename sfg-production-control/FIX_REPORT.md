# FIX REPORT — SFG Production Planning & Control v1.2.3

> แก้ต่อจาก v1.2.2 ตาม **ผลตรวจ v1.2.2** (2 จุดเรื่องเลขเอกสาร) · สร้างจากผลรันจริงในรอบนี้ด้วย `node tools/fix-report.js` · รายงานรอบก่อน: [evidence/history/](evidence/history/)

## ⚠ สถานะชุดตรวจของผู้ตรวจรอบนี้ — NOT RUN

ZIP ชุดตรวจและรายงานที่แนบกับผลตรวจ v1.2.2 **ยังไม่มาถึงเซสชันพัฒนา** (ลิงก์เป็นคลังไฟล์ของ chatgpt.com ซึ่งต้องล็อกอิน และไฟล์ยังไม่ได้ขึ้นโฟลเดอร์ 2 ใน Drive — ตรวจล่าสุดก่อนสร้างรายงานนี้)
- การแก้ทั้งสองจุดทำจาก **คำอธิบายในผลตรวจ** และพิสูจน์ด้วย `tests/run-regressions-r5.js` ที่ Claude เขียนจากคำอธิบายนั้น — **ไม่ใช่ชุดตรวจของผู้ตรวจ และไม่ใช้แทน**
- เมื่อได้รับไฟล์ จะรันชุดตรวจของผู้ตรวจกับ v1.2.3 และรายงานผลตามจริง (รวมกรณีที่ยังไม่ผ่าน)
- ชุดตรวจจริงล่าสุดที่มีในเซสชัน (`sfg-production-v1.2.1-review-20261127.zip` · SHA256 `4696065a257e063675b63d1b9d561696821263206150aad6982efcb2acebda85`) รันกับทั้ง v1.2.2 และ v1.2.3 เพื่อยืนยันว่า **ไม่มีอะไรถอยหลัง**

## 0. สรุป

| รายการ | ก่อนแก้ (v1.2.2) | หลังแก้ (v1.2.3) |
|---|---|---|
| **ชุดตรวจของผู้ตรวจรอบนี้** (แนบกับผลตรวจ v1.2.2) | ⏭ NOT RUN (ไม่ได้รับไฟล์) | ⏭ **NOT RUN** (ไม่ได้รับไฟล์) |
| ชุดตรวจจริง v1.2.1 `run-review.js` (ตรวจว่าไม่ถอยหลัง) | ✅ exit 0 · {"PASS":3,"FAIL":0,"ERROR":0} | ✅ exit 0 · {"PASS":3,"FAIL":0,"ERROR":0} |
| ชุดเลขเอกสารของ Claude `run-regressions-r5.js` (จากคำอธิบาย) | ❌ 1 ผ่าน · 5 ไม่ผ่าน (จุดตรวจ 12/20) | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 20/20) |
| ชุดทดสอบของโครงการ src + dist (`node tests/run-all.js`) | — | ✅ exit 0 · รวม: PASS 18 · FAIL 0 · ERROR 0 · NOT RUN 0 |
| dist/ ตรงกับ src/ (`node tools/build.js --check`) | — | ✅ ตรงทั้ง 3 ไฟล์ |
| **Google Sheets จริง** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

รายละเอียดชุดตรวจจริง v1.2.1 · ก่อน: `baseline-review-kit` PASS (10/10 ชุดย่อย)<br>`request-identity-followup` PASS (FP-OMITTED-VS-CLEAR PASS, CONTROL-ONE-UNCERTAIN-JOB PASS, UI-TWO-UNCERTAIN-JOBS PASS)<br>`audit-queue-ack-followup` PASS (before-write PASS, after-write PASS)<br>หลัง: `baseline-review-kit` PASS (10/10 ชุดย่อย)<br>`request-identity-followup` PASS (FP-OMITTED-VS-CLEAR PASS, CONTROL-ONE-UNCERTAIN-JOB PASS, UI-TWO-UNCERTAIN-JOBS PASS)<br>`audit-queue-ack-followup` PASS (before-write PASS, after-write PASS)

## 1. จุดที่ 1 (ควรแก้ก่อน pilot) — ตอบว่าบันทึกสำเร็จทั้งที่ใบสั่งที่สองยังไม่ได้แก้

**สาเหตุ:** ลายนิ้วมือคำขอ (v2) แปลงข้อความที่หน้าตาเป็นตัวเลขทุกแบบเป็นตัวเลข — PDN `"12345.10"` และ `"12345.1"` กลายเป็น `12345.1` เท่ากัน → คำขอแก้หมายเหตุสองใบด้วยรหัสเดิมได้ลายนิ้วมือเดียวกัน → ระบบตอบ “บันทึกครบแล้ว (กันบันทึกซ้ำ)” ให้ใบที่สองที่ยังไม่ได้แก้

**ที่แก้ (`src/Journal.gs`):** ลายนิ้วมือรูปแบบ **`v3:`**
- ข้อความตัวเลขเปลี่ยนเป็นตัวเลขเฉพาะเมื่อเป็น **รูปแบบมาตรฐาน** ของตัวเลขนั้น (`String(Number(s)) === s`) เช่น `"100"` = `100`, `"12.5"` = `12.5` — รูปแบบอื่นคงเป็นข้อความ: `"12345.10"` ≠ `"12345.1"`, `"1.0"` ≠ `"1"` (เลขเอกสารคนละเลขจึงไม่ถูกรวม)
- กติกาอื่นคงเดิม: trim · null = ค่าว่าง · ไม่ส่งฟิลด์ ≠ ส่งค่าว่าง/false · เรียงชื่อฟิลด์ · ไม่นับ requestId / cardJobId
- **ลายนิ้วมือรุ่นก่อน** (`v1:` ของ v1.2.1 และ `v2:` ของ v1.2.2 ใน Journal หรือ cache) = legacy → ไม่บันทึก ไม่ตอบสำเร็จ (เกิดได้เฉพาะคำขอที่ส่งซ้ำข้ามการอัปเกรด)

**หลักฐาน:** R5-ID1 (รหัสเดิมกับใบที่สอง → conflict ใบที่สองไม่ถูกแก้ · รหัสใหม่บันทึกได้) · R5-ID2 (เทียบลายนิ้วมือ) · ชุดตรวจจริง v1.2.1 ยังผ่าน (FP-OMITTED-VS-CLEAR, B1/B2/B3 ใน baseline)

## 2. จุดที่ 2 — เลข SO เสียศูนย์นำหน้า

**สาเหตุ:** Setup ใส่รูปแบบข้อความล้วน `@` ให้เฉพาะคอลัมน์ชนิด id / ref / time / json แต่ `Sales Order Ref` เป็นชนิด `text` → Google Sheets (และตัวจำลอง) แปลง `"001234"` เป็นตัวเลข `1234`

**ที่แก้:**
- `src/Setup.gs`: คอลัมน์ชนิด **text** เป็นรูปแบบ `@` ด้วย (เลขอ้างอิง ชื่อ หมายเหตุ เหตุผล ฯลฯ ไม่ถูกแปลงเป็นตัวเลข/วันที่/TRUE) · รวมเป็นตัวช่วยเดียว `columnFormat_` / `applyColumnFormats_`
- `src/Repo.gs`: แถวที่ระบบเพิ่มใหม่เมื่อแถวว่างหมด (`growRows_`) ได้รูปแบบคอลัมน์เดียวกัน
- `src/ActionsCore.gs` + `src/Setup.gs`: ไฟล์ที่อัปเกรดแล้ว **ยังไม่รัน Setup** → `ensureColumnFormats_()` ปรับรูปแบบทุกตารางครั้งเดียวก่อนคำสั่งแรกเขียนข้อมูล (ภายใต้ Lock · Document Property `COLUMN_FORMAT_VERSION`) — เปลี่ยนเฉพาะรูปแบบ ไม่แก้ค่าเดิม
- ข้อจำกัด: เลขที่บันทึกไว้ก่อนอัปเกรดและเสียศูนย์ไปแล้ว ระบบกู้คืนเองไม่ได้ (คู่มือให้แก้ผ่านเมนูแก้ไขใบสั่งผลิต) · ต้องทวนบนชีต DEMO จริง (M38)

**หลักฐาน:** R5-TXT1 (หลัง Setup: 001234 / 000777 เป็นข้อความ) · R5-TXT2 (ไฟล์อัปเกรดที่ยังไม่รัน Setup) · R5-TXT3 (แถวที่เพิ่มใหม่) · R5-TXT4 (control: PDN 00123)

## 3. ชุด r5 บน v1.2.2 → v1.2.3 (เขียนจากคำอธิบายของผู้ตรวจ — พิสูจน์ว่าทำซ้ำปัญหาได้และแก้แล้ว)
| กรณี | v1.2.2 | v1.2.3 |
|---|---|---|
| **R5-ID1** PDN 12345.10 กับ 12345.1 เป็นคนละใบ: ใช้รหัสคำขอเดิมแก้หมายเหตุใบที่สอง → ต้องไม่ตอบว่าสำเร็จ (conflict) · รหัสใหม่บันทึกได้ | ❌ FAIL | ✅ PASS |
| **R5-ID2** ลายนิ้วมือ: ข้อความตัวเลขรูปแบบไม่มาตรฐานไม่ถูกรวมกับตัวเลขอื่น (12345.10 ≠ 12345.1, 1.0 ≠ 1) · ตัวเลขรูปแบบมาตรฐานยังเท่ากัน (100 = "100") | ❌ FAIL | ✅ PASS |
| **R5-TXT1** หลัง Setup: ใบสั่งที่มี SO 001234 อ่านกลับได้ 001234 (ไม่เสียศูนย์นำหน้า) · แก้เป็น 000777 ก็ยังครบ | ❌ FAIL | ✅ PASS |
| **R5-TXT2** ไฟล์ที่อัปเกรดโดยยังไม่รัน Setup (คอลัมน์ข้อความยังไม่มีรูปแบบ @) → คำสั่งแรกปรับรูปแบบให้เอง · SO 001234 ไม่เสียศูนย์ | ❌ FAIL | ✅ PASS |
| **R5-TXT3** แถวที่ระบบเพิ่มใหม่ (เกินจำนวนแถวที่มีอยู่) ยังเก็บเลขอ้างอิงเป็นข้อความ | ❌ FAIL | ✅ PASS |
| **R5-TXT4** PDN ที่กรอกเองแบบตัวเลขขึ้นต้นด้วยศูนย์ (00123) และรายการ/ล็อตที่อ้างถึง ยังเป็นข้อความ (control) | ✅ PASS | ✅ PASS |

R5-TXT4 ผ่านทั้งสองรุ่นโดยตั้งใจ (control: PDN เป็นชนิด id ซึ่งมีรูปแบบข้อความอยู่แล้ว) · ข้อ “001234 ≠ 1234” ใน R5-ID2 ผ่านอยู่แล้วบน v1.2.2 เพราะรูปแบบมีศูนย์นำหน้าไม่ถูกแปลง

## 4. การเปลี่ยนไฟล์ทดสอบ (พร้อมเหตุผล)
- `tests/run-regressions-r3.js` R3-L3 และ `tests/run-regressions-r4.js` R4-F2: เดิมตรวจรูปแบบ `^v2:` ตายตัว → ตรวจกับ `FP_VERSION` ของระบบ (รุ่นปัจจุบัน = `v3`) เพราะ **ตั้งใจเปลี่ยนรุ่นรูปแบบ** · ผลทางธุรกิจที่คาดหวังเหมือนเดิม
- `tests/run-all.js`: เพิ่มชุด `run-regressions-r5.js`
- ไฟล์ใหม่: `tests/run-regressions-r5.js` (6 กรณี — เขียนจากคำอธิบายในผลตรวจ v1.2.2)
- ชุดตรวจของผู้ตรวจ: ไม่ได้แก้ไฟล์ใด (SHA256 ทุกไฟล์ก่อนรัน: `evidence/review-kit-run/kit-files.sha256`)

<details><summary>diff ของไฟล์ทดสอบเดิมที่เปลี่ยน เทียบ v1.2.2 (commit 22907e7)</summary>

```diff
diff --git a/sfg-production-control/tests/run-all.js b/sfg-production-control/tests/run-all.js
index 803c1dc..5e212d6 100644
--- a/sfg-production-control/tests/run-all.js
+++ b/sfg-production-control/tests/run-all.js
@@ -5,6 +5,7 @@
  *   3) ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2 (run-regressions-r2.js)
  *   4) ชุดเพิ่มของ Claude รอบ 3 — Request ID/ลายนิ้วมือ และคิวประวัติการแก้ไขตรง (run-regressions-r3.js)
  *   5) ชุดเพิ่มของ Claude รอบ 4 — ลายนิ้วมือ v2 และรหัสคงที่ของประวัติการแก้ไขตรง (run-regressions-r4.js)
+ *   5b) ชุดเพิ่มของ Claude รอบ 5 — เลขเอกสารที่หน้าตาเป็นตัวเลข และเลขอ้างอิงเป็นข้อความ (run-regressions-r5.js)
  *   6) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js, run-ui-tests-r3.js, run-ui-tests-r4.js — ต้องมี Playwright/Chromium)
  *
  * v1.2.1: ตัดสินผลจาก “การรันครั้งนี้” เท่านั้น
@@ -23,8 +24,8 @@ const OUT = path.join(__dirname, 'output');
 fs.mkdirSync(OUT, { recursive: true });
 
 const targets = [
-  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
-  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
+  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
+  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
 ];
 const suites = [
   { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
@@ -32,6 +33,7 @@ const suites = [
   { key: 'r2', file: 'run-regressions-r2.js', json: (l) => 'regressions-r2-' + l + '.json' },
   { key: 'r3', file: 'run-regressions-r3.js', json: (l) => 'regressions-r3-' + l + '.json' },
   { key: 'r4', file: 'run-regressions-r4.js', json: (l) => 'regressions-r4-' + l + '.json' },
+  { key: 'r5', file: 'run-regressions-r5.js', json: (l) => 'regressions-r5-' + l + '.json' },
   { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' },
   { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' },
   { key: 'ui4', file: 'run-ui-tests-r4.js', json: (l) => 'ui-r4-' + l + '.json' }
diff --git a/sfg-production-control/tests/run-regressions-r3.js b/sfg-production-control/tests/run-regressions-r3.js
index 67cd09f..ae75dd2 100644
--- a/sfg-production-control/tests/run-regressions-r3.js
+++ b/sfg-production-control/tests/run-regressions-r3.js
@@ -81,8 +81,8 @@ test('R3-L3', 'P2', 'แท็บ SYS_Requests จาก v1.2.0 (ยังไม
   const hdr2 = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
   ok(r1.ok && hdr2.indexOf('Fingerprint') >= 0, 'บันทึกได้ และมีคอลัมน์ Fingerprint กลับมา');
   const head = C.readJournal_().heads.filter((x) => x.head.requestId === 'L3')[0];
-  // v1.2.2: รูปแบบลายนิ้วมือเปลี่ยนเป็น v2 (แยก “ไม่ส่งฟิลด์” กับ “ส่งค่าว่าง”) — ผลที่คาดหวังเหมือนเดิม: มีคอลัมน์ + เก็บ SHA-256 + ส่งซ้ำได้ผลเดิม
-  ok(head && /^v2:[0-9a-f]{64}$/.test(String(head.head.fingerprint)), 'เก็บลายนิ้วมือ SHA-256 ใน Journal: ' + (head && head.head.fingerprint));
+  // รูปแบบลายนิ้วมือมีเลขรุ่น (v1.2.2 = v2, v1.2.3 = v3) — ตรวจกับรุ่นปัจจุบันของระบบ · ผลที่คาดหวังเหมือนเดิม: มีคอลัมน์ + เก็บ SHA-256 + ส่งซ้ำได้ผลเดิม
+  ok(head && new RegExp('^' + C.FP_VERSION + ':[0-9a-f]{64}$').test(String(head.head.fingerprint)), 'เก็บลายนิ้วมือ SHA-256 (' + C.FP_VERSION + ') ใน Journal: ' + (head && head.head.fingerprint));
   clearCache(C);
   const r2 = C.sfgCreateOrder(plain(p));
   ok(r2.ok && r2.duplicate === true && r2.pdnId === r1.pdnId, 'ส่งซ้ำหลังล้าง cache ได้ผลเดิม');
diff --git a/sfg-production-control/tests/run-regressions-r4.js b/sfg-production-control/tests/run-regressions-r4.js
index 8df476b..e6e752d 100644
--- a/sfg-production-control/tests/run-regressions-r4.js
+++ b/sfg-production-control/tests/run-regressions-r4.js
@@ -1,7 +1,7 @@
 /**
  * run-regressions-r4.js — ชุดเพิ่มของ Claude รอบ 4 (v1.2.2) ประกอบชุดตรวจจริงของผู้ตรวจ
  * (sfg-production-v1.2.1-review-20261127: checks/request, checks/audit) — ไม่ใช้แทนชุดของผู้ตรวจ
- *   F  ลายนิ้วมือ v2: “ไม่ส่งฟิลด์” ≠ “ส่งค่าว่าง” · ค่าที่เท่ากันจริงยังเท่ากัน · ลายนิ้วมือ v1 เก่า = legacy
+ *   F  ลายนิ้วมือ (v2 ขึ้นไป): “ไม่ส่งฟิลด์” ≠ “ส่งค่าว่าง” · ค่าที่เท่ากันจริงยังเท่ากัน · ลายนิ้วมือ v1 เก่า = legacy
  *   A  ประวัติการแก้ไขตรง: รหัสคงที่ LOG-M… ผ่านทุกทางที่เขียน · กันซ้ำด้วยรหัส แม้อ่านคิวกลับไม่ได้
  * รัน:  node tests/run-regressions-r4.js [label]      (SFG_SRC=/path/to/src เพื่อรันกับโค้ดชุดอื่น)
  */
@@ -76,7 +76,7 @@ test('R4-F2', 'P2', 'ค่าที่เท่ากันจริงยั
   eq(fp(Object.assign({}, base, { cardJobId: 'J', requestId: 'R' })), fp(base), 'ไม่นับ requestId / cardJobId');
   ok(fp(Object.assign({}, base, { soRef: undefined })) !== fp(base), 'ไม่ส่ง soRef ≠ soRef ว่าง');
   ok(fp(Object.assign({}, base, { flag: false })) !== fp(base), 'false ≠ ไม่ส่งฟิลด์');
-  ok(/^v2:[0-9a-f]{64}$/.test(fp(base)), 'รูปแบบ v2:<sha256>');
+  ok(new RegExp('^' + C.FP_VERSION + ':[0-9a-f]{64}$').test(fp(base)) && C.FP_VERSION !== 'v1', 'รูปแบบ ' + C.FP_VERSION + ':<sha256> (รุ่นปัจจุบัน ไม่ใช่ v1)');
 });
 
 test('R4-F3', 'P2', 'ลายนิ้วมือ v1 ใน Journal/cache (จาก v1.2.1) แล้วส่งรหัสเดิมซ้ำ → legacy conflict ไม่ตอบสำเร็จ ไม่บันทึกซ้ำ', () => {
```
</details>

## 5. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี `run-tests.js` | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) |
| ทำซ้ำปัญหารอบ 1 `run-regressions.js` | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) |
| ทำซ้ำปัญหารอบ 2 `run-regressions-r2.js` | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) |
| ชุดเพิ่มรอบ 3 `run-regressions-r3.js` | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) |
| ชุดเพิ่มรอบ 4 `run-regressions-r4.js` | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 26/26) | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 26/26) |
| ชุดเลขเอกสารรอบ 5 `run-regressions-r5.js` | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 20/20) | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 20/20) |
| ฟอร์ม Chromium `run-ui-tests.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| ฟอร์ม Chromium รอบ 3 `run-ui-tests-r3.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) |
| ฟอร์ม Chromium รอบ 4 `run-ui-tests-r4.js` | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด r3–r5 / ui-r3 / ui-r4 เป็นชุดที่ Claude เขียนเพิ่ม — **ไม่ใช้แทนชุดตรวจของผู้ตรวจ**

## 6. ไฟล์ที่เปลี่ยน (เทียบ v1.2.2 = commit 22907e7)

ไม่รวม `tests/output/` และ `evidence/` · หลักฐานและรายงานของ v1.2.2 ย้ายไป `evidence/history/v1.2.2/`

```
sfg-production-control/DATA_DICTIONARY.md          |  12 +-
 sfg-production-control/README.md                   |  23 ++-
 sfg-production-control/TEST_CASES.md               |  20 +-
 sfg-production-control/USER_GUIDE_TH.md            |   5 +-
 sfg-production-control/dist/Code.gs                |  79 ++++++--
 sfg-production-control/src/ActionsCore.gs          |   2 +
 sfg-production-control/src/Config.gs               |   4 +-
 sfg-production-control/src/Journal.gs              |  20 +-
 sfg-production-control/src/Repo.gs                 |  11 +-
 sfg-production-control/src/Setup.gs                |  40 +++-
 sfg-production-control/tests/run-all.js            |   6 +-
 sfg-production-control/tests/run-regressions-r3.js |   4 +-
 sfg-production-control/tests/run-regressions-r4.js |   4 +-
 sfg-production-control/tests/run-regressions-r5.js | 101 ++++++++++
 sfg-production-control/tools/build.js              |   8 +-
 sfg-production-control/tools/fix-report.js         | 224 ++++++++-------------
 sfg-production-control/tools/test-report.js        |  10 +-
 17 files changed, 380 insertions(+), 193 deletions(-)
```

## 7. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| **ชุดตรวจของผู้ตรวจที่แนบกับผลตรวจ v1.2.2** | ⏭ **NOT RUN** | ยังไม่ได้รับไฟล์ — วาง ZIP ในโฟลเดอร์ 2 หรือแนบในแชท แล้วจะรันและรายงานผลตามจริง |
| ติดตั้งและทดสอบบน Google Sheets จริง | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ · DEMO ตาม TEST_CASES.md ส่วน C (M30–M39) และ DEMO_CHECKLIST ของผู้ตรวจ |
| SO `001234` บนชีตจริง (M38) | ⏭ live NOT RUN | ตัวจำลองแปลงค่าตามกติกาของ Google Sheets · ต้องยืนยันบนชีต DEMO ทั้งไฟล์ใหม่และไฟล์อัปเกรด |
| เลขที่เสียศูนย์ไปก่อน v1.2.3 | ข้อจำกัด | ระบบกู้คืนเองไม่ได้ — แก้ผ่านเมนูแก้ไขใบสั่งผลิต |
| สองบัญชีพร้อมกันจริง | ⏭ live NOT RUN | ทดสอบด้วย interleaving ที่กำหนดลำดับและ mock lock เท่านั้น |

## 8. วิธีรันซ้ำ

```bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js                                   # exit 0/1/2/3 = ผ่าน/FAIL/ERROR/NOT RUN
node /path/to/review-kit/run-review.js "$PWD"           # ชุดตรวจของผู้ตรวจ
node tools/fix-report.js && node tools/test-report.js
```
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
