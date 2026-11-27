# evidence/ — หลักฐานการรันจริงของ v1.2.2

ทุกไฟล์ในโฟลเดอร์นี้มาจาก **การรันจริงในรอบนี้** (27 พ.ย. 2026) ยกเว้น `history/` ซึ่งเป็นรายงานและผลของรอบก่อน (เก็บไว้ตรวจย้อนหลังเท่านั้น ไม่ได้ใช้เป็นผลของรอบนี้)

## โครงสร้าง

| path | คืออะไร |
|---|---|
| `review-kit-run/kit-info.json` | ชื่อและ SHA256 ของ ZIP ชุดตรวจ (`sfg-production-v1.2.1-review-20261127.zip`) และโค้ดฐาน v1.2.1 · path ที่รัน · Node.js |
| `review-kit-run/kit-files.sha256` | SHA256 ของทุกไฟล์ในชุดตรวจ **หลังแตก ZIP และก่อนรัน** — ไม่ได้แก้ไฟล์ใดของชุดตรวจ |
| `review-kit-run/after-v1.2.2/` | `node <kit>/run-review.js <โครงการ v1.2.2>` → `latest-review-results.json` (ผลที่ชุดตรวจเขียนเอง) · `run-review.stdout.log` · `exit-code.txt` · `code-under-test.sha256` (SHA256 ของ src/ dist/ และ tests/ ที่ชุดตรวจใช้ ตอนรัน) |
| `review-kit-run/before-v1.2.1/` | ชุดตรวจเดียวกันกับโค้ดฐาน v1.2.1 (แตกจาก `sfg-production-control-v1.2.1-review.zip`) — โครงสร้างไฟล์เหมือนข้างบน |
| `project-tests/build-check.log` | `node tools/build.js --check` — dist/ ตรงกับ src/ |
| `project-tests/run-all.stdout.log` | `node tests/run-all.js` — ทุกชุดของโครงการกับ src/ และ dist/ (ผล JSON อยู่ที่ `tests/output/`) |
| `project-tests/run-regressions-r4-before-v1.2.1.stdout.log` | ชุดเพิ่มรอบ 4 กับโค้ด v1.2.1 (พิสูจน์ว่าชุดจับปัญหาได้จริง) → `tests/output/regressions-r4-before-v1.2.1.json` |
| `history/v1.2.1/` | FIX_REPORT / TEST_RESULTS / หลักฐานชุดตรวจ v1.2 ของรอบ v1.2.1 |
| `history/v1.2.0/` | FIX_REPORT / TEST_RESULTS ของ v1.2.0 และผล JSON ของรอบก่อนหน้า |

## ขั้นตอนที่ใช้เก็บหลักฐาน (ทำซ้ำได้)

```bash
# 0) ลบผล JSON เดิม แล้วตรวจ build
rm -f tests/output/*.json
node tools/build.js --check

# 1) ชุดของโครงการ (ลบ JSON ของแต่ละชุดก่อนรัน และอ่านเฉพาะผลที่เขียนใหม่)
node tests/run-all.js

# 2) ชุดเพิ่มรอบ 4 กับโค้ดฐาน v1.2.1
mkdir /tmp/base && (cd /tmp/base && unzip -q sfg-production-control-v1.2.1-review.zip)
SFG_SRC=/tmp/base/sfg-production-control/src node tests/run-regressions-r4.js before-v1.2.1

# 3) ชุดตรวจ v1.2.1 — แตก ZIP ใหม่ทุกครั้ง ลบ latest-review-results.json ที่มากับ ZIP ก่อนรัน
mkdir /tmp/kit && (cd /tmp/kit && unzip -q sfg-production-v1.2.1-review-20261127.zip)
rm /tmp/kit/sfg-production-v1.2.1-review-20261127/latest-review-results.json
node /tmp/kit/sfg-production-v1.2.1-review-20261127/run-review.js "$PWD"                          # หลังแก้
node /tmp/kit2/sfg-production-v1.2.1-review-20261127/run-review.js /tmp/base/sfg-production-control   # ก่อนแก้ (แตกชุดตรวจอีกชุด)

# 4) สร้างรายงานจากผลข้างบน
node tools/fix-report.js && node tools/test-report.js
```

## สิ่งที่หลักฐานนี้ไม่ครอบคลุม
- **Google Sheets จริง: NOT RUN** — ไม่มีสิทธิ์ Google Sheets / Apps Script API ในเซสชันพัฒนา (ชุดตรวจเองก็ระบุ `liveGoogleSheetsTested: false`)
- ชุดตรวจของผู้ตรวจไม่รวม Chromium (`chromiumIncluded: false`) — ทดสอบ Sidebar ด้วย Node VM · ผลฟอร์มใน Chromium มาจากชุดของโครงการ (`run-ui-tests*.js`) ที่รันได้ในเซสชันนี้
- concurrency จริงของผู้ใช้หลายคน และ error จริงของ Document Properties — ทดสอบด้วย interleaving ที่กำหนดลำดับ / fault injection ใน mock เท่านั้น
