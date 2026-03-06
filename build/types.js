/**
 * WeRead MCP Server - Type Definitions
 */
export function nowTs() {
    return Math.floor(Date.now() / 1000);
}
export function defaultDataDir() {
    const home = process.env.HOME || process.env.USERPROFILE;
    if (!home) {
        throw new Error('Cannot determine home directory');
    }
    return `${home}/.weread`;
}
//# sourceMappingURL=types.js.map