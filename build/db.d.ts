/**
 * WeRead MCP Server - SQLite Cache Layer (using sql.js)
 */
import { Book, ReadProgress, Chapter, Bookmark, Review, BookInfo, SyncMeta, CacheStats } from './types.js';
export declare class WeReadDB {
    private db;
    private SQL;
    private dbPath;
    private initialized;
    constructor(dbPath: string);
    init(): Promise<void>;
    private ensureInit;
    private save;
    private initTables;
    getSyncMeta(key: string): SyncMeta | null;
    setSyncMeta(meta: SyncMeta): void;
    upsertBook(book: Book): void;
    getBook(bookId: string): Book | null;
    getAllBooks(): Book[];
    deleteBook(bookId: string): void;
    private rowToBook;
    upsertProgress(prog: ReadProgress): void;
    getProgress(bookId: string): ReadProgress | null;
    getAllProgress(): ReadProgress[];
    private rowToProgress;
    upsertChapter(ch: Chapter): void;
    getChapters(bookId: string): Chapter[];
    private rowToChapter;
    upsertBookmark(bm: Bookmark): void;
    getBookmarks(bookId: string): Bookmark[];
    deleteBookmark(bookmarkId: string): void;
    getAllBookmarks(): Bookmark[];
    private rowToBookmark;
    upsertReview(rv: Review): void;
    getReviews(bookId: string): Review[];
    deleteReview(reviewId: string): void;
    private rowToReview;
    upsertBookInfo(info: BookInfo): void;
    getBookInfo(bookId: string): BookInfo | null;
    private rowToBookInfo;
    searchBooks(keyword: string, limit?: number): Book[];
    searchBookmarks(keyword: string): Bookmark[];
    searchReviews(keyword: string): Review[];
    isCacheValid(updatedAt: number, ttl: number): boolean;
    cleanExpiredData(ttl: number): void;
    getStats(): CacheStats;
    close(): void;
}
//# sourceMappingURL=db.d.ts.map