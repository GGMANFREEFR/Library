const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const {
  initDatabase,
  hashPassword,
  verifyPassword,
  formatLocalDateTime,
  daysFromNow
} = require('./database/db');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const SECRET_PATH = path.join(__dirname, 'database', '.session_secret');

function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (fs.existsSync(SECRET_PATH)) {
    return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, secret, 'utf8');
  return secret;
}

const SESSION_SECRET = getSessionSecret();
const COOKIE_NAME = 'lib_session';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (parsed.exp && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function getSessionUser(req, db) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  const payload = verifyToken(token);
  if (!payload) return null;

  if (payload.role === 'member') {
    const member = db
      .prepare('SELECT member_id, full_name, username, email, phone, created_at FROM members WHERE member_id = ?')
      .get(payload.id);
    return member ? { role: 'member', user: member } : null;
  }
  if (payload.role === 'admin') {
    const admin = db
      .prepare('SELECT admin_id, full_name, username, role_title, created_at FROM admins WHERE admin_id = ?')
      .get(payload.id);
    return admin ? { role: 'admin', user: admin } : null;
  }
  return null;
}

function setSessionCookie(res, role, id) {
  const token = signToken({ role, id, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
};

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        settled = true;
        req.destroy();
        reject(new HttpError(413, 'ขนาดข้อมูลเกินที่กำหนด'));
      }
    });
    req.on('end', () => {
      if (settled) return;
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'รูปแบบข้อมูล JSON ไม่ถูกต้อง'));
      }
    });
    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (resolved !== PUBLIC_DIR && !resolved.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('Forbidden');
    return;
  }
  fs.readFile(resolved, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, SECURITY_HEADERS);
        res.end('Not Found');
      } else {
        res.writeHead(500, SECURITY_HEADERS);
        res.end('Server Error');
      }
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    });
    res.end(content);
  });
}

function createAppServer(customDbPath) {
  const db = initDatabase(customDbPath);

  return http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;
    const method = req.method;

    try {
      if (!pathname.startsWith('/api/')) {
        return serveStatic(req, res, pathname);
      }

      // 1. Health & Stats
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, database: 'SQLite', status: 'connected' });
      }

      if (method === 'GET' && pathname === '/api/stats') {
        const stats = {
          total_books: db.prepare('SELECT COUNT(*) AS c FROM books').get().c,
          available_books: db.prepare("SELECT COUNT(*) AS c FROM books WHERE status = 'available'").get().c,
          borrowed_books: db.prepare("SELECT COUNT(*) AS c FROM books WHERE status = 'borrowed'").get().c,
          total_members: db.prepare('SELECT COUNT(*) AS c FROM members').get().c,
          total_admins: db.prepare('SELECT COUNT(*) AS c FROM admins').get().c,
          total_records: db.prepare('SELECT COUNT(*) AS c FROM borrow_records').get().c
        };
        return sendJson(res, 200, stats);
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        const session = getSessionUser(req, db);
        return sendJson(res, 200, session || { role: null, user: null });
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        clearSessionCookie(res);
        return sendJson(res, 200, { ok: true });
      }

      // 2.2.4 Register Member
      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const full_name = String(body.full_name || '').trim();
        const username = String(body.username || '').trim().toLowerCase();
        const email = String(body.email || '').trim().toLowerCase();
        const phone = String(body.phone || '').trim();
        const password = String(body.password || '');

        if (!full_name || !username || !email || !phone || password.length < 4) {
          return sendJson(res, 400, { error: 'กรุณากรอกข้อมูลให้ครบถ้วน และรหัสผ่านอย่างน้อย 4 ตัวอักษร' });
        }
        if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
          return sendJson(res, 400, { error: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษหรือตัวเลข 3-30 ตัวอักษร' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return sendJson(res, 400, { error: 'รูปแบบอีเมลไม่ถูกต้อง' });
        }
        if (phone.replace(/\D/g, '').length < 9) {
          return sendJson(res, 400, { error: 'กรุณากรอกเบอร์โทรศัพท์อย่างน้อย 9 หลัก' });
        }

        const existing = db
          .prepare('SELECT member_id FROM members WHERE username = ? OR email = ?')
          .get(username, email);
        if (existing) {
          return sendJson(res, 409, { error: 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานแล้ว' });
        }

        const result = db
          .prepare('INSERT INTO members (full_name, username, password_hash, email, phone) VALUES (?, ?, ?, ?, ?)')
          .run(full_name, username, hashPassword(password), email, phone);

        const member = db
          .prepare('SELECT member_id, full_name, username, email, phone, created_at FROM members WHERE member_id = ?')
          .get(result.lastInsertRowid);

        setSessionCookie(res, 'member', member.member_id);
        return sendJson(res, 201, { role: 'member', user: member });
      }

      // 2.2.5 Member Login
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim().toLowerCase();
        const password = String(body.password || '');

        const row = db.prepare('SELECT * FROM members WHERE username = ?').get(username);
        if (!row || !verifyPassword(password, row.password_hash)) {
          return sendJson(res, 401, { error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
        }

        const user = {
          member_id: row.member_id,
          full_name: row.full_name,
          username: row.username,
          email: row.email,
          phone: row.phone,
          created_at: row.created_at
        };
        setSessionCookie(res, 'member', row.member_id);
        return sendJson(res, 200, { role: 'member', user });
      }

      // 2.2.11 Admin Login
      if (method === 'POST' && pathname === '/api/auth/admin-login') {
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim().toLowerCase();
        const password = String(body.password || '');

        const row = db.prepare('SELECT * FROM admins WHERE username = ?').get(username);
        if (!row || !verifyPassword(password, row.password_hash)) {
          return sendJson(res, 401, { error: 'บัญชีผู้ดูแลระบบหรือรหัสผ่านไม่ถูกต้อง' });
        }

        const user = {
          admin_id: row.admin_id,
          full_name: row.full_name,
          username: row.username,
          role_title: row.role_title,
          created_at: row.created_at
        };
        setSessionCookie(res, 'admin', row.admin_id);
        return sendJson(res, 200, { role: 'admin', user });
      }

      // 2.2.6 & 2.2.7 Books List & Status
      if (method === 'GET' && pathname === '/api/books') {
        const session = getSessionUser(req, db);
        const q = String(parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
        const status = String(parsedUrl.searchParams.get('status') || 'all');
        const category = String(parsedUrl.searchParams.get('category') || 'all');

        const conditions = [];
        const params = [];

        if (q) {
          const normalizedQ = q.replace(/^isbn\s*:\s*/i, '').trim();
          const compactQ = normalizedQ.replace(/-/g, '');
          const idQ = normalizedQ.replace(/^#/, '');
          const like = `%${normalizedQ || q}%`;
          const compactLike = `%${compactQ || normalizedQ || q}%`;
          conditions.push(
            "(LOWER(b.title) LIKE ? OR LOWER(b.author) LIKE ? OR LOWER(b.isbn) LIKE ? OR REPLACE(LOWER(b.isbn), '-', '') LIKE ? OR LOWER(b.category) LIKE ? OR CAST(b.book_id AS TEXT) = ?)"
          );
          params.push(like, like, like, compactLike, like, idQ);
        }
        if (status === 'available' || status === 'borrowed') {
          conditions.push('b.status = ?');
          params.push(status);
        }
        if (category && category !== 'all') {
          conditions.push('b.category = ?');
          params.push(category);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const rows = db
          .prepare(
            `SELECT b.*,
                    br.record_id AS active_record_id,
                    br.member_id AS active_member_id,
                    br.due_date AS active_due_date,
                    COALESCE(rv.review_count, 0) AS review_count,
                    rv.avg_rating AS avg_rating
             FROM books b
             LEFT JOIN borrow_records br
               ON br.book_id = b.book_id AND br.status = 'borrowed'
             LEFT JOIN (
               SELECT book_id, COUNT(*) AS review_count, ROUND(AVG(rating), 1) AS avg_rating
               FROM book_reviews
               GROUP BY book_id
             ) rv ON rv.book_id = b.book_id
             ${whereClause}
             ORDER BY b.book_id DESC`
          )
          .all(...params);

        const books = rows.map((r) => ({
          book_id: r.book_id,
          isbn: r.isbn,
          title: r.title,
          author: r.author,
          category: r.category,
          cover_color: r.cover_color,
          cover_image: r.cover_image || '',
          status: r.status,
          status_label: r.status === 'available' ? 'หนังสือว่างสามารถยืมได้' : 'หนังสือถูกยืมแล้ว',
          created_at: r.created_at,
          active_record_id: session && session.role === 'member' && r.active_member_id === session.user.member_id ? r.active_record_id : null,
          borrowed_by_me: Boolean(session && session.role === 'member' && r.active_member_id === session.user.member_id),
          due_date: r.active_due_date || null,
          review_count: Number(r.review_count || 0),
          avg_rating: r.avg_rating === null || r.avg_rating === undefined ? null : Number(r.avg_rating)
        }));

        return sendJson(res, 200, { books });
      }

      // Book Reviews: List for a book
      if (method === 'GET' && pathname === '/api/reviews') {
        const session = getSessionUser(req, db);
        const book_id = Number(parsedUrl.searchParams.get('book_id'));
        if (!Number.isInteger(book_id) || book_id <= 0) {
          return sendJson(res, 400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
        }

        const book = db.prepare('SELECT book_id FROM books WHERE book_id = ?').get(book_id);
        if (!book) {
          return sendJson(res, 404, { error: 'ไม่พบข้อมูลหนังสือ' });
        }

        const rows = db
          .prepare(
            `SELECT r.review_id, r.book_id, r.member_id, r.rating, r.comment, r.created_at,
                    m.full_name AS member_name, m.username AS member_username
             FROM book_reviews r
             JOIN members m ON m.member_id = r.member_id
             WHERE r.book_id = ?
             ORDER BY r.review_id DESC`
          )
          .all(book_id);

        const summary = db
          .prepare('SELECT COUNT(*) AS review_count, ROUND(AVG(rating), 1) AS avg_rating FROM book_reviews WHERE book_id = ?')
          .get(book_id);

        const reviews = rows.map((r) => ({
          ...r,
          is_mine: Boolean(session && session.role === 'member' && r.member_id === session.user.member_id)
        }));
        const my_review = reviews.find((r) => r.is_mine) || null;

        return sendJson(res, 200, {
          book_id,
          review_count: Number(summary.review_count || 0),
          avg_rating: summary.avg_rating === null || summary.avg_rating === undefined ? null : Number(summary.avg_rating),
          reviews,
          my_review
        });
      }

      // Book Reviews: Create or update member review
      if (method === 'POST' && pathname === '/api/reviews') {
        const session = getSessionUser(req, db);
        if (!session || session.role !== 'member') {
          return sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบสมาชิกก่อนเขียนรีวิวหนังสือ' });
        }

        const body = await readJsonBody(req);
        const book_id = Number(body.book_id);
        const rating = Number(body.rating);
        const comment = String(body.comment || '').trim().slice(0, 500);

        if (!Number.isInteger(book_id) || book_id <= 0) {
          return sendJson(res, 400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
        }
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          return sendJson(res, 400, { error: 'กรุณาให้คะแนนตั้งแต่ 1 ถึง 5 ดาว' });
        }
        if (!comment) {
          return sendJson(res, 400, { error: 'กรุณาเขียนข้อความรีวิวหนังสือ' });
        }

        const book = db.prepare('SELECT book_id FROM books WHERE book_id = ?').get(book_id);
        if (!book) {
          return sendJson(res, 404, { error: 'ไม่พบข้อมูลหนังสือ' });
        }

        const now = formatLocalDateTime(new Date());
        db.prepare(
          `INSERT INTO book_reviews (book_id, member_id, rating, comment, created_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(book_id, member_id)
           DO UPDATE SET rating = excluded.rating, comment = excluded.comment, created_at = excluded.created_at`
        ).run(book_id, session.user.member_id, rating, comment, now);

        const review = db
          .prepare(
            `SELECT r.review_id, r.book_id, r.member_id, r.rating, r.comment, r.created_at,
                    m.full_name AS member_name, m.username AS member_username
             FROM book_reviews r
             JOIN members m ON m.member_id = r.member_id
             WHERE r.book_id = ? AND r.member_id = ?`
          )
          .get(book_id, session.user.member_id);

        const summary = db
          .prepare('SELECT COUNT(*) AS review_count, ROUND(AVG(rating), 1) AS avg_rating FROM book_reviews WHERE book_id = ?')
          .get(book_id);

        return sendJson(res, 201, {
          message: 'บันทึกรีวิวหนังสือเรียบร้อยแล้ว',
          review: { ...review, is_mine: true },
          review_count: Number(summary.review_count || 0),
          avg_rating: summary.avg_rating === null || summary.avg_rating === undefined ? null : Number(summary.avg_rating)
        });
      }

      // Book Reviews: Delete own review (or admin)
      if (method === 'DELETE' && pathname === '/api/reviews') {
        const session = getSessionUser(req, db);
        if (!session) {
          return sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบก่อนลบรีวิว' });
        }

        let review_id = Number(parsedUrl.searchParams.get('review_id'));
        if (!review_id) {
          const body = await readJsonBody(req);
          review_id = Number(body.review_id);
        }
        if (!Number.isInteger(review_id) || review_id <= 0) {
          return sendJson(res, 400, { error: 'รหัสรีวิวไม่ถูกต้อง' });
        }

        const existing = db.prepare('SELECT * FROM book_reviews WHERE review_id = ?').get(review_id);
        if (!existing) {
          return sendJson(res, 404, { error: 'ไม่พบรีวิวนี้' });
        }
        if (session.role === 'member' && existing.member_id !== session.user.member_id) {
          return sendJson(res, 403, { error: 'คุณไม่มีสิทธิ์ลบรีวิวของผู้อื่น' });
        }

        db.prepare('DELETE FROM book_reviews WHERE review_id = ?').run(review_id);
        const summary = db
          .prepare('SELECT COUNT(*) AS review_count, ROUND(AVG(rating), 1) AS avg_rating FROM book_reviews WHERE book_id = ?')
          .get(existing.book_id);

        return sendJson(res, 200, {
          message: 'ลบรีวิวเรียบร้อยแล้ว',
          book_id: existing.book_id,
          review_count: Number(summary.review_count || 0),
          avg_rating: summary.avg_rating === null || summary.avg_rating === undefined ? null : Number(summary.avg_rating)
        });
      }

      // 2.2.8 Borrow Book
      if (method === 'POST' && pathname === '/api/borrow') {
        const session = getSessionUser(req, db);
        if (!session || session.role !== 'member') {
          return sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบสมาชิกก่อนทำการยืมหนังสือ' });
        }

        const body = await readJsonBody(req);
        const book_id = Number(body.book_id);
        const rawDays = body.days === undefined || body.days === null || body.days === '' ? 7 : Number(body.days);
        const note = String(body.note || '').trim().slice(0, 200);

        if (!Number.isInteger(book_id) || book_id <= 0) {
          return sendJson(res, 400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
        }
        if (!Number.isInteger(rawDays) || rawDays < 1 || rawDays > 30) {
          return sendJson(res, 400, { error: 'ระยะเวลายืมต้องอยู่ระหว่าง 1 ถึง 30 วัน' });
        }
        const days = rawDays;

        db.exec('BEGIN IMMEDIATE');
        try {
          const book = db.prepare('SELECT * FROM books WHERE book_id = ?').get(book_id);
          if (!book) {
            db.exec('ROLLBACK');
            return sendJson(res, 404, { error: 'ไม่พบข้อมูลหนังสือ' });
          }
          if (book.status !== 'available') {
            db.exec('ROLLBACK');
            return sendJson(res, 409, { error: 'หนังสือเล่มนี้ถูกยืมแล้ว ไม่สามารถยืมซ้ำได้' });
          }

          const borrowDate = formatLocalDateTime(new Date());
          const dueDate = daysFromNow(days);

          db.prepare("UPDATE books SET status = 'borrowed' WHERE book_id = ?").run(book_id);
          const insertRes = db
            .prepare(
              "INSERT INTO borrow_records (member_id, book_id, borrow_date, due_date, status, note) VALUES (?, ?, ?, ?, 'borrowed', ?)"
            )
            .run(session.user.member_id, book_id, borrowDate, dueDate, note);

          db.exec('COMMIT');

          const record = db
            .prepare(
              `SELECT br.*, b.title, b.author, b.isbn, b.category
               FROM borrow_records br
               JOIN books b ON b.book_id = br.book_id
               WHERE br.record_id = ?`
            )
            .get(insertRes.lastInsertRowid);

          return sendJson(res, 201, { message: 'ยืมหนังสือสำเร็จ', record });
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }

      // 2.2.9 & 2.2.10 My Borrows / Return / History
      if (method === 'GET' && pathname === '/api/my-borrows') {
        const session = getSessionUser(req, db);
        if (!session || session.role !== 'member') {
          return sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบสมาชิก' });
        }

        const status = parsedUrl.searchParams.get('status');
        let query = `
          SELECT br.*, b.title, b.author, b.isbn, b.category, b.cover_color
          FROM borrow_records br
          JOIN books b ON b.book_id = br.book_id
          WHERE br.member_id = ?
        `;
        const params = [session.user.member_id];
        if (status === 'borrowed' || status === 'returned') {
          query += ' AND br.status = ?';
          params.push(status);
        }
        query += ' ORDER BY br.record_id DESC';

        const records = db.prepare(query).all(...params);
        return sendJson(res, 200, { records });
      }

      // 2.2.9 Return Book
      if (method === 'POST' && pathname === '/api/return') {
        const session = getSessionUser(req, db);
        if (!session) {
          return sendJson(res, 401, { error: 'กรุณาเข้าสู่ระบบก่อนทำการคืนหนังสือ' });
        }

        const body = await readJsonBody(req);
        const record_id = Number(body.record_id);
        if (!Number.isInteger(record_id) || record_id <= 0) {
          return sendJson(res, 400, { error: 'รหัสรายการยืมไม่ถูกต้อง' });
        }

        db.exec('BEGIN IMMEDIATE');
        try {
          const record = db.prepare('SELECT * FROM borrow_records WHERE record_id = ?').get(record_id);
          if (!record) {
            db.exec('ROLLBACK');
            return sendJson(res, 404, { error: 'ไม่พบรายการยืมนี้' });
          }
          if (session.role === 'member' && record.member_id !== session.user.member_id) {
            db.exec('ROLLBACK');
            return sendJson(res, 403, { error: 'คุณไม่มีสิทธิ์คืนรายการยืมของผู้อื่น' });
          }
          if (record.status === 'returned') {
            db.exec('ROLLBACK');
            return sendJson(res, 409, { error: 'หนังสือรายการนี้ถูกคืนเรียบร้อยแล้ว' });
          }

          const returnDate = formatLocalDateTime(new Date());
          db.prepare("UPDATE borrow_records SET status = 'returned', return_date = ? WHERE record_id = ?").run(
            returnDate,
            record_id
          );
          db.prepare("UPDATE books SET status = 'available' WHERE book_id = ?").run(record.book_id);

          db.exec('COMMIT');
          return sendJson(res, 200, { message: 'คืนหนังสือสำเร็จ', record_id, return_date: returnDate });
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }

      // 2.2.12 Admin - Members List
      if (method === 'GET' && pathname === '/api/admin/members') {
        const session = getSessionUser(req, db);
        if (!session || session.role !== 'admin') {
          return sendJson(res, 403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
        }

        const members = db
          .prepare(
            `SELECT m.member_id, m.full_name, m.username, m.email, m.phone, m.created_at,
                    COUNT(CASE WHEN br.status = 'borrowed' THEN 1 END) AS active_borrows,
                    COUNT(br.record_id) AS total_borrows
             FROM members m
             LEFT JOIN borrow_records br ON br.member_id = m.member_id
             GROUP BY m.member_id
             ORDER BY m.member_id ASC`
          )
          .all();

        return sendJson(res, 200, { members });
      }

      // 2.2.13 Admin - Add Book
      if (method === 'POST' && pathname === '/api/admin/books') {
        const session = getSessionUser(req, db);
        if (!session || session.role !== 'admin') {
          return sendJson(res, 403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
        }

        const body = await readJsonBody(req);
        const isbn = String(body.isbn || '').trim();
        const title = String(body.title || '').trim();
        const author = String(body.author || '').trim();
        const category = String(body.category || '').trim() || 'ทั่วไป';
        const cover_color = /^#[0-9a-fA-F]{6}$/.test(String(body.cover_color || ''))
          ? body.cover_color
          : '#1b4332';
        const rawCoverImg = String(body.cover_image || '').trim();
        const cover_image = /^(\.\/covers\/[a-zA-Z0-9._-]+|https?:\/\/\S+)$/.test(rawCoverImg)
          ? rawCoverImg
          : '';

        if (!isbn || !title || !author) {
          return sendJson(res, 400, { error: 'กรุณากรอกรหัส ISBN ชื่อหนังสือ และผู้แต่งให้ครบถ้วน' });
        }

        const dup = db.prepare('SELECT book_id FROM books WHERE isbn = ?').get(isbn);
        if (dup) {
          return sendJson(res, 409, { error: 'รหัส ISBN นี้มีอยู่ในระบบแล้ว' });
        }

        const resInsert = db
          .prepare("INSERT INTO books (isbn, title, author, category, cover_color, cover_image, status) VALUES (?, ?, ?, ?, ?, ?, 'available')")
          .run(isbn, title, author, category, cover_color, cover_image);

        const book = db.prepare('SELECT * FROM books WHERE book_id = ?').get(resInsert.lastInsertRowid);
        return sendJson(res, 201, { message: 'เพิ่มรายการหนังสือเรียบร้อยแล้ว', book });
      }

      // Admin - Delete Book (only if not currently borrowed)
      if (method === 'DELETE' && pathname === '/api/admin/books') {
        const session = getSessionUser(req, db);
        if (!session || session.role !== 'admin') {
          return sendJson(res, 403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
        }

        let book_id = Number(parsedUrl.searchParams.get('book_id'));
        if (!book_id) {
          const body = await readJsonBody(req);
          book_id = Number(body.book_id);
        }
        if (!Number.isInteger(book_id) || book_id <= 0) {
          return sendJson(res, 400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
        }

        const book = db.prepare('SELECT * FROM books WHERE book_id = ?').get(book_id);
        if (!book) {
          return sendJson(res, 404, { error: 'ไม่พบข้อมูลหนังสือ' });
        }
        if (book.status === 'borrowed') {
          return sendJson(res, 409, { error: 'ไม่สามารถลบหนังสือที่กำลังถูกยืมอยู่ได้' });
        }

        db.prepare('DELETE FROM books WHERE book_id = ?').run(book_id);
        return sendJson(res, 200, { message: 'ลบรายการหนังสือเรียบร้อยแล้ว', book_id });
      }

      // 2.2.14 Admin - Borrowed Books
      if (method === 'GET' && pathname === '/api/admin/borrowed') {
        const session = getSessionUser(req, db);
        if (!session || session.role !== 'admin') {
          return sendJson(res, 403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
        }

        const borrowed = db
          .prepare(
            `SELECT br.record_id, br.borrow_date, br.due_date, br.note, br.status,
                    b.book_id, b.isbn, b.title, b.author, b.category, b.cover_color,
                    m.member_id, m.full_name AS member_name, m.username AS member_username, m.phone AS member_phone
             FROM borrow_records br
             JOIN books b ON b.book_id = br.book_id
             JOIN members m ON m.member_id = br.member_id
             WHERE br.status = 'borrowed'
             ORDER BY br.record_id DESC`
          )
          .all();

        return sendJson(res, 200, { borrowed });
      }

      return sendJson(res, 404, { error: 'API endpoint not found' });
    } catch (err) {
      if (err instanceof HttpError) {
        return sendJson(res, err.statusCode, { error: err.message });
      }
      console.error('Server error:', err);
      return sendJson(res, 500, { error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
    }
  });
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`Mobile Library Web App running at http://${HOST}:${PORT}`);
  });
}

module.exports = { createAppServer };
