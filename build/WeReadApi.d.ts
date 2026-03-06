/**
 * WeRead API Client with SQLite Cache
 */
import { Book, Bookmark, Review } from './types.js';
interface ApiBookmark {
    bookmarkId: string;
    bookId: string;
    chapterUid: number;
    chapterTitle?: string;
    markText: string;
    range: string;
    style: number;
    createTime: number;
}
interface ApiReview {
    reviewId: string;
    bookId: string;
    chapterUid?: number;
    content: string;
    createTime: number;
    type?: number;
}
interface ApiChapter {
    chapterUid: number;
    chapterIdx: number;
    title: string;
    updateTime: number;
    readAhead: number;
    level: number;
}
export declare class WeReadApi {
    private cookie;
    private axiosInstance;
    private initialized;
    private commandArgs;
    private db;
    private cacheTtl;
    constructor(cacheTtl?: number);
    private parseCommandArgs;
    private initAsync;
    private tryGetCloudCookie;
    private extractCookiesFromDomain;
    private getCookie;
    private handleErrcode;
    private retry;
    private ensureInitialized;
    private getStandardHeaders;
    private visitHomepage;
    private makeApiRequest;
    getBookshelf(): Promise<any>;
    getEntireShelf(): Promise<any>;
    getNotebooklist(): Promise<any[]>;
    getBookinfo(bookId: string): Promise<any>;
    getBookmarkList(bookId: string): Promise<ApiBookmark[]>;
    getReadInfo(bookId: string): Promise<any>;
    getReviewList(bookId: string): Promise<ApiReview[]>;
    getBestReviews(bookId: string, count?: number, maxIdx?: number, synckey?: number): Promise<any>;
    getChapterInfo(bookId: string): Promise<{
        [key: string]: ApiChapter;
    }>;
    searchBooks(keyword: string, limit?: number): Book[];
    searchBookmarks(keyword: string): Bookmark[];
    searchReviews(keyword: string): Review[];
    getCacheStats(): Promise<import("./types.js").CacheStats>;
    cleanExpiredCache(): Promise<void>;
    close(): void;
}
export {};
//# sourceMappingURL=WeReadApi.d.ts.map