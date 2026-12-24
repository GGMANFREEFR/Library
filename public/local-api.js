(function (global) {
  const DB_KEY = 'hedwig_library_db_v1';
  const SESSION_KEY = 'hedwig_library_session_v1';

  function formatLocalDateTime(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function daysFromNow(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return formatLocalDateTime(d);
  }

  function createSeedData() {
    const now = formatLocalDateTime(new Date());
    return {
      nextIds: {
        members: 5,
        admins: 4,
        books: 9,
        borrow_records: 5,
        book_reviews: 7
      },
      members: [
        { member_id: 1, full_name: 'สมชาย ใจดี', username: 'somchai', password: '123456', email: 'somchai@example.com', phone: '081-234-5678', created_at: now },
        { member_id: 2, full_name: 'สุดา รักเรียน', username: 'suda', password: '123456', email: 'suda@example.com', phone: '082-345-6789', created_at: now },
        { member_id: 3, full_name: 'อนันต์ พัฒนา', username: 'anan', password: '123456', email: 'anan@example.com', phone: '083-456-7890', created_at: now },
        { member_id: 4, full_name: 'มาลี ศรีสุข', username: 'malee', password: '123456', email: 'malee@example.com', phone: '084-567-8901', created_at: now }
      ],
      admins: [
        { admin_id: 1, full_name: 'ผู้ดูแลระบบหลัก', username: 'admin', password: 'admin1234', role_title: 'หัวหน้าบรรณารักษ์', created_at: now },
        { admin_id: 2, full_name: 'กนกวรรณ บรรณารักษ์', username: 'librarian1', password: 'admin1234', role_title: 'บรรณารักษ์ฝ่ายบริการ', created_at: now },
        { admin_id: 3, full_name: 'ธนพล ดูแลระบบ', username: 'librarian2', password: 'admin1234', role_title: 'ผู้ดูแลฐานข้อมูล', created_at: now }
      ],
      books: [
        { book_id: 1, isbn: '978-616-010-101-1', title: 'การพัฒนาเว็บแอปพลิเคชันสมัยใหม่', author: 'ดร.สมศักดิ์ เทคโนโลยี', category: 'คอมพิวเตอร์', cover_color: '#1e3a8a', cover_image: './covers/book-1.jpg', status: 'borrowed', created_at: now },
        { book_id: 2, isbn: '978-616-010-102-8', title: 'การออกแบบฐานข้อมูลเชิงสัมพันธ์', author: 'อ.วิภาดา ข้อมูลดี', category: 'ฐานข้อมูล', cover_color: '#0f766e', cover_image: './covers/book-2.jpg', status: 'available', created_at: now },
        { book_id: 3, isbn: '978-616-010-103-5', title: 'พื้นฐานการเขียนโปรแกรมบนมือถือ', author: 'ดร.กิตติพงษ์ โมบาย', category: 'พัฒนาแอป', cover_color: '#6d28d9', cover_image: './covers/book-3.jpg', status: 'borrowed', created_at: now },
        { book_id: 4, isbn: '978-616-010-104-2', title: 'UX/UI Design สำหรับอุปกรณ์เคลื่อนที่', author: 'ณัฐชา ออกแบบสวย', category: 'การออกแบบ', cover_color: '#be185d', cover_image: './covers/book-4.jpg', status: 'available', created_at: now },
        { book_id: 5, isbn: '978-616-010-105-9', title: 'ปัญญาประดิษฐ์และแมชชีนเลิร์นนิง', author: 'รศ.ดร.ปิยะ ฉลาดล้ำ', category: 'AI & Data', cover_color: '#c2410c', cover_image: './covers/book-5.jpg', status: 'available', created_at: now },
        { book_id: 6, isbn: '978-616-010-106-6', title: 'JavaScript & Node.js ฉบับสมบูรณ์', author: 'ธนากร โค้ดคลีน', category: 'คอมพิวเตอร์', cover_color: '#0369a1', cover_image: './covers/book-6.jpg', status: 'available', created_at: now },
        { book_id: 7, isbn: '978-616-010-107-3', title: 'การบริหารโครงการซอฟต์แวร์ยุค Agile', author: 'ปรีชา จัดการดี', category: 'การจัดการ', cover_color: '#15803d', cover_image: './covers/book-7.jpg', status: 'available', created_at: now },
        { book_id: 8, isbn: '978-616-010-108-0', title: 'ความปลอดภัยไซเบอร์เบื้องต้น', author: 'พลวัต ป้องกันภัย', category: 'ความปลอดภัย', cover_color: '#991b1b', cover_image: './covers/book-8.jpg', status: 'available', created_at: now }
      ],
      borrow_records: [
        { record_id: 1, member_id: 1, book_id: 1, borrow_date: daysFromNow(-3), due_date: daysFromNow(4), return_date: null, status: 'borrowed', note: 'ยืมเพื่อทำโครงงานรายวิชา' },
        { record_id: 2, member_id: 2, book_id: 3, borrow_date: daysFromNow(-2), due_date: daysFromNow(5), return_date: null, status: 'borrowed', note: 'อ่านเตรียมสอบกลางภาค' },
        { record_id: 3, member_id: 1, book_id: 2, borrow_date: daysFromNow(-12), due_date: daysFromNow(-5), return_date: daysFromNow(-6), status: 'returned', note: 'คืนตรงเวลา' },
        { record_id: 4, member_id: 3, book_id: 4, borrow_date: daysFromNow(-9), due_date: daysFromNow(-2), return_date: daysFromNow(-3), status: 'returned', note: 'สภาพหนังสือเรียบร้อย' }
      ],
      book_reviews: [
        { review_id: 1, book_id: 1, member_id: 1, rating: 5, comment: 'เนื้อหาทันสมัย อธิบายสถาปัตยกรรมเว็บแอปได้เข้าใจง่ายมากครับ', created_at: daysFromNow(-2) },
        { review_id: 2, book_id: 1, member_id: 2, rating: 4, comment: 'มีตัวอย่างโค้ดครบ เหมาะสำหรับนำไปต่อยอดทำโปรเจกต์จบ', created_at: daysFromNow(-1) },
        { review_id: 3, book_id: 2, member_id: 1, rating: 5, comment: 'อธิบายการออกแบบ ER-Diagram และการทำ Normalization ได้ละเอียดดีมาก', created_at: daysFromNow(-5) },
        { review_id: 4, book_id: 2, member_id: 3, rating: 5, comment: 'อ่านแล้วเข้าใจ Primary Key กับ Foreign Key ชัดเจนขึ้นเยอะเลย', created_at: daysFromNow(-4) },
        { review_id: 5, book_id: 3, member_id: 2, rating: 4, comment: 'ปูพื้นฐาน Mobile App ได้ดี มีภาพประกอบชัดเจน', created_at: daysFromNow(-1) },
        { review_id: 6, book_id: 4, member_id: 3, rating: 5, comment: 'ไอเดียการออกแบบ UX/UI บนมือถือสวยมาก ใช้เป็นแนวทางทำ UI ได้จริง', created_at: daysFromNow(-3) }
      ]
    };
  }

  let memoryDb = null;
  let memorySession = null;

  const DEFAULT_COVERS = {
    '978-616-010-101-1': './covers/book-1.jpg',
    '978-616-010-102-8': './covers/book-2.jpg',
    '978-616-010-103-5': './covers/book-3.jpg',
    '978-616-010-104-2': './covers/book-4.jpg',
    '978-616-010-105-9': './covers/book-5.jpg',
    '978-616-010-106-6': './covers/book-6.jpg',
    '978-616-010-107-3': './covers/book-7.jpg',
    '978-616-010-108-0': './covers/book-8.jpg'
  };

  function backfillCovers(db) {
    let changed = false;
    for (const b of db.books) {
      if (DEFAULT_COVERS[b.isbn] && (!b.cover_image || b.cover_image.endsWith('.svg'))) {
        b.cover_image = DEFAULT_COVERS[b.isbn];
        changed = true;
      }
    }
    return changed;
  }

  function loadDb() {
    try {
      const raw = global.localStorage.getItem(DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (backfillCovers(parsed)) {
          global.localStorage.setItem(DB_KEY, JSON.stringify(parsed));
        }
        return parsed;
      }
      const seeded = createSeedData();
      global.localStorage.setItem(DB_KEY, JSON.stringify(seeded));
      return seeded;
    } catch {
      if (!memoryDb) memoryDb = createSeedData();
      return memoryDb;
    }
  }

  function saveDb(db) {
    memoryDb = db;
    try {
      global.localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      // ignore storage quota / private mode
    }
  }

  function loadSessionRaw() {
    try {
      const raw = global.localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return memorySession;
    }
  }

  function saveSessionRaw(sess) {
    memorySession = sess;
    try {
      if (sess) {
        global.localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      } else {
        global.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }

  function sanitizeMember(m) {
    return {
      member_id: m.member_id,
      full_name: m.full_name,
      username: m.username,
      email: m.email,
      phone: m.phone,
      created_at: m.created_at
    };
  }

  function sanitizeAdmin(a) {
    return {
      admin_id: a.admin_id,
      full_name: a.full_name,
      username: a.username,
      role_title: a.role_title,
      created_at: a.created_at
    };
  }

  function getSessionUser(db) {
    const sess = loadSessionRaw();
    if (!sess) return null;
    if (sess.role === 'member') {
      const m = db.members.find((item) => item.member_id === sess.id);
      return m ? { role: 'member', user: sanitizeMember(m) } : null;
    }
    if (sess.role === 'admin') {
      const a = db.admins.find((item) => item.admin_id === sess.id);
      return a ? { role: 'admin', user: sanitizeAdmin(a) } : null;
    }
    return null;
  }

  function getBookReviewStats(db, bookId) {
    const list = db.book_reviews.filter((r) => r.book_id === bookId);
    if (!list.length) return { review_count: 0, avg_rating: null };
    const sum = list.reduce((acc, r) => acc + r.rating, 0);
    return {
      review_count: list.length,
      avg_rating: Math.round((sum / list.length) * 10) / 10
    };
  }

  function resp(status, data) {
    return { ok: status >= 200 && status < 300, status, data };
  }

  global.resetLocalLibraryDemo = function () {
    const fresh = createSeedData();
    saveDb(fresh);
    saveSessionRaw(null);
  };

  global.localLibraryApi = async function (pathWithQuery, options = {}) {
    const method = String(options.method || 'GET').toUpperCase();
    const url = new URL(pathWithQuery, 'https://local.library');
    const pathname = url.pathname;
    const body = options.body ? JSON.parse(options.body) : {};
    const db = loadDb();
    const session = getSessionUser(db);

    if (method === 'GET' && pathname === '/api/health') {
      return resp(200, { ok: true, database: 'Browser LocalStorage DB', status: 'connected' });
    }

    if (method === 'GET' && pathname === '/api/stats') {
      return resp(200, {
        total_books: db.books.length,
        available_books: db.books.filter((b) => b.status === 'available').length,
        borrowed_books: db.books.filter((b) => b.status === 'borrowed').length,
        total_members: db.members.length,
        total_admins: db.admins.length,
        total_records: db.borrow_records.length
      });
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      return resp(200, session || { role: null, user: null });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      saveSessionRaw(null);
      return resp(200, { ok: true });
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      const full_name = String(body.full_name || '').trim();
      const username = String(body.username || '').trim().toLowerCase();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');

      if (!full_name || !username || !email || !phone || password.length < 4) {
        return resp(400, { error: 'กรุณากรอกข้อมูลให้ครบถ้วน และรหัสผ่านอย่างน้อย 4 ตัวอักษร' });
      }
      if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
        return resp(400, { error: 'ชื่อผู้ใช้ต้องเป็นภาษาอังกฤษหรือตัวเลข 3-30 ตัวอักษร' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return resp(400, { error: 'รูปแบบอีเมลไม่ถูกต้อง' });
      }
      if (phone.replace(/\D/g, '').length < 9) {
        return resp(400, { error: 'กรุณากรอกเบอร์โทรศัพท์อย่างน้อย 9 หลัก' });
      }
      if (db.members.some((m) => m.username === username || m.email === email)) {
        return resp(409, { error: 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานแล้ว' });
      }

      const member = {
        member_id: db.nextIds.members++,
        full_name,
        username,
        password,
        email,
        phone,
        created_at: formatLocalDateTime(new Date())
      };
      db.members.push(member);
      saveDb(db);
      saveSessionRaw({ role: 'member', id: member.member_id });
      return resp(201, { role: 'member', user: sanitizeMember(member) });
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      const row = db.members.find((m) => m.username === username && m.password === password);
      if (!row) {
        return resp(401, { error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
      }
      saveSessionRaw({ role: 'member', id: row.member_id });
      return resp(200, { role: 'member', user: sanitizeMember(row) });
    }

    if (method === 'POST' && pathname === '/api/auth/admin-login') {
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      const row = db.admins.find((a) => a.username === username && a.password === password);
      if (!row) {
        return resp(401, { error: 'บัญชีผู้ดูแลระบบหรือรหัสผ่านไม่ถูกต้อง' });
      }
      saveSessionRaw({ role: 'admin', id: row.admin_id });
      return resp(200, { role: 'admin', user: sanitizeAdmin(row) });
    }

    if (method === 'GET' && pathname === '/api/books') {
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const status = String(url.searchParams.get('status') || 'all');
      const category = String(url.searchParams.get('category') || 'all');

      let filtered = [...db.books];
      if (q) {
        const normalizedQ = q.replace(/^isbn\s*:\s*/i, '').trim();
        const compactQ = normalizedQ.replace(/-/g, '');
        const idQ = normalizedQ.replace(/^#/, '');
        filtered = filtered.filter((b) => {
          const compactIsbn = b.isbn.toLowerCase().replace(/-/g, '');
          return (
            b.title.toLowerCase().includes(normalizedQ) ||
            b.author.toLowerCase().includes(normalizedQ) ||
            b.isbn.toLowerCase().includes(normalizedQ) ||
            (compactQ && compactIsbn.includes(compactQ)) ||
            b.category.toLowerCase().includes(normalizedQ) ||
            String(b.book_id) === idQ
          );
        });
      }
      if (status === 'available' || status === 'borrowed') {
        filtered = filtered.filter((b) => b.status === status);
      }
      if (category && category !== 'all') {
        filtered = filtered.filter((b) => b.category === category);
      }
      filtered.sort((a, b) => b.book_id - a.book_id);

      const books = filtered.map((b) => {
        const active = db.borrow_records.find((r) => r.book_id === b.book_id && r.status === 'borrowed');
        const stats = getBookReviewStats(db, b.book_id);
        const byMe = Boolean(session && session.role === 'member' && active && active.member_id === session.user.member_id);
        return {
          ...b,
          status_label: b.status === 'available' ? 'หนังสือว่างสามารถยืมได้' : 'หนังสือถูกยืมแล้ว',
          active_record_id: byMe ? active.record_id : null,
          borrowed_by_me: byMe,
          due_date: active ? active.due_date : null,
          review_count: stats.review_count,
          avg_rating: stats.avg_rating
        };
      });
      return resp(200, { books });
    }

    if (method === 'GET' && pathname === '/api/reviews') {
      const book_id = Number(url.searchParams.get('book_id'));
      if (!Number.isInteger(book_id) || book_id <= 0) {
        return resp(400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
      }
      if (!db.books.some((b) => b.book_id === book_id)) {
        return resp(404, { error: 'ไม่พบข้อมูลหนังสือ' });
      }
      const rows = db.book_reviews
        .filter((r) => r.book_id === book_id)
        .sort((a, b) => b.review_id - a.review_id)
        .map((r) => {
          const m = db.members.find((item) => item.member_id === r.member_id);
          return {
            ...r,
            member_name: m ? m.full_name : 'สมาชิก',
            member_username: m ? m.username : 'member',
            is_mine: Boolean(session && session.role === 'member' && r.member_id === session.user.member_id)
          };
        });
      const stats = getBookReviewStats(db, book_id);
      return resp(200, {
        book_id,
        review_count: stats.review_count,
        avg_rating: stats.avg_rating,
        reviews: rows,
        my_review: rows.find((r) => r.is_mine) || null
      });
    }

    if (method === 'POST' && pathname === '/api/reviews') {
      if (!session || session.role !== 'member') {
        return resp(401, { error: 'กรุณาเข้าสู่ระบบสมาชิกก่อนเขียนรีวิวหนังสือ' });
      }
      const book_id = Number(body.book_id);
      const rating = Number(body.rating);
      const comment = String(body.comment || '').trim().slice(0, 500);
      if (!Number.isInteger(book_id) || book_id <= 0) return resp(400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return resp(400, { error: 'กรุณาให้คะแนนตั้งแต่ 1 ถึง 5 ดาว' });
      if (!comment) return resp(400, { error: 'กรุณาเขียนข้อความรีวิวหนังสือ' });
      if (!db.books.some((b) => b.book_id === book_id)) return resp(404, { error: 'ไม่พบข้อมูลหนังสือ' });

      const now = formatLocalDateTime(new Date());
      let existing = db.book_reviews.find((r) => r.book_id === book_id && r.member_id === session.user.member_id);
      if (existing) {
        existing.rating = rating;
        existing.comment = comment;
        existing.created_at = now;
      } else {
        existing = {
          review_id: db.nextIds.book_reviews++,
          book_id,
          member_id: session.user.member_id,
          rating,
          comment,
          created_at: now
        };
        db.book_reviews.push(existing);
      }
      saveDb(db);
      const stats = getBookReviewStats(db, book_id);
      return resp(201, {
        message: 'บันทึกรีวิวหนังสือเรียบร้อยแล้ว',
        review: {
          ...existing,
          member_name: session.user.full_name,
          member_username: session.user.username,
          is_mine: true
        },
        review_count: stats.review_count,
        avg_rating: stats.avg_rating
      });
    }

    if (method === 'DELETE' && pathname === '/api/reviews') {
      if (!session) return resp(401, { error: 'กรุณาเข้าสู่ระบบก่อนลบรีวิว' });
      const review_id = Number(url.searchParams.get('review_id') || body.review_id);
      if (!Number.isInteger(review_id) || review_id <= 0) return resp(400, { error: 'รหัสรีวิวไม่ถูกต้อง' });
      const idx = db.book_reviews.findIndex((r) => r.review_id === review_id);
      if (idx === -1) return resp(404, { error: 'ไม่พบรีวิวนี้' });
      const existing = db.book_reviews[idx];
      if (session.role === 'member' && existing.member_id !== session.user.member_id) {
        return resp(403, { error: 'คุณไม่มีสิทธิ์ลบรีวิวของผู้อื่น' });
      }
      db.book_reviews.splice(idx, 1);
      saveDb(db);
      const stats = getBookReviewStats(db, existing.book_id);
      return resp(200, {
        message: 'ลบรีวิวเรียบร้อยแล้ว',
        book_id: existing.book_id,
        review_count: stats.review_count,
        avg_rating: stats.avg_rating
      });
    }

    if (method === 'POST' && pathname === '/api/borrow') {
      if (!session || session.role !== 'member') {
        return resp(401, { error: 'กรุณาเข้าสู่ระบบสมาชิกก่อนทำการยืมหนังสือ' });
      }
      const book_id = Number(body.book_id);
      const rawDays = body.days === undefined || body.days === null || body.days === '' ? 7 : Number(body.days);
      const note = String(body.note || '').trim().slice(0, 200);
      if (!Number.isInteger(book_id) || book_id <= 0) return resp(400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
      if (!Number.isInteger(rawDays) || rawDays < 1 || rawDays > 30) {
        return resp(400, { error: 'ระยะเวลายืมต้องอยู่ระหว่าง 1 ถึง 30 วัน' });
      }
      const days = rawDays;

      const book = db.books.find((b) => b.book_id === book_id);
      if (!book) return resp(404, { error: 'ไม่พบข้อมูลหนังสือ' });
      if (book.status !== 'available') return resp(409, { error: 'หนังสือเล่มนี้ถูกยืมแล้ว ไม่สามารถยืมซ้ำได้' });

      book.status = 'borrowed';
      const record = {
        record_id: db.nextIds.borrow_records++,
        member_id: session.user.member_id,
        book_id,
        borrow_date: formatLocalDateTime(new Date()),
        due_date: daysFromNow(days),
        return_date: null,
        status: 'borrowed',
        note
      };
      db.borrow_records.push(record);
      saveDb(db);
      return resp(201, {
        message: 'ยืมหนังสือสำเร็จ',
        record: { ...record, title: book.title, author: book.author, isbn: book.isbn, category: book.category }
      });
    }

    if (method === 'GET' && pathname === '/api/my-borrows') {
      if (!session || session.role !== 'member') {
        return resp(401, { error: 'กรุณาเข้าสู่ระบบสมาชิก' });
      }
      const status = url.searchParams.get('status');
      let records = db.borrow_records.filter((r) => r.member_id === session.user.member_id);
      if (status === 'borrowed' || status === 'returned') {
        records = records.filter((r) => r.status === status);
      }
      records = records
        .sort((a, b) => b.record_id - a.record_id)
        .map((r) => {
          const b = db.books.find((item) => item.book_id === r.book_id) || {};
          return { ...r, title: b.title, author: b.author, isbn: b.isbn, category: b.category, cover_color: b.cover_color };
        });
      return resp(200, { records });
    }

    if (method === 'POST' && pathname === '/api/return') {
      if (!session) return resp(401, { error: 'กรุณาเข้าสู่ระบบก่อนทำการคืนหนังสือ' });
      const record_id = Number(body.record_id);
      if (!Number.isInteger(record_id) || record_id <= 0) return resp(400, { error: 'รหัสรายการยืมไม่ถูกต้อง' });
      const record = db.borrow_records.find((r) => r.record_id === record_id);
      if (!record) return resp(404, { error: 'ไม่พบรายการยืมนี้' });
      if (session.role === 'member' && record.member_id !== session.user.member_id) {
        return resp(403, { error: 'คุณไม่มีสิทธิ์คืนรายการยืมของผู้อื่น' });
      }
      if (record.status === 'returned') return resp(409, { error: 'หนังสือรายการนี้ถูกคืนเรียบร้อยแล้ว' });

      record.status = 'returned';
      record.return_date = formatLocalDateTime(new Date());
      const book = db.books.find((b) => b.book_id === record.book_id);
      if (book) book.status = 'available';
      saveDb(db);
      return resp(200, { message: 'คืนหนังสือสำเร็จ', record_id, return_date: record.return_date });
    }

    if (method === 'GET' && pathname === '/api/admin/members') {
      if (!session || session.role !== 'admin') return resp(403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
      const members = db.members.map((m) => {
        const recs = db.borrow_records.filter((r) => r.member_id === m.member_id);
        return {
          ...sanitizeMember(m),
          active_borrows: recs.filter((r) => r.status === 'borrowed').length,
          total_borrows: recs.length
        };
      });
      return resp(200, { members });
    }

    if (method === 'POST' && pathname === '/api/admin/books') {
      if (!session || session.role !== 'admin') return resp(403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
      const isbn = String(body.isbn || '').trim();
      const title = String(body.title || '').trim();
      const author = String(body.author || '').trim();
      const category = String(body.category || '').trim() || 'ทั่วไป';
      const cover_color = /^#[0-9a-fA-F]{6}$/.test(String(body.cover_color || '')) ? body.cover_color : '#1b4332';
      const rawCoverImg = String(body.cover_image || '').trim();
      const cover_image = /^(\.\/covers\/[a-zA-Z0-9._-]+|https?:\/\/\S+)$/.test(rawCoverImg) ? rawCoverImg : '';
      if (!isbn || !title || !author) {
        return resp(400, { error: 'กรุณากรอกรหัส ISBN ชื่อหนังสือ และผู้แต่งให้ครบถ้วน' });
      }
      if (db.books.some((b) => b.isbn === isbn)) {
        return resp(409, { error: 'รหัส ISBN นี้มีอยู่ในระบบแล้ว' });
      }
      const book = {
        book_id: db.nextIds.books++,
        isbn,
        title,
        author,
        category,
        cover_color,
        cover_image,
        status: 'available',
        created_at: formatLocalDateTime(new Date())
      };
      db.books.push(book);
      saveDb(db);
      return resp(201, { message: 'เพิ่มรายการหนังสือเรียบร้อยแล้ว', book });
    }

    if (method === 'DELETE' && pathname === '/api/admin/books') {
      if (!session || session.role !== 'admin') return resp(403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
      const book_id = Number(url.searchParams.get('book_id') || body.book_id);
      if (!Number.isInteger(book_id) || book_id <= 0) return resp(400, { error: 'รหัสหนังสือไม่ถูกต้อง' });
      const idx = db.books.findIndex((b) => b.book_id === book_id);
      if (idx === -1) return resp(404, { error: 'ไม่พบข้อมูลหนังสือ' });
      if (db.books[idx].status === 'borrowed') {
        return resp(409, { error: 'ไม่สามารถลบหนังสือที่กำลังถูกยืมอยู่ได้' });
      }
      db.books.splice(idx, 1);
      db.borrow_records = db.borrow_records.filter((r) => r.book_id !== book_id);
      db.book_reviews = db.book_reviews.filter((r) => r.book_id !== book_id);
      saveDb(db);
      return resp(200, { message: 'ลบรายการหนังสือเรียบร้อยแล้ว', book_id });
    }

    if (method === 'GET' && pathname === '/api/admin/borrowed') {
      if (!session || session.role !== 'admin') return resp(403, { error: 'สำหรับผู้ดูแลระบบเท่านั้น' });
      const borrowed = db.borrow_records
        .filter((r) => r.status === 'borrowed')
        .sort((a, b) => b.record_id - a.record_id)
        .map((br) => {
          const b = db.books.find((item) => item.book_id === br.book_id) || {};
          const m = db.members.find((item) => item.member_id === br.member_id) || {};
          return {
            record_id: br.record_id,
            borrow_date: br.borrow_date,
            due_date: br.due_date,
            note: br.note,
            status: br.status,
            book_id: b.book_id,
            isbn: b.isbn,
            title: b.title,
            author: b.author,
            category: b.category,
            cover_color: b.cover_color,
            member_id: m.member_id,
            member_name: m.full_name,
            member_username: m.username,
            member_phone: m.phone
          };
        });
      return resp(200, { borrowed });
    }

    return resp(404, { error: 'API endpoint not found' });
  };
})(window);
