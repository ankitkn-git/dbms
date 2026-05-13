const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDb } = require('./db/database');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ══════════════════════════════════════════════
// DASHBOARD / STATISTICS API
// ══════════════════════════════════════════════

app.get('/api/stats', (req, res) => {
  const db = getDb();
  try {
    const totalBooks = db.prepare('SELECT COUNT(*) as count FROM books').get().count;
    const totalMembers = db.prepare('SELECT COUNT(*) as count FROM members WHERE is_active = 1').get().count;
    const activeIssues = db.prepare("SELECT COUNT(*) as count FROM transactions WHERE status = 'Issued'").get().count;
    const overdueBooks = db.prepare("SELECT COUNT(*) as count FROM transactions WHERE status = 'Overdue'").get().count;
    const totalFines = db.prepare('SELECT COALESCE(SUM(fine_amount), 0) as total FROM transactions').get().total;
    const totalReturned = db.prepare("SELECT COUNT(*) as count FROM transactions WHERE status = 'Returned'").get().count;

    // Genre distribution
    const genreDistribution = db.prepare(`
      SELECT genre, COUNT(*) as count FROM books GROUP BY genre ORDER BY count DESC LIMIT 8
    `).all();

    // Recent transactions
    const recentTransactions = db.prepare(`
      SELECT t.*, b.title as book_title, m.name as member_name
      FROM transactions t
      JOIN books b ON t.book_id = b.id
      JOIN members m ON t.member_id = m.id
      ORDER BY t.created_at DESC LIMIT 5
    `).all();

    // Most popular books (most issued)
    const popularBooks = db.prepare(`
      SELECT b.title, b.author, b.cover_color, COUNT(t.id) as issue_count
      FROM books b
      LEFT JOIN transactions t ON b.id = t.book_id
      GROUP BY b.id
      ORDER BY issue_count DESC
      LIMIT 5
    `).all();

    res.json({
      totalBooks,
      totalMembers,
      activeIssues,
      overdueBooks,
      totalFines,
      totalReturned,
      genreDistribution,
      recentTransactions,
      popularBooks
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════
// BOOKS CRUD API
// ══════════════════════════════════════════════

// Get all books with search and filter
app.get('/api/books', (req, res) => {
  const db = getDb();
  const { search, genre, sort } = req.query;
  let query = 'SELECT * FROM books WHERE 1=1';
  const params = [];

  if (search) {
    query += ' AND (title LIKE ? OR author LIKE ? OR isbn LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (genre) {
    query += ' AND genre = ?';
    params.push(genre);
  }

  switch (sort) {
    case 'title': query += ' ORDER BY title ASC'; break;
    case 'author': query += ' ORDER BY author ASC'; break;
    case 'year': query += ' ORDER BY published_year DESC'; break;
    case 'available': query += ' ORDER BY available_copies DESC'; break;
    default: query += ' ORDER BY created_at DESC';
  }

  try {
    const books = db.prepare(query).all(...params);
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single book
app.get('/api/books/:id', (req, res) => {
  const db = getDb();
  try {
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });

    // Get transaction history for this book
    const transactions = db.prepare(`
      SELECT t.*, m.name as member_name
      FROM transactions t
      JOIN members m ON t.member_id = m.id
      WHERE t.book_id = ?
      ORDER BY t.created_at DESC
    `).all(req.params.id);

    res.json({ ...book, transactions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add a new book
app.post('/api/books', (req, res) => {
  const db = getDb();
  const { title, author, isbn, genre, published_year, total_copies, cover_color } = req.body;
  try {
    const result = db.prepare(`
      INSERT INTO books (title, author, isbn, genre, published_year, total_copies, available_copies, cover_color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(title, author, isbn, genre, published_year || null, total_copies || 1, total_copies || 1, cover_color || '#6366f1');
    res.status(201).json({ id: result.lastInsertRowid, message: 'Book added successfully' });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(400).json({ error: 'A book with this ISBN already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Update a book
app.put('/api/books/:id', (req, res) => {
  const db = getDb();
  const { title, author, isbn, genre, published_year, total_copies, available_copies, cover_color } = req.body;
  try {
    const result = db.prepare(`
      UPDATE books SET title=?, author=?, isbn=?, genre=?, published_year=?, 
      total_copies=?, available_copies=?, cover_color=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(title, author, isbn, genre, published_year, total_copies, available_copies, cover_color, req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Book not found' });
    res.json({ message: 'Book updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a book
app.delete('/api/books/:id', (req, res) => {
  const db = getDb();
  try {
    const result = db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Book not found' });
    res.json({ message: 'Book deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════
// MEMBERS CRUD API
// ══════════════════════════════════════════════

// Get all members
app.get('/api/members', (req, res) => {
  const db = getDb();
  const { search, type } = req.query;
  let query = 'SELECT * FROM members WHERE 1=1';
  const params = [];

  if (search) {
    query += ' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (type) {
    query += ' AND membership_type = ?';
    params.push(type);
  }

  query += ' ORDER BY created_at DESC';

  try {
    const members = db.prepare(query).all(...params);
    // Attach active issue count to each member
    const countStmt = db.prepare("SELECT COUNT(*) as count FROM transactions WHERE member_id = ? AND status = 'Issued'");
    const membersWithCounts = members.map(m => ({
      ...m,
      active_issues: countStmt.get(m.id).count
    }));
    res.json(membersWithCounts);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single member
app.get('/api/members/:id', (req, res) => {
  const db = getDb();
  try {
    const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
    if (!member) return res.status(404).json({ error: 'Member not found' });

    const transactions = db.prepare(`
      SELECT t.*, b.title as book_title
      FROM transactions t
      JOIN books b ON t.book_id = b.id
      WHERE t.member_id = ?
      ORDER BY t.created_at DESC
    `).all(req.params.id);

    res.json({ ...member, transactions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add a new member
app.post('/api/members', (req, res) => {
  const db = getDb();
  const { name, email, phone, address, membership_type } = req.body;
  try {
    const result = db.prepare(`
      INSERT INTO members (name, email, phone, address, membership_type)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, email, phone || null, address || null, membership_type || 'Standard');
    res.status(201).json({ id: result.lastInsertRowid, message: 'Member added successfully' });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(400).json({ error: 'A member with this email already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Update a member
app.put('/api/members/:id', (req, res) => {
  const db = getDb();
  const { name, email, phone, address, membership_type, is_active } = req.body;
  try {
    const result = db.prepare(`
      UPDATE members SET name=?, email=?, phone=?, address=?, membership_type=?, 
      is_active=?, updated_at=CURRENT_TIMESTAMP WHERE id=?
    `).run(name, email, phone, address, membership_type, is_active, req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Member not found' });
    res.json({ message: 'Member updated successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a member
app.delete('/api/members/:id', (req, res) => {
  const db = getDb();
  try {
    const activeIssues = db.prepare("SELECT COUNT(*) as count FROM transactions WHERE member_id = ? AND status = 'Issued'").get(req.params.id).count;
    if (activeIssues > 0) {
      return res.status(400).json({ error: 'Cannot delete member with active book issues. Please return all books first.' });
    }
    const result = db.prepare('DELETE FROM members WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Member not found' });
    res.json({ message: 'Member deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════
// TRANSACTIONS API
// ══════════════════════════════════════════════

// Get all transactions
app.get('/api/transactions', (req, res) => {
  const db = getDb();
  const { status, search } = req.query;
  let query = `
    SELECT t.*, b.title as book_title, b.author as book_author, m.name as member_name, m.email as member_email
    FROM transactions t
    JOIN books b ON t.book_id = b.id
    JOIN members m ON t.member_id = m.id
    WHERE 1=1
  `;
  const params = [];

  if (status) {
    query += ' AND t.status = ?';
    params.push(status);
  }
  if (search) {
    query += ' AND (b.title LIKE ? OR m.name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }

  query += ' ORDER BY t.created_at DESC';

  try {
    const transactions = db.prepare(query).all(...params);
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Issue a book
app.post('/api/transactions/issue', (req, res) => {
  const db = getDb();
  const { book_id, member_id, due_date } = req.body;

  try {
    // Check book availability
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(book_id);
    if (!book) return res.status(404).json({ error: 'Book not found' });
    if (book.available_copies <= 0) return res.status(400).json({ error: 'No copies available for this book' });

    // Check member exists and is active
    const member = db.prepare('SELECT * FROM members WHERE id = ? AND is_active = 1').get(member_id);
    if (!member) return res.status(404).json({ error: 'Active member not found' });

    // Check if member already has this book
    const existing = db.prepare("SELECT * FROM transactions WHERE book_id = ? AND member_id = ? AND status = 'Issued'").get(book_id, member_id);
    if (existing) return res.status(400).json({ error: 'This member already has this book issued' });

    // Calculate due date (default 30 days)
    const dueDate = due_date || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Issue the book in a transaction
    const issueBook = db.transaction(() => {
      db.prepare(`
        INSERT INTO transactions (book_id, member_id, due_date, status)
        VALUES (?, ?, ?, 'Issued')
      `).run(book_id, member_id, dueDate);

      db.prepare('UPDATE books SET available_copies = available_copies - 1 WHERE id = ?').run(book_id);
    });

    issueBook();
    res.status(201).json({ message: `"${book.title}" issued to ${member.name} successfully` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Return a book
app.post('/api/transactions/return/:id', (req, res) => {
  const db = getDb();

  try {
    const transaction = db.prepare("SELECT * FROM transactions WHERE id = ? AND status IN ('Issued', 'Overdue')").get(req.params.id);
    if (!transaction) return res.status(404).json({ error: 'Active transaction not found' });

    // Calculate fine if overdue (₹5 per day)
    let fine = 0;
    const dueDate = new Date(transaction.due_date);
    const today = new Date();
    if (today > dueDate) {
      const daysOverdue = Math.ceil((today - dueDate) / (1000 * 60 * 60 * 24));
      fine = daysOverdue * 5;
    }

    const returnBook = db.transaction(() => {
      db.prepare(`
        UPDATE transactions SET status = 'Returned', return_date = CURRENT_DATE, fine_amount = ?
        WHERE id = ?
      `).run(fine, req.params.id);

      db.prepare('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?').run(transaction.book_id);
    });

    returnBook();
    res.json({ message: 'Book returned successfully', fine });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════
// CATEGORIES API
// ══════════════════════════════════════════════

app.get('/api/categories', (req, res) => {
  const db = getDb();
  try {
    const categories = db.prepare(`
      SELECT c.*, COUNT(b.id) as book_count
      FROM categories c
      LEFT JOIN books b ON c.name = b.genre
      GROUP BY c.id
      ORDER BY book_count DESC
    `).all();
    res.json(categories);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════
// GENRES LIST (distinct from books)
// ══════════════════════════════════════════════

app.get('/api/genres', (req, res) => {
  const db = getDb();
  try {
    const genres = db.prepare('SELECT DISTINCT genre FROM books ORDER BY genre').all();
    res.json(genres.map(g => g.genre));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════
// SQL QUERY EXECUTOR (for learning/demo)
// ══════════════════════════════════════════════

app.post('/api/query', (req, res) => {
  const db = getDb();
  const { sql } = req.body;

  if (!sql || typeof sql !== 'string') {
    return res.status(400).json({ error: 'SQL query is required' });
  }

  // Only allow SELECT statements for safety
  const trimmed = sql.trim().toUpperCase();
  if (!trimmed.startsWith('SELECT')) {
    return res.status(400).json({ error: 'Only SELECT queries are allowed in the query console' });
  }

  try {
    const results = db.prepare(sql).all();
    res.json({ results, rowCount: results.length });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Serve the frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🏛️  Library Management System`);
  console.log(`📡 Server running at http://localhost:${PORT}`);
  console.log(`📚 API available at http://localhost:${PORT}/api\n`);
});
