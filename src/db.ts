/**
 * WeRead MCP Server - SQLite Cache Layer (using sql.js)
 */

import initSqlJs, { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import { Book, ReadProgress, Chapter, Bookmark, Review, BookInfo, SyncMeta, CacheStats, nowTs } from './types.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';

// Helper to safely get column value
function getCol(row: any[], columns: string[], name: string): any {
  const idx = columns.indexOf(name);
  return idx >= 0 ? row[idx] : undefined;
}

export class WeReadDB {
  private db: SqlJsDatabase | null = null;
  private SQL: SqlJsStatic | null = null;
  private dbPath: string;
  private initialized = false;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    // Ensure parent directory exists
    const dir = dirname(this.dbPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    // Initialize sql.js
    this.SQL = await initSqlJs();

    // Load existing database or create new one
    if (existsSync(this.dbPath)) {
      try {
        const buffer = readFileSync(this.dbPath);
        this.db = new this.SQL.Database(buffer);
      } catch (e) {
        this.db = new this.SQL.Database();
      }
    } else {
      this.db = new this.SQL.Database();
    }

    this.initTables();
    this.initialized = true;
  }

  private ensureInit(): void {
    if (!this.initialized || !this.db) {
      throw new Error('Database not initialized. Call init() first.');
    }
  }

  private save(): void {
    // 注意：save 可以在初始化过程中被调用，此时只检查 db 对象是否存在
    if (this.db) {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      writeFileSync(this.dbPath, buffer);
    }
  }

  private initTables(): void {
    // 注意：这个方法只在 init() 内部调用，不需要检查 initialized
    if (!this.db) {
      throw new Error('Database object is null');
    }
    this.db!.run(`
      CREATE TABLE IF NOT EXISTS books (
        book_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        author TEXT NOT NULL,
        cover TEXT,
        translator TEXT,
        category TEXT,
        publisher TEXT,
        publish_time TEXT,
        intro TEXT,
        isbn TEXT,
        price REAL DEFAULT 0,
        finished INTEGER DEFAULT 0,
        format TEXT DEFAULT 'epub',
        created_at INTEGER,
        updated_at INTEGER
      )
    `);

    this.db!.run(`
      CREATE TABLE IF NOT EXISTS read_progress (
        book_id TEXT PRIMARY KEY,
        progress INTEGER DEFAULT 0,
        chapter_uid INTEGER DEFAULT 0,
        chapter_idx INTEGER DEFAULT 0,
        reading_time INTEGER DEFAULT 0,
        update_time INTEGER DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER,
        FOREIGN KEY (book_id) REFERENCES books(book_id)
      )
    `);

    this.db!.run(`
      CREATE TABLE IF NOT EXISTS chapters (
        book_id TEXT,
        chapter_uid INTEGER,
        chapter_idx INTEGER,
        title TEXT,
        created_at INTEGER,
        updated_at INTEGER,
        PRIMARY KEY (book_id, chapter_uid)
      )
    `);

    this.db!.run(`
      CREATE TABLE IF NOT EXISTS bookmarks (
        bookmark_id TEXT PRIMARY KEY,
        book_id TEXT NOT NULL,
        chapter_uid INTEGER,
        chapter_title TEXT,
        mark_text TEXT,
        range_str TEXT,
        style INTEGER DEFAULT 0,
        create_time INTEGER DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER,
        FOREIGN KEY (book_id) REFERENCES books(book_id)
      )
    `);

    this.db!.run(`
      CREATE TABLE IF NOT EXISTS reviews (
        review_id TEXT PRIMARY KEY,
        book_id TEXT NOT NULL,
        chapter_uid INTEGER,
        content TEXT,
        create_time INTEGER DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER,
        FOREIGN KEY (book_id) REFERENCES books(book_id)
      )
    `);

    this.db!.run(`
      CREATE TABLE IF NOT EXISTS book_info (
        book_id TEXT PRIMARY KEY,
        title TEXT,
        author TEXT,
        cover TEXT,
        publisher TEXT,
        publish_time TEXT,
        category TEXT,
        intro TEXT,
        isbn TEXT,
        price REAL DEFAULT 0,
        word_count INTEGER DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER
      )
    `);

    this.db!.run(`
      CREATE TABLE IF NOT EXISTS sync_meta (
        key TEXT PRIMARY KEY,
        synckey INTEGER DEFAULT 0,
        last_sync INTEGER
      )
    `);

    // Create indexes
    this.db!.run('CREATE INDEX IF NOT EXISTS idx_bookmarks_book ON bookmarks(book_id)');
    this.db!.run('CREATE INDEX IF NOT EXISTS idx_reviews_book ON reviews(book_id)');
    this.db!.run('CREATE INDEX IF NOT EXISTS idx_chapters_book ON chapters(book_id)');

    this.save();
  }

  // --- SyncMeta ---
  getSyncMeta(key: string): SyncMeta | null {
    this.ensureInit();
    const rows = this.db!.exec('SELECT key, synckey, last_sync FROM sync_meta WHERE key = ?', [key]);
    if (rows.length > 0 && rows[0].values.length > 0) {
      const [k, synckey, lastSync] = rows[0].values[0];
      return { key: String(k), synckey: Number(synckey) || 0, lastSync: Number(lastSync) || 0 };
    }
    return null;
  }

  setSyncMeta(meta: SyncMeta): void {
    this.ensureInit();
    this.db!.run(
      'INSERT OR REPLACE INTO sync_meta (key, synckey, last_sync) VALUES (?, ?, ?)',
      [meta.key, meta.synckey, meta.lastSync]
    );
    this.save();
  }

  // --- Books ---
  upsertBook(book: Book): void {
    this.ensureInit();
    const now = nowTs();
    const existing = this.getBook(book.bookId);
    if (existing) {
      this.db!.run(`
        UPDATE books SET title=?, author=?, cover=?, translator=?, category=?,
          publisher=?, publish_time=?, intro=?, isbn=?, price=?, finished=?, format=?, updated_at=?
        WHERE book_id=?
      `, [
        book.title, book.author, book.cover ?? null, book.translator ?? null,
        book.category ?? null, book.publisher ?? null, book.publishTime ?? null,
        book.intro ?? null, book.isbn ?? null, book.price ?? 0, book.finished ?? 0, book.format ?? 'epub',
        now, book.bookId
      ]);
    } else {
      this.db!.run(`
        INSERT INTO books (book_id, title, author, cover, translator, category,
          publisher, publish_time, intro, isbn, price, finished, format, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        book.bookId, book.title, book.author, book.cover ?? null, book.translator ?? null,
        book.category ?? null, book.publisher ?? null, book.publishTime ?? null,
        book.intro ?? null, book.isbn ?? null, book.price ?? 0, book.finished ?? 0, book.format ?? 'epub',
        now, now
      ]);
    }
    this.save();
  }

  getBook(bookId: string): Book | null {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM books WHERE book_id = ?', [bookId]);
    if (rows.length > 0 && rows[0].values.length > 0) {
      return this.rowToBook(rows[0].values[0], rows[0].columns);
    }
    return null;
  }

  getAllBooks(): Book[] {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM books ORDER BY updated_at DESC');
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToBook(row, rows[0].columns));
    }
    return [];
  }

  deleteBook(bookId: string): void {
    this.ensureInit();
    this.db!.run('DELETE FROM books WHERE book_id = ?', [bookId]);
    this.save();
  }

  private rowToBook(row: any[], columns: string[]): Book {
    return {
      bookId: String(getCol(row, columns, 'book_id') ?? ''),
      title: String(getCol(row, columns, 'title') ?? ''),
      author: String(getCol(row, columns, 'author') ?? ''),
      cover: getCol(row, columns, 'cover') ? String(getCol(row, columns, 'cover')) : undefined,
      translator: getCol(row, columns, 'translator') ? String(getCol(row, columns, 'translator')) : undefined,
      category: getCol(row, columns, 'category') ? String(getCol(row, columns, 'category')) : undefined,
      publisher: getCol(row, columns, 'publisher') ? String(getCol(row, columns, 'publisher')) : undefined,
      publishTime: getCol(row, columns, 'publish_time') ? String(getCol(row, columns, 'publish_time')) : undefined,
      intro: getCol(row, columns, 'intro') ? String(getCol(row, columns, 'intro')) : undefined,
      isbn: getCol(row, columns, 'isbn') ? String(getCol(row, columns, 'isbn')) : undefined,
      price: Number(getCol(row, columns, 'price')) || 0,
      finished: Number(getCol(row, columns, 'finished')) || 0,
      format: String(getCol(row, columns, 'format') ?? 'epub'),
      createdAt: getCol(row, columns, 'created_at') ? Number(getCol(row, columns, 'created_at')) : undefined,
      updatedAt: getCol(row, columns, 'updated_at') ? Number(getCol(row, columns, 'updated_at')) : undefined
    };
  }

  // --- ReadProgress ---
  upsertProgress(prog: ReadProgress): void {
    this.ensureInit();
    const now = nowTs();
    const existing = this.getProgress(prog.bookId);
    if (existing) {
      this.db!.run(`
        UPDATE read_progress SET progress=?, chapter_uid=?, chapter_idx=?,
          reading_time=?, update_time=?, updated_at=?
        WHERE book_id=?
      `, [prog.progress ?? 0, prog.chapterUid ?? 0, prog.chapterIdx ?? 0, prog.readingTime ?? 0, prog.updateTime ?? 0, now, prog.bookId]);
    } else {
      this.db!.run(`
        INSERT INTO read_progress (book_id, progress, chapter_uid, chapter_idx,
          reading_time, update_time, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [prog.bookId, prog.progress ?? 0, prog.chapterUid ?? 0, prog.chapterIdx ?? 0, prog.readingTime ?? 0, prog.updateTime ?? 0, now, now]);
    }
    this.save();
  }

  getProgress(bookId: string): ReadProgress | null {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM read_progress WHERE book_id = ?', [bookId]);
    if (rows.length > 0 && rows[0].values.length > 0) {
      return this.rowToProgress(rows[0].values[0], rows[0].columns);
    }
    return null;
  }

  getAllProgress(): ReadProgress[] {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM read_progress');
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToProgress(row, rows[0].columns));
    }
    return [];
  }

  private rowToProgress(row: any[], columns: string[]): ReadProgress {
    return {
      bookId: String(getCol(row, columns, 'book_id') ?? ''),
      progress: Number(getCol(row, columns, 'progress')) || 0,
      chapterUid: Number(getCol(row, columns, 'chapter_uid')) || 0,
      chapterIdx: Number(getCol(row, columns, 'chapter_idx')) || 0,
      readingTime: Number(getCol(row, columns, 'reading_time')) || 0,
      updateTime: Number(getCol(row, columns, 'update_time')) || 0,
      createdAt: getCol(row, columns, 'created_at') ? Number(getCol(row, columns, 'created_at')) : undefined,
      updatedAt: getCol(row, columns, 'updated_at') ? Number(getCol(row, columns, 'updated_at')) : undefined
    };
  }

  // --- Chapters ---
  upsertChapter(ch: Chapter): void {
    this.ensureInit();
    const now = nowTs();
    this.db!.run(`
      INSERT INTO chapters (book_id, chapter_uid, chapter_idx, title, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(book_id, chapter_uid) DO UPDATE SET
        chapter_idx=excluded.chapter_idx, title=excluded.title, updated_at=excluded.updated_at
    `, [ch.bookId, ch.chapterUid, ch.chapterIdx, ch.title, now, now]);
    this.save();
  }

  getChapters(bookId: string): Chapter[] {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM chapters WHERE book_id = ? ORDER BY chapter_idx', [bookId]);
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToChapter(row, rows[0].columns));
    }
    return [];
  }

  private rowToChapter(row: any[], columns: string[]): Chapter {
    return {
      bookId: String(getCol(row, columns, 'book_id') ?? ''),
      chapterUid: Number(getCol(row, columns, 'chapter_uid')) || 0,
      chapterIdx: Number(getCol(row, columns, 'chapter_idx')) || 0,
      title: String(getCol(row, columns, 'title') ?? ''),
      createdAt: getCol(row, columns, 'created_at') ? Number(getCol(row, columns, 'created_at')) : undefined,
      updatedAt: getCol(row, columns, 'updated_at') ? Number(getCol(row, columns, 'updated_at')) : undefined
    };
  }

  // --- Bookmarks ---
  upsertBookmark(bm: Bookmark): void {
    this.ensureInit();
    const now = nowTs();
    this.db!.run(`
      INSERT INTO bookmarks (bookmark_id, book_id, chapter_uid, chapter_title,
        mark_text, range_str, style, create_time, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(bookmark_id) DO UPDATE SET
        chapter_title=excluded.chapter_title, mark_text=excluded.mark_text,
        range_str=excluded.range_str, style=excluded.style, updated_at=excluded.updated_at
    `, [bm.bookmarkId, bm.bookId, bm.chapterUid ?? null, bm.chapterTitle ?? null, bm.markText, bm.rangeStr, bm.style ?? 0, bm.createTime ?? 0, now, now]);
    this.save();
  }

  getBookmarks(bookId: string): Bookmark[] {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM bookmarks WHERE book_id = ? ORDER BY create_time', [bookId]);
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToBookmark(row, rows[0].columns));
    }
    return [];
  }

  deleteBookmark(bookmarkId: string): void {
    this.ensureInit();
    this.db!.run('DELETE FROM bookmarks WHERE bookmark_id = ?', [bookmarkId]);
    this.save();
  }

  getAllBookmarks(): Bookmark[] {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM bookmarks ORDER BY create_time DESC');
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToBookmark(row, rows[0].columns));
    }
    return [];
  }

  private rowToBookmark(row: any[], columns: string[]): Bookmark {
    return {
      bookmarkId: String(getCol(row, columns, 'bookmark_id') ?? ''),
      bookId: String(getCol(row, columns, 'book_id') ?? ''),
      chapterUid: Number(getCol(row, columns, 'chapter_uid')) || 0,
      chapterTitle: getCol(row, columns, 'chapter_title') ? String(getCol(row, columns, 'chapter_title')) : undefined,
      markText: String(getCol(row, columns, 'mark_text') ?? ''),
      rangeStr: String(getCol(row, columns, 'range_str') ?? ''),
      style: Number(getCol(row, columns, 'style')) || 0,
      createTime: Number(getCol(row, columns, 'create_time')) || 0,
      createdAt: getCol(row, columns, 'created_at') ? Number(getCol(row, columns, 'created_at')) : undefined,
      updatedAt: getCol(row, columns, 'updated_at') ? Number(getCol(row, columns, 'updated_at')) : undefined
    };
  }

  // --- Reviews ---
  upsertReview(rv: Review): void {
    this.ensureInit();
    const now = nowTs();
    this.db!.run(`
      INSERT INTO reviews (review_id, book_id, chapter_uid, content, create_time, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(review_id) DO UPDATE SET
        content=excluded.content, updated_at=excluded.updated_at
    `, [rv.reviewId, rv.bookId, rv.chapterUid ?? null, rv.content, rv.createTime ?? 0, now, now]);
    this.save();
  }

  getReviews(bookId: string): Review[] {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM reviews WHERE book_id = ? ORDER BY create_time', [bookId]);
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToReview(row, rows[0].columns));
    }
    return [];
  }

  deleteReview(reviewId: string): void {
    this.ensureInit();
    this.db!.run('DELETE FROM reviews WHERE review_id = ?', [reviewId]);
    this.save();
  }

  private rowToReview(row: any[], columns: string[]): Review {
    return {
      reviewId: String(getCol(row, columns, 'review_id') ?? ''),
      bookId: String(getCol(row, columns, 'book_id') ?? ''),
      chapterUid: getCol(row, columns, 'chapter_uid') ? Number(getCol(row, columns, 'chapter_uid')) : undefined,
      content: String(getCol(row, columns, 'content') ?? ''),
      createTime: Number(getCol(row, columns, 'create_time')) || 0,
      createdAt: getCol(row, columns, 'created_at') ? Number(getCol(row, columns, 'created_at')) : undefined,
      updatedAt: getCol(row, columns, 'updated_at') ? Number(getCol(row, columns, 'updated_at')) : undefined
    };
  }

  // --- BookInfo ---
  upsertBookInfo(info: BookInfo): void {
    this.ensureInit();
    const now = nowTs();
    this.db!.run(`
      INSERT INTO book_info (book_id, title, author, cover, publisher, publish_time,
        category, intro, isbn, price, word_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(book_id) DO UPDATE SET
        title=excluded.title, author=excluded.author, cover=excluded.cover,
        publisher=excluded.publisher, publish_time=excluded.publish_time,
        category=excluded.category, intro=excluded.intro, isbn=excluded.isbn,
        price=excluded.price, word_count=excluded.word_count, updated_at=excluded.updated_at
    `, [info.bookId, info.title, info.author, info.cover ?? null,
      info.publisher ?? null, info.publishTime ?? null, info.category ?? null, info.intro ?? null,
      info.isbn ?? null, info.price ?? 0, info.wordCount ?? 0, now, now]);
    this.save();
  }

  getBookInfo(bookId: string): BookInfo | null {
    this.ensureInit();
    const rows = this.db!.exec('SELECT * FROM book_info WHERE book_id = ?', [bookId]);
    if (rows.length > 0 && rows[0].values.length > 0) {
      return this.rowToBookInfo(rows[0].values[0], rows[0].columns);
    }
    return null;
  }

  private rowToBookInfo(row: any[], columns: string[]): BookInfo {
    return {
      bookId: String(getCol(row, columns, 'book_id') ?? ''),
      title: String(getCol(row, columns, 'title') ?? ''),
      author: String(getCol(row, columns, 'author') ?? ''),
      cover: getCol(row, columns, 'cover') ? String(getCol(row, columns, 'cover')) : '',
      publisher: getCol(row, columns, 'publisher') ? String(getCol(row, columns, 'publisher')) : undefined,
      publishTime: getCol(row, columns, 'publish_time') ? String(getCol(row, columns, 'publish_time')) : undefined,
      category: getCol(row, columns, 'category') ? String(getCol(row, columns, 'category')) : undefined,
      intro: getCol(row, columns, 'intro') ? String(getCol(row, columns, 'intro')) : undefined,
      isbn: getCol(row, columns, 'isbn') ? String(getCol(row, columns, 'isbn')) : undefined,
      price: Number(getCol(row, columns, 'price')) || 0,
      wordCount: Number(getCol(row, columns, 'word_count')) || 0,
      createdAt: getCol(row, columns, 'created_at') ? Number(getCol(row, columns, 'created_at')) : undefined,
      updatedAt: getCol(row, columns, 'updated_at') ? Number(getCol(row, columns, 'updated_at')) : undefined
    };
  }

  // --- Search ---
  searchBooks(keyword: string, limit: number = 20): Book[] {
    this.ensureInit();
    const kw = `%${keyword}%`;
    const rows = this.db!.exec(
      'SELECT * FROM books WHERE title LIKE ? OR author LIKE ? OR category LIKE ? LIMIT ?',
      [kw, kw, kw, limit]
    );
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToBook(row, rows[0].columns));
    }
    return [];
  }

  searchBookmarks(keyword: string): Bookmark[] {
    this.ensureInit();
    const kw = `%${keyword}%`;
    const rows = this.db!.exec('SELECT * FROM bookmarks WHERE mark_text LIKE ?', [kw]);
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToBookmark(row, rows[0].columns));
    }
    return [];
  }

  searchReviews(keyword: string): Review[] {
    this.ensureInit();
    const kw = `%${keyword}%`;
    const rows = this.db!.exec('SELECT * FROM reviews WHERE content LIKE ?', [kw]);
    if (rows.length > 0) {
      return rows[0].values.map((row: any) => this.rowToReview(row, rows[0].columns));
    }
    return [];
  }

  // --- TTL & Cleanup ---
  isCacheValid(updatedAt: number, ttl: number): boolean {
    return (nowTs() - updatedAt) < ttl;
  }

  cleanExpiredData(ttl: number): void {
    this.ensureInit();
    const threshold = nowTs() - ttl;
    const tables = ['books', 'bookmarks', 'reviews', 'chapters', 'book_info', 'read_progress'];

    for (const table of tables) {
      this.db!.run(`DELETE FROM ${table} WHERE updated_at < ?`, [threshold]);
    }
    this.save();
  }

  // --- Stats ---
  getStats(): CacheStats {
    this.ensureInit();
    const stats: CacheStats = {
      books: 0,
      bookmarks: 0,
      reviews: 0,
      chapters: 0
    };

    for (const key of Object.keys(stats) as (keyof CacheStats)[]) {
      const rows = this.db!.exec(`SELECT COUNT(*) as count FROM ${key}`);
      if (rows.length > 0 && rows[0].values.length > 0) {
        stats[key] = Number(rows[0].values[0][0]) || 0;
      }
    }

    return stats;
  }

  close(): void {
    if (this.db) {
      this.save();
      this.db.close();
      this.db = null;
    }
  }
}
