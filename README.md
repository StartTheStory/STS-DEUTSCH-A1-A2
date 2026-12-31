# ST-Deutsch

**Start The Story · เรียนเยอรมัน A1–B1**

เว็บเรียนภาษาเยอรมันฟรีสำหรับคนไทย (ไทย / English / Deutsch) — บทเรียน คำศัพท์ ไวยากรณ์ เกม และข้อสอบจำลอง

- เปิดเว็บ: https://startthestory.github.io/STS-DEUTSCH-A1-A2/
- เวอร์ชันล่าสุด: **B1-2026.12.31.2** (ดูชื่อเวอร์ชันได้ที่ท้ายเมนูข้างของเว็บ ถ้าชื่อตรงกันคือเวอร์ชันเดียวกัน)
- แผนงาน (Roadmap): https://startthestory.github.io/STS-DEUTSCH-A1-A2/roadmap/
- สร้างโดย STS-Boss · เนื้อหาเขียนขึ้นเองทั้งหมด
- ไม่มีส่วนเกี่ยวข้องและไม่ได้รับการรับรองจาก Goethe-Institut

เวอร์ชันเก่าของเว็บเก็บไว้ในโฟลเดอร์ `old-version/`

## ระบบสมาชิก
- `app/` โหลดบทเรียนสมาชิกจาก Firestore เฉพาะบัญชีที่มีสิทธิ์ ส่วน `dev/members.html` คือหน้าจัดการสมาชิก
- กฎสิทธิ์อยู่ใน `firebase/firestore.rules` (ใส่อีเมลเจ้าของแทน `OWNER_EMAIL` ใน Firebase Console เท่านั้น)
- `node tools/build.mjs <เว็บเต็ม>.html out/` แยกเว็บเป็นหน้าฟรี (มีเฉพาะ A1) และหน้าสมาชิก ห้ามเอา `member*.html` ขึ้น repo นี้
- ตอนนี้ `index.html` ยังเป็นเว็บเต็ม A1–B1 จนกว่าจะเปิดรับสมาชิก
