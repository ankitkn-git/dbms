const API = '';
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const SAMPLE_QUERIES = [
  'SELECT * FROM books ORDER BY title;',
  "SELECT b.title, m.name, t.issue_date, t.due_date FROM transactions t JOIN books b ON t.book_id=b.id JOIN members m ON t.member_id=m.id WHERE t.status='Issued';",
  "SELECT b.title, m.name, t.due_date, t.fine_amount FROM transactions t JOIN books b ON t.book_id=b.id JOIN members m ON t.member_id=m.id WHERE t.status='Overdue';",
  "SELECT b.title, b.author, m.name, t.status, t.issue_date FROM transactions t JOIN books b ON t.book_id=b.id JOIN members m ON t.member_id=m.id ORDER BY t.issue_date DESC;",
  "SELECT genre, COUNT(*) as total_books, SUM(total_copies) as total_copies, SUM(available_copies) as available FROM books GROUP BY genre ORDER BY total_books DESC;"
];

const COLORS = ['#6366f1','#ec4899','#f59e0b','#10b981','#3b82f6','#8b5cf6','#ef4444','#14b8a6'];

const app = {
  currentPage: 'dashboard',

  init() {
    this.bindNav();
    this.bindSearch();
    this.bindModal();
    this.bindButtons();
    this.loadPage('dashboard');
    $('#menu-toggle').onclick = () => $('#sidebar').classList.toggle('open');
  },

  // ─── NAVIGATION ───
  bindNav() {
    $$('.nav-item').forEach(item => {
      item.onclick = (e) => {
        e.preventDefault();
        this.loadPage(item.dataset.page);
        $('#sidebar').classList.remove('open');
      };
    });
  },

  loadPage(page) {
    this.currentPage = page;
    $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
    $$('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + page));
    const titles = { dashboard:['Dashboard','Overview of your library system'], books:['Books','Manage your book collection'], members:['Members','Manage library members'], transactions:['Transactions','Track book issues and returns'], query:['SQL Console','Run SQL queries on the database'] };
    const [t, s] = titles[page] || ['',''];
    $('#page-title').textContent = t;
    $('#page-subtitle').textContent = s;
    this['load_' + page]?.();
  },

  // ─── SEARCH ───
  bindSearch() {
    let timer;
    $('#global-search').oninput = (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const p = this.currentPage;
        if (p === 'books') this.load_books();
        else if (p === 'members') this.load_members();
        else if (p === 'transactions') this.load_transactions();
      }, 300);
    };
  },

  // ─── MODAL ───
  bindModal() {
    $('#modal-close').onclick = () => this.closeModal();
    $('#modal-overlay').onclick = (e) => { if (e.target === e.currentTarget) this.closeModal(); };
  },
  openModal(title, html) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = html;
    $('#modal-overlay').classList.add('active');
  },
  closeModal() { $('#modal-overlay').classList.remove('active'); },

  // ─── BUTTONS ───
  bindButtons() {
    $('#add-book-btn').onclick = () => this.showBookForm();
    $('#add-member-btn').onclick = () => this.showMemberForm();
    $('#issue-book-btn').onclick = () => this.showIssueForm();
    $('#run-query-btn').onclick = () => this.runQuery();
    $('#book-genre-filter').onchange = () => this.load_books();
    $('#book-sort').onchange = () => this.load_books();
    $('#member-type-filter').onchange = () => this.load_members();
    $('#txn-status-filter').onchange = () => this.load_transactions();
  },

  // ─── TOAST ───
  toast(msg, type='success') {
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.textContent = msg;
    $('#toast-container').appendChild(t);
    setTimeout(() => t.remove(), 3500);
  },

  // ─── DASHBOARD ───
  async load_dashboard() {
    try {
      const r = await fetch(API + '/api/stats');
      const d = await r.json();
      $('#stats-grid').innerHTML = [
        this.statCard('📚', d.totalBooks, 'Total Books', '--accent'),
        this.statCard('👥', d.totalMembers, 'Active Members', '#10b981'),
        this.statCard('📖', d.activeIssues, 'Books Issued', '#f59e0b'),
        this.statCard('⚠️', d.overdueBooks, 'Overdue', '#ef4444'),
        this.statCard('✅', d.totalReturned, 'Returned', '#06b6d4'),
        this.statCard('💰', '₹' + d.totalFines.toFixed(0), 'Total Fines', '#ec4899'),
      ].join('');

      const maxG = Math.max(...d.genreDistribution.map(g => g.count), 1);
      $('#genre-bars').innerHTML = d.genreDistribution.map((g, i) =>
        `<div class="genre-bar-item"><span class="genre-bar-label">${g.genre}</span><div class="genre-bar-track"><div class="genre-bar-fill" style="width:${(g.count/maxG)*100}%;background:${COLORS[i%8]}"></div></div><span class="genre-bar-count">${g.count}</span></div>`
      ).join('');

      $('#popular-list').innerHTML = d.popularBooks.map((b, i) =>
        `<div class="popular-item"><span class="popular-rank">${i+1}</span><div class="popular-info"><div class="title">${b.title}</div><div class="author">${b.author}</div></div><span class="popular-count">${b.issue_count} issues</span></div>`
      ).join('');

      const statusColors = { Issued:'#6366f1', Returned:'#10b981', Overdue:'#ef4444' };
      $('#activity-list').innerHTML = d.recentTransactions.map(t =>
        `<div class="activity-item"><span class="activity-dot" style="background:${statusColors[t.status]}"></span><div class="activity-info"><strong>${t.member_name}</strong> ${t.status === 'Returned' ? 'returned' : 'borrowed'} <strong>${t.book_title}</strong></div><span class="activity-date">${t.issue_date}</span></div>`
      ).join('');
    } catch(e) { this.toast('Failed to load dashboard', 'error'); }
  },

  statCard(icon, value, label, color) {
    return `<div class="stat-card" style="--card-accent:${color}"><div class="stat-icon" style="background:${color}22">${icon}</div><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
  },

  // ─── BOOKS ───
  async load_books() {
    const search = $('#global-search').value;
    const genre = $('#book-genre-filter').value;
    const sort = $('#book-sort').value;
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (genre) params.set('genre', genre);
    if (sort) params.set('sort', sort);

    try {
      const [booksRes, genresRes] = await Promise.all([
        fetch(API + '/api/books?' + params), fetch(API + '/api/genres')
      ]);
      const books = await booksRes.json();
      const genres = await genresRes.json();

      const sel = $('#book-genre-filter');
      const cur = sel.value;
      sel.innerHTML = '<option value="">All Genres</option>' + genres.map(g => `<option value="${g}" ${g===cur?'selected':''}>${g}</option>`).join('');

      $('#books-grid').innerHTML = books.length ? books.map(b => {
        const avail = b.available_copies > 2 ? 'in-stock' : b.available_copies > 0 ? 'low-stock' : 'out-of-stock';
        const availText = b.available_copies > 0 ? `${b.available_copies}/${b.total_copies} available` : 'Out of stock';
        return `<div class="book-card" onclick="app.viewBook(${b.id})">
          <div class="book-card-top" style="background:${b.cover_color}22"><div class="book-spine" style="background:${b.cover_color}"><span>${b.title.substring(0,12)}</span></div></div>
          <div class="book-card-body"><div class="book-title">${b.title}</div><div class="book-author">${b.author}</div>
          <div class="book-meta"><span class="book-tag">${b.genre}</span>${b.published_year?`<span class="book-tag year">${b.published_year}</span>`:''}</div>
          <div class="book-availability"><span class="avail-text ${avail}">${availText}</span>
          <div class="book-actions"><button class="btn-icon" onclick="event.stopPropagation();app.showBookForm(${b.id})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
          <button class="btn-icon danger" onclick="event.stopPropagation();app.deleteBook(${b.id})" title="Delete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button></div></div></div></div>`;
      }).join('') : '<p class="placeholder-text">No books found</p>';
    } catch(e) { this.toast('Failed to load books', 'error'); }
  },

  async viewBook(id) {
    try {
      const r = await fetch(API + '/api/books/' + id);
      const b = await r.json();
      this.openModal(b.title, `
        <div style="margin-bottom:16px"><span class="book-tag">${b.genre}</span> <span class="book-tag year">${b.published_year||''}</span></div>
        <div class="member-details">
          <div class="member-detail"><span>Author</span><span class="value">${b.author}</span></div>
          <div class="member-detail"><span>ISBN</span><span class="value">${b.isbn}</span></div>
          <div class="member-detail"><span>Copies</span><span class="value">${b.available_copies} / ${b.total_copies}</span></div>
        </div>
        ${b.transactions?.length ? '<h4 style="margin:16px 0 8px;font-size:14px">Transaction History</h4><div class="table-wrapper"><table class="data-table"><thead><tr><th>Member</th><th>Date</th><th>Status</th></tr></thead><tbody>' + b.transactions.map(t=>`<tr><td>${t.member_name}</td><td>${t.issue_date}</td><td><span class="status-badge ${t.status}">${t.status}</span></td></tr>`).join('') + '</tbody></table></div>' : ''}
      `);
    } catch(e) { this.toast('Failed to load book', 'error'); }
  },

  async showBookForm(id) {
    let book = { title:'',author:'',isbn:'',genre:'',published_year:'',total_copies:1,available_copies:1,cover_color:'#6366f1' };
    if (id) { const r = await fetch(API+'/api/books/'+id); book = await r.json(); }
    this.openModal(id ? 'Edit Book' : 'Add New Book', `
      <form id="book-form">
        <div class="form-group"><label>Title *</label><input name="title" value="${book.title}" required></div>
        <div class="form-row"><div class="form-group"><label>Author *</label><input name="author" value="${book.author}" required></div>
        <div class="form-group"><label>ISBN *</label><input name="isbn" value="${book.isbn}" required></div></div>
        <div class="form-row"><div class="form-group"><label>Genre *</label><input name="genre" value="${book.genre}" required></div>
        <div class="form-group"><label>Year</label><input name="published_year" type="number" value="${book.published_year||''}"></div></div>
        <div class="form-row"><div class="form-group"><label>Total Copies</label><input name="total_copies" type="number" min="1" value="${book.total_copies}"></div>
        <div class="form-group"><label>Available</label><input name="available_copies" type="number" min="0" value="${book.available_copies}"></div></div>
        <div class="form-group"><label>Cover Color</label><input name="cover_color" type="color" value="${book.cover_color}" style="height:40px"></div>
        <div class="form-actions"><button type="button" class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${id?'Update':'Add'} Book</button></div>
      </form>`);
    $('#book-form').onsubmit = async(e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const data = Object.fromEntries(fd);
      data.published_year = data.published_year ? parseInt(data.published_year) : null;
      data.total_copies = parseInt(data.total_copies) || 1;
      data.available_copies = parseInt(data.available_copies) || data.total_copies;
      try {
        const r = await fetch(API + '/api/books' + (id ? '/'+id : ''), { method: id?'PUT':'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data) });
        const res = await r.json();
        if (!r.ok) throw new Error(res.error);
        this.toast(res.message); this.closeModal(); this.load_books();
      } catch(e) { this.toast(e.message, 'error'); }
    };
  },

  async deleteBook(id) {
    if (!confirm('Delete this book?')) return;
    try {
      const r = await fetch(API+'/api/books/'+id,{method:'DELETE'});
      const res = await r.json();
      if (!r.ok) throw new Error(res.error);
      this.toast(res.message); this.load_books();
    } catch(e) { this.toast(e.message,'error'); }
  },

  // ─── MEMBERS ───
  async load_members() {
    const search = $('#global-search').value;
    const type = $('#member-type-filter').value;
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (type) params.set('type', type);
    try {
      const r = await fetch(API + '/api/members?' + params);
      const members = await r.json();
      $('#members-grid').innerHTML = members.length ? members.map(m => {
        const initials = m.name.split(' ').map(n=>n[0]).join('').substring(0,2);
        const color = COLORS[m.id % COLORS.length];
        return `<div class="member-card">
          <div class="member-card-header"><div class="member-avatar" style="background:${color}">${initials}</div>
          <div class="member-info"><div class="name">${m.name}</div><div class="email">${m.email}</div></div>
          <span class="membership-badge ${m.membership_type}">${m.membership_type}</span></div>
          <div class="member-details">
            <div class="member-detail"><span>Phone</span><span class="value">${m.phone||'N/A'}</span></div>
            <div class="member-detail"><span>Active Issues</span><span class="value">${m.active_issues}</span></div>
            <div class="member-detail"><span>Joined</span><span class="value">${m.membership_date}</span></div>
          </div>
          <div class="member-card-actions">
            <button class="btn-icon" onclick="app.showMemberForm(${m.id})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
            <button class="btn-icon danger" onclick="app.deleteMember(${m.id})" title="Delete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg></button>
          </div></div>`;
      }).join('') : '<p class="placeholder-text">No members found</p>';
    } catch(e) { this.toast('Failed to load members','error'); }
  },

  async showMemberForm(id) {
    let m = {name:'',email:'',phone:'',address:'',membership_type:'Standard',is_active:1};
    if (id) { const r = await fetch(API+'/api/members/'+id); m = await r.json(); }
    this.openModal(id?'Edit Member':'Add New Member', `
      <form id="member-form">
        <div class="form-group"><label>Name *</label><input name="name" value="${m.name}" required></div>
        <div class="form-row"><div class="form-group"><label>Email *</label><input name="email" type="email" value="${m.email}" required></div>
        <div class="form-group"><label>Phone</label><input name="phone" value="${m.phone||''}"></div></div>
        <div class="form-group"><label>Address</label><input name="address" value="${m.address||''}"></div>
        <div class="form-row"><div class="form-group"><label>Membership Type</label><select name="membership_type">
          <option ${m.membership_type==='Standard'?'selected':''}>Standard</option>
          <option ${m.membership_type==='Premium'?'selected':''}>Premium</option>
          <option ${m.membership_type==='Student'?'selected':''}>Student</option></select></div>
        <div class="form-group"><label>Status</label><select name="is_active">
          <option value="1" ${m.is_active?'selected':''}>Active</option>
          <option value="0" ${!m.is_active?'selected':''}>Inactive</option></select></div></div>
        <div class="form-actions"><button type="button" class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">${id?'Update':'Add'} Member</button></div>
      </form>`);
    $('#member-form').onsubmit = async(e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      data.is_active = parseInt(data.is_active);
      try {
        const r = await fetch(API+'/api/members'+(id?'/'+id:''),{method:id?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        const res = await r.json();
        if (!r.ok) throw new Error(res.error);
        this.toast(res.message); this.closeModal(); this.load_members();
      } catch(e) { this.toast(e.message,'error'); }
    };
  },

  async deleteMember(id) {
    if (!confirm('Delete this member?')) return;
    try {
      const r = await fetch(API+'/api/members/'+id,{method:'DELETE'});
      const res = await r.json();
      if (!r.ok) throw new Error(res.error);
      this.toast(res.message); this.load_members();
    } catch(e) { this.toast(e.message,'error'); }
  },

  // ─── TRANSACTIONS ───
  async load_transactions() {
    const search = $('#global-search').value;
    const status = $('#txn-status-filter').value;
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (status) params.set('status', status);
    try {
      const r = await fetch(API+'/api/transactions?'+params);
      const txns = await r.json();
      $('#transactions-tbody').innerHTML = txns.length ? txns.map(t => `<tr>
        <td>#${t.id}</td><td><strong>${t.book_title}</strong><br><small style="color:var(--text-muted)">${t.book_author}</small></td>
        <td>${t.member_name}</td><td>${t.issue_date}</td><td>${t.due_date||'—'}</td><td>${t.return_date||'—'}</td>
        <td><span class="status-badge ${t.status}">${t.status}</span></td>
        <td>${t.fine_amount>0?'₹'+t.fine_amount:'—'}</td>
        <td>${t.status==='Issued'||t.status==='Overdue'?`<button class="btn btn-sm btn-secondary" onclick="app.returnBook(${t.id})">Return</button>`:''}</td>
      </tr>`).join('') : '<tr><td colspan="9" class="placeholder-text">No transactions found</td></tr>';
    } catch(e) { this.toast('Failed to load transactions','error'); }
  },

  async showIssueForm() {
    const [booksR, membersR] = await Promise.all([fetch(API+'/api/books'),fetch(API+'/api/members')]);
    const books = await booksR.json();
    const members = await membersR.json();
    const available = books.filter(b => b.available_copies > 0);
    this.openModal('Issue a Book', `
      <form id="issue-form">
        <div class="form-group"><label>Select Book *</label><select name="book_id" required>
          <option value="">Choose a book...</option>${available.map(b=>`<option value="${b.id}">${b.title} (${b.available_copies} avail)</option>`).join('')}</select></div>
        <div class="form-group"><label>Select Member *</label><select name="member_id" required>
          <option value="">Choose a member...</option>${members.filter(m=>m.is_active).map(m=>`<option value="${m.id}">${m.name}</option>`).join('')}</select></div>
        <div class="form-group"><label>Due Date</label><input name="due_date" type="date"></div>
        <div class="form-actions"><button type="button" class="btn btn-secondary" onclick="app.closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Issue Book</button></div>
      </form>`);
    $('#issue-form').onsubmit = async(e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      data.book_id = parseInt(data.book_id);
      data.member_id = parseInt(data.member_id);
      try {
        const r = await fetch(API+'/api/transactions/issue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        const res = await r.json();
        if (!r.ok) throw new Error(res.error);
        this.toast(res.message); this.closeModal(); this.load_transactions();
      } catch(e) { this.toast(e.message,'error'); }
    };
  },

  async returnBook(id) {
    if (!confirm('Confirm return?')) return;
    try {
      const r = await fetch(API+'/api/transactions/return/'+id,{method:'POST'});
      const res = await r.json();
      if (!r.ok) throw new Error(res.error);
      this.toast(res.message + (res.fine>0 ? ` Fine: ₹${res.fine}` : '')); this.load_transactions();
    } catch(e) { this.toast(e.message,'error'); }
  },

  // ─── SQL CONSOLE ───
  load_query() {},

  loadSampleQuery(i) { $('#sql-input').value = SAMPLE_QUERIES[i]; },

  async runQuery() {
    const sql = $('#sql-input').value.trim();
    if (!sql) return;
    try {
      const r = await fetch(API+'/api/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sql})});
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      $('#query-info').textContent = `${data.rowCount} row(s) returned`;
      if (!data.results.length) { $('#query-results').innerHTML='<p class="placeholder-text">Query returned no results</p>'; return; }
      const cols = Object.keys(data.results[0]);
      $('#query-results').innerHTML = `<table class="data-table"><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${data.results.map(row=>`<tr>${cols.map(c=>`<td>${row[c]??'NULL'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    } catch(e) { $('#query-results').innerHTML=`<p style="color:var(--red);padding:20px">Error: ${e.message}</p>`; $('#query-info').textContent=''; }
  }
};

document.addEventListener('DOMContentLoaded', () => app.init());
