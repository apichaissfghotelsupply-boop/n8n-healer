# FIX REPORT — SFG Production Planning & Control v1.2.2

> แก้ต่อจาก v1.2.1 ตาม **ผลตรวจ v1.2.1 รอบใหม่** (3 กรณีในสองกลุ่มเดิม) · สร้างจากผลรันจริงในรอบนี้ด้วย `node tools/fix-report.js` · รายงานรอบก่อน: [evidence/history/](evidence/history/)
>
> - **ชุดตรวจที่ใช้:** `sfg-production-v1.2.1-review-20261127.zip` · SHA256 `4696065a257e063675b63d1b9d561696821263206150aad6982efcb2acebda85` · แตกใหม่จาก ZIP ทุกครั้งก่อนรัน · **ไม่ได้แก้ไฟล์ใดของชุดตรวจ** (SHA256 ทุกไฟล์ก่อนรัน: `evidence/review-kit-run/kit-files.sha256`)
> - **path ที่รัน:** `/tmp/claude-0/-home-user-n8n-healer/6bfa1916-20b2-5d18-a8c7-5042386b3209/scratchpad/final122/kit-after/sfg-production-v1.2.1-review-20261127/run-review.js`
> - **โค้ดฐาน (ก่อนแก้):** `sfg-production-control-v1.2.1-review.zip` · SHA256 `604766e3e61804bd4668a8322c1961dbde1f550ab707e25d95cf4fa701b6e609` (= commit `b1cb0d9`)
> - **รันเมื่อ:** หลังแก้ 2026-11-27T06:40:22.708Z · ก่อนแก้ 2026-11-27T06:40:27.484Z · Node.js v22.23.5
> - ผลดิบ: `evidence/review-kit-run/after-v1.2.2/` และ `before-v1.2.1/` (latest-review-results.json + stdout + exit code + SHA256 ของโค้ดที่ถูกทดสอบ)

## 0. สรุป

| รายการ | ก่อนแก้ (v1.2.1) | หลังแก้ (v1.2.2) |
|---|---|---|
| **ชุดตรวจ v1.2.1 `run-review.js`** | ❌ exit 1 · {"PASS":1,"FAIL":2,"ERROR":0} | ✅ exit 0 · {"PASS":3,"FAIL":0,"ERROR":0} |
| ชุดทดสอบของโครงการ src + dist (`node tests/run-all.js`) | — | ✅ exit 0 · รวม: PASS 16 · FAIL 0 · ERROR 0 · NOT RUN 0 |
| ชุดเพิ่มของ Claude รอบ 4 (`run-regressions-r4.js`) | ❌ 0 ผ่าน · 7 ไม่ผ่าน (จุดตรวจ 14/26) | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 26/26) |
| dist/ ตรงกับ src/ (`node tools/build.js --check`) | — | ✅ ตรงทั้ง 3 ไฟล์ |
| ฟอร์มใน Chromium (Playwright) | — | รันได้ในเซสชันนี้ (ข้อ 6) — ชุดตรวจของผู้ตรวจไม่รวม Chromium (`chromiumIncluded: false`) และทดสอบ Sidebar ด้วย Node VM แทน |
| **Google Sheets จริง** | ⏭ NOT RUN | ⏭ **NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา (`liveGoogleSheetsTested: false`) |

## 1. ชุดตรวจ v1.2.1 ของผู้ตรวจ — ก่อน → หลัง (รันใหม่ทั้งคู่ในรอบนี้ ด้วยชุดตรวจเดียวกัน)

| ชุด | ก่อนแก้ v1.2.1 | หลังแก้ v1.2.2 |
|---|---|---|
| `baseline-review-kit` | ✅ PASS (exit 0) | ✅ PASS (exit 0) |
| `request-identity-followup` | ❌ FAIL (exit 1) | ✅ PASS (exit 0) |
| `audit-queue-ack-followup` | ❌ FAIL (exit 1) | ✅ PASS (exit 0) |

### 1.1 baseline (ชุด v1.2 เดิม 10 ชุดย่อย — ต้องรักษาไว้)
| ชุดย่อย | ก่อนแก้ | หลังแก้ |
|---|---|---|
| `original-quantity` | ✅ exit 0 | ✅ exit 0 |
| `original-runtime` | ✅ exit 0 | ✅ exit 0 |
| `original-schedule` | ✅ exit 0 | ✅ exit 0 |
| `v11-followup-quantity` | ✅ exit 0 | ✅ exit 0 |
| `v11-commit-failure` | ✅ exit 0 | ✅ exit 0 |
| `v11-overlap-break` | ✅ exit 0 | ✅ exit 0 |
| `v12-journal` | ✅ exit 0 | ✅ exit 0 |
| `v12-manual-audit` | ✅ exit 0 | ✅ exit 0 |
| `v12-audit-interleaving` | ✅ exit 0 | ✅ exit 0 |
| `v12-readiness-controls` | ✅ exit 0 | ✅ exit 0 |

### 1.2 request-identity-followup รายกรณี
| กรณี | ก่อนแก้ | หลังแก้ |
|---|---|---|
| **FP-OMITTED-VS-CLEAR** (P2) | ❌ FAIL · ครั้งที่สอง: duplicate (ok:true) · SO หลังคำขอนั้น = "SO-KEEP" · คำขอใหม่ล้างแล้ว = "" · fingerprint เท่ากัน = true | ✅ PASS · ครั้งที่สอง: conflict · SO หลังคำขอนั้น = "SO-KEEP" · คำขอใหม่ล้างแล้ว = "" · fingerprint เท่ากัน = false |
| **CONTROL-ONE-UNCERTAIN-JOB** | ✅ PASS · A = 10 · B = 7 · กลับ A ใช้รหัสเดิม = true · คำตอบหายที่คำขอ #[1] | ✅ PASS · A = 10 · B = 7 · กลับ A ใช้รหัสเดิม = true · คำตอบหายที่คำขอ #[1] |
| **UI-TWO-UNCERTAIN-JOBS** (P1) | ❌ FAIL · A = 20 · B = 7 · กลับ A ใช้รหัสเดิม = false · คำตอบหายที่คำขอ #[1,2] | ✅ PASS · A = 10 · B = 7 · กลับ A ใช้รหัสเดิม = true · คำตอบหายที่คำขอ #[1,2] |

ก่อนกดบันทึกทุกครั้ง (หลังแก้) ปุ่ม submit `disabled=false`, `busy=false`, `readyJob=true` ทั้ง 3 ครั้ง — ไม่ได้แก้ด้วยการปิดปุ่ม และไม่ต้องปรับ interaction adapter ของผู้ตรวจ

### 1.3 audit-queue-ack-followup รายกรณี
| กรณี | จุดตรวจ | ก่อนแก้ | หลังแก้ |
|---|---|---|---|
| **before-write** (✅ PASS) | Fault was injected | ✅ true | ✅ true |
|  | Refresh/drain succeeds | ✅ true | ✅ true |
|  | Business edit retained | ✅ "Audit queue before-write acknowledgement" | ✅ "Audit queue before-write acknowledgement" |
|  | Exactly one audit record for one edit | ✅ 1 | ✅ 1 |
|  | Queue has no unprocessed events | ✅ 0 | ✅ 0 |
| | รหัส Log ที่ได้ | ["LOG-000007"] | ["LOG-MMWYM3VN034EE7D"] |
| **after-write** (✅ PASS) | Fault was injected | ✅ true | ✅ true |
|  | Refresh/drain succeeds | ✅ true | ✅ true |
|  | Business edit retained | ✅ "Audit queue after-write acknowledgement" | ✅ "Audit queue after-write acknowledgement" |
|  | Exactly one audit record for one edit | ❌ 2 | ✅ 1 |
|  | Queue has no unprocessed events | ✅ 0 | ✅ 0 |
|  | Event existed durably before thrown acknowledgement | ✅ true | ✅ true |
| | รหัส Log ที่ได้ | ["LOG-000007","LOG-MMWYM3Z8J133624"] | ["LOG-MMWYM3VOW88A1B1"] |

## 2. กรณี 1 (P1) — Sidebar จำคำขอไม่แน่นอนได้เพียงรายการเดียว

**สาเหตุ:** `S.unsure` มีช่องเดียว — คำขอไม่แน่นอนของงาน B เขียนทับของงาน A · กลับไป A `syncRid()` ไม่เจอรายการของ A จึงออกรหัสใหม่ → ยอด A = 20

**ที่แก้ (`src/Sidebar.html`):** เลือกแนว **เก็บแยกตามบริบท** (ไม่ใช่ block-until-resolved) — ผู้ใช้ทำงานอื่นต่อได้ และไม่มีรายการใดถูกลืม
- `S.pend` = รายการที่ยังไม่แน่นอนแยกตามบริบท `ctxKey(mode, jobId)` · `S.unsure` = รายการของบริบทที่เปิดอยู่ (ตั้งใน `syncRid()`)
- `markUnsure(sub, message, at)` บันทึกตามบริบทของคำขอนั้น (`at` จับไว้ตอนกดบันทึก / ตอนลองซ้ำใช้บริบทของรายการเดิม) — ไม่แตะรายการของงานอื่น
- `syncRid()`: กลับไปบริบทที่มีรายการค้าง → ได้ **รหัสเดิม** คืนเสมอ · ไม่มี → รหัสใหม่เมื่อเปลี่ยนบริบท (เหมือนเดิม)
- `resolvePending(rid)`: ได้ผลแน่นอนของรหัสนั้น (สำเร็จ / ซ้ำ / conflict) → ลบเฉพาะรายการของรหัสนั้น · `บันทึกเป็นรายการใหม่` + ยืนยัน → ลบรายการของบริบทนั้นแล้วออกรหัสใหม่ (ต้องยืนยันเหมือนเดิม)
- **ทาง resolve จริง:** แถบเตือน `#pendNote` “ยังมีรายการที่ยังไม่ทราบผล N รายการ” พร้อมลิงก์ชื่องาน → กดแล้วกลับไปงานนั้น เห็นกรอบเหลืองเดิมและปุ่ม **ลองบันทึกรายการเดิมซ้ำ** · หลังสะสางครบ งานถัดไปได้รหัสใหม่ตามปกติ (ปุ่มไม่ถูกปิด)
- ข้อจำกัดที่คงอยู่ (เอกสารแล้ว): ความจำอยู่ในแผงที่เปิดอยู่ — ปิดแผงแล้วจะลืม · คู่มือให้ดูยอดล่าสุดบนการ์ดงานก่อนกรอกยอดเดิมใหม่

**หลักฐาน:** ชุดตรวจ `UI-TWO-UNCERTAIN-JOBS` ✅ (A = 10, B = 7, กลับ A ใช้รหัสเดิม) · `CONTROL-ONE-UNCERTAIN-JOB` ✅ · Chromium `run-ui-tests-r4.js` U4/U5 (แถบเตือน, ลิงก์, ลองซ้ำ B, งานถัดไปได้รหัสใหม่) · U1–U3 รอบ 3 ยังผ่าน

## 3. กรณี 2 (P2) — fingerprint ไม่แยก “ไม่ส่งฟิลด์” กับ “สั่งล้างค่า”

**สาเหตุ:** `canonical_()` รุ่น v1 ทิ้งค่าว่าง/null/false ทั้งระบบ → `sfgUpdateOrder` ที่ไม่ส่ง `soRef` (คงเดิม) กับส่ง `soRef:''` (ล้างค่า) ได้ลายนิ้วมือเดียวกัน → รหัสเดิมตอบ duplicate แทน conflict

**ที่แก้ (`src/Journal.gs`):** ลายนิ้วมือรูปแบบ **`v2:`** — เก็บ “การมีฟิลด์” ไว้ทุกฟิลด์ (ไม่เดาความหมายรายฟิลด์ เพราะหลายคำสั่งใช้ `p.x !== undefined` แยกเจตนา)
- ไม่ส่งฟิลด์ = ไม่มีในลายนิ้วมือ · ค่าว่าง `''` / `null` / ช่องว่างล้วน = ค่าว่างที่ “มีฟิลด์” · `false` คงเป็น false · `{}` / `[]` คงไว้
- normalize ที่เท่ากันจริงคงเดิม: trim · ข้อความตัวเลขล้วน (ไม่มีศูนย์นำหน้า) = ตัวเลข · เรียงชื่อฟิลด์ · ไม่นับ `requestId` / `cardJobId`
- **ลายนิ้วมือเก่า:** `requestMatch_` — รุ่นไม่ตรงกัน (เช่น `v1:` จาก v1.2.1 ใน Journal หรือ cache) = **legacy** → ไม่บันทึก ไม่ตอบสำเร็จ แจ้ง “ยืนยันไม่ได้ว่าเป็นข้อมูลชุดเดียวกัน” (เกิดได้เฉพาะคำขอที่ค้าง/ส่งซ้ำข้ามการอัปเกรด) · แถวที่ไม่มีลายนิ้วมือ = legacy เหมือนเดิม
- ผลข้างเคียงที่ตั้งใจ (ปลอดภัย): เจตนาเดียวกันที่ส่ง “ไม่มีฟิลด์” ครั้งหนึ่งและ “ค่าว่าง” อีกครั้งด้วยรหัสเดิม จะได้ conflict (ไม่บันทึก) แทน duplicate — ฟอร์มส่งชุดฟิลด์เดิมทุกครั้งจึงไม่เกิดในการใช้งานปกติ

**หลักฐาน:** ชุดตรวจ `FP-OMITTED-VS-CLEAR` ✅ (conflict · SO คง `SO-KEEP` · positive control รหัสใหม่ล้างได้) · R4-F1/F2/F3 · R3-N1 (normalize เดิม) ยังผ่าน · B1/B2/B3 ใน baseline ยังผ่าน

## 4. กรณี 3 (P2) — audit queue acknowledgement error ทำให้ Log ซ้ำ

**สาเหตุ:** `setProperties` บันทึกเหตุการณ์แล้วโยน error → `logSheetEdit_` ถือว่าคิวล้ม → ทางสำรอง `flushLog_` ผ่าน `takeLogRows_` เปลี่ยนรหัส `LOG-M…` เป็น `LOG-0000xx` → `drainAuditQueue_` เห็นรหัสเดิมในคิวยังไม่มีใน Log จึงเขียนอีกแถว

**ที่แก้ (กันซ้ำสองชั้น):**
1. `src/Code.gs` — เขียนคิวแล้วได้ error → `auditEventQueued_(logId)` อ่านคิวจริงกลับมาตรวจ ถ้าเหตุการณ์อยู่ในคิวแล้ว = ถือว่าเข้าคิวสำเร็จ (ไม่ใช้ทางสำรอง)
2. `src/Journal.gs` — `appendAuditEventsOnce_(events)` ตัวเขียนเดียวที่ใช้ทั้งทาง drain และทางสำรอง: เขียนด้วย **รหัส LOG-M… ของเหตุการณ์เอง** และข้ามรหัสที่มีใน LOG_Changes แล้ว (ต้องถือ Lock) → แม้อ่านคิวกลับไม่ได้และทางสำรองทำงานซ้อนกับ drain ก็ได้แถวเดียว
3. `src/Repo.gs` — `takeLogRows_` ออกรหัส LOG- ใหม่เฉพาะแถวที่ยังไม่มีรหัส (Log ปกติเหมือนเดิม · แถวที่มีรหัสคงที่ใช้รหัสเดิม)

**หลักฐาน:** ชุดตรวจ before-write ✅ / after-write ✅ (fault เกิดจริง · เหตุการณ์อยู่ในคิวก่อน error · 1 แถว · คิวว่าง · รหัส LOG-M) · R4-A1 (อ่านคิวกลับไม่ได้ → ทางสำรอง + drain = 1 แถว) · R4-A2/A3/A4 · interleaving 8/8 และ lock-audit ใน baseline ยังผ่าน

## 5. การเปลี่ยนไฟล์ทดสอบ (พร้อมเหตุผล)

- **ชุดตรวจของผู้ตรวจ: ไม่ได้แก้ไฟล์ใดเลย** · ไม่ต้องใช้ resolve-first adapter เพราะเลือกแนวเก็บแยกตามบริบท (ปุ่ม B กดได้ตามปกติ — ดูข้อ 1.2)
- `tests/run-regressions-r3.js` R3-L3: รูปแบบลายนิ้วมือที่คาดหวัง `^v1:` → `^v2:` เพราะ **ตั้งใจเปลี่ยนรุ่นรูปแบบ** · ผลทางธุรกิจที่คาดหวังเหมือนเดิม (เพิ่มคอลัมน์เอง · เก็บ SHA-256 · ส่งซ้ำได้ผลเดิม)
- `tests/run-all.js`: เพิ่มชุด `run-regressions-r4.js` และ `run-ui-tests-r4.js` (ตรรกะตัดสินผลเหมือนเดิม)
- ไฟล์ใหม่: `tests/run-regressions-r4.js` (7 กรณี) · `tests/run-ui-tests-r4.js` (U4, U5) — ทุก fault ตรวจว่าเกิดจริง (`fired / persisted`)

<details><summary>diff ของไฟล์ทดสอบเดิมที่เปลี่ยน เทียบ v1.2.1 (commit b1cb0d9)</summary>

```diff
diff --git a/sfg-production-control/tests/run-all.js b/sfg-production-control/tests/run-all.js
index 6158a68..803c1dc 100644
--- a/sfg-production-control/tests/run-all.js
+++ b/sfg-production-control/tests/run-all.js
@@ -4,7 +4,8 @@
  *   2) ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 1 (run-regressions.js)
  *   3) ชุดทำซ้ำปัญหาจากรายงานตรวจรอบ 2 (run-regressions-r2.js)
  *   4) ชุดเพิ่มของ Claude รอบ 3 — Request ID/ลายนิ้วมือ และคิวประวัติการแก้ไขตรง (run-regressions-r3.js)
- *   5) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js และ run-ui-tests-r3.js — ต้องมี Playwright/Chromium)
+ *   5) ชุดเพิ่มของ Claude รอบ 4 — ลายนิ้วมือ v2 และรหัสคงที่ของประวัติการแก้ไขตรง (run-regressions-r4.js)
+ *   6) ชุดทดสอบฟอร์มในเบราว์เซอร์ (run-ui-tests.js, run-ui-tests-r3.js, run-ui-tests-r4.js — ต้องมี Playwright/Chromium)
  *
  * v1.2.1: ตัดสินผลจาก “การรันครั้งนี้” เท่านั้น
  *   - ลบไฟล์ JSON ผลลัพธ์ของชุดนั้นก่อนรันทุกครั้ง แล้วอ่านเฉพาะไฟล์ที่ถูกเขียนใหม่ (runAt หลังเวลาเริ่ม)
@@ -22,16 +23,18 @@ const OUT = path.join(__dirname, 'output');
 fs.mkdirSync(OUT, { recursive: true });
 
 const targets = [
-  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', ui: 'after', ui3: 'after' } },
-  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', ui: 'dist', ui3: 'dist' } }
+  { name: 'src', dir: path.join(ROOT, 'src'), labels: { tests: '', reg: 'after', r2: 'after', r3: 'after', r4: 'after', ui: 'after', ui3: 'after', ui4: 'after' } },
+  { name: 'dist', dir: path.join(ROOT, 'dist'), labels: { tests: 'dist', reg: 'dist', r2: 'dist', r3: 'dist', r4: 'dist', ui: 'dist', ui3: 'dist', ui4: 'dist' } }
 ];
 const suites = [
   { key: 'tests', file: 'run-tests.js', json: (l) => 'test-results' + (l ? '-' + l : '') + '.json' },
   { key: 'reg', file: 'run-regressions.js', json: (l) => 'regressions-' + l + '.json' },
   { key: 'r2', file: 'run-regressions-r2.js', json: (l) => 'regressions-r2-' + l + '.json' },
   { key: 'r3', file: 'run-regressions-r3.js', json: (l) => 'regressions-r3-' + l + '.json' },
+  { key: 'r4', file: 'run-regressions-r4.js', json: (l) => 'regressions-r4-' + l + '.json' },
   { key: 'ui', file: 'run-ui-tests.js', json: (l) => 'ui-' + l + '.json' },
-  { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' }
+  { key: 'ui3', file: 'run-ui-tests-r3.js', json: (l) => 'ui-r3-' + l + '.json' },
+  { key: 'ui4', file: 'run-ui-tests-r4.js', json: (l) => 'ui-r4-' + l + '.json' }
 ];
 
 function verdict(r, sum, fresh) {
diff --git a/sfg-production-control/tests/run-regressions-r3.js b/sfg-production-control/tests/run-regressions-r3.js
index 0c150d9..67cd09f 100644
--- a/sfg-production-control/tests/run-regressions-r3.js
+++ b/sfg-production-control/tests/run-regressions-r3.js
@@ -81,7 +81,8 @@ test('R3-L3', 'P2', 'แท็บ SYS_Requests จาก v1.2.0 (ยังไม
   const hdr2 = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
   ok(r1.ok && hdr2.indexOf('Fingerprint') >= 0, 'บันทึกได้ และมีคอลัมน์ Fingerprint กลับมา');
   const head = C.readJournal_().heads.filter((x) => x.head.requestId === 'L3')[0];
-  ok(head && /^v1:[0-9a-f]{64}$/.test(String(head.head.fingerprint)), 'เก็บลายนิ้วมือ SHA-256 ใน Journal: ' + (head && head.head.fingerprint));
+  // v1.2.2: รูปแบบลายนิ้วมือเปลี่ยนเป็น v2 (แยก “ไม่ส่งฟิลด์” กับ “ส่งค่าว่าง”) — ผลที่คาดหวังเหมือนเดิม: มีคอลัมน์ + เก็บ SHA-256 + ส่งซ้ำได้ผลเดิม
+  ok(head && /^v2:[0-9a-f]{64}$/.test(String(head.head.fingerprint)), 'เก็บลายนิ้วมือ SHA-256 ใน Journal: ' + (head && head.head.fingerprint));
   clearCache(C);
   const r2 = C.sfgCreateOrder(plain(p));
   ok(r2.ok && r2.duplicate === true && r2.pdnId === r1.pdnId, 'ส่งซ้ำหลังล้าง cache ได้ผลเดิม');
```
</details>

## 6. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี `run-tests.js` | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) |
| ทำซ้ำปัญหารอบ 1 `run-regressions.js` | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) |
| ทำซ้ำปัญหารอบ 2 `run-regressions-r2.js` | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) |
| ชุดเพิ่มรอบ 3 `run-regressions-r3.js` | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) |
| ชุดเพิ่มรอบ 4 `run-regressions-r4.js` | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 26/26) | ✅ 7 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 26/26) |
| ฟอร์ม Chromium `run-ui-tests.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| ฟอร์ม Chromium รอบ 3 `run-ui-tests-r3.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) |
| ฟอร์ม Chromium รอบ 4 `run-ui-tests-r4.js` (หลายงานไม่แน่นอน) | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) | ✅ 2 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 15/15) |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด r3/r4/ui-r3/ui-r4 เป็นชุดที่ Claude เขียนเพิ่ม — **ไม่ใช้แทนชุดตรวจของผู้ตรวจ** (ผลชุดตรวจอยู่ในข้อ 1)
- Chromium รันได้จริงในเซสชันนี้ (Sidebar.html จริงกับ `google.script.run` จำลอง ไม่ใช่ iframe ของ Google)

### 6.1 ชุด r4 บน v1.2.1 (พิสูจน์ว่าชุดจับปัญหาได้จริง)
| กรณี | v1.2.1 | v1.2.2 |
|---|---|---|
| **R4-F1** แก้ใบสั่งผลิต: ไม่ส่ง soRef (คงเดิม) กับ soRef ว่าง (ล้างค่า) ด้วยรหัสเดิม → conflict ไม่ล้างค่า · รหัสใหม่ล้างค่าได้ | ❌ FAIL | ✅ PASS |
| **R4-F2** ค่าที่เท่ากันจริงยังได้ผลเดิม: null = ค่าว่าง · ช่องว่างล้วน = ค่าว่าง · ตัวเลขในรูปข้อความ = ตัวเลข · สลับลำดับฟิลด์ | ❌ FAIL | ✅ PASS |
| **R4-F3** ลายนิ้วมือ v1 ใน Journal/cache (จาก v1.2.1) แล้วส่งรหัสเดิมซ้ำ → legacy conflict ไม่ตอบสำเร็จ ไม่บันทึกซ้ำ | ❌ FAIL | ✅ PASS |
| **R4-A1** เขียนคิวสำเร็จแต่ตอบ error และอ่านคิวกลับไม่ได้ (ต้องใช้ทางสำรอง) → ทางสำรองใช้รหัส LOG-M เดิม · drain ไม่เขียนซ้ำ · มี 1 แถว | ❌ FAIL | ✅ PASS |
| **R4-A2** เขียนคิวสำเร็จแต่ตอบ error (อ่านคิวกลับได้) → ไม่ใช้ทางสำรอง · มี 1 แถว รหัส LOG-M เดิม | ❌ FAIL | ✅ PASS |
| **R4-A3** คิวใช้ไม่ได้เลย (error ก่อนบันทึก) → ทางสำรองใต้ Lock ใช้รหัส LOG-M เดิม (ไม่เปลี่ยนเป็น LOG-0000xx) | ❌ FAIL | ✅ PASS |
| **R4-A4** Log ปกติที่ยังไม่มีรหัสยังได้รหัส LOG- ตามลำดับ · แถวที่มีรหัสคงที่อยู่แล้วใช้รหัสเดิม | ❌ FAIL | ✅ PASS |

## 7. ไฟล์ที่เปลี่ยน (เทียบ v1.2.1 = commit b1cb0d9)

ไม่รวม `tests/output/` (ผลรันใหม่) และ `evidence/` (หลักฐาน) · หลักฐานและรายงานของ v1.2.1 ย้ายไป `evidence/history/v1.2.1/`

```
sfg-production-control/DATA_DICTIONARY.md          |  14 +-
 sfg-production-control/README.md                   |  26 +-
 sfg-production-control/TEST_CASES.md               |  30 +-
 sfg-production-control/USER_GUIDE_TH.md            |   4 +-
 sfg-production-control/dist/Code.gs                |  80 +++--
 sfg-production-control/dist/Sidebar.html           |  79 +++--
 sfg-production-control/src/Code.gs                 |   6 +-
 sfg-production-control/src/Config.gs               |   4 +-
 sfg-production-control/src/Journal.gs              |  63 ++--
 sfg-production-control/src/Repo.gs                 |   5 +-
 sfg-production-control/src/Sidebar.html            |  79 +++--
 sfg-production-control/tests/run-all.js            |  11 +-
 sfg-production-control/tests/run-regressions-r3.js |   3 +-
 sfg-production-control/tests/run-regressions-r4.js | 154 ++++++++++
 sfg-production-control/tests/run-ui-tests-r4.js    | 153 ++++++++++
 sfg-production-control/tools/build.js              |  10 +-
 sfg-production-control/tools/fix-report.js         | 321 +++++++++------------
 sfg-production-control/tools/test-report.js        |  13 +-
 18 files changed, 746 insertions(+), 309 deletions(-)
```

## 8. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| ติดตั้งและทดสอบบน Google Sheets จริง | ⏭ **NOT RUN** | ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันนี้ · ทำ DEMO ตาม TEST_CASES.md ส่วน C (รวม M30–M37) และ DEMO_CHECKLIST ของผู้ตรวจ |
| คำขอไม่แน่นอนหลายงานบน Google จริง (M36) | ⏭ live NOT RUN | ทดสอบด้วย Node VM ของผู้ตรวจ + Chromium จำลองเซิร์ฟเวอร์ · บน Google ต้องสร้างสภาพ “บันทึกแล้วแต่ไม่ได้ผลกลับ” ให้ได้จริง ไม่เช่นนั้นให้บันทึก NOT RUN |
| error หลังบันทึก Document Properties | ⏭ live NOT RUN | ทดสอบด้วย fault injection ใน mock เท่านั้น (ไม่ได้ทำให้บริการ Google ล้มจริง) |
| ความจำรายการไม่แน่นอนเมื่อปิดแผงคำสั่ง | ข้อจำกัด (เอกสารแล้ว) | ความจำอยู่ในแผงที่เปิด · คู่มือให้ตรวจยอดล่าสุดก่อนกรอกยอดเดิมใหม่ |
| ผู้ใช้หลายคนพร้อมกันจริง | ⏭ live NOT RUN | ทดสอบด้วย interleaving ที่กำหนดลำดับและ mock lock เท่านั้น |
| รายการ “สูญหาย” / สูตรจำนวน·QC·ตาราง | ไม่เปลี่ยน | ตามขอบเขตรอบนี้ |

## 9. วิธีรันซ้ำ

```bash
cd sfg-production-control
node tools/build.js --check                            # dist/ ตรงกับ src/
node tests/run-all.js                                  # ทุกชุดของโครงการ src/ และ dist/ (exit 0/1/2/3 = ผ่าน/FAIL/ERROR/NOT RUN)
node /path/to/sfg-production-v1.2.1-review-20261127/run-review.js "$PWD"   # ชุดตรวจของผู้ตรวจ (exit 0 = ผ่านทุกชุด)
node tools/fix-report.js && node tools/test-report.js
```
ขั้นตอนเก็บหลักฐานทั้งหมด (รวมการรันกับโค้ดฐาน v1.2.1) อยู่ใน [evidence/README.md](evidence/README.md)
