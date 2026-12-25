# สามก๊ก ศึกชิงแผ่นดิน

เกมการ์ดบทบาทลับบนเว็บ ใช้ธีมสามก๊ก เล่นกับบอทในเบราว์เซอร์ หรือเล่นออนไลน์กับเพื่อนผ่าน Firebase

## โครงสร้างโปรเจกต์

```
shared/engine/   กติกาเกม (TypeScript ล้วน) — ใช้ร่วมกันทั้งหน้าเว็บและ Cloud Functions
  engine.ts      สถานะเกม, การเล่นการ์ด, การตอบสนอง, ความตาย, เงื่อนไขชนะ
  cards.ts       การ์ดทั้งหมด 72 ใบ
  generals.ts    ขุนพลและสกิล
  bot.ts         AI บอท (ใช้เฉพาะข้อมูลที่ผู้เล่นคนนั้นรู้ได้)
  view.ts        แยกข้อมูลสาธารณะ / ข้อมูลลับของผู้เล่นแต่ละคน
src/             หน้าเว็บ (Vite + TypeScript ไม่ใช้เฟรมเวิร์ก)
functions/       Cloud Functions: สร้าง/เข้าห้อง, เริ่มเกม, รับคำสั่งเล่น
database.rules.json   กฎความปลอดภัยของ Realtime Database
```

### ระบบออนไลน์ป้องกันการโกงอย่างไร

- สถานะเกมทั้งหมด (กองการ์ด, มือของทุกคน, บทบาท) เก็บที่ `rooms/{id}/secret` ซึ่ง **ไม่มีผู้เล่นคนไหนอ่านได้**
- `rooms/{id}/public` เก็บเฉพาะข้อมูลที่ทุกคนเห็นได้ (พลังชีวิต, จำนวนการ์ด, อุปกรณ์, log)
- `rooms/{id}/private/{uid}` เก็บการ์ดในมือและบทบาท อ่านได้เฉพาะเจ้าของ
- หน้าเว็บเขียนฐานข้อมูลเองไม่ได้ ทุกการกระทำต้องผ่าน Cloud Function `act` ซึ่งตรวจกติกาก่อนบันทึก

## ตั้งค่า Firebase (ทำครั้งเดียว)

ใน [Firebase Console](https://console.firebase.google.com/project/samkok-wtk):

1. **Authentication → Sign-in method → เปิด Anonymous**
2. **Realtime Database → Create database → เลือก Singapore (asia-southeast1)**
   ถ้าเลือก region อื่น ให้แก้ `databaseURL` ใน `src/firebase.ts` และ `functions/src/index.ts`
3. ต้องใช้แพ็กเกจ Blaze (สำหรับ Cloud Functions) — แนะนำตั้ง Budget alert ไว้

## คำสั่ง

```bash
npm install
npm --prefix functions install
```

```bash
npm run dev          # เปิดเว็บที่ http://localhost:5173 (โหมดบอทใช้ได้ทันที)
npm test             # รันเทสต์กติกาเกม
```

ทดสอบโหมดออนไลน์บนเครื่อง (ใช้ Firebase Emulator ต้องมี Java):

```bash
npm run emulators    # หน้าต่างที่ 1
npm run dev:emu      # หน้าต่างที่ 2
```

Deploy ขึ้น Firebase จริง:

```bash
npx firebase login
npx firebase deploy
```

เว็บจะอยู่ที่ https://samkok-wtk.web.app

## สถานะปัจจุบัน (v0.1)

- ผู้เล่น 4–8 คน, บทบาท: จักรพรรดิ / ภักดี / กบฏ / ทรยศ (6 คนขึ้นไปเลือกทรยศ 1 หรือ 2 คน)
- ขุนพล 84 คน (ชุดหลัก 21 + ชุดขยาย 63 ดู `docs/expansion-generals.md`) แต่ละคนมีสกิลติดตัว ใช้ภาพวาดที่ทำขึ้นสำหรับเกมนี้ (`public/art/`) ถ้าไม่มีภาพจะใช้ภาพ SVG ที่วาดขึ้นเองแทน
- ช่วงเลือกขุนพล: เจ้าผู้ครองเลือกก่อนจาก 4 ตัวเลือก (ทุกคนเห็น) คนอื่นเลือกจาก 3 ตัวเลือก (ซ่อนจนเกมเริ่ม)
- การ์ดพื้นฐาน, การ์ดกลยุทธ์ 7 ชนิด, อาวุธ / เกราะ / ม้า, ระบบระยะ
- ยังไม่มี: การ์ดยกเลิกกลยุทธ์, การ์ดกลยุทธ์แบบหน่วงเวลา, รูปภาพการ์ด
