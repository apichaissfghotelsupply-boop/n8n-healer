# FIX REPORT — SFG Production Planning & Control v1.2.1

> แก้ต่อจาก v1.2.0 ตาม **ชุดตรวจจริงรอบที่ 3** ของผู้ตรวจ · สร้างจากผลรันจริงในรอบนี้ด้วย `node tools/fix-report.js` (รายงานรอบก่อน: [evidence/history/v1.2.0/](evidence/history/v1.2.0/))
>
> - **ชุดตรวจที่ใช้:** `sfg-production-v1.2-review-20261127.zip` · SHA256 `2c139a41815bf78dc19a71af20c451664d3cdb63f4eded22475cfe626f18dfea` · แตกใหม่จาก ZIP ทุกครั้งก่อนรัน (ไม่แก้ไฟล์ใดของชุดตรวจ — รายการ SHA256 ของไฟล์ชุดตรวจอยู่ที่ `evidence/review-kit-run/kit-files.sha256`)
> - **path ที่รัน:** `/tmp/claude-0/-home-user-n8n-healer/6bfa1916-20b2-5d18-a8c7-5042386b3209/scratchpad/final/kit-after/sfg-production-v1.2-review-20261127/run-review.js`
> - **โค้ดฐาน (ก่อนแก้):** `sfg-production-control-v1.2.0-review.zip` · SHA256 `644eaf42b920352050da4f6ee633aca83980df2a323448c650049a45c0fc9bb9` (= commit `51735f5`)
> - **รันเมื่อ:** หลังแก้ 2026-11-27T04:48:10.050Z · ก่อนแก้ 2026-11-27T04:48:14.253Z · Node.js v22.23.5
> - ผลดิบ: `evidence/review-kit-run/after-v1.2.1/` และ `before-v1.2.0/` (latest-review-results.json + stdout + exit code + SHA256 ของโค้ดที่ถูกทดสอบ)

## 0. สรุป

| รายการ | ก่อนแก้ (v1.2.0) | หลังแก้ (v1.2.1) |
|---|---|---|
| **ชุดตรวจจริง `run-review.js`** (exit code) | ❌ exit 1 | ✅ exit 0 |
| ชุดทดสอบของโครงการ src + dist (`node tests/run-all.js`) | — | ✅ exit 0 · รวม: PASS 12 · FAIL 0 · ERROR 0 · NOT RUN 0 |
| ชุดเพิ่มของ Claude รอบ 3 (`run-regressions-r3.js`) | ❌ 1 ผ่าน · 11 ไม่ผ่าน (จุดตรวจ 13/33) | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) |
| dist/ ตรงกับ src/ (`node tools/build.js --check`) | — | ✅ ตรงทั้ง 3 ไฟล์ |
| ฟอร์มใน Chromium (Playwright) | — | รันได้ในเซสชันนี้ (ดูข้อ 6) — **ชุดตรวจของผู้ตรวจไม่รวม Chromium** (`chromiumIncluded: false`) |
| **Google Sheets จริง** | ⏭ NOT RUN | ⏭ **NOT RUN** — เซสชันพัฒนาไม่มีสิทธิ์ Google Sheets / Apps Script API (`liveGoogleSheetsTested: false`) |

## 1. ชุดตรวจจริงของผู้ตรวจ — ก่อน → หลัง (รันใหม่ทั้งคู่ในรอบนี้ ด้วยชุดตรวจเดียวกัน)

| ชุดย่อย | ก่อนแก้ v1.2.0 | หลังแก้ v1.2.1 |
|---|---|---|
| `original-quantity` | ✅ PASS · 7/7 ผ่าน | ✅ PASS · 7/7 ผ่าน |
| `original-runtime` | ✅ PASS · DEFECT ไม่เกิดซ้ำ 6/6 · RISK เกิด 0/1 | ✅ PASS · DEFECT ไม่เกิดซ้ำ 6/6 · RISK เกิด 0/1 |
| `original-schedule` | ✅ PASS · 10/10 ผ่าน | ✅ PASS · 10/10 ผ่าน |
| `v11-followup-quantity` | ✅ PASS · 5/5 ผ่าน | ✅ PASS · 5/5 ผ่าน |
| `v11-commit-failure` | ✅ PASS · 4/4 ผ่าน | ✅ PASS · 4/4 ผ่าน |
| `v11-overlap-break` | ✅ PASS · defect = false | ✅ PASS · defect = false |
| `v12-journal` | ❌ FAIL · 7/10 ผ่าน (B1, B2, B3 ไม่ผ่าน) | ✅ PASS · 10/10 ผ่าน (ไม่มีข้อไม่ผ่าน) |
| `v12-manual-audit` | ❌ FAIL · CONTROL ผ่าน 2/2 · RISK เกิด 1/1 · DEFECT เกิด 1/1 | ✅ PASS · CONTROL ผ่าน 2/2 · RISK เกิด 0/1 · DEFECT เกิด 0/1 |
| `v12-audit-interleaving` | ❌ FAIL · จุดตรวจ 7/8 · injected = true · injectedWhileOwnedByA = true | ✅ PASS · จุดตรวจ 8/8 · injected = true · injectedWhileOwnedByA = true |
| `v12-readiness-controls` | ✅ PASS · 3/3 ผ่าน | ✅ PASS · 3/3 ผ่าน |

ชุดเดิมของผู้ตรวจ (quantity / runtime / schedule / follow-up v1.1 / readiness) **ผ่านทั้งก่อนและหลังแก้** — รอบนี้ไม่ได้แตะส่วนจำนวน/QC/ตาราง ตามขอบเขตที่กำหนด

### 1.1 `v12-journal` รายกรณี
| กรณี | ก่อนแก้ | หลังแก้ |
|---|---|---|
| **C1** durable identical CREATE_ORDER retry survives cache eviction | ✅ PASS | ✅ PASS |
| **C2** after-write failure of SEND append recovers job state without duplicate quantity | ✅ PASS | ✅ PASS |
| **C3** after-write failure of Change Log leaves one order and one audit row on retry | ✅ PASS | ✅ PASS |
| **C4** failed DONE acknowledgement can be replayed after cache eviction | ✅ PASS | ✅ PASS |
| **C5** journal append acknowledgement lost after persistence is safely replayed before an unrelated save | ✅ PASS | ✅ PASS |
| **C6** incomplete multipart initial journal is aborted before business writes, then retry succeeds | ✅ PASS | ✅ PASS |
| **C7** multipart order recovers after whole line append persisted then threw | ✅ PASS | ✅ PASS |
| **B1** same request ID with changed CREATE_ORDER payload must not falsely confirm old customer and quantity | ❌ FAIL | ✅ PASS |
| **B2** pending SEND 10 followed by edited retry SEND 20 must not silently acknowledge 20 while saving 10 | ❌ FAIL | ✅ PASS |
| **B3** changed target for a reused request ID must not create an unstable identity that duplicates on retry | ❌ FAIL | ✅ PASS |

### 1.2 `v12-manual-audit` (lock-audit.js) รายกรณี
| กรณี | ประเภท | ก่อนแก้ | หลังแก้ |
|---|---|---|---|
| `LOCK_CONTROL_REFRESH` | CONTROL | ✅ pass | ✅ pass |
| `LOCK_CONTROL_MANUAL_EDIT` | CONTROL | ✅ pass · Log +1 | ✅ pass · Log +1 |
| `LOCK_TIMEOUT_UNGUARDED_APPEND` | RISK | ❌ เกิดความเสี่ยง · Log +1 · เขียน: LOG_Changes.appendRow (**นอก Lock**) | ✅ ไม่เกิด · Log +0 · เขียน: ไม่มี |
| `MANUAL_AUDIT_WRITE_FAILURE_LOST` | DEFECT | ❌ DEFECT · Log +0 · คิวค้าง 0 · แจ้งเตือน ไม่มี | ✅ ไม่เกิด DEFECT · Log +0 · คิวค้าง 1 · แจ้งเตือน มี |

ข้อความที่ผู้ใช้เห็นหลังแก้ (กรณีเขียน Log ล้ม — มีข้อความ fault ที่ชุดตรวจ inject จริง): “⚠ ยังบันทึกประวัติการแก้ไขลง LOG_Changes ไม่สำเร็จ (Mock: injected write failure (LOG_Changes.setValues)) — ระบบเก็บไว้แล้ว จะบันทึกให้เมื่อมีการบันทึกหรือรีเฟรชครั้งถัดไป”

### 1.3 `v12-audit-interleaving` รายจุดตรวจ
| จุดตรวจ | ก่อนแก้ | หลังแก้ |
|---|---|---|
| A form operation succeeds | ✅ true | ✅ true |
| Safe refresh/drain succeeds | ✅ true | ✅ true |
| Manual SHEET_EDIT audit event is present exactly once after safe drain | ❌ 0 (คาดหวัง 1) | ✅ 1 |
| Form A UPDATE_ORDER audit event is retained exactly once | ✅ 1 | ✅ 1 |
| Manual data edit is retained | ✅ "Manual edit B: must remain audited exactly once" | ✅ "Manual edit B: must remain audited exactly once" |
| Form A data edit is retained | ✅ "Form A remark: must remain audited exactly once" | ✅ "Form A remark: must remain audited exactly once" |
| B acquires the shared document lock for post-A drain | ✅ true | ✅ true |
| Shared document lock is released at end | ✅ null | ✅ null |

ยืนยันว่า interleaving ถูก inject จริง (หลังแก้): `injected = true` · `injectedWhileOwnedByA = true` · ลำดับ Lock: A tryLock ได้ → B tryLock ไม่ได้ (A ถือ) → A releaseLock → B tryLock ได้ → B releaseLock

คำตอบของการรีเฟรชฝั่ง B หลัง A ปล่อย Lock: “อัปเดตล่าสุด 27/11/69 10:00 น. · บันทึกประวัติการแก้ไขตรงที่ค้าง 1 รายการ”

## 2. กลุ่ม 1 — Request ID + payload binding

| ข้อกำหนดของผู้ตรวจ | สิ่งที่ทำ | หลักฐาน |
|---|---|---|
| เก็บ fingerprint ของข้อมูลธุรกิจทั้ง journal และ cache · normalize อย่างมีเหตุผล · ไม่เอา metadata มาทำให้คำขอเดิมต่างกัน | `requestFingerprint_(action, payload)` = `v1:` + SHA-256 (`Utilities.computeDigest`) ของ `{action, data}` — data = ข้อมูลทุกฟิลด์ของคำสั่ง (type / target / qty / customer / date / lines …) หลัง `canonical_()`: เรียงชื่อฟิลด์ · trim ข้อความ · ข้อความตัวเลขล้วน (ไม่มีศูนย์นำหน้า) = ตัวเลข · ค่าว่าง/false/ไม่มีฟิลด์ = เท่ากัน · ลำดับใน array มีความหมาย · **ไม่นับ** `requestId` และ `cardJobId` · เก็บใน `SYS_Requests.Fingerprint` (คอลัมน์ใหม่) และใน cache `{a, t, fp, r}` | R3-N1 (สลับลำดับ/ตัวเลขเป็นข้อความ/ช่องว่าง/cardJobId → ได้ผลเดิม) · R3-N2 (วันที่ต่าง 30 นาที → conflict) · R3-L3 (มี fingerprint `v1:<64 hex>` ใน Journal) |
| Request ID เดิมที่ payload เปลี่ยนต้องตอบ conflict ชัดเจน ไม่คืน success ของรายการเก่า | `runAction_`: พบรหัสเดิม → `requestMatch_` → ตรงกันและ DONE = ผลเดิม (duplicate) · ไม่ตรง = `conflictResult_` → `ok:false, conflict:true` + `previous` (ผลของรายการที่บันทึกไว้) + ข้อความ “ไม่บันทึก: … ข้อมูลที่ส่งมาครั้งนี้ (รวมยอดที่แก้) ยังไม่ถูกบันทึก” · ไม่มีการเขียนใด ๆ | ชุดตรวจ **B1** ✅ · R3-N2 |
| ลบแนวทางเติม suffix สุ่มเมื่อ action/target ไม่ตรง | ลบ `rid = rid + '#' + shortUid_()` ออก — รหัสเดิมกับรายการใหม่ถูกปฏิเสธทุกครั้ง (คำตอบคงที่ ส่งซ้ำกี่ครั้งก็ conflict เหมือนเดิม ไม่เกิด identity ใหม่) | ชุดตรวจ **B3** ✅ (ยอดส่งคงที่ ไม่เพิ่มเมื่อส่งซ้ำ) |
| คำขอเก่าค้าง → recover ตามเดิม แต่แสดงผลเดิมและแจ้งว่าข้อมูลที่ผู้ใช้แก้ยังไม่ถูกบันทึก | recovery ทำงานก่อนทุกคำสั่งเหมือนเดิม → ถ้าคำขอที่ส่งมาเป็นรหัสเดียวกับที่เพิ่ง recover แต่ข้อมูลต่าง → conflict ที่มีผลของรายการเดิม + “(ระบบเพิ่งทำรายการเดิมที่ค้างอยู่ให้ครบ)” + `recoveredPrevious: true` | ชุดตรวจ **B2** ✅ (SEND 10 ถูก recover · SEND 20 ที่แก้ได้ conflict · ยอดส่งจริง 10) |
| Sidebar แยก retry รายการเดิมออกจากการแก้ยอด/รายการใหม่ · ห้ามเปลี่ยน Request ID อัตโนมัติ (10+20=30) | ผลไม่แน่นอน (`uncertain` หรือการเชื่อมต่อหลุด) → ฟอร์มจำ `{rid, fn, payload}` ของรายการเดิม (`S.unsure`) · `syncRid()` คงรหัสเดิมสำหรับงาน/โหมดเดิม · ปุ่ม **ลองบันทึกรายการเดิมซ้ำ** ส่งข้อมูลเดิมด้วยรหัสเดิม · ถ้าผู้ใช้แก้ยอดแล้วกดบันทึก ยังใช้ **รหัสเดิม** → เซิร์ฟเวอร์ตอบ conflict (ไม่บันทึกยอดที่แก้) · ได้รหัสใหม่เฉพาะเมื่อกด **บันทึกเป็นรายการใหม่** แล้ว **ยืนยัน** · บันทึกสำเร็จของงานอื่นไม่ล้างสถานะไม่แน่นอนของรายการเดิม | Chromium `run-ui-tests-r3.js` U1–U3 (ดูข้อ 6) |
| migration / legacy policy ของ journal/cache ที่ไม่มี fingerprint | ไม่ถือว่าตรงกันโดยไม่มีหลักฐาน: แถว Journal หรือ cache ที่ไม่มี fingerprint และรหัสที่พบเฉพาะใน DB_SewingTx/DB_OutputLog (ก่อนมี Journal) → `conflict, legacy:true` (ไม่บันทึก ไม่ตอบสำเร็จ) · cache ที่ไม่มี fp ไม่ถูกเชื่อ (อ่าน Journal แทน) · หัว ABORTED ไม่นับ · ABANDONED → ไม่ทำซ้ำ พร้อมข้อความบอกสถานะจริง · แท็บ SYS_Requests เดิมได้คอลัมน์ Fingerprint อัตโนมัติ (SCHEMA_VERSION 4) | R3-L1, R3-L2, R3-L3, R3-L4 |
| journal อาจถูกเขียนแล้วแต่ acknowledgement ล้ม → บอกว่ายังยืนยันผลไม่ได้ พร้อมทางดูผลเดิม ห้ามยืนยันว่าไม่มีผล | `commitRequest_` → `journalWriteOutcome_(rid)` อ่าน Journal ซ้ำ: พบคำขอค้าง = “ยังยืนยันผลไม่ได้: ระบบบันทึกคำขอนี้ไว้แล้ว … จะทำต่อให้ครบ” · ไม่ครบ = “บันทึกคำขอได้ไม่ครบ … ระบบจะยกเลิกเอง” · ไม่พบ/ตรวจไม่ได้ = “ยังไม่อาจยืนยันได้ว่าไม่มีผลเลย” — ทุกกรณีตอบ `uncertain:true, requestId` และบอกให้กด “ลองบันทึกรายการเดิมซ้ำ” · เลิกใช้ข้อความ “ยังไม่มีข้อมูลใดถูกบันทึก” ในกรณีนี้ | ชุดตรวจ **C5** ✅ · R3-M1 |
| B1/B2/B3 ต้องผ่าน และรักษา controls ทั้ง 7 | ดูข้อ 1.1 | C1–C7 ✅ · B1–B3 ✅ |

## 3. กลุ่ม 2 — Audit ของการแก้ตรง DB เมื่อ lock/write มีปัญหา

| ข้อกำหนดของผู้ตรวจ | สิ่งที่ทำ | หลักฐาน |
|---|---|---|
| ห้าม fallback เขียน LOG_Changes นอก lock | ลบทางสำรอง `appendRow` นอก Lock ของ v1.2.0 ออกทั้งหมด — `logSheetEdit_` เขียน LOG_Changes ได้เฉพาะภายใน `runLocked_` | ชุดตรวจ RISK `LOCK_TIMEOUT_UNGUARDED_APPEND`: ก่อน = appendRow นอก Lock · หลัง = ไม่มีการเขียน · RISK1b / R3-A3: เขียน LOG นอก Lock = 0 |
| เก็บ event snapshot + stable event ID จนเขียนสำเร็จ หรือใช้คิวถาวรแล้ว drain ใต้ lock | onEdit สร้าง snapshot (ผู้แก้ เวลา แท็บ ฟิลด์ ค่าเดิม/ใหม่) + รหัสคงที่ `LOG-M…` → `queueAuditEvents_` เก็บลง Document Properties (`SFG_AUDITQ_<logId>` 1 key ต่อเหตุการณ์ ไม่ต้องใช้ Lock) **ก่อน** แตะ LOG_Changes → `drainAuditQueue_` (ปฏิเสธถ้าไม่ได้อยู่ใต้ Lock) เขียนเฉพาะรหัสที่ยังไม่มีใน Log แล้วจึงลบออกจากคิว · drain ทุกครั้งที่: แก้ไขตรง (ถ้าได้ Lock) · ทุกคำสั่งจากฟอร์ม · รีเฟรชทั้งระบบ (เมนู/หลังบันทึก/ตามเวลา) · ค่าที่ยาวมากถูกตัดที่ 1,000 อักษร (เพดาน 9 KB ต่อค่าของ Properties) | R3-A1, R3-A2, R3-A5 · เมนูตรวจความถูกต้องแสดง “ประวัติการแก้ไขตรงที่ยังรอบันทึก” |
| แยก lock timeout จาก write failure · อย่าล้าง buffer แล้ว catch วน buffer ว่าง | `runLocked_` คืน `{busy}` (Lock ไม่ว่าง) แยกจาก `{error}` (เขียนล้ม) → ข้อความต่างกัน · เหตุการณ์อยู่ในคิวถาวรจนกว่าจะเขียนสำเร็จ (ไม่มี buffer ในหน่วยความจำที่ถูกล้างก่อนเขียน) · ถ้าเก็บลงคิวไม่ได้ จะเขียนตรงภายใต้ Lock และถ้าไม่สำเร็จจะแจ้ง ⚠ ให้แจ้งผู้ดูแล (ไม่เงียบ) | ชุดตรวจ DEFECT `MANUAL_AUDIT_WRITE_FAILURE_LOST`: ก่อน = หายเงียบ · หลัง = คิวค้าง 1 + แจ้งเตือน → R3-A1: รีเฟรชแล้วครบ 1 แถว |
| หลัง A เขียนจบและ B refresh/drain ต้องมี audit ของ A/B อย่างละ 1 และข้อมูลธุรกิจครบ | ตามกลไกข้างบน | ชุดตรวจ interleaving ✅ 8/8 (ข้อ 1.3) · RISK1b · R3-A3 (3 เหตุการณ์ระหว่าง Lock ไม่ว่าง → ครบอย่างละ 1) |
| เปลี่ยน writer/safe-drain API ให้ปรับ test adapter พร้อมเหตุผล · ตรวจว่า fault/interleaving ถูก inject จริง | **ไม่ได้แก้ไฟล์ใดของชุดตรวจ** (แตกใหม่จาก ZIP · writer ยังใช้ `range.setValues` และ drain ผ่าน `sfgRefreshAfterAction` ซึ่งเป็นจุดที่ adapter ของผู้ตรวจใช้อยู่แล้ว) · ปรับ adapter ของชุด Claude เองเฉพาะ RISK1b (ดูข้อ 5) · ทุก fault ในชุด r3 ตรวจว่า hook ทำงานจริง (`fired()`) — บน v1.2.0 กรณี R3-A2 จึง “ไม่ผ่าน” เพราะไม่มีจุดให้ inject | `injected = true` ในชุดตรวจ · ข้อความ fault ที่ inject ปรากฏในแจ้งเตือน (ข้อ 1.2) |
| flush ก่อนปล่อย lock ชั้นนอกตามแนวทาง Google และทดสอบ live ภายหลัง | `withLockWait_`: `finally { __lockDepth--; SpreadsheetApp.flush(); lock.releaseLock(); }` · Lock ซ้อนในคำสั่งเดียวกัน (`__lockDepth > 0`) ไม่ขอ Lock ใหม่ · **live ยังไม่ได้ทดสอบ** (Google Sheets NOT RUN) | R3-A4 (ลำดับ flush → release) |
| รัน lock-audit.js และ manual-audit-interleaving-regression.js | รันผ่าน `run-review.js` | ข้อ 1.2–1.3 |

## 4. คู่มือ / ข้อความ

| ข้อ | ก่อน | หลัง (ตรวจกับพฤติกรรมจริงของโค้ดแล้ว) |
|---|---|---|
| FAQ “ช่างทำงานเสร็จเร็วกว่าแผน ตารางจะว่างให้ไหม?” (USER_GUIDE_TH.md เดิมบรรทัด 209–210) | “ตารางแสดงตามแผนล่าสุด” | ว่างให้เมื่อปิดงาน: งานเสร็จแล้วใช้ **เวลาจริง** · กำลังทำ = เริ่มจริง → จบตามแผน · ยังไม่เริ่ม = แผนล่าสุด · ยกเลิก = ไม่ใช้เวลา (ตรงกับ `occupancy_()` ที่ตาราง 01/02 กำลังการผลิต และการตรวจเวลาซ้อนใช้ร่วมกัน) · ระบบไม่ดึงงานถัดไปขึ้นมาเอง ต้องเลื่อนแผน |
| FAQ “ผู้รับเย็บส่งคืนไม่ครบแต่จะไม่ทำต่อแล้ว ปิดงานอย่างไร?” (เดิมบรรทัด 212–213) | “ติ๊ก ปิดงานแม้รับคืนไม่ครบ + ใส่เหตุผล” (ไม่มีเงื่อนไข WIP และชื่อช่องไม่ตรงฟอร์ม) | 5 ขั้น: รับคืนจริง → ชิ้นที่คืนโดยยังไม่เย็บ = ปรับยอดส่ง (−) (คงวิธีคำนวณ 100 = 60 + 40 ที่ผ่านแล้ว) → QC ไม่ผ่าน/กำลังแก้ต้องสะสาง → ชิ้นที่ยังไม่คืน/หาย **ห้าม** ปรับยอด ให้แจ้งปัญหา (ไม่เพิ่มรายการสูญหาย) → ไม่มีของค้างแล้วติ๊ก **ปิดงานเย็บนี้** + เหตุผล · ระบุว่าชิ้นรอ QC ไม่ขวางการปิด และงานจะเปิดกลับเองถ้า QC ไม่ผ่านภายหลัง |
| ข้อความ “บันทึกไม่ครบ … กด บันทึก อีกครั้ง” (คู่มือหัวข้อ 2 และ README) | ให้กดบันทึกซ้ำในฟอร์มเดิม | อธิบายกรอบ “ยังยืนยันผลไม่ได้/บันทึกไม่ครบ” + ปุ่ม **ลองบันทึกรายการเดิมซ้ำ** · ห้ามแก้ตัวเลขเพื่อ “ลองใหม่” · กรอบ conflict + **โหลดยอดล่าสุด** / **บันทึกเป็นรายการใหม่** (ต้องยืนยัน) |
| การแก้ไขตรงใน DB_* (คู่มือหัวข้อ 6 · README · DATA_DICTIONARY) | “รอ Lock ไม่ได้ → ต่อท้ายด้วย appendRow” | เก็บในคิว เขียนครั้งเดียวเมื่อบันทึก/รีเฟรชครั้งถัดไป · ⚠ = แจ้งผู้ดูแล |

การยืนยัน FAQ กับโค้ดจริง (สคริปต์ตรวจในเครื่อง): ส่ง 100 รับคืน 60 → ปิดงานถูกปฏิเสธ “ชิ้นงานยังอยู่กับช่าง 40” → ปรับยอดส่ง −40 → ปิดโดยไม่ใส่เหตุผลถูกปฏิเสธ “(60/100) ต้องระบุเหตุผล” → ใส่เหตุผลแล้วปิดได้ (รอ QC 60) → บันทึก QC ไม่ผ่าน 10 → งานเปิดกลับเป็นกำลังทำอัตโนมัติ

## 5. การเปลี่ยน test adapter / ตัวรันทดสอบ (พร้อมเหตุผล)

ไฟล์ของชุดตรวจผู้ตรวจ: **ไม่ได้แก้** · ไฟล์ทดสอบของโครงการที่เปลี่ยน:

1. **`tests/run-regressions-r2.js` — RISK1b**: เดิมคาดหวัง “แก้ไขตรงระหว่างผู้อื่นถือ Lock → Change Log ถูกต่อท้ายทันทีด้วย appendRow” ซึ่งคือพฤติกรรมที่ผู้ตรวจรอบนี้ **ห้าม** (เขียนนอก Lock) — ปรับเป็น: ระหว่าง Lock ไม่ว่าง **ไม่มีการเขียน LOG_Changes เลย** + เหตุการณ์อยู่ในคิว → เมื่อผู้อื่นปล่อย Lock แล้วรีเฟรช มี SHEET_EDIT **ครั้งเดียว** และจำนวนแถว Log = เดิม + 1 · ผลทางธุรกิจที่คาดหวังเดิมยังอยู่ครบ (คำสั่งบันทึกถูกปฏิเสธโดยไม่เขียนอะไร · รีเฟรชแจ้งไม่ว่าง · ยอดงานไม่เปลี่ยน · ประวัติไม่หาย) และเข้มขึ้น (เพิ่ม “ไม่ซ้ำ” และ “ไม่เขียนนอก Lock”)
2. **`tests/gas-mock.js`**: เพิ่ม `Utilities.computeDigest` / `DigestAlgorithm` / `Charset` (คืน byte แบบมีเครื่องหมายเหมือน Apps Script) เพื่อให้โค้ดลายนิ้วมือรันได้ — ไม่เปลี่ยนพฤติกรรมเดิมของ mock
3. **`tests/run-ui-tests.js`**: ไม่มี Playwright/Chromium → เขียนผล NOT RUN และ exit 3 (เดิม return เงียบ ๆ ด้วย exit 0)
4. **`tests/run-all.js`** (เขียนใหม่): ลบ JSON ผลของแต่ละชุดก่อนรัน · อ่านเฉพาะผลที่เขียนใหม่ · แยก PASS / FAIL / ERROR / NOT RUN · เพิ่มชุด r3 และ ui-r3 — ทดสอบแล้วโดยจำลองเครื่องที่ไม่มี Playwright พร้อมวางไฟล์ JSON “ผ่าน” ปลอมไว้ก่อน: ผลเป็น NOT RUN 4 ชุด, exit 3 (ไม่อ่านไฟล์เก่าเป็นผ่าน)

<details><summary>diff ของข้อ 1–3 เทียบ v1.2.0 (commit 51735f5)</summary>

```diff
diff --git a/sfg-production-control/tests/gas-mock.js b/sfg-production-control/tests/gas-mock.js
index 8fa9a4b..46570eb 100644
--- a/sfg-production-control/tests/gas-mock.js
+++ b/sfg-production-control/tests/gas-mock.js
@@ -314,7 +314,17 @@ function createGlobals(opts) {
       WrapStrategy: { WRAP: 'WRAP', CLIP: 'CLIP', OVERFLOW: 'OVERFLOW' }, BorderStyle: { SOLID: 'SOLID', DOTTED: 'DOTTED', DASHED: 'DASHED' },
       ProtectionType: { SHEET: 'SHEET', RANGE: 'RANGE' }, flush: () => {}
     },
-    Utilities: { formatDate, getUuid: () => crypto.randomUUID(), sleep: () => {} },
+    Utilities: {
+      formatDate, getUuid: () => crypto.randomUUID(), sleep: () => {},
+      DigestAlgorithm: { SHA_256: 'SHA_256', MD5: 'MD5', SHA_1: 'SHA_1' }, Charset: { UTF_8: 'UTF_8', US_ASCII: 'US_ASCII' },
+      // เหมือน Apps Script: คืน byte[] แบบมีเครื่องหมาย (-128..127)
+      computeDigest: (alg, value, charset) => {
+        const algo = { SHA_256: 'sha256', MD5: 'md5', SHA_1: 'sha1' }[alg];
+        if (!algo) throw new Error('Mock: unsupported DigestAlgorithm ' + alg);
+        if (charset !== undefined && charset !== 'UTF_8' && charset !== 'US_ASCII') throw new Error('Mock: unsupported Charset ' + charset);
+        return Array.from(crypto.createHash(algo).update(String(value), 'utf8').digest()).map((x) => (x > 127 ? x - 256 : x));
+      }
+    },
     Session: { getActiveUser: () => ({ getEmail: () => opts.user || 'lead@sfg.test' }), getEffectiveUser: () => ({ getEmail: () => 'owner@sfg.test' }), getScriptTimeZone: () => TZ },
     PropertiesService: { getDocumentProperties: () => props(store.doc), getScriptProperties: () => props(store.script), getUserProperties: () => props(store.user) },
     CacheService: { getDocumentCache: () => ({ get: (k) => (k in store.cache ? store.cache[k] : null), put: (k, v, s) => { if (s > 21600) throw new Error('Mock: cache max 21600s'); store.cache[k] = String(v); }, remove: (k) => { delete store.cache[k]; } }) },
diff --git a/sfg-production-control/tests/run-regressions-r2.js b/sfg-production-control/tests/run-regressions-r2.js
index 0dc95cd..69cc835 100644
--- a/sfg-production-control/tests/run-regressions-r2.js
+++ b/sfg-production-control/tests/run-regressions-r2.js
@@ -250,7 +250,7 @@ test('RISK1', 'P1', 'รีเฟรช/onEdit ต้องเขียนข้
   ok(ss._lock.held === false, 'ปล่อย Lock คืนหลังทำงานเสร็จทุกครั้ง');
 });
 
-test('RISK1b', 'P1', 'ขณะผู้ใช้อื่นถือ Lock: คำสั่งบันทึกถูกปฏิเสธโดยไม่เขียนอะไร · รีเฟรชแจ้งว่าไม่ว่าง · การแก้ไขตรงในชีตยังมี Change Log', () => {
+test('RISK1b', 'P1', 'ขณะผู้ใช้อื่นถือ Lock: คำสั่งบันทึกถูกปฏิเสธโดยไม่เขียนอะไร · รีเฟรชแจ้งว่าไม่ว่าง · การแก้ไขตรงในชีตยังมี Change Log (ครั้งเดียว หลังได้ Lock)', () => {
   const C = fresh();
   const o = newOrder(C, 100);
   const c = cutJob(C, o.batch, 100);
@@ -265,12 +265,20 @@ test('RISK1b', 'P1', 'ขณะผู้ใช้อื่นถือ Lock: ค
   const wrote = ss._writes.filter((w) => /^(DB_|LOG_|SYS_)/.test(w.sheet)).length;
   const rr = C.sfgRefreshAfterAction();
   cell.setValue('แก้ระหว่างมีคนบันทึก');
+  ss._writes = [];
   C.onEdit({ range: cell, source: ss, value: 'แก้ระหว่างมีคนบันทึก', oldValue: '' });
+  // v1.2.1 (ข้อกำหนดผู้ตรวจรอบ 3): ห้ามเขียน LOG_Changes นอก Lock แม้รอ Lock ไม่ได้ → เหตุการณ์ต้องเข้าคิวถาวร แล้วเขียนภายหลังภายใต้ Lock
+  const logWritesWhileBusy = ss._writes.filter((w) => w.sheet === C.SH.LOG).length;
+  const queuedWhileBusy = C.pendingRequests_().some((q) => q.kind === 'audit');
   ss._lock.busy = false;
   ok(!r.ok && /ผู้ใช้อื่น/.test(r.message || ''), 'คำสั่งบันทึกถูกปฏิเสธพร้อมข้อความให้ลองใหม่: ' + (r.message || ''));
   eq(wrote, 0, 'ไม่มีการเขียนข้อมูลร่วมใด ๆ ระหว่างรอ Lock');
   ok(!rr.ok, 'รีเฟรชหลังบันทึกแจ้งว่าไม่สำเร็จ (ไม่วาดทับระหว่างคนอื่นบันทึก): ' + (rr.message || ''));
-  ok(rowsOf(C, 'changelog').length === logs0 + 1 && rowsOf(C, 'changelog').some((x) => x.action === 'SHEET_EDIT'), 'การแก้ไขตรงในชีตยังถูกบันทึก Change Log (ต่อท้ายแบบ atomic)');
+  eq(logWritesWhileBusy, 0, 'แก้ไขตรงระหว่างผู้อื่นถือ Lock: ไม่เขียน LOG_Changes นอก Lock');
+  ok(queuedWhileBusy, 'เหตุการณ์แก้ไขตรงถูกเก็บในคิวถาวร (ไม่หาย)');
+  const rr2 = C.sfgRefreshAfterAction();
+  const edits = rowsOf(C, 'changelog').filter((x) => x.action === 'SHEET_EDIT');
+  ok(rr2.ok && edits.length === 1 && rowsOf(C, 'changelog').length === logs0 + 1, 'ผู้อื่นปล่อย Lock แล้วรีเฟรช: Change Log ของการแก้ไขตรงมีครั้งเดียว (ไม่หาย ไม่ซ้ำ)');
   eq(J(C, c).out.good, 0, 'ยอดงานไม่เปลี่ยน');
 });
 
diff --git a/sfg-production-control/tests/run-ui-tests.js b/sfg-production-control/tests/run-ui-tests.js
index c173992..23e8bf4 100644
--- a/sfg-production-control/tests/run-ui-tests.js
+++ b/sfg-production-control/tests/run-ui-tests.js
@@ -57,9 +57,15 @@ function page(mode) {
 
 const results = [];
 (async () => {
-  let chromium;
-  try { chromium = require('playwright').chromium; } catch (e) { console.log('ไม่มี Playwright — ข้ามการทดสอบ UI'); return; }
-  const browser = await chromium.launch();
+  let browser;
+  try { browser = await require('playwright').chromium.launch(); } catch (e) {
+    // v1.2.1: ไม่มี Playwright/Chromium = NOT RUN (exit 3 + เขียนผล NOT RUN ทับไฟล์เดิม) — เดิม return เงียบ ๆ ด้วย exit 0 ทำให้ run-all อ่าน JSON เก่าเป็นผ่าน
+    const res = { label: LABEL, src: SRC, runAt: new Date().toISOString(), summary: { PASS: 0, FAIL: 0, 'NOT RUN': 3 }, notRun: 'Playwright/Chromium ใช้ไม่ได้: ' + String(e && e.message || e).split('\n')[0], results: [] };
+    fs.writeFileSync(path.join(OUT, `ui-${LABEL}.json`), JSON.stringify(res, null, 2));
+    console.log('⏭ NOT RUN — ' + res.notRun);
+    process.exitCode = 3;
+    return;
+  }
   const files = {};
   ['receive', 'console', 'send'].forEach((mode) => { files[mode] = path.join(OUT, 'ui-' + mode + '.html'); fs.writeFileSync(files[mode], page(mode)); });
```
</details>

## 6. ชุดทดสอบของโครงการ (รันใหม่ในรอบนี้ · src/ และ dist/)

| ชุด | src/ | dist/ (ไฟล์ติดตั้ง) |
|---|---|---|
| ชุดเดิม 28 กรณี `run-tests.js` | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) | ✅ 27 ผ่าน · 0 ไม่ผ่าน · 1 ไม่ได้รัน (จุดตรวจ 208/208) |
| ทำซ้ำปัญหารอบ 1 `run-regressions.js` | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) | ✅ 16 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 78/78) |
| ทำซ้ำปัญหารอบ 2 `run-regressions-r2.js` | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) | ✅ 18 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 85/85) |
| ชุดเพิ่มของ Claude รอบ 3 `run-regressions-r3.js` | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) | ✅ 12 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 36/36) |
| ฟอร์ม Chromium `run-ui-tests.js` | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 14/14) |
| ฟอร์ม Chromium รอบ 3 `run-ui-tests-r3.js` (retry/conflict/รายการใหม่) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) | ✅ 3 ผ่าน · 0 ไม่ผ่าน (จุดตรวจ 11/11) |

- 1 กรณีที่ “ไม่ได้รัน” ในชุดเดิมคือ T15 (ต้องใช้ Google Sheets จริง)
- ชุด r3 และ ui-r3 เป็นชุดที่ Claude เขียนเพิ่มเพื่อครอบคลุมกรณีขอบ (legacy, normalize, คิว, ขนาดค่า, flush, UI) — **ไม่ใช้แทนชุดตรวจของผู้ตรวจ** (ผลชุดตรวจอยู่ในข้อ 1)
- Chromium รันได้จริงในเซสชันนี้ (Playwright + Chromium ที่ติดตั้งในเครื่อง) — เป็นฟอร์ม Sidebar.html จริงกับ `google.script.run` จำลอง ไม่ใช่ iframe ของ Google

### 6.1 ชุด r3 บน v1.2.0 (พิสูจน์ว่าชุดจับปัญหาได้จริง)
| กรณี | v1.2.0 | v1.2.1 |
|---|---|---|
| **R3-L1** Journal รุ่นเก่า (ไม่มีลายนิ้วมือ): รหัสเดิมส่งซ้ำ → ปฏิเสธแบบ legacy ไม่ตอบว่าสำเร็จ และไม่บันทึกซ้ำ | ❌ FAIL | ✅ PASS |
| **R3-L2** รหัสคำขอที่พบเฉพาะในธุรกรรมรุ่นก่อน Journal → ปฏิเสธแบบ legacy ไม่ส่งเย็บซ้ำ | ❌ FAIL | ✅ PASS |
| **R3-L3** แท็บ SYS_Requests จาก v1.2.0 (ยังไม่มีคอลัมน์ Fingerprint) → เพิ่มคอลัมน์ให้เอง เก็บลายนิ้วมือ และคำขอซ้ำได้ผลเดิม | ❌ FAIL | ✅ PASS |
| **R3-L4** คำขอที่ผู้ดูแลสั่งไม่ทำต่อ (ABANDONED) แล้วส่งข้อมูลเดิมซ้ำ → ไม่ทำซ้ำ และข้อความบอกสถานะจริง (ไม่อ้างว่าข้อมูลต่างกัน) | ❌ FAIL | ✅ PASS |
| **R3-N1** normalize: สลับลำดับฟิลด์ ตัวเลขเป็นข้อความ ช่องว่าง และ cardJobId ไม่ทำให้คำขอเดิมกลายเป็นคนละรายการ | ✅ PASS | ✅ PASS |
| **R3-N2** ข้อมูลธุรกิจต่างแม้เล็กน้อย (วันที่ส่ง) ด้วยรหัสเดิม → conflict ไม่บันทึก | ❌ FAIL | ✅ PASS |
| **R3-M1** เขียน Journal แล้วไม่ได้รับคำตอบ: ข้อความต้องบอกว่ายังยืนยันผลไม่ได้ ไม่ยืนยันว่าไม่มีข้อมูลถูกบันทึก | ❌ FAIL | ✅ PASS |
| **R3-A1** เขียน Log ล้มตอนแก้ไขตรง: เหตุการณ์อยู่ในคิว + แจ้งเตือน · รีเฟรชครั้งถัดไปเขียนครบครั้งเดียว · คิวว่าง | ❌ FAIL | ✅ PASS |
| **R3-A2** drain เขียนสำเร็จแต่ตอบ error (ผลคลุมเครือ): รอบถัดไปต้องไม่เขียนซ้ำ | ❌ FAIL | ✅ PASS |
| **R3-A3** แก้ไขตรงหลายครั้งระหว่างผู้อื่นถือ Lock แล้วมีการบันทึกจากฟอร์ม: ทุกเหตุการณ์ครบครั้งเดียว เรียงตามเวลา | ❌ FAIL | ✅ PASS |
| **R3-A5** แก้ไขตรงด้วยข้อความไทยยาวมากระหว่างผู้อื่นถือ Lock: เก็บลงคิวได้ (ไม่เกินขนาด 9 KB ต่อค่าของ Properties) และบันทึกครั้งเดียวแบบตัดข้อความ | ❌ FAIL | ✅ PASS |
| **R3-A4** flush การเขียนที่ค้างก่อนปล่อย Lock ชั้นนอก (ตามคำแนะนำของ Google) | ❌ FAIL | ✅ PASS |

R3-N1 ผ่านทั้งสองรุ่นโดยตั้งใจ — เป็นตัวควบคุมว่าลายนิ้วมือใหม่ไม่ทำให้คำขอเดิมที่ต่างแค่รูปแบบกลายเป็น conflict ปลอม

## 7. ไฟล์ที่เปลี่ยน (เทียบ v1.2.0)

ไม่รวม `tests/output/` (ผลรันใหม่ของรอบนี้) และ `evidence/` (หลักฐาน) · ผลทดสอบเก่าของรอบก่อน (รัน v1.0.0/v1.1.0) ย้ายจาก `tests/output/` ไป `evidence/history/v1.2.0/tests-output/` พร้อม FIX_REPORT/TEST_RESULTS ของ v1.2.0 — ไม่ได้ใช้เป็นผลของรอบนี้

```
sfg-production-control/DATA_DICTIONARY.md          |  15 +-
 sfg-production-control/README.md                   |  41 +-
 sfg-production-control/TEST_CASES.md               |  46 ++-
 sfg-production-control/USER_GUIDE_TH.md            |  28 +-
 sfg-production-control/dist/Code.gs                | 263 ++++++++++--
 sfg-production-control/dist/Sidebar.html           |  91 ++++-
 sfg-production-control/src/ActionsCore.gs          |  20 +-
 sfg-production-control/src/Code.gs                 |  28 +-
 sfg-production-control/src/Config.gs               |   7 +-
 sfg-production-control/src/Journal.gs              | 185 +++++++--
 sfg-production-control/src/Sidebar.html            |  91 ++++-
 sfg-production-control/src/Utils.gs                |  18 +-
 sfg-production-control/src/ViewCommon.gs           |   3 +
 sfg-production-control/tests/gas-mock.js           |  12 +-
 sfg-production-control/tests/run-all.js            |  66 ++-
 sfg-production-control/tests/run-regressions-r2.js |  12 +-
 sfg-production-control/tests/run-regressions-r3.js | 212 ++++++++++
 sfg-production-control/tests/run-ui-tests-r3.js    | 148 +++++++
 sfg-production-control/tests/run-ui-tests.js       |  12 +-
 sfg-production-control/tools/build.js              |  12 +-
 sfg-production-control/tools/fix-report.js         | 451 +++++++++++++--------
 sfg-production-control/tools/test-report.js        |  16 +-
 22 files changed, 1439 insertions(+), 338 deletions(-)
```

## 8. NOT RUN / ข้อจำกัดที่ทราบ

| รายการ | สถานะ | เหตุผล / สิ่งที่ต้องทำต่อ |
|---|---|---|
| ติดตั้งและทดสอบบน Google Sheets จริง | ⏭ **NOT RUN** | ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันนี้ — ไม่ได้สร้างไฟล์หรือติดตั้งจริง · ทำตามเช็กลิสต์ TEST_CASES.md ส่วน C (โดยเฉพาะ M30–M35 ของรอบนี้) บนไฟล์ DEMO ใหม่ |
| `SpreadsheetApp.flush()` ก่อนปล่อย Lock / LockService และ PropertiesService ใน onEdit (Simple Trigger) | ⏭ live NOT RUN | ทดสอบบน mock แล้ว · ต้องยืนยันบนบัญชี Google Workspace ของบริษัท (M26, M33) |
| ผู้ใช้ 2 คนพร้อมกันจริง | ⏭ live NOT RUN | ทดสอบด้วย interleaving ที่กำหนดลำดับ (ชุดตรวจ) และ mock lock เท่านั้น — ไม่ใช่ concurrency จริงของ Google |
| เพดาน Properties (9 KB ต่อค่า / 500 KB ต่อไฟล์) | ออกแบบรองรับ | ตัดค่าที่ยาวเกิน 1,000 อักษร · คิวถูก drain ทุกคำสั่ง/รีเฟรช จึงไม่ควรสะสม · ถ้าเก็บลงคิวไม่ได้จะเขียนตรงใต้ Lock หรือแจ้ง ⚠ |
| รายการ “สูญหาย” | ไม่เพิ่ม (ตามข้อกำหนดรอบนี้) | คู่มือให้แจ้งปัญหาแล้วตามคืน |

## 9. วิธีรันซ้ำ

```bash
cd sfg-production-control
node tools/build.js --check                       # dist/ ตรงกับ src/
node tests/run-all.js                             # ชุดของโครงการทั้ง src/ และ dist/ (exit 0/1/2/3 = ผ่าน/FAIL/ERROR/NOT RUN)
node /path/to/review-kit/run-review.js "$PWD"     # ชุดตรวจจริงของผู้ตรวจ (exit 0 = ไม่มีข้อล้มเหลว)
node tools/fix-report.js && node tools/test-report.js
```
ขั้นตอนเก็บหลักฐานทั้งหมด (รวมการรันกับโค้ดฐาน v1.2.0) อยู่ใน [evidence/README.md](evidence/README.md)
