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
  finished?: number; // 1=completed
  format?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface ReadProgress {
  bookId: string;
  progress?: number; // 0-100
  chapterUid?: number;
  chapterIdx?: number;
  readingTime?: number; // seconds
  updateTime?: number; // server timestamp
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
  style: number; // highlight style
  createTime: number; // server timestamp
  createdAt?: number;
  updatedAt?: number;
}

export interface Review {
  reviewId: string;
  bookId: string;
  chapterUid?: number;
  content: string;
  createTime: number; // server timestamp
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
  key: string; // e.g., "shelf", "bookmarks:{bookId}"
  synckey: number;
  lastSync: number;
}

export interface Config {
  cookie: string;
  dataDir: string;
  cacheTtl: number; // seconds
}

export interface CacheStats {
  books: number;
  bookmarks: number;
  reviews: number;
  chapters: number;
}

export function nowTs(): number {
  return Math.floor(Date.now() / 1000);
}

export function defaultDataDir(): string {
  const home = process.env.HOME || process.env.USERPROFILE;
  if (!home) {
    throw new Error('Cannot determine home directory');
  }
  return `${home}/.weread`;
}
