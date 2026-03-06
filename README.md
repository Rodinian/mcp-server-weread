# 微信读书 MCP 服务器（带 SQLite 缓存）

基于 [mcp-server-weread](https://github.com/lzwme/mcp-server-weread) 和 [weread-mcp](https://github.com/akinggw/weread-mcp) 的融合版本，新增 SQLite 本地缓存功能。

## 功能特性

✅ **SQLite 本地缓存** - 减少 API 调用，提升响应速度  
✅ **TTL 过期机制** - 自动管理缓存有效期（默认 5 分钟）  
✅ **CookieCloud 支持** - 保留原有 CookieCloud 认证  
✅ **本地搜索** - 在缓存中快速搜索书籍、划线、笔记  
✅ **MCP 协议** - 完整支持 Model Context Protocol  
✅ **TypeScript** - 完整类型支持

## 快速开始

### 1. 安装依赖

```bash
cd js-server
npm install
```

> **注意**: `better-sqlite3` 需要编译。如果遇到编译问题，请确保已安装：
> - Node.js >= 18.0.0
> - Python 3.x
> - C++ 编译器（Xcode Command Line Tools / Visual Studio Build Tools）

<details>
<summary>如果 better-sqlite3 安装失败</summary>

```bash
# macOS
xcode-select --install

# 或者使用 yarn
npm install -g yarn
yarn install

# 或者手动编译
npm install --build-from-source better-sqlite3
```

</details>

### 2. 配置认证

**方式一：环境变量（推荐）**

```bash
export WEREAD_COOKIE="your_cookie_here"
```

**方式二：CookieCloud**

```bash
export CC_URL="http://your-cookiecloud-url"
export CC_ID="your_id"
export CC_PASSWORD="your_password"
```

### 3. 编译

```bash
npm run build
```

### 4. 运行

```bash
npm start
```

或使用 MCP Inspector 测试：

```bash
npm run inspector
```

## MCP 工具列表

### 原有工具

| 工具名称 | 描述 |
|---------|------|
| `get_bookshelf` | 获取书架所有书籍及统计信息 |
| `search_books` | 搜索书架中的书籍 |
| `get_book_notes_and_highlights` | 获取指定书籍的划线和笔记 |
| `get_book_best_reviews` | 获取书籍的热门书评 |

### 新增工具

| 工具名称 | 描述 |
|---------|------|
| `get_cache_stats` | 获取缓存统计信息 |
| `clean_cache` | 清理过期的缓存数据 |

## 缓存说明

### 缓存位置

```
~/.weread/_cache.db
```

### 缓存内容

- 📚 书籍信息
- 📖 阅读进度
- 📑 章节信息
- ✨ 划线高亮
- 📝 笔记想法
- 📋 扩展信息

### TTL 配置

默认缓存有效期为 300 秒（5 分钟）。可在代码中自定义：

```typescript
// 10 分钟
const wereadApi = new WeReadApi(600);

// 1 小时
const wereadApi = new WeReadApi(3600);
```

### 缓存管理

**查看缓存统计**

```json
// 调用 get_cache_stats
{
  "cache_stats": {
    "books": 50,
    "bookmarks": 320,
    "reviews": 45,
    "chapters": 600
  }
}
```

**清理过期缓存**

```json
// 调用 clean_cache
{
  "message": "Expired cache entries cleaned",
  "remaining_stats": {
    "books": 48,
    "bookmarks": 300,
    "reviews": 40,
    "chapters": 580
  }
}
```

## 项目结构

```
js-server/
├── src/                    # TypeScript 源码
│   ├── index.ts           # MCP 服务器入口
│   ├── WeReadApi.ts       # API 客户端（带缓存）
│   ├── db.ts              # SQLite 缓存层
│   └── types.ts           # 类型定义
├── build/                 # 编译输出（自动生成）
├── package.json
├── tsconfig.json
├── CHANGES.md             # 详细改动说明
└── README.md              # 本文件
```

## 数据库表结构

<details>
<summary>点击查看完整表结构</summary>

### books 表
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

### bookmarks 表
```sql
CREATE TABLE bookmarks (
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
);
```

其他表：`read_progress`, `chapters`, `reviews`, `book_info`, `sync_meta`

</details>

## 性能优化

- ✅ **WAL 模式** - 提升并发读写性能
- ✅ **索引优化** - 为常用查询字段创建索引
- ✅ **懒加载** - 只在需要时查询数据库
- ✅ **批量操作** - 使用事务提升写入性能

## 故障排除

### better-sqlite3 编译失败

```bash
# 确保已安装编译工具
xcode-select --install  # macOS

# 或使用 yarn
npm install -g yarn
yarn install
```

### Cookie 过期

```
错误：微信读书Cookie过期了，请参考文档重新设置。
```

解决方案：
1. 重新获取 Cookie
2. 更新环境变量 `WEREAD_COOKIE`
3. 或使用 CookieCloud 自动同步

### 数据库锁定

如果遇到数据库锁定错误，可以：
1. 重启服务
2. 删除 `~/.weread/_cache.db`
3. 重新运行

## 开发

### 监听模式

```bash
npm run watch
```

### 类型检查

```bash
npx tsc --noEmit
```

## 许可证

保持原项目许可证。

## 致谢

- [mcp-server-weread](https://github.com/lzwme/mcp-server-weread) - 原始 JS/TS 版本
- [weread-mcp](https://github.com/akinggw/weread-mcp) - Python 版本及缓存实现

---

**版本**: 0.2.2  
**更新日期**: 2026-03-06
