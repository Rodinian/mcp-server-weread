# 微信读书 MCP 服务器 - 缓存功能集成

## 改动概述

本次更新将 `weread-mcp` (Python) 的 SQLite 缓存功能成功融合到 `mcp-server-weread` (TypeScript/JS) 中，在保留原有 CookieCloud 支持的基础上，新增本地缓存层，大幅提升数据访问效率。

## 主要变更

### 1. 新增文件

#### `src/types.ts`
- 定义所有数据类型的 TypeScript 接口
- 包括：Book, ReadProgress, Chapter, Bookmark, Review, BookInfo, SyncMeta, Config 等
- 提供时间戳工具函数 `nowTs()` 和默认数据目录 `defaultDataDir()`

#### `src/db.ts`
- SQLite 缓存层核心实现
- 使用 `better-sqlite3` 作为数据库驱动
- 创建 7 张数据表：
  - `books` - 书籍信息
  - `read_progress` - 阅读进度
  - `chapters` - 章节信息
  - `bookmarks` - 划线/高亮
  - `reviews` - 笔记/想法
  - `book_info` - 扩展书籍信息
  - `sync_meta` - 同步元数据
- 完整的 CRUD 操作方法
- TTL（Time To Live）过期检查
- 数据清理功能 `cleanExpiredData()`
- 全文搜索支持

#### `src/WeReadApi.ts`
- 修改后的 API 客户端，集成缓存功能
- 在以下方法中添加缓存逻辑：
  - `getBookshelf()` - 优先从缓存读取书架
  - `getBookinfo()` - 缓存书籍详情
  - `getBookmarkList()` - 缓存划线记录
  - `getReadInfo()` - 缓存阅读进度
  - `getReviewList()` - 缓存笔记
  - `getChapterInfo()` - 缓存章节信息
- 新增方法：
  - `searchBooks()` - 在本地缓存中搜索书籍
  - `searchBookmarks()` - 在本地缓存中搜索划线
  - `searchReviews()` - 在本地缓存中搜索笔记
  - `getCacheStats()` - 获取缓存统计信息
  - `cleanExpiredCache()` - 清理过期缓存

#### `src/index.ts`
- MCP 服务器主入口
- 新增两个工具：
  - `get_cache_stats` - 查看缓存统计
  - `clean_cache` - 清理过期缓存

#### `tsconfig.json`
- TypeScript 编译配置
- 目标：ES2022，模块：NodeNext
- 输出目录：`build/`，源码目录：`src/`

### 2. 修改文件

#### `package.json`
- 新增依赖：
  - `better-sqlite3@^9.4.3` - SQLite 数据库
- 新增开发依赖：
  - `@types/better-sqlite3@^7.6.9` - 类型定义

### 3. 架构改进

#### 缓存策略
- **缓存位置**: `~/.weread/_cache.db`
- **默认 TTL**: 300 秒（5 分钟）
- **缓存机制**:
  1. 优先检查本地缓存
  2. 如果缓存存在且未过期，直接返回
  3. 如果缓存过期或不存在，从 API 获取并更新缓存
  4. 每次更新自动设置 `updated_at` 时间戳

#### 数据库优化
- 使用 WAL (Write-Ahead Logging) 模式提升并发性能
- 为常用查询字段创建索引：
  - `bookmarks(book_id)`
  - `reviews(book_id)`
  - `chapters(book_id)`

#### 保留原有功能
- CookieCloud 支持完整保留
- 命令行参数解析保留
- 重试机制保留
- 所有原有 MCP 工具保留

## 功能对比

| 功能 | Python 版本 | JS 版本（更新后） |
|------|------------|------------------|
| SQLite 缓存 | ✅ | ✅ |
| TTL 过期 | ✅ | ✅ |
| 书架缓存 | ✅ | ✅ |
| 笔记缓存 | ✅ | ✅ |
| 划线缓存 | ✅ | ✅ |
| 章节缓存 | ✅ | ✅ |
| 本地搜索 | ✅ | ✅ |
| CookieCloud | ❌ | ✅ |
| MCP 协议 | ❌ | ✅ |
| TypeScript | ❌ | ✅ |

## 使用说明

### 安装依赖

```bash
cd js-server
npm install
```

### 编译

```bash
npm run build
```

### 配置

支持两种认证方式：

1. **环境变量**（推荐）
   ```bash
   export WEREAD_COOKIE="your_cookie_here"
   ```

2. **CookieCloud**（保留）
   ```bash
   export CC_URL="http://your-cookiecloud-url"
   export CC_ID="your_id"
   export CC_PASSWORD="your_password"
   ```

### 缓存管理

#### 查看缓存统计
```
MCP Tool: get_cache_stats
```

返回示例：
```json
{
  "cache_stats": {
    "books": 50,
    "bookmarks": 320,
    "reviews": 45,
    "chapters": 600
  }
}
```

#### 清理过期缓存
```
MCP Tool: clean_cache
```

### 缓存位置

默认存储在 `~/.weread/_cache.db`

### 自定义 TTL

在代码中修改（默认 300 秒）：
```typescript
const wereadApi = new WeReadApi(600); // 10分钟
```

## 技术细节

### 数据库表结构

#### books 表
```sql
CREATE TABLE books (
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
);
```

其他表结构类似，所有表都包含 `created_at` 和 `updated_at` 时间戳字段用于 TTL 管理。

### 性能优化

1. **WAL 模式**: 提升并发读写性能
2. **索引优化**: 为常用查询字段创建索引
3. **批量操作**: 使用事务批量插入数据
4. **懒加载**: 只在需要时才查询数据库

### 错误处理

- 数据库连接失败时自动创建目录和表
- API 请求失败时回退到缓存数据（如果有）
- 缓存查询失败时自动从 API 获取

## 测试建议

1. **首次运行**: 确保数据库文件正确创建
2. **缓存命中**: 重复查询相同数据，验证从缓存读取
3. **TTL 过期**: 等待 5 分钟后查询，验证重新获取
4. **清理功能**: 调用 `clean_cache`，验证过期数据被删除

## 后续优化建议

1. **配置化 TTL**: 允许通过环境变量或配置文件设置 TTL
2. **缓存预热**: 启动时主动加载常用数据
3. **增量更新**: 只更新变化的数据，减少 API 调用
4. **压缩存储**: 对大文本字段（如 intro, content）进行压缩
5. **缓存分片**: 按书籍 ID 分片，支持更大数据量

## 兼容性

- Node.js >= 18.0.0
- SQLite 3.x
- macOS / Linux / Windows

## 许可证

保持原项目许可证不变。

---

**版本**: 0.2.2  
**更新日期**: 2026-03-06  
**维护者**: 基于原 mcp-server-weread 和 weread-mcp 融合
