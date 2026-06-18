/**
 * electron-builder beforeBuild 钩子
 * 必须返回 true，让 electron-builder 将 package.json dependencies 打入 asar。
 * 返回 false 会跳过 node_modules，主进程将无法解析 @supabase/supabase-js 等依赖。
 */
exports.default = async function beforeBuild() {
  return true;
};
