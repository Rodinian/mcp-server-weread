/**
 * WeRead API Client with SQLite Cache
 */
import axios from 'axios';
import dotenv from 'dotenv';
import { WeReadDB } from './db.js';
import { nowTs, defaultDataDir } from './types.js';
dotenv.config();
// API URL constants
const WEREAD_URL = "https://weread.qq.com/";
const WEREAD_NOTEBOOKS_URL = "https://weread.qq.com/api/user/notebook";
const WEREAD_BOOK_INFO_URL = "https://weread.qq.com/api/book/info";
const WEREAD_BOOKMARKLIST_URL = "https://weread.qq.com/web/book/bookmarklist";
const WEREAD_CHAPTER_INFO_URL = "https://weread.qq.com/web/book/chapterInfos";
const WEREAD_REVIEW_LIST_URL = "https://weread.qq.com/web/review/list";
const WEREAD_READ_INFO_URL = "https://weread.qq.com/web/book/getProgress";
const WEREAD_SHELF_SYNC_URL = "https://weread.qq.com/web/shelf/sync";
const WEREAD_BEST_REVIEW_URL = "https://weread.qq.com/web/review/list/best";
export class WeReadApi {
    cookie = "";
    axiosInstance;
    initialized = false;
    commandArgs = {};
    db;
    cacheTtl;
    constructor(cacheTtl = 300) {
        this.cacheTtl = cacheTtl;
        const dataDir = defaultDataDir();
        this.db = new WeReadDB(`${dataDir}/_cache.db`);
        this.parseCommandArgs();
        // 初始化是异步的，在 initAsync 中完成
    }
    parseCommandArgs() {
        try {
            const args = process.argv;
            const argsIndex = args.findIndex(arg => arg === '--args');
            if (argsIndex !== -1 && argsIndex + 1 < args.length) {
                try {
                    this.commandArgs = JSON.parse(args[argsIndex + 1]);
                }
                catch (error) {
                    console.error("解析命令行参数失败:", error);
                }
            }
        }
        catch (error) {
            console.error("处理命令行参数时出错:", error);
        }
    }
    async initAsync() {
        if (this.initialized)
            return;
        try {
            // 先初始化数据库（sql.js 是异步的）
            await this.db.init();
            this.cookie = await this.getCookie();
            this.axiosInstance = axios.create({
                headers: {
                    'Cookie': this.cookie,
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36'
                },
                timeout: 60000
            });
            this.initialized = true;
        }
        catch (error) {
            console.error("初始化失败:", error);
            throw error;
        }
    }
    async tryGetCloudCookie(url, id, password) {
        if (url.endsWith("/")) {
            url = url.slice(0, -1);
        }
        const reqUrl = `${url}/get/${id}`;
        const data = { password };
        try {
            const response = await axios.post(reqUrl, data, { timeout: 30000 });
            if (response.status === 200) {
                const responseData = response.data;
                if (responseData.cookie_data) {
                    const domains = Object.keys(responseData.cookie_data);
                    // Try "weread.qq.com" domain first
                    if ("weread.qq.com" in responseData.cookie_data) {
                        return this.extractCookiesFromDomain(responseData.cookie_data, "weread.qq.com");
                    }
                    // Then try "weread" domain
                    if ("weread" in responseData.cookie_data) {
                        const wereadCookies = responseData.cookie_data["weread"];
                        const validWereadCookies = wereadCookies.filter((cookie) => cookie.domain && (cookie.domain === ".weread.qq.com" || cookie.domain === "weread.qq.com"));
                        if (validWereadCookies.length > 0) {
                            const cookieItems = validWereadCookies.map((cookie) => `${cookie.name}=${cookie.value}`);
                            return cookieItems.join("; ");
                        }
                    }
                    // Try all domains for weread.qq.com cookies
                    for (const domain of domains) {
                        const cookiesInDomain = responseData.cookie_data[domain];
                        if (Array.isArray(cookiesInDomain)) {
                            const wereadCookies = cookiesInDomain.filter((cookie) => cookie.domain && (cookie.domain === ".weread.qq.com" || cookie.domain === "weread.qq.com"));
                            if (wereadCookies.length > 0) {
                                const cookieItems = wereadCookies.map((cookie) => `${cookie.name}=${cookie.value}`);
                                return cookieItems.join("; ");
                            }
                        }
                    }
                }
            }
        }
        catch (error) {
            console.error("[CookieCloud] 从Cookie Cloud获取Cookie失败:", error.message);
        }
        return null;
    }
    extractCookiesFromDomain(cookieData, domain) {
        const cookies = cookieData[domain];
        if (!Array.isArray(cookies) || cookies.length === 0) {
            return null;
        }
        const cookieItems = [];
        for (const cookie of cookies) {
            if (cookie.name && cookie.value) {
                cookieItems.push(`${cookie.name}=${cookie.value}`);
            }
        }
        return cookieItems.length > 0 ? cookieItems.join("; ") : null;
    }
    async getCookie() {
        // Priority order
        let cookie = null;
        // 1. Command line args WEREAD_COOKIE
        if (this.commandArgs.WEREAD_COOKIE) {
            return this.commandArgs.WEREAD_COOKIE;
        }
        // 2. Command line args Cookie Cloud config
        if (this.commandArgs.CC_URL && this.commandArgs.CC_ID && this.commandArgs.CC_PASSWORD) {
            try {
                cookie = await this.tryGetCloudCookie(this.commandArgs.CC_URL, this.commandArgs.CC_ID, this.commandArgs.CC_PASSWORD);
                if (cookie)
                    return cookie;
            }
            catch (error) {
                console.warn("使用命令行参数中的Cookie Cloud配置获取Cookie失败");
            }
        }
        // 3. Environment variables Cookie Cloud config
        const envUrl = process.env.CC_URL;
        const envId = process.env.CC_ID;
        const envPassword = process.env.CC_PASSWORD;
        if (envUrl && envId && envPassword) {
            try {
                cookie = await this.tryGetCloudCookie(envUrl, envId, envPassword);
                if (cookie)
                    return cookie;
            }
            catch (error) {
                console.warn("使用环境变量中的Cookie Cloud配置获取Cookie失败");
            }
        }
        // 4. Environment variable WEREAD_COOKIE
        const envCookie = process.env.WEREAD_COOKIE;
        if (!envCookie || !envCookie.trim()) {
            throw new Error("没有找到cookie，请按照文档填写cookie或配置Cookie Cloud");
        }
        return envCookie;
    }
    handleErrcode(errcode) {
        if (errcode === -2012 || errcode === -2010) {
            console.error("微信读书Cookie过期了，请参考文档重新设置。");
        }
    }
    async retry(func, maxAttempts = 3, waitMs = 5000) {
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            try {
                return await func();
            }
            catch (error) {
                if (error.response) {
                    console.error(`响应状态: ${error.response.status}`);
                }
                if (attempt === maxAttempts) {
                    throw error;
                }
                const randomWait = waitMs + Math.floor(Math.random() * 3000);
                console.warn(`第${attempt}次尝试失败，${randomWait}ms后重试...`);
                await new Promise(resolve => setTimeout(resolve, randomWait));
            }
        }
        throw new Error("所有重试都失败了");
    }
    async ensureInitialized() {
        if (!this.initialized) {
            await this.initAsync();
        }
    }
    getStandardHeaders() {
        return {
            'Cookie': this.cookie,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
            'Connection': 'keep-alive',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
            'cache-control': 'no-cache',
            'pragma': 'no-cache'
        };
    }
    async visitHomepage() {
        try {
            await axios.get(WEREAD_URL, {
                headers: this.getStandardHeaders(),
                timeout: 30000
            });
        }
        catch (error) {
            console.error("访问主页失败:", error.message);
        }
    }
    async makeApiRequest(url, method = 'get', params = {}, data = null) {
        await this.ensureInitialized();
        if (method === 'get') {
            params._ = new Date().getTime();
        }
        try {
            let response;
            if (method === 'get') {
                response = await this.axiosInstance.get(url, { params });
            }
            else {
                response = await this.axiosInstance.post(url, data, { params });
            }
            if (response.data.errcode !== undefined && response.data.errcode !== 0) {
                this.handleErrcode(response.data.errcode);
                throw new Error(`API返回错误: ${response.data.errmsg || 'Unknown error'} (code: ${response.data.errcode})`);
            }
            return response.data;
        }
        catch (error) {
            console.error(`API请求失败 (${url}):`, error.message);
            throw error;
        }
    }
    // Get bookshelf (with cache)
    async getBookshelf() {
        await this.ensureInitialized();
        // Try cache first
        const cachedBooks = this.db.getAllBooks();
        if (cachedBooks.length > 0 && this.db.isCacheValid(cachedBooks[0].updatedAt ?? 0, this.cacheTtl)) {
            return { books: cachedBooks };
        }
        // Fetch from API - 使用 shelf/sync 接口获取完整书架
        const data = await this.retry(async () => {
            return await this.makeApiRequest(WEREAD_SHELF_SYNC_URL, "get");
        });
        // Cache the results
        if (data.books && Array.isArray(data.books)) {
            for (const item of data.books) {
                const book = item.book || item; // 兼容两种数据结构
                const bookData = {
                    bookId: book.bookId,
                    title: book.title,
                    author: book.author,
                    cover: book.cover,
                    translator: book.translator,
                    category: book.categories?.[0]?.title,
                    publisher: book.publisher,
                    publishTime: book.publishTime,
                    intro: book.intro,
                    isbn: book.isbn,
                    price: book.price || 0,
                    finished: book.finished || 0,
                    format: book.format || 'epub',
                    createdAt: nowTs(),
                    updatedAt: nowTs()
                };
                this.db.upsertBook(bookData);
            }
        }
        return data;
    }
    // Get entire shelf
    async getEntireShelf() {
        await this.ensureInitialized();
        return this.retry(async () => {
            return await this.makeApiRequest(WEREAD_SHELF_SYNC_URL, "get");
        });
    }
    // Get notebook list
    async getNotebooklist() {
        await this.ensureInitialized();
        return this.retry(async () => {
            const data = await this.makeApiRequest(WEREAD_NOTEBOOKS_URL, "get");
            return data.books || [];
        });
    }
    // Get book info (with cache)
    async getBookinfo(bookId) {
        await this.ensureInitialized();
        // Try cache first
        const cached = this.db.getBookInfo(bookId);
        if (cached && this.db.isCacheValid(cached.updatedAt, this.cacheTtl)) {
            return cached;
        }
        // Fetch from API
        const data = await this.retry(async () => {
            return await this.makeApiRequest(WEREAD_BOOK_INFO_URL, "get", { bookId });
        });
        // Cache the result
        const bookInfo = {
            bookId: data.bookId || bookId,
            title: data.title,
            author: data.author,
            cover: data.cover,
            publisher: data.publisher,
            publishTime: data.publishTime,
            category: data.category,
            intro: data.intro,
            isbn: data.isbn,
            price: data.price || 0,
            wordCount: data.wordCount || 0,
            createdAt: nowTs(),
            updatedAt: nowTs()
        };
        this.db.upsertBookInfo(bookInfo);
        return data;
    }
    // Get bookmarks (with cache)
    async getBookmarkList(bookId) {
        await this.ensureInitialized();
        // Try cache first
        const cached = this.db.getBookmarks(bookId);
        if (cached.length > 0 && this.db.isCacheValid(cached[0].updatedAt, this.cacheTtl)) {
            return cached.map(bm => ({
                bookmarkId: bm.bookmarkId,
                bookId: bm.bookId,
                chapterUid: bm.chapterUid,
                chapterTitle: bm.chapterTitle,
                markText: bm.markText,
                range: bm.rangeStr,
                style: bm.style,
                createTime: bm.createTime
            }));
        }
        // Fetch from API
        const data = await this.retry(async () => {
            const result = await this.makeApiRequest(WEREAD_BOOKMARKLIST_URL, "get", { bookId });
            let bookmarks = result.updated || [];
            bookmarks = bookmarks.filter((mark) => mark.markText && mark.chapterUid);
            return bookmarks;
        });
        // Cache the results
        for (const bm of data) {
            const bookmark = {
                bookmarkId: bm.bookmarkId,
                bookId: bm.bookId || bookId,
                chapterUid: bm.chapterUid,
                chapterTitle: bm.chapterTitle,
                markText: bm.markText,
                rangeStr: bm.range,
                style: bm.style || 0,
                createTime: bm.createTime || 0,
                createdAt: nowTs(),
                updatedAt: nowTs()
            };
            this.db.upsertBookmark(bookmark);
        }
        return data;
    }
    // Get read info (with cache)
    async getReadInfo(bookId) {
        await this.ensureInitialized();
        // Try cache first
        const cached = this.db.getProgress(bookId);
        if (cached && this.db.isCacheValid(cached.updatedAt, this.cacheTtl)) {
            return cached;
        }
        // Fetch from API
        const data = await this.retry(async () => {
            return await this.makeApiRequest(WEREAD_READ_INFO_URL, "get", { bookId });
        });
        // Cache the result
        if (data) {
            const progress = {
                bookId: bookId,
                progress: data.progress || 0,
                chapterUid: data.chapterUid || 0,
                chapterIdx: data.chapterIdx || 0,
                readingTime: data.readingTime || 0,
                updateTime: data.updateTime || 0,
                createdAt: nowTs(),
                updatedAt: nowTs()
            };
            this.db.upsertProgress(progress);
        }
        return data;
    }
    // Get review list (with cache)
    async getReviewList(bookId) {
        await this.ensureInitialized();
        // Try cache first
        const cached = this.db.getReviews(bookId);
        if (cached.length > 0 && this.db.isCacheValid(cached[0].updatedAt, this.cacheTtl)) {
            return cached.map(rv => ({
                reviewId: rv.reviewId,
                bookId: rv.bookId,
                chapterUid: rv.chapterUid,
                content: rv.content,
                createTime: rv.createTime
            }));
        }
        // Fetch from API
        const data = await this.retry(async () => {
            const result = await this.makeApiRequest(WEREAD_REVIEW_LIST_URL, "get", {
                bookId,
                listType: 4,
                maxIdx: 0,
                count: 0,
                listMode: 2,
                syncKey: 0
            });
            let reviews = result.reviews || [];
            reviews = reviews.map((x) => x.review);
            reviews = reviews.map((x) => {
                if (x.type === 4) {
                    return { chapterUid: 1000000, ...x };
                }
                return x;
            });
            return reviews;
        });
        // Cache the results
        for (const rv of data) {
            const review = {
                reviewId: rv.reviewId,
                bookId: rv.bookId || bookId,
                chapterUid: rv.chapterUid,
                content: rv.content,
                createTime: rv.createTime || 0,
                createdAt: nowTs(),
                updatedAt: nowTs()
            };
            this.db.upsertReview(review);
        }
        return data;
    }
    // Get best reviews
    async getBestReviews(bookId, count = 10, maxIdx = 0, synckey = 0) {
        await this.ensureInitialized();
        return this.retry(async () => {
            const data = await this.makeApiRequest(WEREAD_BEST_REVIEW_URL, "get", {
                bookId,
                synckey,
                maxIdx,
                count
            });
            return data;
        });
    }
    // Get chapter info (with cache)
    async getChapterInfo(bookId) {
        await this.ensureInitialized();
        // Try cache first
        const cached = this.db.getChapters(bookId);
        if (cached.length > 0 && this.db.isCacheValid(cached[0].updatedAt, this.cacheTtl)) {
            const result = {};
            for (const ch of cached) {
                result[String(ch.chapterUid)] = {
                    chapterUid: ch.chapterUid,
                    chapterIdx: ch.chapterIdx,
                    title: ch.title,
                    updateTime: 0,
                    readAhead: 0,
                    level: 1
                };
            }
            return result;
        }
        // Fetch from API
        return this.retry(async () => {
            try {
                await this.visitHomepage();
                await this.getNotebooklist();
                const delay = 1000 + Math.floor(Math.random() * 2000);
                await new Promise(resolve => setTimeout(resolve, delay));
                const params = { _: new Date().getTime() };
                const headers = {
                    'Cookie': this.cookie,
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                    'Content-Type': 'application/json;charset=UTF-8',
                    'Origin': 'https://weread.qq.com',
                    'Referer': `https://weread.qq.com/web/reader/${bookId}`
                };
                const body = JSON.stringify({ bookIds: [bookId] });
                const response = await axios({
                    method: 'post',
                    url: WEREAD_CHAPTER_INFO_URL,
                    params: params,
                    headers: headers,
                    data: body,
                    timeout: 60000
                });
                const data = response.data;
                let update = null;
                if (data.data && data.data.length === 1 && data.data[0].updated) {
                    update = data.data[0].updated;
                }
                else if (data.updated && Array.isArray(data.updated)) {
                    update = data.updated;
                }
                else if (Array.isArray(data) && data.length > 0 && data[0].updated) {
                    update = data[0].updated;
                }
                else if (Array.isArray(data) && data.length > 0 && data[0].chapterUid) {
                    update = data;
                }
                if (update) {
                    // Add review chapter
                    update.push({
                        chapterUid: 1000000,
                        chapterIdx: 1000000,
                        updateTime: 1683825006,
                        readAhead: 0,
                        title: "点评",
                        level: 1
                    });
                    // Cache chapters
                    for (const ch of update) {
                        const chapter = {
                            bookId: bookId,
                            chapterUid: ch.chapterUid,
                            chapterIdx: ch.chapterIdx,
                            title: ch.title,
                            createdAt: nowTs(),
                            updatedAt: nowTs()
                        };
                        this.db.upsertChapter(chapter);
                    }
                    const result = {};
                    for (const curr of update) {
                        const chapterUidStr = String(curr.chapterUid);
                        result[chapterUidStr] = curr;
                    }
                    return result;
                }
                else if (data.errCode) {
                    this.handleErrcode(data.errCode);
                    throw new Error(`API返回错误: ${data.errMsg || 'Unknown error'} (code: ${data.errCode})`);
                }
                else if (data.errcode) {
                    this.handleErrcode(data.errcode);
                    throw new Error(`API返回错误: ${data.errmsg || 'Unknown error'} (code: ${data.errcode})`);
                }
                else {
                    throw new Error(`获取章节信息失败，返回格式不符合预期`);
                }
            }
            catch (error) {
                console.error(`获取章节信息失败:`, error.message);
                throw error;
            }
        });
    }
    // Search books in cache
    searchBooks(keyword, limit = 20) {
        return this.db.searchBooks(keyword, limit);
    }
    // Search bookmarks in cache
    searchBookmarks(keyword) {
        return this.db.searchBookmarks(keyword);
    }
    // Search reviews in cache
    searchReviews(keyword) {
        return this.db.searchReviews(keyword);
    }
    // Get cache stats
    async getCacheStats() {
        await this.ensureInitialized();
        return this.db.getStats();
    }
    // Clean expired cache
    async cleanExpiredCache() {
        await this.ensureInitialized();
        this.db.cleanExpiredData(this.cacheTtl);
    }
    // Close database connection
    close() {
        this.db.close();
    }
}
//# sourceMappingURL=WeReadApi.js.map