# FIX REPORT — SFG Production Planning & Control v1.2.4

> แก้ต่อจาก v1.2.3 (commit `bf713ad`) ตาม **ผลตรวจอิสระ v1.2.3 (28 พ.ย. 2026)** — 1 จุด (P2) · สร้างจากผลรันจริงในรอบนี้ด้วย `node tools/fix-report.js` · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้ (แตกใหม่จาก ZIP ทุกครั้ง · ไม่แก้ไฟล์ใดของชุดตรวจ — SHA256 ทุกไฟล์: `evidence/review-kit-run/kit-files.sha256`):**
>   - `sfg-production-v1.2.3-review-20261128.zip` · SHA256 `8c0e6bed9b352b6b25fb8fab0d35452ca4f7f28d04e4802dc42438928315838d` → `checks/migration-format.cjs`
>   - `sfg-production-v1.2.2-review-20261127.zip` (อยู่ใน `baseline/` ของ ZIP ข้างบน) · SHA256 `4da3ede277295b593b797941967e9b641879392da5a60100a093f8dce34e3db2` → เลขเอกสาร 5 กรณี `checks/check-text-order-reference.cjs`
>   - `sfg-production-v1.2.1-review-20261127.zip` (อยู่ใน `baseline/` ของชุด v1.2.2) · SHA256 `4696065a257e063675b63d1b9d561696821263206150aad6982efcb2acebda85` → baseline `run-review.js`
> - **โค้ดก่อนแก้:** `sfg-production-control-v1.2.3-review.zip` · SHA256 `4d24bcebbe2ddb3e8596a1ff7bff3f1768b488ba70539e044ff67dfd198101a4` (= commit `bf713ad`) · Node.js v22.23.5

## 0. สรุป

| สิ่งที่รัน | v1.2.3 (ก่อนแก้) | v1.2.4 (หลังแก้) |
|---|---|---|
| **`migration-format.cjs` — src** | ❌ exit 1 | ✅ exit 0 |
| **`migration-format.cjs` — dist** | ❌ exit 1 | ✅ exit 0 |
| ชุดเลขเอกสาร 5 กรณี (v1.2.2) — src / dist | ✅ exit 0 / ✅ exit 0 | ✅ exit 0 / ✅ exit 0 |
| baseline (ชุด v1.2.1: ชุด v1.2 เดิม 10 ชุดย่อย + request + audit) | ✅ exit 0 | ✅ exit 0 |
| ชุดเพิ่มของ Claude `run-regressions-r6.js` | ❌ 2 ผ่าน · 4 ไม่ผ่าน (จุดตรวจ 18/31) | ✅ 6 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 31/31) |
| ชุดทดสอบของโครงการ src + dist (`node tests/run-all.js`) | — | ✅ exit 0 · รวม: PASS 20 · FAIL 0 · ERROR 0 · NOT RUN 0 |
| dist/ ตรงกับ src/ (`node tools/build.js --check`) | — | ✅ ตรงทั้ง 3 ไฟล์ |
| **Google Sheets จริง / สองบัญชีพร้อมกัน** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา |

### 0.1 `migration-format.cjs` รายกรณี
| เป้าหมาย | v1.2.3 | v1.2.4 |
|---|---|---|
| src | ควบคุม: PASS (ครั้งแรก สำเร็จ ["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: FAIL (ครั้งแรก สำเร็จ [1234] → ลองซ้ำ [1234], fired=1) | ควบคุม: PASS (ครั้งแรก สำเร็จ ["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (ครั้งแรก สำเร็จ ["001234"] → ลองซ้ำ ["001234"], fired=1) |
| dist | ควบคุม: PASS (ครั้งแรก สำเร็จ ["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: FAIL (ครั้งแรก สำเร็จ [1234] → ลองซ้ำ [1234], fired=1) | ควบคุม: PASS (ครั้งแรก สำเร็จ ["001234"] → ลองซ้ำ ["001234"], fired=0)<br>อ่าน flag ล้ม: PASS (ครั้งแรก สำเร็จ ["001234"] → ลองซ้ำ ["001234"], fired=1) |

### 0.2 ชุดเลขเอกสาร 5 กรณี และ baseline
| ชุด | v1.2.3 | v1.2.4 |
|---|---|---|
| เลขเอกสาร src | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| เลขเอกสาร dist | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) | 5/5 ผ่าน (TWO-DISTINCT-PDNS PASS, TEXT-CONTROL PASS, SO-DECIMAL-TEXT PASS, SO-LONG-ID PASS, SO-LEADING-ZERO-STOCK-SETUP PASS) |
| baseline v1.2.1 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 | baseline-review-kit PASS 10/10 · request-identity-followup PASS 3/3 · audit-queue-ack-followup PASS 2/2 |

## 1. ข้อค้าง P2 — อัปเกรดไฟล์เดิมแล้วคำสั่งแรกอ่าน `COLUMN_FORMAT_VERSION` ไม่สำเร็จ

**สาเหตุ:** `runAction_` เรียก `ensureColumnFormats_()` ใน `try { … } catch { /* ลองใหม่ครั้งถัดไป */ }` — เมื่ออ่าน flag ล้ม การปรับรูปแบบถูกข้ามไปทั้งหมด แต่คำสั่งยังเขียนต่อ คอลัมน์ SO ที่ยังเป็น General จึงรับ `"001234"` เป็นตัวเลข `1234` และตอบว่าสร้างสำเร็จ · การปรับรูปแบบครั้งถัดไปกู้ศูนย์ที่หายไปไม่ได้ และลองซ้ำด้วยรหัสเดิมได้ผลเดิม (1234)

**ที่แก้:**
- `src/Setup.gs` `ensureColumnFormats_()`: อ่าน flag (หรือเปิด DocumentProperties) ไม่ได้ = **ไม่รู้สถานะ → ปรับรูปแบบซ้ำ** (ทำซ้ำได้ปลอดภัย) แทนการข้าม · ปรับรูปแบบไม่สำเร็จ = throw · บันทึก flag ไม่สำเร็จไม่ถือเป็นความผิดพลาด (ครั้งถัดไปปรับซ้ำ) · เพิ่ม `columnFormatsReady_()` สำหรับเส้นทางที่ไม่ใช่คำสั่งจากฟอร์ม
- `src/ActionsCore.gs` `runAction_`: ถ้ายังรับประกันรูปแบบไม่ได้ → **หยุดก่อนเขียนข้อมูลใด ๆ** (ก่อนทำคำขอค้าง ก่อน Journal ก่อนรายการธุรกิจ) และตอบ `ok:false` “ยังบันทึกไม่ได้: ระบบเตรียมรูปแบบคอลัมน์ข้อความไม่สำเร็จ … ยังไม่มีข้อมูลใดถูกบันทึก · กดบันทึกอีกครั้งได้ (ใช้รายการเดิม ไม่เกิดรายการซ้ำ)” — ลองใหม่ด้วยรหัสเดิมจึงสร้างครั้งแรกจริง ได้ใบเดียว
- `src/ViewCommon.gs` `refreshAll_`: ทำคำขอค้าง (ข้อมูลธุรกิจ) ต่อเฉพาะเมื่อรูปแบบพร้อม — ไม่พร้อมให้เลื่อนไปครั้งถัดไป (คำขอยังค้างใน Journal) พร้อมแจ้งในข้อความรีเฟรช
- `src/Code.gs` การแก้ไขตรงในชีต: เตรียมรูปแบบก่อนเขียน Log แบบ best-effort (ไม่ทิ้งประวัติเพราะรูปแบบ)
- กรณีติดตั้งใหม่ (flag มีแล้ว) ไม่ปรับรูปแบบซ้ำ · อัปเกรดปกติ (อ่าน flag ได้) ปรับครั้งเดียวเหมือนเดิม

**หลักฐาน:** `migration-format.cjs` src/dist (ข้อ 0.1) · R6-F1…F6 (ข้อ 3) · เลขเอกสาร 5 กรณีและ baseline ยังผ่าน (ข้อ 0.2)

## 2. การเปลี่ยนไฟล์ทดสอบ
- ไฟล์ของผู้ตรวจ: **ไม่ได้แก้** (รันจากที่แตกใหม่)
- `tests/run-all.js`: เพิ่มชุด `run-regressions-r6.js` (ตรรกะตัดสินผลเหมือนเดิม)
- ไฟล์ใหม่: `tests/run-regressions-r6.js` — 6 กรณีที่สคริปต์ของผู้ตรวจไม่บังคับ: ปรับรูปแบบไม่สำเร็จ, เปิด Properties ไม่ได้, บันทึก flag ไม่ได้, รีเฟรชระหว่างรูปแบบไม่พร้อม, ไฟล์ใหม่ไม่ปรับซ้ำ · ทุก fault ตรวจว่าเกิดจริง

<details><summary>diff ของ tests/run-all.js เทียบ v1.2.3</summary>

```diff
diff --git a/sfg-production-control/tests/run-all.js b/sfg-production-control/tests/run-all.js
index 5e212d6..b99f86d 100644
--- a/sfg-production-control/tests/run-all.js
+++ b/sfg-production-control/tests/run-all.js
@@ -6,6 +6,7 @@
  *   4) ชุดเพิ่มของ Claude รอบ 3 — Request ID/ลายนิ้วมือ และคิวประวัติการแก้ไขตรง (run-regressions-r3.js)
  *   5) ชุดเพิ่มของ Claude รอบ 4 — ลายนิ้วมือ v2 และรหัสคงที่ของประวัติการแก้ไขตรง (run-regressions-r4.js)
  *   5b) ชุดเพิ่มของ Claude รอบ 5 — เลขเอกสารที่หน้าตาเป็นตัวเลข และเลขอ้างอิงเป็นข้อความ (run-regressions-r5.js)
+ *   5c) ชุดเพิ่มของ Claude รอบ 6 — ปรับรูปแบบคอลัมน์ตอนอัปเกรดเมื่อบริการผิดพลาด (run-regressions-r6.js)
  *   6) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js, run-ui-tests-r3.js, run-ui-tests-r4.js — ต้องมี Playwright/Chromium)
  *
  * v1.2.1: ตัดสินผลจาก “การรันครั้งนี้” เท่านั้น
@@ -24,8 +25,8 @@ const OUT = path.join(__dirname, 'output');
 fs.mkdirSync(OUT, { recursive: true });
 
 const targets = [
-  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
-  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
+  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', r5: 'after', r6: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
+  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', r5: 'dist', r6: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
 ];
 const suites = [
   { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
@@ -34,6 +35,7 @@ const suites = [
   { key: 'r3', file: 'run-regressions-r3.js', json: (l) => 'regressions-r3-' + l + '.json' },
   { key: 'r4', file: 'run-regressions-r4.js', json: (l) => 'regressions-r4-' + l + '.json' },
   { key: 'r5', file: 'run-regressions-r5.js', json: (l) => 'regressions-r5-' + l + '.json' },
+  { key: 'r6', file: 'run-regressions-r6.js', json: (l) => 'regressions-r6-' + l + '.json' },
   { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' },
   { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' },
   { key: 'ui4', file: 'run-ui-tests-r4.js', json: (l) => 'ui-r4-' + l + '.json' }
```
</details>

## 3. ชุด r6 บน v1.2.3 → v1.2.4
| กรณี | v1.2.3 | v1.2.4 |
|---|---|---|
| **R6-F1** อ่าน flag ไม่ได้หนึ่งครั้ง → ปรับรูปแบบซ้ำ · สร้างใบสั่งได้ SO "001234" · ลองซ้ำรหัสเดิม = ใบเดียว | ❌ FAIL | ✅ PASS |
| **R6-F2** เปิด DocumentProperties ไม่ได้หนึ่งครั้ง → ยังปรับรูปแบบและเก็บ SO "001234" | ❌ FAIL | ✅ PASS |
| **R6-F3** ปรับรูปแบบคอลัมน์ไม่สำเร็จ → หยุดก่อนมีรายการธุรกิจ แจ้งผู้ใช้ · ลองใหม่ด้วยรหัสเดิม = ใบเดียว SO "001234" | ❌ FAIL | ✅ PASS |
| **R6-F4** บันทึก flag ไม่สำเร็จ → ใบสั่งยังถูกต้อง · คำสั่งถัดไปปรับรูปแบบซ้ำแล้วตั้ง flag ได้ | ✅ PASS | ✅ PASS |
| **R6-F5** รีเฟรชบนไฟล์ที่ปรับรูปแบบไม่สำเร็จ → เลื่อนการทำคำขอค้างออกไป (ยังค้างใน Journal) · คำสั่งถัดไปทำให้ครบด้วย SO "001234" | ❌ FAIL | ✅ PASS |
| **R6-F6** ไฟล์ติดตั้งใหม่ (มี flag แล้ว): คำสั่งปกติไม่ปรับรูปแบบซ้ำ | ✅ PASS | ✅ PASS |

R6-F4 และ R6-F6 ผ่านทั้งสองรุ่นโดยตั้งใจ (F4: v1.2.3 ปรับรูปแบบเสร็จก่อนบันทึก flag ล้ม · F6: control ไฟล์ติดตั้งใหม่)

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
| ฟอร์ม Chromium `run-ui-tests.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| ฟอร์ม Chromium รอบ 3 `run-ui-tests-r3.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) |
| ฟอร์ม Chromium รอบ 4 `run-ui-tests-r4.js` | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด UI รันด้วย Chromium ของเครื่องพัฒนา — เครื่องที่ไม่มีไฟล์เบราว์เซอร์จะได้ NOT RUN (exit 3) ไม่ใช่ PASS

## 5. ไฟล์ที่เปลี่ยน (เทียบ v1.2.3 = commit bf713ad)

ไม่รวม `tests/output/` และ `evidence/` · หลักฐานของ v1.2.3 ย้ายไป `evidence/history/v1.2.3/`

```
sfg-production-control/DATA_DICTIONARY.md          |   4 +-
 sfg-production-control/README.md                   |  21 ++-
 sfg-production-control/TEST_CASES.md               |  23 ++-
 sfg-production-control/USER_GUIDE_TH.md            |   5 +-
 sfg-production-control/dist/Code.gs                |  42 +++--
 sfg-production-control/src/ActionsCore.gs          |   7 +-
 sfg-production-control/src/Code.gs                 |   1 +
 sfg-production-control/src/Config.gs               |   2 +-
 sfg-production-control/src/Setup.gs                |  19 +-
 sfg-production-control/src/ViewCommon.gs           |  11 +-
 sfg-production-control/tests/run-all.js            |   6 +-
 sfg-production-control/tests/run-regressions-r6.js | 140 ++++++++++++++
 sfg-production-control/tools/build.js              |   2 +-
 sfg-production-control/tools/fix-report.js         | 204 +++++++++++----------
 sfg-production-control/tools/test-report.js        |  16 +-
 15 files changed, 365 insertions(+), 138 deletions(-)
```

## 6. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| Google Sheets จริง (DEMO M30–M40) และสองบัญชีพร้อมกัน (M35) | ⏭ **NOT RUN** | ไม่มีสิทธิ์ในเซสชันนี้ — ชีต DEMO ที่ผู้ตรวจเตรียมไว้ใช้ทดสอบได้ |
| บริการ Properties / setNumberFormat ผิดพลาดบน Google จริง | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (บังคับให้บริการ Google ผิดพลาดจริงไม่ได้) |
| ไฟล์อัปเกรดที่คอลัมน์ข้อความยังไม่เป็น `@` | ออกแบบรองรับ | คำสั่งแรกปรับรูปแบบ (หรือหยุดก่อนเขียน) · ค่าที่เสียศูนย์ไปก่อนอัปเกรดต้องแก้เอง |

## 7. วิธีรันซ้ำ

```bash
cd sfg-production-control
node tools/build.js --check
node tests/run-all.js
node <review-kit-v1.2.3>/checks/migration-format.cjs "$PWD" src && node <review-kit-v1.2.3>/checks/migration-format.cjs "$PWD" dist
node <review-kit-v1.2.2>/checks/check-text-order-reference.cjs "$PWD" src && node <review-kit-v1.2.2>/checks/check-text-order-reference.cjs "$PWD" dist
node <review-kit-v1.2.1>/run-review.js "$PWD"
```
ขั้นตอนเก็บหลักฐานอยู่ใน [evidence/README.md](evidence/README.md)
