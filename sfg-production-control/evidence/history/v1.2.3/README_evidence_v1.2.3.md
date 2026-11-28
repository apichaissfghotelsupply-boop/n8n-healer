# evidence/ — หลักฐานการรันจริงของ v1.2.3

ทุกไฟล์ในโฟลเดอร์นี้มาจาก **การรันจริงในรอบนี้** (27 พ.ย. 2026) ยกเว้น `history/` ซึ่งเป็นรายงานและผลของรอบก่อน (เก็บไว้ตรวจย้อนหลังเท่านั้น)

> ⚠ **ชุดตรวจของผู้ตรวจรอบนี้ (แนบกับผลตรวจ v1.2.2) ยังไม่ได้รับไฟล์ — NOT RUN**
> ชุดตรวจจริงในโฟลเดอร์นี้คือ **ชุด v1.2.1** (ล่าสุดที่มีในเซสชัน) ใช้ยืนยันว่าการแก้รอบนี้ไม่ทำให้ผลเดิมถอยหลัง
> การแก้รอบนี้พิสูจน์ด้วย `tests/run-regressions-r5.js` ที่ Claude เขียนจากคำอธิบายในผลตรวจ — ไม่ใช่ชุดของผู้ตรวจ

## โครงสร้าง

| path | คืออะไร |
|---|---|
| `review-kit-run/kit-info.json` | ชื่อและ SHA256 ของ ZIP ชุดตรวจ (`sfg-production-v1.2.1-review-20261127.zip`) และโค้ดฐาน v1.2.2 · path ที่รัน · Node.js |
| `review-kit-run/kit-files.sha256` | SHA256 ของทุกไฟล์ในชุดตรวจ **หลังแตก ZIP และก่อนรัน** — ไม่ได้แก้ไฟล์ใดของชุดตรวจ |
| `review-kit-run/after-v1.2.3/` | `node <kit>/run-review.js <โครงการ v1.2.3>` → `latest-review-results.json` · `run-review.stdout.log` · `exit-code.txt` · `code-under-test.sha256` |
| `review-kit-run/before-v1.2.2/` | ชุดตรวจเดียวกันกับโค้ดฐาน v1.2.2 (แตกจาก `sfg-production-control-v1.2.2-review.zip`) |
| `project-tests/build-check.log` | `node tools/build.js --check` — dist/ ตรงกับ src/ |
| `project-tests/run-all.stdout.log` | `node tests/run-all.js` — ทุกชุดของโครงการกับ src/ และ dist/ (ผล JSON อยู่ที่ `tests/output/`) |
| `project-tests/run-regressions-r5-before-v1.2.2.stdout.log` | ชุดเลขเอกสารรอบ 5 กับโค้ด v1.2.2 (ทำซ้ำปัญหาที่ผู้ตรวจอธิบาย) → `tests/output/regressions-r5-before-v1.2.2.json` |
| `history/v1.2.2/` · `history/v1.2.1/` · `history/v1.2.0/` | รายงานและหลักฐานของรอบก่อน |

## ขั้นตอนที่ใช้เก็บหลักฐาน (ทำซ้ำได้)

```bash
rm -f tests/output/*.json
node tools/build.js --check
node tests/run-all.js
mkdir /tmp/base && (cd /tmp/base && unzip -q sfg-production-control-v1.2.2-review.zip)
SFG_SRC=/tmp/base/sfg-production-control/src node tests/run-regressions-r5.js before-v1.2.2
mkdir /tmp/kit && (cd /tmp/kit && unzip -q sfg-production-v1.2.1-review-20261127.zip)
rm /tmp/kit/sfg-production-v1.2.1-review-20261127/latest-review-results.json
node /tmp/kit/sfg-production-v1.2.1-review-20261127/run-review.js "$PWD"                          # หลังแก้
node /tmp/kit2/sfg-production-v1.2.1-review-20261127/run-review.js /tmp/base/sfg-production-control   # ก่อนแก้ (แตกชุดตรวจอีกชุด)
node tools/fix-report.js && node tools/test-report.js
```

## สิ่งที่หลักฐานนี้ไม่ครอบคลุม
- **ชุดตรวจของผู้ตรวจรอบนี้: NOT RUN** (ยังไม่ได้รับไฟล์)
- **Google Sheets จริง: NOT RUN** — รวมการเก็บ SO `001234` บนชีตจริง (M38) และสองบัญชีพร้อมกัน
- ชุดตรวจของผู้ตรวจไม่รวม Chromium — ผลฟอร์มใน Chromium มาจากชุดของโครงการ (`run-ui-tests*.js`)
