/**
 * 数据库初始化和强制同步脚本
 *
 * 使用方法：
 * npm run build
 * node build/scripts/init-db.js
 */
import { WeReadApi } from '../WeReadApi.js';
async function main() {
    console.log('=== 微信读书数据库初始化和强制同步 ===');
    try {
        console.log('初始化 WeReadApi...');
        const wereadApi = new WeReadApi();
        // 清理数据库状态信息
        console.log('重置同步时间戳...');
        wereadApi.db.updateLastSyncTime(0);
        // 显示初始数据库状态
        const initialBooks = wereadApi.db.getAllBooks();
        console.log(`当前数据库中有 ${initialBooks.length} 本书`);
        // 执行完整同步
        console.log('开始执行强制同步...');
        await wereadApi.incrementalSync(true);
        // 显示同步后状态
        const books = wereadApi.db.getAllBooks();
        const stats = wereadApi.db.getNoteStats();
        console.log('\n=== 同步完成 ===');
        console.log(`书籍总数: ${stats.totalBooks}`);
        console.log(`笔记总数: ${stats.totalNotes}`);
        console.log(`- 划线: ${stats.highlightCount}`);
        console.log(`- 评论: ${stats.reviewCount}`);
        if (stats.lastNoteTime > 0) {
            console.log(`最近笔记时间: ${new Date(stats.lastNoteTime).toLocaleString()}`);
        }
        console.log('\n数据库初始化和同步完成!');
    }
    catch (error) {
        console.error('初始化失败:', error);
        process.exit(1);
    }
}
main().catch(error => {
    console.error('脚本执行错误:', error);
    process.exit(1);
});
