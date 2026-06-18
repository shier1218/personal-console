/** 按登录用户隔离本地 data/ 文件路径 */

let activeUserId = null;

export function setActiveUserId(userId) {
  activeUserId = userId || null;
}

export function getActiveUserId() {
  return activeUserId;
}

export function clearActiveUserId() {
  activeUserId = null;
}

export function scopedDataFile(filename) {
  if (!activeUserId) return filename;
  return `users/${activeUserId}/${filename}`;
}
