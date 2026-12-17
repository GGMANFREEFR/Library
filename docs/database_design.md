# เอกสารการออกแบบระบบและฐานข้อมูล (ข้อ 2.1)
## หัวข้อ: การพัฒนาระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่

### 2.1.1 การศึกษาความต้องการของระบบ (System Requirements)
ระบบการยืมคืนหนังสือบนอุปกรณ์เคลื่อนที่ (Mobile Book Borrowing & Returning Web Application) มีผู้ใช้งาน 2 กลุ่มหลัก ได้แก่:
1. **ผู้ใช้งานระบบ / สมาชิก (Member)**
   - สมัครสมาชิกใหม่และเข้าสู่ระบบ
   - ค้นหาและดูรายการหนังสือทั้งหมด พร้อมตรวจสอบสถานะหนังสือ (`หนังสือว่างสามารถยืมได้` / `หนังสือถูกยืมแล้ว`)
   - ยืมหนังสือที่สถานะว่าง โดยระบบบันทึกรายการยืมและเปลี่ยนสถานะหนังสือทันที
   - คืนหนังสือที่ตนเองยืมอยู่ โดยระบบบันทึกวันที่คืนและคืนสถานะหนังสือเป็นว่าง
   - ตรวจสอบประวัติการยืม-คืนหนังสือของตนเองทั้งหมด
2. **ผู้ดูแลระบบ (Admin / บรรณารักษ์)**
   - เข้าสู่ระบบด้วยบัญชีผู้ดูแลระบบ
   - ดูข้อมูลสมาชิกทั้งหมดในระบบพร้อมสถิติการยืม
   - เพิ่มรายการหนังสือใหม่เข้าสู่ฐานข้อมูล
   - ดูรายการหนังสือที่กำลังถูกยืมอยู่ทั้งหมด พร้อมข้อมูลผู้ยืมและกำหนดส่งคืน

---

### 2.1.2 ER-Diagram (Entity Relationship Diagram)

```mermaid
erDiagram
    MEMBERS ||--o{ BORROW_RECORDS : "borrows"
    BOOKS ||--o{ BORROW_RECORDS : "is_borrowed_in"
    MEMBERS ||--o{ BOOK_REVIEWS : "writes"
    BOOKS ||--o{ BOOK_REVIEWS : "receives"
    ADMINS {
        INTEGER admin_id PK "รหัสผู้ดูแลระบบ"
        TEXT full_name "ชื่อ-นามสกุล"
        TEXT username "ชื่อผู้ใช้ (UNIQUE)"
        TEXT password_hash "รหัสผ่านเข้ารหัส"
        TEXT role_title "ตำแหน่ง"
        TEXT created_at "วันที่สร้างบัญชี"
    }
    MEMBERS {
        INTEGER member_id PK "รหัสสมาชิก"
        TEXT full_name "ชื่อ-นามสกุล"
        TEXT username "ชื่อผู้ใช้ (UNIQUE)"
        TEXT password_hash "รหัสผ่านเข้ารหัส"
        TEXT email "อีเมล (UNIQUE)"
        TEXT phone "เบอร์โทรศัพท์"
        TEXT created_at "วันที่สมัคร"
    }
    BOOKS {
        INTEGER book_id PK "รหัสหนังสือ"
        TEXT isbn "รหัส ISBN (UNIQUE)"
        TEXT title "ชื่อหนังสือ"
        TEXT author "ผู้แต่ง"
        TEXT category "หมวดหมู่"
        TEXT cover_color "สีปกหนังสือ"
        TEXT status "สถานะ (available / borrowed)"
        TEXT created_at "วันที่เพิ่มข้อมูล"
    }
    BORROW_RECORDS {
        INTEGER record_id PK "รหัสรายการยืม-คืน"
        INTEGER member_id FK "อ้างอิง members(member_id)"
        INTEGER book_id FK "อ้างอิง books(book_id)"
        TEXT borrow_date "วันที่ยืม"
        TEXT due_date "กำหนดส่งคืน"
        TEXT return_date "วันที่คืนจริง"
        TEXT status "สถานะ (borrowed / returned)"
        TEXT note "หมายเหตุ"
    }
    BOOK_REVIEWS {
        INTEGER review_id PK "รหัสรีวิว"
        INTEGER book_id FK "อ้างอิง books(book_id)"
        INTEGER member_id FK "อ้างอิง members(member_id)"
        INTEGER rating "คะแนน 1-5 ดาว"
        TEXT comment "ข้อความรีวิว"
        TEXT created_at "วันที่รีวิว"
    }
```

---

### 2.1.3 โครงสร้างตารางฐานข้อมูล (4 ตาราง)
1. **`members`** — เก็บข้อมูลสมาชิก (PK: `member_id`)
2. **`admins`** — เก็บข้อมูลผู้ดูแลระบบ (PK: `admin_id`)
3. **`books`** — เก็บข้อมูลหนังสือและสถานะความพร้อม (PK: `book_id`)
4. **`borrow_records`** — เก็บประวัติและรายการยืม-คืนหนังสือ (PK: `record_id`, FK: `member_id`, `book_id`)

---

### 2.1.4 ข้อมูลตัวอย่างเริ่มต้น (Sample Seed Data)
- **`members`**: 4 รายการ (`somchai`, `suda`, `anan`, `malee`)
- **`admins`**: 3 รายการ (`admin`, `librarian1`, `librarian2`)
- **`books`**: 8 เล่ม (มีทั้งสถานะ `available` และ `borrowed`)
- **`borrow_records`**: 4 รายการ (รายการกำลังยืม 2 รายการ และคืนแล้ว 2 รายการ)
