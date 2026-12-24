const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, 'library.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, originalHash] = String(stored || '').split(':');
  if (!salt || !originalHash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHash, 'hex');
  if (candidate.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(candidate, originalBuf);
}

function formatLocalDateTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function daysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatLocalDateTime(d);
}

function seedDatabase(db) {
  const memberCount = db.prepare('SELECT COUNT(*) AS count FROM members').get().count;
  const adminCount = db.prepare('SELECT COUNT(*) AS count FROM admins').get().count;
  const bookCount = db.prepare('SELECT COUNT(*) AS count FROM books').get().count;
  const recordCount = db.prepare('SELECT COUNT(*) AS count FROM borrow_records').get().count;

  if (memberCount > 0 || adminCount > 0 || bookCount > 0 || recordCount > 0) {
    return;
  }

  db.exec('BEGIN');
  try {
    const insertMember = db.prepare(
      'INSERT INTO members (full_name, username, password_hash, email, phone) VALUES (?, ?, ?, ?, ?)'
    );
    const sampleMembers = [
      ['สมชาย ใจดี', 'somchai', hashPassword('123456'), 'somchai@example.com', '081-234-5678'],
      ['สุดา รักเรียน', 'suda', hashPassword('123456'), 'suda@example.com', '082-345-6789'],
      ['อนันต์ พัฒนา', 'anan', hashPassword('123456'), 'anan@example.com', '083-456-7890'],
      ['มาลี ศรีสุข', 'malee', hashPassword('123456'), 'malee@example.com', '084-567-8901']
    ];
    for (const m of sampleMembers) insertMember.run(...m);

    const insertAdmin = db.prepare(
      'INSERT INTO admins (full_name, username, password_hash, role_title) VALUES (?, ?, ?, ?)'
    );
    const sampleAdmins = [
      ['ผู้ดูแลระบบหลัก', 'admin', hashPassword('admin1234'), 'หัวหน้าบรรณารักษ์'],
      ['กนกวรรณ บรรณารักษ์', 'librarian1', hashPassword('admin1234'), 'บรรณารักษ์ฝ่ายบริการ'],
      ['ธนพล ดูแลระบบ', 'librarian2', hashPassword('admin1234'), 'ผู้ดูแลฐานข้อมูล']
    ];
    for (const a of sampleAdmins) insertAdmin.run(...a);

    const insertBook = db.prepare(
      'INSERT INTO books (isbn, title, author, category, cover_color, cover_image, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const sampleBooks = [
      ['978-616-010-101-1', 'การพัฒนาเว็บแอปพลิเคชันสมัยใหม่', 'ดร.สมศักดิ์ เทคโนโลยี', 'คอมพิวเตอร์', '#1e3a8a', './covers/book-1.jpg', 'borrowed'],
      ['978-616-010-102-8', 'การออกแบบฐานข้อมูลเชิงสัมพันธ์', 'อ.วิภาดา ข้อมูลดี', 'ฐานข้อมูล', '#0f766e', './covers/book-2.jpg', 'available'],
      ['978-616-010-103-5', 'พื้นฐานการเขียนโปรแกรมบนมือถือ', 'ดร.กิตติพงษ์ โมบาย', 'พัฒนาแอป', '#6d28d9', './covers/book-3.jpg', 'borrowed'],
      ['978-616-010-104-2', 'UX/UI Design สำหรับอุปกรณ์เคลื่อนที่', 'ณัฐชา ออกแบบสวย', 'การออกแบบ', '#be185d', './covers/book-4.jpg', 'available'],
      ['978-616-010-105-9', 'ปัญญาประดิษฐ์และแมชชีนเลิร์นนิง', 'รศ.ดร.ปิยะ ฉลาดล้ำ', 'AI & Data', '#c2410c', './covers/book-5.jpg', 'available'],
      ['978-616-010-106-6', 'JavaScript & Node.js ฉบับสมบูรณ์', 'ธนากร โค้ดคลีน', 'คอมพิวเตอร์', '#0369a1', './covers/book-6.jpg', 'available'],
      ['978-616-010-107-3', 'การบริหารโครงการซอฟต์แวร์ยุค Agile', 'ปรีชา จัดการดี', 'การจัดการ', '#15803d', './covers/book-7.jpg', 'available'],
      ['978-616-010-108-0', 'ความปลอดภัยไซเบอร์เบื้องต้น', 'พลวัต ป้องกันภัย', 'ความปลอดภัย', '#991b1b', './covers/book-8.jpg', 'available']
    ];
    for (const b of sampleBooks) insertBook.run(...b);

    const insertRecord = db.prepare(
      'INSERT INTO borrow_records (member_id, book_id, borrow_date, due_date, return_date, status, note) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const sampleRecords = [
      [1, 1, daysFromNow(-3), daysFromNow(4), null, 'borrowed', 'ยืมเพื่อทำโครงงานรายวิชา'],
      [2, 3, daysFromNow(-2), daysFromNow(5), null, 'borrowed', 'อ่านเตรียมสอบกลางภาค'],
      [1, 2, daysFromNow(-12), daysFromNow(-5), daysFromNow(-6), 'returned', 'คืนตรงเวลา'],
      [3, 4, daysFromNow(-9), daysFromNow(-2), daysFromNow(-3), 'returned', 'สภาพหนังสือเรียบร้อย']
    ];
    for (const r of sampleRecords) insertRecord.run(...r);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function seedReviews(db) {
  const reviewCount = db.prepare('SELECT COUNT(*) AS count FROM book_reviews').get().count;
  if (reviewCount > 0) return;

  const memberIds = db.prepare('SELECT member_id FROM members ORDER BY member_id ASC').all().map((r) => r.member_id);
  const bookIds = db.prepare('SELECT book_id FROM books ORDER BY book_id ASC').all().map((r) => r.book_id);
  if (memberIds.length < 3 || bookIds.length < 4) return;

  const insertReview = db.prepare(
    'INSERT OR IGNORE INTO book_reviews (book_id, member_id, rating, comment, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const sampleReviews = [
    [bookIds[0], memberIds[0], 5, 'เนื้อหาทันสมัย อธิบายสถาปัตยกรรมเว็บแอปได้เข้าใจง่ายมากครับ', daysFromNow(-2)],
    [bookIds[0], memberIds[1], 4, 'มีตัวอย่างโค้ดครบ เหมาะสำหรับนำไปต่อยอดทำโปรเจกต์จบ', daysFromNow(-1)],
    [bookIds[1], memberIds[0], 5, 'อธิบายการออกแบบ ER-Diagram และการทำ Normalization ได้ละเอียดดีมาก', daysFromNow(-5)],
    [bookIds[1], memberIds[2], 5, 'อ่านแล้วเข้าใจ Primary Key กับ Foreign Key ชัดเจนขึ้นเยอะเลย', daysFromNow(-4)],
    [bookIds[2], memberIds[1], 4, 'ปูพื้นฐาน Mobile App ได้ดี มีภาพประกอบชัดเจน', daysFromNow(-1)],
    [bookIds[3], memberIds[2], 5, 'ไอเดียการออกแบบ UX/UI บนมือถือสวยมาก ใช้เป็นแนวทางทำ UI ได้จริง', daysFromNow(-3)]
  ];

  db.exec('BEGIN');
  try {
    for (const r of sampleReviews) insertReview.run(...r);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function ensureBookCoverImages(db) {
  const cols = db.prepare('PRAGMA table_info(books)').all().map((c) => c.name);
  if (!cols.includes('cover_image')) {
    db.exec("ALTER TABLE books ADD COLUMN cover_image TEXT NOT NULL DEFAULT ''");
  }
  const defaults = [
    ['978-616-010-101-1', './covers/book-1.jpg'],
    ['978-616-010-102-8', './covers/book-2.jpg'],
    ['978-616-010-103-5', './covers/book-3.jpg'],
    ['978-616-010-104-2', './covers/book-4.jpg'],
    ['978-616-010-105-9', './covers/book-5.jpg'],
    ['978-616-010-106-6', './covers/book-6.jpg'],
    ['978-616-010-107-3', './covers/book-7.jpg'],
    ['978-616-010-108-0', './covers/book-8.jpg']
  ];
  const stmt = db.prepare("UPDATE books SET cover_image = ? WHERE isbn = ? AND (cover_image IS NULL OR cover_image = '' OR cover_image LIKE './covers/book-%.svg')");
  for (const [isbn, img] of defaults) {
    stmt.run(img, isbn);
  }
}

let dbInstance = null;

function initDatabase(customDbPath = DB_PATH) {
  if (dbInstance) return dbInstance;
  const db = new DatabaseSync(customDbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  ensureBookCoverImages(db);
  seedDatabase(db);
  seedReviews(db);
  dbInstance = db;
  return db;
}

module.exports = {
  initDatabase,
  hashPassword,
  verifyPassword,
  formatLocalDateTime,
  daysFromNow,
  DB_PATH
};
