# evidence/ — หลักฐานการรันจริงของ v1.2.4

ทุกไฟล์ในโฟลเดอร์นี้มาจาก **การรันจริงในรอบนี้** (28 พ.ย. 2026) ยกเว้น `history/` (รายงานและผลของรอบก่อน)

## โครงสร้าง

| path | คืออะไร |
|---|---|
| `review-kit-run/kits.json` | ชื่อและ SHA256 ของชุดตรวจทั้งสามชุด (v1.2.3 → `migration-format.cjs` · v1.2.2 → เลขเอกสาร 5 กรณี · v1.2.1 → baseline) และ ZIP โค้ดฐาน v1.2.3 |
| `review-kit-run/kit-files.sha256` | SHA256 ของทุกไฟล์ในชุดตรวจ **หลังแตก ZIP และก่อนรัน** — ไม่ได้แก้ไฟล์ใดของชุดตรวจ |
| `review-kit-run/migration-format/{before-v1.2.3,after-v1.2.4}/{src,dist}.json` | ผลของ `checks/migration-format.cjs` + exit code |
| `review-kit-run/doc-number-5/{before-v1.2.3,after-v1.2.4}/{src,dist}.json` | ผลของ `checks/check-text-order-reference.cjs` (5 กรณี) + exit code |
| `review-kit-run/baseline-v1.2.1/{before-v1.2.3,after-v1.2.4}/` | `run-review.js` ของชุด v1.2.1 → `latest-review-results.json` · stdout · exit code · SHA256 ของโค้ดที่ถูกทดสอบ |
| `review-kit-run/code-under-test-v1.2.4.sha256` | SHA256 ของ src/ dist/ tests/gas-mock.js tests/reg-kit.js ที่ชุดตรวจรัน |
| `project-tests/build-check.log` · `run-all.stdout.log` | `node tools/build.js --check` · `node tests/run-all.js` (ผล JSON อยู่ที่ `tests/output/`) |
| `project-tests/run-regressions-r6-before-v1.2.3.stdout.log` | ชุดรอบ 6 กับโค้ด v1.2.3 → `tests/output/regressions-r6-before-v1.2.3.json` |
| `history/` | รายงานและหลักฐานของ v1.2.0–v1.2.3 |

## ขั้นตอนที่ใช้เก็บหลักฐาน (ทำซ้ำได้)

```bash
rm -f tests/output/*.json
node tools/build.js --check
node tests/run-all.js
mkdir /tmp/base && (cd /tmp/base && unzip -q sfg-production-control-v1.2.3-review.zip)
SFG_SRC=/tmp/base/sfg-production-control/src node tests/run-regressions-r6.js before-v1.2.3
mkdir /tmp/k123 && (cd /tmp/k123 && unzip -q sfg-production-v1.2.3-review-20261128.zip)
mkdir /tmp/k122 && (cd /tmp/k122 && unzip -q /tmp/k123/baseline/sfg-production-v1.2.2-review-20261127.zip)
mkdir /tmp/k121 && (cd /tmp/k121 && unzip -q /tmp/k122/baseline/sfg-production-v1.2.1-review-20261127.zip)
for T in /tmp/base/sfg-production-control "$PWD"; do
  for t in src dist; do
    node /tmp/k123/checks/migration-format.cjs "$T" $t
    node /tmp/k122/checks/check-text-order-reference.cjs "$T" $t
  done
  node /tmp/k121/sfg-production-v1.2.1-review-20261127/run-review.js "$T"   # แตกชุดใหม่ต่อการรันแต่ละครั้ง
done
node tools/fix-report.js && node tools/test-report.js
```

## สิ่งที่หลักฐานนี้ไม่ครอบคลุม
- **Google Sheets จริง และสองบัญชีพร้อมกัน: NOT RUN**
- บริการ Properties / การปรับรูปแบบผิดพลาดบน Google จริง — ทดสอบด้วย fault injection ใน mock เท่านั้น
- ชุดตรวจของผู้ตรวจไม่รวม Chromium — ผลฟอร์มใน Chromium มาจากชุดของโครงการ (`run-ui-tests*.js`)
