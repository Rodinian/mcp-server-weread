#!/usr/bin/env node
/**
 * WeRead MCP Server with SQLite Cache
 * Based on WeRead API, provides book and note related functionality with local caching
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { WeReadApi } from "./WeReadApi.js";
/**
 * Format reading time helper function
 */
const formatReadingTime = (seconds) => {
    if (!seconds)
        return "0分钟";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
        return `${hours}小时${minutes > 0 ? minutes + '分钟' : ''}`;
    }
    else {
        return `${minutes}分钟`;
    }
};
/**
 * Create MCP server with tools capability
 */
const server = new Server({
    name: "mcp-server-weread",
    version: "0.2.2",
}, {
    capabilities: {
        tools: {},
    },
});
/**
 * List available tools
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "get_bookshelf",
                description: "Get all books in the user's bookshelf with comprehensive statistics and categorization information",
                inputSchema: {
                    type: "object",
                    properties: {},
                    required: []
                }
            },
            {
                name: "search_books",
                description: "Search for books in the user's bookshelf by keywords and return matching books with details and reading progress",
                inputSchema: {
                    type: "object",
                    properties: {
                        keyword: {
                            type: "string",
                            description: "Search keyword to match book title, author, translator or category"
                        },
                        exact_match: {
                            type: "boolean",
                            description: "Whether to use exact matching, default is fuzzy matching",
                            default: false
                        },
                        include_details: {
                            type: "boolean",
                            description: "Whether to include detailed information",
                            default: true
                        },
                        max_results: {
                            type: "integer",
                            description: "Maximum number of results to return",
                            default: 5
                        }
                    },
                    required: ["keyword"]
                }
            },
            {
                name: "get_book_notes_and_highlights",
                description: "Get all highlights and notes for a specific book, organized by chapter",
                inputSchema: {
                    type: "object",
                    properties: {
                        book_id: {
                            type: "string",
                            description: "Book ID"
                        },
                        include_chapters: {
                            type: "boolean",
                            description: "Whether to include chapter information",
                            default: true
                        },
                        organize_by_chapter: {
                            type: "boolean",
                            description: "Whether to organize by chapter",
                            default: true
                        },
                        highlight_style: {
                            type: ["integer", "null"],
                            description: "Highlight style filter, null means all",
                            default: null
                        }
                    },
                    required: ["book_id"]
                }
            },
            {
                name: "get_book_best_reviews",
                description: "Get popular reviews for a specific book",
                inputSchema: {
                    type: "object",
                    properties: {
                        book_id: {
                            type: "string",
                            description: "Book ID"
                        },
                        count: {
                            type: "integer",
                            description: "Number of reviews to return",
                            default: 10
                        },
                        max_idx: {
                            type: "integer",
                            description: "Pagination index",
                            default: 0
                        },
                        synckey: {
                            type: "integer",
                            description: "Sync key for pagination",
                            default: 0
                        }
                    },
                    required: ["book_id"]
                }
            },
            {
                name: "get_cache_stats",
                description: "Get cache statistics showing number of cached items",
                inputSchema: {
                    type: "object",
                    properties: {},
                    required: []
                }
            },
            {
                name: "clean_cache",
                description: "Clean expired cache entries based on TTL",
                inputSchema: {
                    type: "object",
                    properties: {},
                    required: []
                }
            },
        ]
    };
});
/**
 * Tool call handler
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    try {
        const wereadApi = new WeReadApi();
        switch (request.params.name) {
            // Get bookshelf
            case "get_bookshelf": {
                const entireShelfData = await wereadApi.getEntireShelf();
                const notebookData = await wereadApi.getBookshelf();
                const bookProgress = entireShelfData.bookProgress || [];
                const shelfBooks = entireShelfData.books || [];
                const archiveData = entireShelfData.archive || [];
                const notebookBooks = notebookData.books || [];
                // Statistics
                const totalBooks = shelfBooks.length;
                const unreadBooks = shelfBooks.filter((book) => {
                    const progress = bookProgress.find((p) => p.bookId === book.bookId);
                    return book.finishReading !== 1 && (!progress || progress.progress === 0);
                }).length;
                const readingBooks = shelfBooks.filter((book) => {
                    const progress = bookProgress.find((p) => p.bookId === book.bookId);
                    return book.finishReading !== 1 && progress && progress.progress > 0;
                }).length;
                const finishedBooks = shelfBooks.filter((book) => book.finishReading === 1).length;
                const importedBooks = shelfBooks.filter((book) => book.bookId.startsWith('CB_')).length;
                const wereadBooks = totalBooks - importedBooks;
                const paidBooks = shelfBooks.filter((book) => book.paid === 1).length;
                const booksWithNotes = notebookBooks.length;
                // Category stats
                const categoryStats = {};
                shelfBooks.forEach((book) => {
                    if (book.categories && book.categories.length > 0) {
                        book.categories.forEach((cat) => {
                            const categoryTitle = cat.title || 'unknown';
                            categoryStats[categoryTitle] = (categoryStats[categoryTitle] || 0) + 1;
                        });
                    }
                });
                const mainCategories = Object.entries(categoryStats)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5)
                    .map(([category, count]) => ({ category, count }));
                // Booklist stats
                const totalCategories = archiveData.length;
                const categoryCounts = archiveData.map((archive) => ({
                    name: archive.name,
                    count: archive.bookIds ? archive.bookIds.length : 0
                }));
                const sortedCategories = [...categoryCounts].sort((a, b) => b.count - a.count);
                const largestCategory = sortedCategories.length > 0 ? sortedCategories[0] : null;
                const smallestCategory = sortedCategories.length > 0 ? sortedCategories[sortedCategories.length - 1] : null;
                const booklists = archiveData.map((archive) => ({
                    name: archive.name,
                    id: archive.archiveId,
                    bookCount: archive.bookIds ? archive.bookIds.length : 0
                }));
                // Process books
                const books = [];
                for (const book of shelfBooks) {
                    const progressInfo = bookProgress.find((progress) => progress.bookId === book.bookId);
                    const notebookInfo = notebookBooks.find((nb) => nb.bookId === book.bookId);
                    const belongCategories = archiveData
                        .filter((archive) => archive.bookIds && archive.bookIds.includes(book.bookId))
                        .map((archive) => archive.name);
                    let categories = [];
                    if (book.categories && book.categories.length > 0) {
                        categories = book.categories.map((cat) => cat.title);
                    }
                    books.push({
                        bookId: book.bookId || "",
                        title: book.title || "",
                        author: book.author || "",
                        translator: book.translator || "",
                        categories: categories,
                        bookLists: belongCategories,
                        publishTime: book.publishTime || "",
                        finishReading: book.finishReading === 1,
                        price: book.price || 0,
                        paid: book.paid === 1,
                        isImported: book.bookId.startsWith('CB_'),
                        progress: progressInfo ? progressInfo.progress : 0,
                        readingTime: progressInfo ? progressInfo.readingTime : 0,
                        readingTimeFormatted: formatReadingTime(progressInfo ? progressInfo.readingTime : 0),
                        updateTime: progressInfo ? new Date(progressInfo.updateTime * 1000).toISOString() : "",
                        noteCount: notebookInfo ? notebookInfo.noteCount || 0 : 0,
                        reviewCount: notebookInfo ? notebookInfo.reviewCount || 0 : 0,
                        bookmarkCount: notebookInfo ? notebookInfo.bookmarkCount || 0 : 0
                    });
                }
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify({
                                stats: {
                                    totalBooks,
                                    readingStatus: { unreadBooks, readingBooks, finishedBooks },
                                    bookSource: { importedBooks, wereadBooks },
                                    paidBooks,
                                    booksWithNotes,
                                    categories: { categoryStats, mainCategories }
                                },
                                booklistStats: { totalCategories, largestCategory, smallestCategory },
                                booklists,
                                books
                            }, null, 2)
                        }]
                };
            }
            // Search books
            case "search_books": {
                const keyword = String(request.params.arguments?.keyword || "");
                const exactMatch = Boolean(request.params.arguments?.exact_match || false);
                const includeDetails = Boolean(request.params.arguments?.include_details !== false);
                const maxResults = Number(request.params.arguments?.max_results || 5);
                if (!keyword) {
                    throw new Error("搜索关键词不能为空");
                }
                const entireShelfData = await wereadApi.getEntireShelf();
                const shelfBooks = entireShelfData.books || [];
                const bookProgress = entireShelfData.bookProgress || [];
                const archiveData = entireShelfData.archive || [];
                const notebookData = await wereadApi.getBookshelf();
                const notebookBooks = notebookData.books || [];
                const keywordLower = keyword.toLowerCase();
                const matchedBooks = shelfBooks.filter((book) => {
                    const title = (book.title || "").toLowerCase();
                    const author = (book.author || "").toLowerCase();
                    const translator = (book.translator || "").toLowerCase();
                    let categoryMatch = false;
                    if (book.categories && book.categories.length > 0) {
                        categoryMatch = book.categories.some((cat) => (cat.title || "").toLowerCase().includes(keywordLower));
                    }
                    let bookListMatch = false;
                    for (const archive of archiveData) {
                        if (archive.name.toLowerCase().includes(keywordLower) &&
                            archive.bookIds && archive.bookIds.includes(book.bookId)) {
                            bookListMatch = true;
                            break;
                        }
                    }
                    if (exactMatch) {
                        return title === keywordLower || author === keywordLower ||
                            translator === keywordLower || categoryMatch || bookListMatch;
                    }
                    else {
                        return title.includes(keywordLower) || author.includes(keywordLower) ||
                            translator.includes(keywordLower) || categoryMatch || bookListMatch;
                    }
                }).slice(0, maxResults);
                const booksWithDetails = [];
                if (includeDetails) {
                    for (const matchedBook of matchedBooks) {
                        const bookId = matchedBook.bookId;
                        const progressInfo = bookProgress.find((progress) => progress.bookId === bookId);
                        const notebookInfo = notebookBooks.find((nb) => nb.bookId === bookId);
                        const belongCategories = archiveData
                            .filter((archive) => archive.bookIds && archive.bookIds.includes(bookId))
                            .map((archive) => archive.name);
                        let categories = [];
                        if (matchedBook.categories && matchedBook.categories.length > 0) {
                            categories = matchedBook.categories.map((cat) => cat.title);
                        }
                        const bookInfo = await wereadApi.getBookinfo(bookId);
                        const readInfo = await wereadApi.getReadInfo(bookId);
                        const startReadingTime = readInfo.book?.startReadingTime || 0;
                        booksWithDetails.push({
                            book_id: bookId,
                            title: matchedBook.title || "",
                            author: matchedBook.author || "",
                            translator: matchedBook.translator || "",
                            cover: matchedBook.cover || "",
                            categories: categories,
                            book_lists: belongCategories,
                            publish_info: `${matchedBook.publisher || ""} ${matchedBook.publishTime ? matchedBook.publishTime.substring(0, 10) : ""}`,
                            format: matchedBook.format || "",
                            finish_reading: matchedBook.finishReading === 1,
                            paid: matchedBook.paid === 1,
                            is_imported: bookId.startsWith('CB_'),
                            reading_status: {
                                progress: readInfo.book?.progress || progressInfo?.progress || 0,
                                reading_time: readInfo.book?.readingTime || progressInfo?.readingTime || 0,
                                reading_time_formatted: formatReadingTime(readInfo.book?.readingTime || progressInfo?.readingTime || 0),
                                start_reading_time: startReadingTime > 0 ? new Date(startReadingTime * 1000).toISOString() : "",
                                has_started_reading: startReadingTime > 0,
                                last_read_time: readInfo.book?.updateTime
                                    ? new Date(readInfo.book.updateTime * 1000).toISOString()
                                    : progressInfo ? new Date(progressInfo.updateTime * 1000).toISOString() : "",
                                note_count: notebookInfo ? notebookInfo.noteCount || 0 : 0,
                                bookmark_count: notebookInfo ? notebookInfo.bookmarkCount || 0 : 0,
                                review_count: notebookInfo ? notebookInfo.reviewCount || 0 : 0
                            },
                            book_info: {
                                word_count: bookInfo.totalWords || 0,
                                price: bookInfo.price || 0,
                                rating: bookInfo.newRating ? (bookInfo.newRating / 100) : 0,
                                rating_count: bookInfo.newRatingCount || 0,
                                description: bookInfo.intro || "",
                                publisher: bookInfo.publisher || "",
                                isbn: bookInfo.isbn || "",
                                category: bookInfo.category || ""
                            }
                        });
                    }
                }
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify({
                                total: booksWithDetails.length,
                                keyword: keyword,
                                exact_match: exactMatch,
                                books: booksWithDetails
                            }, null, 2)
                        }]
                };
            }
            // Get book notes and highlights
            case "get_book_notes_and_highlights": {
                const bookId = String(request.params.arguments?.book_id || "");
                const includeChapters = Boolean(request.params.arguments?.include_chapters !== false);
                const organizeByChapter = Boolean(request.params.arguments?.organize_by_chapter !== false);
                const highlightStyle = request.params.arguments?.highlight_style !== undefined
                    ? Number(request.params.arguments.highlight_style)
                    : null;
                if (!bookId) {
                    throw new Error("book_id 不能为空");
                }
                const [bookmarks, reviews, chapters] = await Promise.all([
                    wereadApi.getBookmarkList(bookId),
                    wereadApi.getReviewList(bookId),
                    includeChapters ? wereadApi.getChapterInfo(bookId) : Promise.resolve({})
                ]);
                let filteredBookmarks = bookmarks;
                if (highlightStyle !== null) {
                    filteredBookmarks = bookmarks.filter((bm) => bm.style === highlightStyle);
                }
                const result = {
                    book_id: bookId,
                    total_highlights: filteredBookmarks.length,
                    total_reviews: reviews.length,
                    bookmarks: filteredBookmarks,
                    reviews: reviews
                };
                if (includeChapters && Object.keys(chapters).length > 0) {
                    result.chapters = chapters;
                }
                if (organizeByChapter && Object.keys(chapters).length > 0) {
                    const organized = {};
                    for (const chapterUid of Object.keys(chapters)) {
                        const chapterBookmarks = filteredBookmarks.filter((bm) => String(bm.chapterUid) === chapterUid);
                        const chapterReviews = reviews.filter((rv) => String(rv.chapterUid) === chapterUid);
                        if (chapterBookmarks.length > 0 || chapterReviews.length > 0) {
                            organized[chapterUid] = {
                                chapter_title: chapters[chapterUid].title,
                                highlights: chapterBookmarks,
                                reviews: chapterReviews
                            };
                        }
                    }
                    result.organized_by_chapter = organized;
                }
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify(result, null, 2)
                        }]
                };
            }
            // Get book best reviews
            case "get_book_best_reviews": {
                const bookId = String(request.params.arguments?.book_id || "");
                const count = Number(request.params.arguments?.count || 10);
                const maxIdx = Number(request.params.arguments?.max_idx || 0);
                const synckey = Number(request.params.arguments?.synckey || 0);
                if (!bookId) {
                    throw new Error("book_id 不能为空");
                }
                const data = await wereadApi.getBestReviews(bookId, count, maxIdx, synckey);
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify(data, null, 2)
                        }]
                };
            }
            // Get cache stats
            case "get_cache_stats": {
                const stats = await wereadApi.getCacheStats();
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify({
                                cache_stats: stats,
                                message: "Cache statistics retrieved successfully"
                            }, null, 2)
                        }]
                };
            }
            // Clean cache
            case "clean_cache": {
                await wereadApi.cleanExpiredCache();
                const stats = await wereadApi.getCacheStats();
                return {
                    content: [{
                            type: "text",
                            text: JSON.stringify({
                                message: "Expired cache entries cleaned",
                                remaining_stats: stats
                            }, null, 2)
                        }]
                };
            }
            default:
                throw new Error(`Unknown tool: ${request.params.name}`);
        }
    }
    catch (error) {
        console.error("Error executing tool:", error);
        return {
            content: [{
                    type: "text",
                    text: JSON.stringify({
                        error: error.message || "Unknown error occurred"
                    }, null, 2)
                }]
        };
    }
});
/**
 * Start the server
 */
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("WeRead MCP Server with SQLite Cache running on stdio");
}
main().catch((error) => {
    console.error("Fatal error in main():", error);
    process.exit(1);
});
//# sourceMappingURL=index.js.map