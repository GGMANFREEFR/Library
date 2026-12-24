const state = {
  session: { role: null, user: null },
  stats: null,
  books: [],
  allBooks: [],
  myBorrows: [],
  adminMembers: [],
  adminBorrowed: [],
  activeModalBookId: null,
  modalSelectedRating: 5,
  pendingBorrowBookId: null,
  useLocalFallback: false,
  historyFilter: 'all',
  filters: {
    q: '',
    status: 'all',
    category: 'all'
  },
  activeView: 'home',
  borrowTab: 'borrow',
  authTab: 'member-login',
  adminTab: 'members'
};

const VIEW_TITLES = {
  home: 'หน้าหลัก',
  books: 'คลังหนังสือ',
  borrow: 'ยืม-คืนหนังสือ',
  history: 'ประวัติการยืม',
  account: 'บัญชีผู้ใช้'
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.className = 'toast';
  }, 2800);
}

function formatLocalNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function isOverdueRecord(dueDate, status) {
  if (status !== 'borrowed' || !dueDate) return false;
  return String(dueDate) < formatLocalNow();
}

async function withSubmitLock(formEl, fn) {
  const btn = formEl ? formEl.querySelector('button[type="submit"]') : null;
  if (btn && btn.disabled) return;
  if (btn) btn.disabled = true;
  try {
    await fn();
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function detectBackendMode() {
  const isStaticHost =
    window.location.protocol === 'file:' ||
    window.location.hostname.endsWith('.github.io');

  if (isStaticHost) {
    state.useLocalFallback = true;
  } else {
    try {
      const res = await fetch('/api/health', { credentials: 'same-origin' });
      const contentType = res.headers.get('content-type') || '';
      state.useLocalFallback = !(res.ok && contentType.includes('application/json'));
    } catch {
      state.useLocalFallback = true;
    }
  }

  const localBar = document.getElementById('localModeBar');
  if (localBar) {
    localBar.classList.toggle('hidden', !state.useLocalFallback);
  }
}

async function api(path, options = {}) {
  if (state.useLocalFallback && typeof window.localLibraryApi === 'function') {
    const localRes = await window.localLibraryApi(path, options);
    if (!localRes.ok) {
      throw new Error((localRes.data && localRes.data.error) || 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
    }
    return localRes.data;
  }

  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    credentials: 'same-origin',
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อ');
  }
  return data;
}

function renderBookCover(book, sizeClass = '') {
  const color = escapeHtml(book.cover_color || '#1b4332');
  if (book.cover_image) {
    return `
      <div class="book-cover has-art ${sizeClass}" style="background: ${color}">
        <img src="${escapeHtml(book.cover_image)}" alt="${escapeHtml(book.title)}" class="cover-art-img" loading="lazy" />
      </div>
    `;
  }
  const showAuthor = sizeClass === 'large' || sizeClass === 'hero-lg';
  return `
    <div class="book-cover ${sizeClass}" style="background: linear-gradient(155deg, ${color} 0%, #111115 140%)">
      <span class="cover-kicker">${escapeHtml(book.category)}</span>
      <span class="cover-mini-title">${escapeHtml(book.title)}</span>
      <div>
        ${showAuthor ? `<div class="cover-author">${escapeHtml(book.author)}</div>` : ''}
        <span class="cover-spine-bar"></span>
      </div>
    </div>
  `;
}

function switchView(viewName, options = {}) {
  state.activeView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');

  const headerTitle = document.getElementById('headerPageTitle');
  if (headerTitle) {
    headerTitle.textContent = VIEW_TITLES[viewName] || 'Explore';
  }

  document.querySelectorAll('.bottom-nav .nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === viewName);
  });

  if (options.subtab && viewName === 'borrow') {
    switchBorrowTab(options.subtab);
  }
  if (options.preselectBookId) {
    state.pendingBorrowBookId = String(options.preselectBookId);
    const select = document.getElementById('borrowBookSelect');
    if (select) select.value = state.pendingBorrowBookId;
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
  refreshViewData(viewName);
}

function switchBorrowTab(tab) {
  state.borrowTab = tab;
  document.querySelectorAll('[data-borrow-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.borrowTab === tab);
  });
  document.getElementById('panel-borrow').classList.toggle('active', tab === 'borrow');
  document.getElementById('panel-return').classList.toggle('active', tab === 'return');
}

function switchAuthTab(tab) {
  state.authTab = tab;
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authTab === tab);
  });
  document.getElementById('memberLoginForm').classList.toggle('active', tab === 'member-login');
  document.getElementById('registerForm').classList.toggle('active', tab === 'register');
  document.getElementById('adminLoginForm').classList.toggle('active', tab === 'admin-login');
}

function switchAdminTab(tab) {
  state.adminTab = tab;
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.adminTab === tab);
  });
  document.getElementById('admin-panel-members').classList.toggle('active', tab === 'members');
  document.getElementById('admin-panel-add-book').classList.toggle('active', tab === 'add-book');
  document.getElementById('admin-panel-borrowed').classList.toggle('active', tab === 'borrowed');
  if (tab === 'members') loadAdminMembers();
  if (tab === 'borrowed') loadAdminBorrowed();
}

function formatRatingText(book) {
  if (!book.review_count) {
    return '<span class="star-gold">☆</span> <span>ยังไม่มีรีวิว</span>';
  }
  return `<span class="star-gold">★</span> <span>${Number(book.avg_rating).toFixed(1)}</span> <span class="book-meta">(${book.review_count})</span>`;
}

function renderStarsString(rating) {
  const n = Math.max(0, Math.min(5, Number(rating) || 0));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function renderFeaturedBookCard(book) {
  if (!book) {
    return '<div class="empty-state">ยังไม่มีหนังสือแนะนำในระบบ</div>';
  }
  const isAvailable = book.status === 'available';
  const statusClass = isAvailable ? 'status-available' : 'status-borrowed';
  const statusText = isAvailable ? 'หนังสือว่างสามารถยืมได้' : 'หนังสือถูกยืมแล้ว';

  let ctaHtml = `<button class="btn btn-secondary btn-sm" type="button" data-open-book="${book.book_id}">ดูรายละเอียด</button>`;
  if (isAvailable && state.session.role !== 'admin') {
    ctaHtml = `<button class="btn btn-primary btn-sm" type="button" data-borrow-book="${book.book_id}">ยืมเลย</button>`;
  } else if (book.borrowed_by_me && book.active_record_id) {
    ctaHtml = `<button class="btn btn-golden btn-sm" type="button" data-return-record="${book.active_record_id}">คืนหนังสือ</button>`;
  }

  return `
    <article class="featured-card">
      <div class="featured-cover-wrap" data-open-book="${book.book_id}">
        <div class="featured-cover-glow" style="background: ${escapeHtml(book.cover_color)}"></div>
        ${renderBookCover(book, 'large')}
      </div>
      <div class="featured-body">
        <div>
          <h4 class="featured-title" data-open-book="${book.book_id}">${escapeHtml(book.title)}</h4>
          <p class="featured-author">${escapeHtml(book.author)}</p>
        </div>
        <div class="rating-row">
          ${formatRatingText(book)}
          <span class="book-meta">• ISBN ${escapeHtml(book.isbn.slice(-5))}</span>
        </div>
        <div class="genre-pills">
          <span class="outline-pill">${escapeHtml(book.category)}</span>
          <span class="status-badge ${statusClass}">${statusText}</span>
        </div>
        <div class="featured-actions">
          <button class="pill-mini-btn" type="button" data-open-book="${book.book_id}">รีวิว (${book.review_count || 0})</button>
          ${ctaHtml}
        </div>
      </div>
    </article>
  `;
}

function renderShelfItem(book) {
  const isAvailable = book.status === 'available';
  return `
    <article class="shelf-item" data-open-book="${book.book_id}">
      ${renderBookCover(book, 'medium')}
      <div class="shelf-title">${escapeHtml(book.title)}</div>
      <div class="shelf-sub">
        <span class="shelf-dot ${isAvailable ? 'available' : 'borrowed'}"></span>
        <span>${isAvailable ? 'ว่างพร้อมยืม' : 'ถูกยืมแล้ว'}</span>
      </div>
    </article>
  `;
}

function renderBookCard(book) {
  const isAvailable = book.status === 'available';
  const statusClass = isAvailable ? 'status-available' : 'status-borrowed';
  const statusText = isAvailable ? 'หนังสือว่างสามารถยืมได้' : 'หนังสือถูกยืมแล้ว';

  let actionBtn = '';
  if (isAvailable && state.session.role !== 'admin') {
    actionBtn = `<button class="btn btn-primary btn-sm" type="button" data-borrow-book="${book.book_id}">ยืมหนังสือ</button>`;
  } else if (isAvailable && state.session.role === 'admin') {
    actionBtn = `<button class="btn btn-secondary btn-sm" type="button" data-open-book="${book.book_id}">จัดการ</button>`;
  } else if (book.borrowed_by_me && book.active_record_id) {
    actionBtn = `<button class="btn btn-golden btn-sm" type="button" data-return-record="${book.active_record_id}">คืนหนังสือ</button>`;
  } else if (book.due_date) {
    actionBtn = `<span class="book-meta">คืน ${escapeHtml(book.due_date.slice(0, 10))}</span>`;
  }

  return `
    <article class="book-card">
      <div class="book-cover-trigger" data-open-book="${book.book_id}">
        ${renderBookCover(book)}
      </div>
      <div class="book-body">
        <div class="book-top-row">
          <span class="book-category">${escapeHtml(book.category)}</span>
          <span class="book-meta">${formatRatingText(book)}</span>
        </div>
        <h4 class="book-title" data-open-book="${book.book_id}">${escapeHtml(book.title)}</h4>
        <div class="book-meta">ผู้แต่ง: ${escapeHtml(book.author)} • <span class="nowrap-isbn">ISBN: ${escapeHtml(book.isbn)}</span></div>
        <div class="book-footer">
          <span class="status-badge ${statusClass}">${statusText}</span>
          <div class="book-actions-inline">
            <button class="pill-mini-btn" type="button" data-open-book="${book.book_id}">รีวิว (${book.review_count || 0})</button>
            ${actionBtn}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderStarPicker(selected) {
  return [1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<button class="star-pick-btn ${n <= selected ? 'active' : ''}" type="button" data-pick-star="${n}" aria-label="ให้ ${n} ดาว">★</button>`
    )
    .join('');
}

async function loadBookReviewsIntoModal(bookId) {
  const area = document.getElementById('bookReviewsArea');
  if (!area) return;
  area.innerHTML = '<div class="empty-state">กำลังโหลดรีวิว...</div>';

  try {
    const data = await api(`/api/reviews?book_id=${bookId}`);
    if (state.activeModalBookId !== Number(bookId)) return;

    state.modalSelectedRating = data.my_review ? data.my_review.rating : 5;

    const summaryEl = document.getElementById('modalRatingSummary');
    if (summaryEl) {
      summaryEl.innerHTML = data.review_count
        ? `<span class="star-gold">${renderStarsString(Math.round(data.avg_rating))}</span> ${Number(data.avg_rating).toFixed(1)} • ${data.review_count} รีวิว`
        : '<span class="book-meta">ยังไม่มีคะแนนรีวิว</span>';
    }

    let formHtml = '';
    if (state.session.role === 'member') {
      formHtml = `
        <form id="reviewForm" class="review-form-box" data-review-book-id="${bookId}">
          <div class="review-form-label">${data.my_review ? 'แก้ไขรีวิวของคุณ' : 'เขียนรีวิวหนังสือเล่มนี้'}</div>
          <div class="star-picker" id="modalStarPicker">
            ${renderStarPicker(state.modalSelectedRating)}
          </div>
          <textarea id="reviewCommentInput" class="review-textarea" maxlength="500" required placeholder="แบ่งปันความประทับใจหรือข้อคิดเห็นเกี่ยวกับหนังสือเล่มนี้...">${escapeHtml(data.my_review ? data.my_review.comment : '')}</textarea>
          <button class="btn btn-primary btn-sm" type="submit">${data.my_review ? 'อัปเดตรีวิว' : 'ส่งรีวิว'}</button>
        </form>
      `;
    } else {
      formHtml = `
        <div class="notice-card">
          <p>เข้าสู่ระบบสมาชิกเพื่อเขียนรีวิวหนังสือเล่มนี้</p>
          <button class="btn btn-primary btn-sm" type="button" data-login-for-review="1">เข้าสู่ระบบ</button>
        </div>
      `;
    }

    const listHtml = data.reviews.length
      ? data.reviews
          .map((r) => {
            const canDelete = r.is_mine || state.session.role === 'admin';
            return `
            <article class="review-card">
              <div class="review-card-top">
                <div>
                  <div class="review-author-name">${escapeHtml(r.member_name)}</div>
                  <div class="review-author-meta">@${escapeHtml(r.member_username)}</div>
                </div>
                <div class="review-stars" aria-label="${r.rating} ดาว">${renderStarsString(r.rating)}</div>
              </div>
              <p class="review-comment">${escapeHtml(r.comment)}</p>
              <div class="review-card-footer">
                <span>${escapeHtml(r.created_at)}</span>
                ${canDelete ? `<button class="review-delete-btn" type="button" data-delete-review="${r.review_id}">ลบรีวิว</button>` : ''}
              </div>
            </article>`;
          })
          .join('')
      : '<div class="empty-state">ยังไม่มีรีวิว เป็นคนแรกที่รีวิวหนังสือเล่มนี้ได้เลย!</div>';

    area.innerHTML = `
      <div class="review-section">
        <div class="review-section-header">
          <h4>รีวิวจากผู้อ่าน</h4>
          <span class="review-summary-pill">
            <span class="star-gold">★</span>
            ${data.review_count ? `${Number(data.avg_rating).toFixed(1)} (${data.review_count})` : '0 รีวิว'}
          </span>
        </div>
        ${formHtml}
        <div class="reviews-list">${listHtml}</div>
      </div>
    `;
  } catch (err) {
    area.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
  }
}

function openBookDetailModal(bookId) {
  const id = Number(bookId);
  const book = state.books.find((b) => b.book_id === id) || state.allBooks.find((b) => b.book_id === id);
  if (!book) return;
  state.activeModalBookId = id;

  const isAvailable = book.status === 'available';
  const statusClass = isAvailable ? 'status-available' : 'status-borrowed';
  const statusText = isAvailable ? 'หนังสือว่างสามารถยืมได้' : 'หนังสือถูกยืมแล้ว';

  let actionHtml = '';
  if (isAvailable) {
    actionHtml = `<button class="btn btn-primary btn-block" type="button" data-modal-borrow="${book.book_id}">ยืมหนังสือเล่มนี้</button>`;
  } else if (book.borrowed_by_me && book.active_record_id) {
    actionHtml = `<button class="btn btn-golden btn-block" type="button" data-return-record="${book.active_record_id}">คืนหนังสือเล่มนี้</button>`;
  } else {
    actionHtml = `<button class="btn btn-secondary btn-block" type="button" disabled>อยู่ระหว่างการยืม (กำหนดคืน ${escapeHtml((book.due_date || '-').slice(0, 10))})</button>`;
  }

  if (state.session.role === 'admin' && isAvailable) {
    actionHtml += `<button class="btn btn-danger-outline btn-block" type="button" data-admin-delete-book="${book.book_id}">ลบรายการหนังสือ (Admin)</button>`;
  }

  document.getElementById('bookDetailContent').innerHTML = `
    <div class="modal-hero-cover">
      <div class="featured-cover-glow" style="background: ${escapeHtml(book.cover_color)}"></div>
      ${renderBookCover(book, 'hero-lg')}
    </div>
    <h3 id="modalBookTitle" class="modal-book-title">${escapeHtml(book.title)}</h3>
    <p class="modal-book-author">โดย ${escapeHtml(book.author)}</p>
    <div id="modalRatingSummary" class="modal-meta-row">
      ${book.review_count ? `<span class="star-gold">${renderStarsString(Math.round(book.avg_rating))}</span> ${Number(book.avg_rating).toFixed(1)} • ${book.review_count} รีวิว` : '<span class="book-meta">ยังไม่มีคะแนนรีวิว</span>'}
    </div>
    <div class="modal-meta-row">
      <span class="outline-pill">${escapeHtml(book.category)}</span>
      <span class="outline-pill">ISBN ${escapeHtml(book.isbn)}</span>
      <span class="status-badge ${statusClass}">${statusText}</span>
    </div>
    <div class="modal-info-grid">
      <div class="format-chip">3–30 วัน<span>ระยะเวลายืม</span></div>
      <div class="format-chip">เล่มที่ #${book.book_id}<span>รหัสหนังสือ</span></div>
      <div class="format-chip">${isAvailable ? 'พร้อมบริการ' : 'ถูกยืมแล้ว'}<span>สถานะปัจจุบัน</span></div>
    </div>
    <div class="modal-actions-stack">
      ${actionHtml}
    </div>
    <div id="bookReviewsArea"></div>
  `;

  document.getElementById('bookDetailModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  loadBookReviewsIntoModal(id);
}

function closeBookDetailModal() {
  state.activeModalBookId = null;
  document.getElementById('bookDetailModal').classList.add('hidden');
  document.body.style.overflow = '';
}

function renderHeaderAndAccount() {
  const { role, user } = state.session;
  const headerDot = document.getElementById('headerUserDot');
  const headerText = document.getElementById('headerUserText');
  const heroGreeting = document.getElementById('heroGreeting');
  const heroAuthBtn = document.getElementById('heroAuthBtn');
  const navAccountLabel = document.getElementById('navAccountLabel');

  const authForms = document.getElementById('authFormsWrapper');
  const memberProfile = document.getElementById('memberProfileWrapper');
  const adminDash = document.getElementById('adminDashboardWrapper');

  const borrowNotice = document.getElementById('borrowAuthNotice');
  const returnNotice = document.getElementById('returnAuthNotice');
  const historyNotice = document.getElementById('historyAuthNotice');
  const borrowSubmitBtn = document.getElementById('borrowSubmitBtn');

  if (role === 'member' && user) {
    headerDot.className = 'status-dot member';
    headerText.textContent = user.full_name;
    heroGreeting.textContent = `สวัสดีคุณ ${user.full_name}`;
    heroAuthBtn.textContent = 'โปรไฟล์ของฉัน';
    navAccountLabel.textContent = 'โปรไฟล์';

    authForms.classList.add('hidden');
    memberProfile.classList.remove('hidden');
    adminDash.classList.add('hidden');

    document.getElementById('profileMemberName').textContent = user.full_name;
    document.getElementById('profileMemberUsername').textContent = `@${user.username}`;
    document.getElementById('profileMemberEmail').textContent = user.email;
    document.getElementById('profileMemberPhone').textContent = user.phone;
    document.getElementById('profileMemberCreated').textContent = user.created_at;

    borrowNotice.classList.add('hidden');
    returnNotice.classList.add('hidden');
    historyNotice.classList.add('hidden');
    borrowSubmitBtn.disabled = false;
  } else if (role === 'admin' && user) {
    headerDot.className = 'status-dot admin';
    headerText.textContent = user.username;
    heroGreeting.textContent = `ผู้ดูแลระบบ: ${user.full_name}`;
    heroAuthBtn.textContent = 'จัดการระบบ (Admin)';
    navAccountLabel.textContent = 'แอดมิน';

    authForms.classList.add('hidden');
    memberProfile.classList.add('hidden');
    adminDash.classList.remove('hidden');

    document.getElementById('profileAdminRole').textContent = user.role_title;
    document.getElementById('profileAdminName').textContent = user.full_name;
    document.getElementById('profileAdminUsername').textContent = `@${user.username}`;

    borrowNotice.classList.remove('hidden');
    returnNotice.classList.remove('hidden');
    historyNotice.classList.remove('hidden');
    borrowSubmitBtn.disabled = true;
  } else {
    headerDot.className = 'status-dot';
    headerText.textContent = 'เข้าสู่ระบบ';
    heroGreeting.textContent = 'ยินดีต้อนรับสู่ห้องสมุด';
    heroAuthBtn.textContent = 'เข้าสู่ระบบ / สมัคร';
    navAccountLabel.textContent = 'บัญชี';

    authForms.classList.remove('hidden');
    memberProfile.classList.add('hidden');
    adminDash.classList.add('hidden');

    borrowNotice.classList.remove('hidden');
    returnNotice.classList.remove('hidden');
    historyNotice.classList.remove('hidden');
    borrowSubmitBtn.disabled = true;
  }
}

async function loadSession() {
  state.session = await api('/api/auth/me');
  renderHeaderAndAccount();
}

async function loadStats() {
  const stats = await api('/api/stats');
  state.stats = stats;
  document.getElementById('statTotalBooks').textContent = stats.total_books;
  document.getElementById('statAvailableBooks').textContent = stats.available_books;
  document.getElementById('statBorrowedBooks').textContent = stats.borrowed_books;
  document.getElementById('statTotalMembers').textContent = stats.total_members;
}

async function loadBooks() {
  const params = new URLSearchParams();
  if (state.filters.q) params.set('q', state.filters.q);
  if (state.filters.status !== 'all') params.set('status', state.filters.status);
  if (state.filters.category !== 'all') params.set('category', state.filters.category);

  const { books } = await api(`/api/books?${params.toString()}`);
  state.books = books;

  // Featured Book of the day (prefer available book)
  const allUnfilteredRes = state.filters.q || state.filters.status !== 'all' || state.filters.category !== 'all'
    ? await api('/api/books')
    : { books };
  const allBooks = allUnfilteredRes.books;
  state.allBooks = allBooks;
  const featured = allBooks.find((b) => b.status === 'available') || allBooks[0];
  document.getElementById('featuredBookCard').innerHTML = renderFeaturedBookCard(featured);

  // Horizontal bookshelf
  const shelfEl = document.getElementById('homeBooksShelf');
  if (shelfEl) {
    shelfEl.innerHTML = allBooks.length
      ? allBooks.slice(0, 8).map(renderShelfItem).join('')
      : '<div class="empty-state">ยังไม่มีหนังสือในชั้น</div>';
  }

  // Render home preview (top 4)
  const homePreview = document.getElementById('homeBooksPreview');
  homePreview.innerHTML = allBooks.length
    ? allBooks.slice(0, 4).map(renderBookCard).join('')
    : '<div class="empty-state">ยังไม่มีรายการหนังสือในระบบ</div>';

  // Render all books view
  document.getElementById('booksCountBadge').textContent = `${books.length} เล่ม`;
  const allList = document.getElementById('allBooksList');
  allList.innerHTML = books.length
    ? books.map(renderBookCard).join('')
    : '<div class="empty-state">ไม่พบหนังสือที่ตรงกับเงื่อนไขการค้นหา</div>';

  await loadBorrowSelectOptions(allBooks);
}

async function loadBorrowSelectOptions(allBooksCache) {
  const { books } = await api('/api/books?status=available');
  const select = document.getElementById('borrowBookSelect');
  const currentVal = select.value;

  if (!books.length) {
    select.innerHTML = '<option value="">ไม่มีหนังสือว่างในขณะนี้</option>';
  } else {
    select.innerHTML = books
      .map((b) => `<option value="${b.book_id}">${escapeHtml(b.title)} — ${escapeHtml(b.author)}</option>`)
      .join('');

    if (state.pendingBorrowBookId && books.some((b) => String(b.book_id) === state.pendingBorrowBookId)) {
      select.value = state.pendingBorrowBookId;
      state.pendingBorrowBookId = null;
    } else if (currentVal && books.some((b) => String(b.book_id) === currentVal)) {
      select.value = currentVal;
    }
  }

  const allBooks = allBooksCache || (await api('/api/books')).books;
  const categories = ['all', ...new Set(allBooks.map((b) => b.category))];
  const chipsContainer = document.getElementById('bookCategoryChips');
  chipsContainer.innerHTML = categories
    .map(
      (cat) => `
      <button class="pill ${state.filters.category === cat ? 'active' : ''}" type="button" data-category="${escapeHtml(cat)}">
        ${cat === 'all' ? 'ทุกหมวดหมู่' : escapeHtml(cat)}
      </button>`
    )
    .join('');
}

function renderHistoryList() {
  const historyContainer = document.getElementById('historyList');
  const historyBadge = document.getElementById('historyCountBadge');
  const records = state.myBorrows || [];
  const filtered = state.historyFilter === 'all'
    ? records
    : records.filter((r) => r.status === state.historyFilter);

  historyBadge.textContent = `${filtered.length} รายการ`;
  historyContainer.innerHTML = filtered.length
    ? filtered
        .map((r) => {
          const isBorrowed = r.status === 'borrowed';
          const overdue = isOverdueRecord(r.due_date, r.status);
          const badgeClass = overdue ? 'status-overdue' : (isBorrowed ? 'status-borrowed' : 'status-returned');
          const badgeLabel = overdue ? 'เกินกำหนดคืน' : (isBorrowed ? 'กำลังยืม' : 'คืนแล้ว');
          return `
        <article class="record-card">
          <div class="record-header">
            <div>
              <h4 class="record-title">${escapeHtml(r.title)}</h4>
              <div class="record-sub">${escapeHtml(r.author)} • หมวด ${escapeHtml(r.category)}</div>
            </div>
            <span class="status-badge ${badgeClass}">
              ${badgeLabel}
            </span>
          </div>
          <div class="record-dates">
            <div>รหัสรายการ: #${r.record_id}</div>
            <div>วันที่ยืม: ${escapeHtml(r.borrow_date)}</div>
            <div>กำหนดคืน: ${escapeHtml(r.due_date)}</div>
            <div>วันที่คืนจริง: ${r.return_date ? escapeHtml(r.return_date) : '-'}</div>
            ${r.note ? `<div>หมายเหตุ: ${escapeHtml(r.note)}</div>` : ''}
          </div>
        </article>`;
        })
        .join('')
    : '<div class="empty-state">ยังไม่มีประวัติการยืม-คืนหนังสือในหมวดนี้</div>';
}

async function loadMyBorrows() {
  const returnContainer = document.getElementById('returnBooksList');
  const historyContainer = document.getElementById('historyList');
  const historyBadge = document.getElementById('historyCountBadge');
  const memberStatsEl = document.getElementById('profileMemberBorrowStats');
  const activeBanner = document.getElementById('homeActiveBorrowBanner');

  if (state.session.role !== 'member') {
    state.myBorrows = [];
    returnContainer.innerHTML = '';
    historyContainer.innerHTML = '';
    historyBadge.textContent = '0 รายการ';
    if (memberStatsEl) memberStatsEl.textContent = '0 เล่ม / 0 ครั้ง';
    if (activeBanner) activeBanner.classList.add('hidden');
    return;
  }

  const { records } = await api('/api/my-borrows');
  state.myBorrows = records;

  const activeRecords = records.filter((r) => r.status === 'borrowed');
  if (memberStatsEl) {
    memberStatsEl.textContent = `${activeRecords.length} เล่ม / ${records.length} ครั้ง`;
  }
  if (activeBanner) {
    if (activeRecords.length > 0) {
      activeBanner.innerHTML = `
        <div>
          <h4>คุณมีหนังสือที่กำลังยืม ${activeRecords.length} เล่ม</h4>
          <p>เล่มล่าสุด: ${escapeHtml(activeRecords[0].title)}</p>
        </div>
        <button class="btn btn-white btn-sm" type="button" data-nav="borrow" data-subtab="return">คืนหนังสือ</button>
      `;
      activeBanner.classList.remove('hidden');
    } else {
      activeBanner.classList.add('hidden');
    }
  }

  returnContainer.innerHTML = activeRecords.length
    ? activeRecords
        .map((r) => {
          const overdue = isOverdueRecord(r.due_date, r.status);
          return `
        <article class="record-card">
          <div class="record-header">
            <div>
              <h4 class="record-title">${escapeHtml(r.title)}</h4>
              <div class="record-sub">ผู้แต่ง: ${escapeHtml(r.author)}</div>
              <div class="record-sub"><span class="nowrap-isbn">ISBN: ${escapeHtml(r.isbn)}</span></div>
            </div>
            <span class="status-badge ${overdue ? 'status-overdue' : 'status-borrowed'}">${overdue ? 'เกินกำหนดคืน' : 'กำลังยืม'}</span>
          </div>
          <div class="record-dates">
            <div>วันที่ยืม: <strong>${escapeHtml(r.borrow_date)}</strong></div>
            <div>กำหนดคืน: <strong>${escapeHtml(r.due_date)}</strong></div>
            ${r.note ? `<div>หมายเหตุ: ${escapeHtml(r.note)}</div>` : ''}
          </div>
          <button class="btn btn-golden btn-block" type="button" data-return-record="${r.record_id}">
            ยืนยันการคืนหนังสือ
          </button>
        </article>`;
        })
        .join('')
    : '<div class="empty-state">คุณไม่มีรายการหนังสือที่กำลังยืมอยู่ในขณะนี้</div>';

  renderHistoryList();
}

async function loadAdminMembers() {
  if (state.session.role !== 'admin') return;
  const { members } = await api('/api/admin/members');
  state.adminMembers = members;
  document.getElementById('adminMemberCount').textContent = `${members.length} คน`;

  const container = document.getElementById('adminMembersList');
  container.innerHTML = members.length
    ? members
        .map(
          (m) => `
        <article class="record-card">
          <div class="record-header">
            <div>
              <h4 class="record-title">${escapeHtml(m.full_name)}</h4>
              <div class="record-sub">@${escapeHtml(m.username)} • รหัสสมาชิก #${m.member_id}</div>
            </div>
            <span class="count-chip">กำลังยืม ${m.active_borrows} เล่ม</span>
          </div>
          <div class="record-dates">
            <div>อีเมล: ${escapeHtml(m.email)}</div>
            <div>เบอร์โทร: ${escapeHtml(m.phone)}</div>
            <div>ยืมสะสมทั้งหมด: ${m.total_borrows} ครั้ง • สมัครเมื่อ: ${escapeHtml(m.created_at)}</div>
          </div>
        </article>`
        )
        .join('')
    : '<div class="empty-state">ยังไม่มีข้อมูลสมาชิก</div>';
}

async function loadAdminBorrowed() {
  if (state.session.role !== 'admin') return;
  const { borrowed } = await api('/api/admin/borrowed');
  state.adminBorrowed = borrowed;
  document.getElementById('adminBorrowedCount').textContent = `${borrowed.length} เล่ม`;

  const container = document.getElementById('adminBorrowedList');
  container.innerHTML = borrowed.length
    ? borrowed
        .map((b) => {
          const overdue = isOverdueRecord(b.due_date, b.status);
          return `
        <article class="record-card">
          <div class="record-header">
            <div>
              <h4 class="record-title">${escapeHtml(b.title)}</h4>
              <div class="record-sub"><span class="nowrap-isbn">ISBN: ${escapeHtml(b.isbn)}</span> • ${escapeHtml(b.author)}</div>
            </div>
            <span class="status-badge ${overdue ? 'status-overdue' : 'status-borrowed'}">${overdue ? 'เกินกำหนดคืน' : 'ถูกยืม'}</span>
          </div>
          <div class="record-dates">
            <div>ผู้ยืม: <strong>${escapeHtml(b.member_name)}</strong> (@${escapeHtml(b.member_username)})</div>
            <div>โทร: ${escapeHtml(b.member_phone)}</div>
            <div>วันที่ยืม: ${escapeHtml(b.borrow_date)}</div>
            <div>กำหนดคืน: ${escapeHtml(b.due_date)}</div>
          </div>
          <button class="btn btn-secondary btn-sm" type="button" data-return-record="${b.record_id}">
            บันทึกการรับคืน (Admin)
          </button>
        </article>`;
        })
        .join('')
    : '<div class="empty-state">ไม่มีรายการหนังสือที่ถูกยืมในขณะนี้</div>';
}

async function refreshAll() {
  await Promise.all([loadStats(), loadBooks(), loadMyBorrows()]);
  if (state.session.role === 'admin') {
    await Promise.all([loadAdminMembers(), loadAdminBorrowed()]);
  }
}

async function refreshViewData(viewName) {
  try {
    if (viewName === 'home' || viewName === 'books') {
      await Promise.all([loadStats(), loadBooks()]);
    } else if (viewName === 'borrow' || viewName === 'history') {
      await Promise.all([loadBooks(), loadMyBorrows()]);
    } else if (viewName === 'account' && state.session.role === 'admin') {
      await Promise.all([loadAdminMembers(), loadAdminBorrowed()]);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function bindEvents() {
  document.addEventListener('click', async (e) => {
    const openBookTrigger = e.target.closest('[data-open-book]');
    if (openBookTrigger) {
      openBookDetailModal(openBookTrigger.dataset.openBook);
      return;
    }

    const modalBorrowBtn = e.target.closest('[data-modal-borrow]');
    if (modalBorrowBtn) {
      const bookId = modalBorrowBtn.dataset.modalBorrow;
      closeBookDetailModal();
      if (state.session.role === 'admin') {
        showToast('บัญชีผู้ดูแลระบบไม่สามารถยืมหนังสือได้ กรุณาเข้าสู่ระบบสมาชิก', 'error');
        return;
      }
      if (state.session.role !== 'member') {
        showToast('กรุณาเข้าสู่ระบบสมาชิกก่อนทำการยืมหนังสือ', 'error');
        switchView('account');
        switchAuthTab('member-login');
        return;
      }
      switchView('borrow', { subtab: 'borrow', preselectBookId: bookId });
      return;
    }

    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) {
      switchView(navBtn.dataset.nav, { subtab: navBtn.dataset.subtab });
      return;
    }

    const borrowTabBtn = e.target.closest('[data-borrow-tab]');
    if (borrowTabBtn) {
      switchBorrowTab(borrowTabBtn.dataset.borrowTab);
      return;
    }

    const authTabBtn = e.target.closest('[data-auth-tab]');
    if (authTabBtn) {
      switchAuthTab(authTabBtn.dataset.authTab);
      return;
    }

    const adminTabBtn = e.target.closest('[data-admin-tab]');
    if (adminTabBtn) {
      switchAdminTab(adminTabBtn.dataset.adminTab);
      return;
    }

    const statusPill = e.target.closest('[data-status]');
    if (statusPill) {
      state.filters.status = statusPill.dataset.status;
      document.querySelectorAll('#bookStatusFilters .pill').forEach((p) => {
        p.classList.toggle('active', p.dataset.status === state.filters.status);
      });
      await loadBooks();
      return;
    }

    const historyPill = e.target.closest('[data-history-status]');
    if (historyPill) {
      state.historyFilter = historyPill.dataset.historyStatus;
      document.querySelectorAll('#historyStatusFilters .pill').forEach((p) => {
        p.classList.toggle('active', p.dataset.historyStatus === state.historyFilter);
      });
      renderHistoryList();
      return;
    }

    const adminDeleteBookBtn = e.target.closest('[data-admin-delete-book]');
    if (adminDeleteBookBtn) {
      const bookId = Number(adminDeleteBookBtn.dataset.adminDeleteBook);
      try {
        adminDeleteBookBtn.disabled = true;
        const res = await api(`/api/admin/books?book_id=${bookId}`, { method: 'DELETE' });
        closeBookDetailModal();
        showToast(res.message || 'ลบรายการหนังสือเรียบร้อยแล้ว');
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
        adminDeleteBookBtn.disabled = false;
      }
      return;
    }

    const catPill = e.target.closest('[data-category]');
    if (catPill) {
      state.filters.category = catPill.dataset.category;
      await loadBooks();
      return;
    }

    const borrowBookBtn = e.target.closest('[data-borrow-book]');
    if (borrowBookBtn) {
      const bookId = borrowBookBtn.dataset.borrowBook;
      if (state.session.role === 'admin') {
        showToast('บัญชีผู้ดูแลระบบไม่สามารถยืมหนังสือได้ กรุณาเข้าสู่ระบบสมาชิก', 'error');
        return;
      }
      if (state.session.role !== 'member') {
        showToast('กรุณาเข้าสู่ระบบสมาชิกก่อนทำการยืมหนังสือ', 'error');
        switchView('account');
        switchAuthTab('member-login');
        return;
      }
      switchView('borrow', { subtab: 'borrow', preselectBookId: bookId });
      return;
    }

    const returnBtn = e.target.closest('[data-return-record]');
    if (returnBtn) {
      const recordId = Number(returnBtn.dataset.returnRecord);
      try {
        returnBtn.disabled = true;
        const res = await api('/api/return', {
          method: 'POST',
          body: JSON.stringify({ record_id: recordId })
        });
        closeBookDetailModal();
        showToast(res.message || 'คืนหนังสือสำเร็จ');
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
        returnBtn.disabled = false;
      }
      return;
    }

    const starBtn = e.target.closest('[data-pick-star]');
    if (starBtn) {
      state.modalSelectedRating = Number(starBtn.dataset.pickStar);
      const picker = document.getElementById('modalStarPicker');
      if (picker) picker.innerHTML = renderStarPicker(state.modalSelectedRating);
      return;
    }

    const loginForReviewBtn = e.target.closest('[data-login-for-review]');
    if (loginForReviewBtn) {
      closeBookDetailModal();
      switchView('account');
      switchAuthTab('member-login');
      return;
    }

    const deleteReviewBtn = e.target.closest('[data-delete-review]');
    if (deleteReviewBtn) {
      const reviewId = Number(deleteReviewBtn.dataset.deleteReview);
      try {
        deleteReviewBtn.disabled = true;
        const res = await api(`/api/reviews?review_id=${reviewId}`, { method: 'DELETE' });
        showToast(res.message || 'ลบรีวิวเรียบร้อยแล้ว');
        await loadBooks();
        if (state.activeModalBookId) {
          await loadBookReviewsIntoModal(state.activeModalBookId);
        }
      } catch (err) {
        showToast(err.message, 'error');
        deleteReviewBtn.disabled = false;
      }
    }
  });

  // Submit book review inside modal
  document.addEventListener('submit', async (e) => {
    if (e.target && e.target.id === 'reviewForm') {
      e.preventDefault();
      const bookId = Number(e.target.dataset.reviewBookId);
      const comment = document.getElementById('reviewCommentInput').value.trim();
      if (!comment) {
        showToast('กรุณาเขียนข้อความรีวิว', 'error');
        return;
      }
      try {
        const res = await api('/api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            book_id: bookId,
            rating: state.modalSelectedRating,
            comment
          })
        });
        showToast(res.message || 'บันทึกรีวิวสำเร็จ');
        await loadBooks();
        await loadBookReviewsIntoModal(bookId);
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });

  document.getElementById('closeBookModalBtn').addEventListener('click', closeBookDetailModal);
  document.getElementById('bookDetailModal').addEventListener('click', (e) => {
    if (e.target.id === 'bookDetailModal') closeBookDetailModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.activeModalBookId) {
      closeBookDetailModal();
    }
  });

  const resetDemoBtn = document.getElementById('resetDemoDataBtn');
  if (resetDemoBtn) {
    resetDemoBtn.addEventListener('click', async () => {
      if (typeof window.resetLocalLibraryDemo === 'function') {
        window.resetLocalLibraryDemo();
        await loadSession();
        await refreshAll();
        showToast('รีเซ็ตข้อมูลตัวอย่างเรียบร้อยแล้ว');
        switchView('home');
      }
    });
  }

  document.getElementById('headerUserBtn').addEventListener('click', () => {
    switchView('account');
  });

  // Home quick search -> jump to Catalog search
  let homeSearchTimer;
  document.getElementById('homeQuickSearch').addEventListener('input', (e) => {
    const val = e.target.value;
    clearTimeout(homeSearchTimer);
    homeSearchTimer = setTimeout(() => {
      state.filters.q = val.trim();
      document.getElementById('bookSearchInput').value = val;
      if (val.trim()) {
        switchView('books');
      } else {
        loadBooks();
      }
    }, 300);
  });

  // Catalog search input
  let searchTimer;
  document.getElementById('bookSearchInput').addEventListener('input', (e) => {
    const val = e.target.value;
    document.getElementById('homeQuickSearch').value = val;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.q = val.trim();
      loadBooks();
    }, 200);
  });

  // Demo quick fill
  document.getElementById('fillDemoMember').addEventListener('click', () => {
    document.getElementById('loginUsername').value = 'somchai';
    document.getElementById('loginPassword').value = '123456';
  });

  document.getElementById('fillDemoAdmin').addEventListener('click', () => {
    document.getElementById('adminUsername').value = 'admin';
    document.getElementById('adminPassword').value = 'admin1234';
  });

  // Member Login (2.2.5)
  document.getElementById('memberLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      try {
        const data = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            username: document.getElementById('loginUsername').value,
            password: document.getElementById('loginPassword').value
          })
        });
        state.session = data;
        renderHeaderAndAccount();
        await refreshAll();
        showToast(`เข้าสู่ระบบสำเร็จ ยินดีต้อนรับ ${data.user.full_name}`);
        switchView('home');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Register (2.2.4)
  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      try {
        const data = await api('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            full_name: document.getElementById('regFullName').value,
            username: document.getElementById('regUsername').value,
            email: document.getElementById('regEmail').value,
            phone: document.getElementById('regPhone').value,
            password: document.getElementById('regPassword').value
          })
        });
        state.session = data;
        e.target.reset();
        renderHeaderAndAccount();
        await refreshAll();
        showToast('สมัครสมาชิกและเข้าสู่ระบบสำเร็จ');
        switchView('home');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Admin Login (2.2.11)
  document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      try {
        const data = await api('/api/auth/admin-login', {
          method: 'POST',
          body: JSON.stringify({
            username: document.getElementById('adminUsername').value,
            password: document.getElementById('adminPassword').value
          })
        });
        state.session = data;
        renderHeaderAndAccount();
        await refreshAll();
        showToast('เข้าสู่ระบบผู้ดูแลระบบสำเร็จ');
        switchAdminTab('members');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Logout
  const handleLogout = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    state.session = { role: null, user: null };
    document.getElementById('memberLoginForm').reset();
    document.getElementById('adminLoginForm').reset();
    renderHeaderAndAccount();
    await refreshAll();
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  };
  document.getElementById('memberLogoutBtn').addEventListener('click', handleLogout);
  document.getElementById('adminLogoutBtn').addEventListener('click', handleLogout);

  // Borrow Submit (2.2.8)
  document.getElementById('borrowForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bookId = Number(document.getElementById('borrowBookSelect').value);
    const days = Number(document.getElementById('borrowDaysSelect').value);
    const note = document.getElementById('borrowNoteInput').value;
    if (!bookId) {
      showToast('ไม่มีหนังสือว่างให้เลือกยืม', 'error');
      return;
    }
    await withSubmitLock(e.target, async () => {
      try {
        const res = await api('/api/borrow', {
          method: 'POST',
          body: JSON.stringify({ book_id: bookId, days, note })
        });
        document.getElementById('borrowNoteInput').value = '';
        showToast(res.message || 'ยืมหนังสือสำเร็จ');
        await refreshAll();
        switchBorrowTab('return');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Admin Add Book (2.2.13)
  document.getElementById('addBookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await withSubmitLock(e.target, async () => {
      try {
        const res = await api('/api/admin/books', {
          method: 'POST',
          body: JSON.stringify({
            isbn: document.getElementById('newBookIsbn').value,
            title: document.getElementById('newBookTitle').value,
            author: document.getElementById('newBookAuthor').value,
            category: document.getElementById('newBookCategory').value,
            cover_color: document.getElementById('newBookColor').value,
            cover_image: document.getElementById('newBookCoverImage').value
          })
        });
        e.target.reset();
        document.getElementById('newBookColor').value = '#1b4332';
        showToast(res.message || 'เพิ่มหนังสือใหม่เรียบร้อยแล้ว');
        await refreshAll();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}

async function initApp() {
  bindEvents();
  try {
    await detectBackendMode();
    await loadSession();
    await refreshAll();
  } catch (err) {
    showToast('ไม่สามารถโหลดข้อมูลเริ่มต้นได้', 'error');
    console.error(err);
  }
}

initApp();
