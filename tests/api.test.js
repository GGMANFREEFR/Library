const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAppServer } = require('../server');
const { initDatabase } = require('../database/db');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-lib-test-'));
const tempDbPath = path.join(tempDir, 'test-library.db');

let server;
let baseUrl;

test.before(async () => {
  server = createAppServer(tempDbPath);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // Ignore Windows SQLite file lock cleanup on temp dir
  }
});

async function request(endpoint, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get('set-cookie');
  const nextCookie = setCookie ? setCookie.split(';')[0] : cookie;
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: nextCookie };
}

test('2.1.3 & 2.1.4 Database schema has >= 3 tables and >= 3 seed rows per table', async () => {
  const db = initDatabase(tempDbPath);
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name);

  assert.ok(tables.includes('members'));
  assert.ok(tables.includes('admins'));
  assert.ok(tables.includes('books'));
  assert.ok(tables.includes('borrow_records'));
  assert.ok(tables.length >= 3);

  const statsRes = await request('/api/stats');
  assert.equal(statsRes.status, 200);
  assert.ok(statsRes.data.total_books >= 3);
  assert.ok(statsRes.data.total_members >= 3);
  assert.ok(statsRes.data.total_admins >= 3);
  assert.ok(statsRes.data.total_records >= 3);
});

test('2.2.3 - 2.2.10 Member registration, login, book status, borrow, return, and history', async () => {
  // Home page HTML loads
  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /ห้องสมุดออนไลน์/);

  // 2.2.4 Register a new member
  const reg = await request('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'ทดสอบ ระบบ',
      username: 'tester01',
      email: 'tester01@example.com',
      phone: '089-999-9999',
      password: 'password123'
    }
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.role, 'member');
  assert.equal(reg.data.user.username, 'tester01');

  // 2.2.5 Member login
  const login = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'tester01', password: 'password123' }
  });
  assert.equal(login.status, 200);
  assert.ok(login.cookie);
  const memberCookie = login.cookie;

  // 2.2.6 & 2.2.7 Books list & statuses
  const booksRes = await request('/api/books', { cookie: memberCookie });
  assert.equal(booksRes.status, 200);
  const availableBook = booksRes.data.books.find((b) => b.status === 'available');
  const borrowedBook = booksRes.data.books.find((b) => b.status === 'borrowed');
  assert.ok(availableBook);
  assert.ok(borrowedBook);
  assert.equal(availableBook.status_label, 'หนังสือว่างสามารถยืมได้');
  assert.equal(borrowedBook.status_label, 'หนังสือถูกยืมแล้ว');

  // 2.2.8 Borrow available book
  const borrow = await request('/api/borrow', {
    method: 'POST',
    cookie: memberCookie,
    body: { book_id: availableBook.book_id, days: 7, note: 'ทดสอบยืม' }
  });
  assert.equal(borrow.status, 201);
  const recordId = borrow.data.record.record_id;

  // Verify book is now marked borrowed and cannot be double-borrowed
  const doubleBorrow = await request('/api/borrow', {
    method: 'POST',
    cookie: memberCookie,
    body: { book_id: availableBook.book_id, days: 7 }
  });
  assert.equal(doubleBorrow.status, 409);

  // 2.2.10 Check member history shows borrowed item
  const historyBefore = await request('/api/my-borrows', { cookie: memberCookie });
  assert.equal(historyBefore.status, 200);
  assert.ok(historyBefore.data.records.some((r) => r.record_id === recordId && r.status === 'borrowed'));

  // 2.2.9 Return book
  const ret = await request('/api/return', {
    method: 'POST',
    cookie: memberCookie,
    body: { record_id: recordId }
  });
  assert.equal(ret.status, 200);

  // Verify history now shows returned and book is available again
  const historyAfter = await request('/api/my-borrows', { cookie: memberCookie });
  assert.ok(historyAfter.data.records.some((r) => r.record_id === recordId && r.status === 'returned' && r.return_date));
  const booksAfter = await request('/api/books', { cookie: memberCookie });
  const restored = booksAfter.data.books.find((b) => b.book_id === availableBook.book_id);
  assert.equal(restored.status, 'available');
});

test('2.2.11 - 2.2.14 Admin login, view members, add book, view borrowed books', async () => {
  // 2.2.11 Admin login
  const adminLogin = await request('/api/auth/admin-login', {
    method: 'POST',
    body: { username: 'admin', password: 'admin1234' }
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.role, 'admin');
  const adminCookie = adminLogin.cookie;

  // 2.2.12 View members
  const membersRes = await request('/api/admin/members', { cookie: adminCookie });
  assert.equal(membersRes.status, 200);
  assert.ok(membersRes.data.members.length >= 4);
  assert.equal(membersRes.data.members[0].password_hash, undefined);

  // 2.2.13 Add new book
  const addBookRes = await request('/api/admin/books', {
    method: 'POST',
    cookie: adminCookie,
    body: {
      isbn: '978-616-999-888-7',
      title: 'หนังสือทดสอบระบบแอดมิน',
      author: 'อ.ทดสอบ',
      category: 'วิศวกรรมซอฟต์แวร์',
      cover_color: '#0f766e'
    }
  });
  assert.equal(addBookRes.status, 201);
  assert.equal(addBookRes.data.book.status, 'available');

  // 2.2.14 View currently borrowed books
  const borrowedRes = await request('/api/admin/borrowed', { cookie: adminCookie });
  assert.equal(borrowedRes.status, 200);
  assert.ok(borrowedRes.data.borrowed.length >= 2);
  assert.ok(borrowedRes.data.borrowed[0].member_name);
});

test('Book reviews: seed data, create, update, rating summary, and delete', async () => {
  // Unauthenticated review post is rejected
  const unauth = await request('/api/reviews', {
    method: 'POST',
    body: { book_id: 5, rating: 5, comment: 'ไม่ได้ล็อกอิน' }
  });
  assert.equal(unauth.status, 401);

  // Seeded reviews exist on book 1
  const seeded = await request('/api/reviews?book_id=1');
  assert.equal(seeded.status, 200);
  assert.ok(seeded.data.review_count >= 2);
  assert.ok(seeded.data.avg_rating >= 4);

  // Member login as somchai
  const login = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'somchai', password: '123456' }
  });
  assert.equal(login.status, 200);
  const memberCookie = login.cookie;

  // Create review on book 5
  const createRes = await request('/api/reviews', {
    method: 'POST',
    cookie: memberCookie,
    body: { book_id: 5, rating: 4, comment: 'เนื้อหา AI อ่านสนุก เข้าใจง่าย' }
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.data.review.rating, 4);
  assert.equal(createRes.data.review_count, 1);
  const reviewId = createRes.data.review.review_id;

  // Update same member's review on book 5
  const updateRes = await request('/api/reviews', {
    method: 'POST',
    cookie: memberCookie,
    body: { book_id: 5, rating: 5, comment: 'อ่านซ้ำแล้วชอบมาก ให้ 5 ดาวเลยครับ' }
  });
  assert.equal(updateRes.status, 201);
  assert.equal(updateRes.data.review.rating, 5);
  assert.equal(updateRes.data.review_count, 1);

  // Verify /api/books reflects avg_rating and review_count
  const booksRes = await request('/api/books', { cookie: memberCookie });
  const book5 = booksRes.data.books.find((b) => b.book_id === 5);
  assert.equal(book5.avg_rating, 5);
  assert.equal(book5.review_count, 1);

  // Delete member's own review
  const delRes = await request(`/api/reviews?review_id=${reviewId}`, {
    method: 'DELETE',
    cookie: memberCookie
  });
  assert.equal(delRes.status, 200);
  assert.equal(delRes.data.review_count, 0);
  assert.equal(delRes.data.avg_rating, null);
});

test('GitHub Pages client-side fallback (local-api.js) full flow', async () => {
  const vm = require('node:vm');
  const store = new Map();
  const fakeWindow = {
    URL,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    }
  };
  fakeWindow.window = fakeWindow;
  const code = fs.readFileSync(path.join(__dirname, '..', 'public', 'local-api.js'), 'utf8');
  vm.runInNewContext(code, fakeWindow);

  const localApi = fakeWindow.localLibraryApi;
  assert.equal(typeof localApi, 'function');

  const stats = await localApi('/api/stats');
  assert.equal(stats.status, 200);
  assert.equal(stats.data.total_books, 8);
  assert.equal(stats.data.total_members, 4);

  const login = await localApi('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'somchai', password: '123456' })
  });
  assert.equal(login.status, 200);

  const borrow = await localApi('/api/borrow', {
    method: 'POST',
    body: JSON.stringify({ book_id: 2, days: 7, note: 'GitHub Pages test' })
  });
  assert.equal(borrow.status, 201);

  const review = await localApi('/api/reviews', {
    method: 'POST',
    body: JSON.stringify({ book_id: 5, rating: 5, comment: 'ใช้งานบน GitHub Pages ได้เลย' })
  });
  assert.equal(review.status, 201);
  assert.equal(review.data.avg_rating, 5);

  const ret = await localApi('/api/return', {
    method: 'POST',
    body: JSON.stringify({ record_id: borrow.data.record.record_id })
  });
  assert.equal(ret.status, 200);

  const adminLogin = await localApi('/api/auth/admin-login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'admin1234' })
  });
  assert.equal(adminLogin.status, 200);

  const addBook = await localApi('/api/admin/books', {
    method: 'POST',
    body: JSON.stringify({
      isbn: '978-616-111-222-3',
      title: 'Static Mode Book',
      author: 'Tester',
      category: 'Web'
    })
  });
  assert.equal(addBook.status, 201);

  const delBook = await localApi(`/api/admin/books?book_id=${addBook.data.book.book_id}`, {
    method: 'DELETE'
  });
  assert.equal(delBook.status, 200);
});

test('Security headers, input validation, and admin book deletion guards', async () => {
  // Security headers present on static & API responses
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(healthRes.headers.get('cache-control'), 'no-store');

  // Malformed JSON returns 400 (not 500)
  const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json'
  });
  assert.equal(badJsonRes.status, 400);

  // Invalid email / phone rejected
  const badEmail = await request('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Bad Email',
      username: 'bademail01',
      email: 'not-an-email',
      phone: '0812345678',
      password: 'password123'
    }
  });
  assert.equal(badEmail.status, 400);

  const badPhone = await request('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Bad Phone',
      username: 'badphone01',
      email: 'good@example.com',
      phone: '123',
      password: 'password123'
    }
  });
  assert.equal(badPhone.status, 400);

  // Invalid borrow days rejected (NaN / out of range)
  const memberLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { username: 'somchai', password: '123456' }
  });
  const badDays = await request('/api/borrow', {
    method: 'POST',
    cookie: memberLogin.cookie,
    body: { book_id: 2, days: 'abc' }
  });
  assert.equal(badDays.status, 400);

  // Search by "ISBN: ..." prefix, compact ISBN, and book ID
  const byPrefixedIsbn = await request('/api/books?q=' + encodeURIComponent('ISBN: 978-616-010-108-0'));
  assert.equal(byPrefixedIsbn.status, 200);
  assert.equal(byPrefixedIsbn.data.books.length, 1);
  assert.equal(byPrefixedIsbn.data.books[0].book_id, 8);

  const byCompactIsbn = await request('/api/books?q=9786160101080');
  assert.equal(byCompactIsbn.data.books.length, 1);

  const byBookId = await request('/api/books?q=' + encodeURIComponent('#8'));
  assert.equal(byBookId.data.books.length, 1);
  assert.equal(byBookId.data.books[0].book_id, 8);

  // Admin delete book: blocked if borrowed, succeeds if available
  const adminLogin = await request('/api/auth/admin-login', {
    method: 'POST',
    body: { username: 'admin', password: 'admin1234' }
  });
  const delBorrowed = await request('/api/admin/books?book_id=1', {
    method: 'DELETE',
    cookie: adminLogin.cookie
  });
  assert.equal(delBorrowed.status, 409);

  const created = await request('/api/admin/books', {
    method: 'POST',
    cookie: adminLogin.cookie,
    body: {
      isbn: '978-616-888-777-6',
      title: 'Temp Book For Delete',
      author: 'Tester',
      category: 'Test'
    }
  });
  assert.equal(created.status, 201);
  const delOk = await request(`/api/admin/books?book_id=${created.data.book.book_id}`, {
    method: 'DELETE',
    cookie: adminLogin.cookie
  });
  assert.equal(delOk.status, 200);
});
