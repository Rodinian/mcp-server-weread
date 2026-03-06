/**
 * WeRead MCP Server - Type Definitions
 */
export interface Book {
    bookId: string;
    title: string;
    author: string;
    cover?: string;
    translator?: string;
    category?: string;
    publisher?: string;
    publishTime?: string;
    intro?: string;
    isbn?: string;
    price?: number;
    finished?: number;
    format?: string;
    createdAt?: number;
    updatedAt?: number;
}
export interface ReadProgress {
    bookId: string;
    progress?: number;
    chapterUid?: number;
    chapterIdx?: number;
    readingTime?: number;
    updateTime?: number;
    createdAt?: number;
    updatedAt?: number;
}
export interface Chapter {
    bookId: string;
    chapterUid: number;
    chapterIdx: number;
    title: string;
    createdAt?: number;
    updatedAt?: number;
}
export interface Bookmark {
    bookmarkId: string;
    bookId: string;
    chapterUid: number;
    chapterTitle?: string;
    markText: string;
    rangeStr: string;
    style: number;
    createTime: number;
    createdAt?: number;
    updatedAt?: number;
}
export interface Review {
    reviewId: string;
    bookId: string;
    chapterUid?: number;
    content: string;
    createTime: number;
    createdAt?: number;
    updatedAt?: number;
}
export interface BookInfo {
    bookId: string;
    title?: string;
    author?: string;
    cover?: string;
    publisher?: string;
    publishTime?: string;
    category?: string;
    intro?: string;
    isbn?: string;
    price?: number;
    wordCount?: number;
    createdAt?: number;
    updatedAt?: number;
}
export interface SyncMeta {
    key: string;
    synckey: number;
    lastSync: number;
}
export interface Config {
    cookie: string;
    dataDir: string;
    cacheTtl: number;
}
export interface CacheStats {
    books: number;
    bookmarks: number;
    reviews: number;
    chapters: number;
}
export declare function nowTs(): number;
export declare function defaultDataDir(): string;
//# sourceMappingURL=types.d.ts.map