const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'library.db');
const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ──────────────────────────────────────────────
// CREATE TABLES
// ──────────────────────────────────────────────

db.exec(`
  -- Books table: stores all book information
  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    isbn TEXT UNIQUE NOT NULL,
    genre TEXT NOT NULL,
    published_year INTEGER,
    total_copies INTEGER NOT NULL DEFAULT 1,
    available_copies INTEGER NOT NULL DEFAULT 1,
    cover_color TEXT DEFAULT '#6366f1',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Members table: stores library member information
  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    address TEXT,
    membership_date DATE DEFAULT CURRENT_DATE,
    membership_type TEXT DEFAULT 'Standard' CHECK(membership_type IN ('Standard', 'Premium', 'Student')),
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  -- Transactions table: tracks book issues and returns
  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL,
    member_id INTEGER NOT NULL,
    issue_date DATE DEFAULT CURRENT_DATE,
    due_date DATE,
    return_date DATE,
    status TEXT DEFAULT 'Issued' CHECK(status IN ('Issued', 'Returned', 'Overdue')),
    fine_amount REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
  );

  -- Categories table: for organizing books
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    icon TEXT DEFAULT '📚'
  );

  -- Create indexes for faster queries
  CREATE INDEX IF NOT EXISTS idx_books_title ON books(title);
  CREATE INDEX IF NOT EXISTS idx_books_author ON books(author);
  CREATE INDEX IF NOT EXISTS idx_books_genre ON books(genre);
  CREATE INDEX IF NOT EXISTS idx_members_name ON members(name);
  CREATE INDEX IF NOT EXISTS idx_members_email ON members(email);
  CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
  CREATE INDEX IF NOT EXISTS idx_transactions_book ON transactions(book_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_member ON transactions(member_id);
`);

// ──────────────────────────────────────────────
// SEED DATA
// ──────────────────────────────────────────────

const insertBook = db.prepare(`
  INSERT OR IGNORE INTO books (title, author, isbn, genre, published_year, total_copies, available_copies, cover_color)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const insertMember = db.prepare(`
  INSERT OR IGNORE INTO members (name, email, phone, address, membership_type)
  VALUES (?, ?, ?, ?, ?)
`);

const insertCategory = db.prepare(`
  INSERT OR IGNORE INTO categories (name, description, icon)
  VALUES (?, ?, ?)
`);

const colors = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ef4444', '#14b8a6'];

const seedBooks = [
  ['The Great Gatsby', 'F. Scott Fitzgerald', '978-0743273565', 'Fiction', 1925, 5, 3, colors[0]],
  ['To Kill a Mockingbird', 'Harper Lee', '978-0061120084', 'Fiction', 1960, 4, 2, colors[1]],
  ['1984', 'George Orwell', '978-0451524935', 'Dystopian', 1949, 6, 4, colors[2]],
  ['Pride and Prejudice', 'Jane Austen', '978-0141439518', 'Romance', 1813, 3, 1, colors[3]],
  ['The Catcher in the Rye', 'J.D. Salinger', '978-0316769488', 'Fiction', 1951, 4, 3, colors[4]],
  ['Brave New World', 'Aldous Huxley', '978-0060850524', 'Dystopian', 1932, 3, 2, colors[5]],
  ['The Lord of the Rings', 'J.R.R. Tolkien', '978-0618640157', 'Fantasy', 1954, 5, 3, colors[6]],
  ['Harry Potter and the Sorcerer\'s Stone', 'J.K. Rowling', '978-0590353427', 'Fantasy', 1997, 8, 5, colors[7]],
  ['The Hobbit', 'J.R.R. Tolkien', '978-0547928227', 'Fantasy', 1937, 4, 2, colors[0]],
  ['Fahrenheit 451', 'Ray Bradbury', '978-1451673319', 'Dystopian', 1953, 3, 1, colors[1]],
  ['Moby Dick', 'Herman Melville', '978-0142437247', 'Adventure', 1851, 2, 2, colors[2]],
  ['War and Peace', 'Leo Tolstoy', '978-0199232765', 'Historical', 1869, 3, 3, colors[3]],
  ['Crime and Punishment', 'Fyodor Dostoevsky', '978-0486415871', 'Thriller', 1866, 3, 2, colors[4]],
  ['The Odyssey', 'Homer', '978-0140268867', 'Classic', 1614, 2, 1, colors[5]],
  ['Don Quixote', 'Miguel de Cervantes', '978-0060934347', 'Classic', 1605, 2, 2, colors[6]],
  ['Anna Karenina', 'Leo Tolstoy', '978-0143035008', 'Romance', 1877, 3, 2, colors[7]],
  ['The Divine Comedy', 'Dante Alighieri', '978-0142437223', 'Classic', 1320, 2, 2, colors[0]],
  ['Hamlet', 'William Shakespeare', '978-0743477123', 'Drama', 1603, 4, 3, colors[1]],
  ['Dune', 'Frank Herbert', '978-0441013593', 'Science Fiction', 1965, 5, 4, colors[2]],
  ['The Alchemist', 'Paulo Coelho', '978-0062315007', 'Philosophy', 1988, 6, 5, colors[3]],
];

const seedMembers = [
  ['Ankith Kumar', 'ankith@library.com', '+91-9876543210', '123 Main St, Bangalore', 'Premium'],
  ['Priya Sharma', 'priya.sharma@email.com', '+91-9876543211', '456 Oak Ave, Mumbai', 'Standard'],
  ['Rahul Verma', 'rahul.v@email.com', '+91-9876543212', '789 Pine Rd, Delhi', 'Student'],
  ['Sneha Reddy', 'sneha.r@email.com', '+91-9876543213', '321 Elm St, Hyderabad', 'Premium'],
  ['Arjun Patel', 'arjun.p@email.com', '+91-9876543214', '654 Maple Dr, Ahmedabad', 'Standard'],
  ['Kavya Nair', 'kavya.n@email.com', '+91-9876543215', '987 Cedar Ln, Chennai', 'Student'],
  ['Vikram Singh', 'vikram.s@email.com', '+91-9876543216', '147 Birch Ct, Jaipur', 'Standard'],
  ['Meera Iyer', 'meera.i@email.com', '+91-9876543217', '258 Walnut Way, Pune', 'Premium'],
];

const seedCategories = [
  ['Fiction', 'Novels, short stories, and literary fiction', '📖'],
  ['Dystopian', 'Dystopian and speculative fiction', '🌆'],
  ['Fantasy', 'Fantasy and magical realism', '🧙'],
  ['Romance', 'Love stories and romantic fiction', '💕'],
  ['Science Fiction', 'Sci-fi and futuristic stories', '🚀'],
  ['Classic', 'Classic literature and timeless works', '📜'],
  ['Thriller', 'Mystery, crime, and thriller fiction', '🔍'],
  ['Historical', 'Historical fiction and non-fiction', '🏛️'],
  ['Adventure', 'Adventure and exploration stories', '⛵'],
  ['Philosophy', 'Philosophical and self-help works', '💡'],
  ['Drama', 'Plays, theater, and dramatic works', '🎭'],
];

// Run seed in a transaction for better performance
const seedAll = db.transaction(() => {
  seedBooks.forEach(b => insertBook.run(...b));
  seedMembers.forEach(m => insertMember.run(...m));
  seedCategories.forEach(c => insertCategory.run(...c));
});

seedAll();

// Add some sample transactions
const insertTransaction = db.prepare(`
  INSERT INTO transactions (book_id, member_id, issue_date, due_date, return_date, status, fine_amount)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const seedTransactions = db.transaction(() => {
  insertTransaction.run(1, 1, '2026-04-15', '2026-05-15', null, 'Issued', 0);
  insertTransaction.run(3, 2, '2026-04-20', '2026-05-20', null, 'Issued', 0);
  insertTransaction.run(5, 3, '2026-03-01', '2026-04-01', '2026-04-05', 'Returned', 2.0);
  insertTransaction.run(7, 4, '2026-04-10', '2026-05-10', null, 'Issued', 0);
  insertTransaction.run(8, 1, '2026-03-15', '2026-04-15', '2026-04-10', 'Returned', 0);
  insertTransaction.run(2, 5, '2026-05-01', '2026-06-01', null, 'Issued', 0);
  insertTransaction.run(10, 6, '2026-04-01', '2026-05-01', null, 'Overdue', 5.0);
  insertTransaction.run(4, 7, '2026-04-25', '2026-05-25', null, 'Issued', 0);
  insertTransaction.run(12, 8, '2026-03-20', '2026-04-20', '2026-04-18', 'Returned', 0);
  insertTransaction.run(15, 2, '2026-05-05', '2026-06-05', null, 'Issued', 0);
});

seedTransactions();

console.log('✅ Database initialized successfully!');
console.log(`📚 ${seedBooks.length} books added`);
console.log(`👥 ${seedMembers.length} members added`);
console.log(`📂 ${seedCategories.length} categories added`);
console.log(`📋 10 sample transactions added`);

db.close();
