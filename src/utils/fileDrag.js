import { looksLikeFilesystemPath } from '../services/fileService';

export const DRAG_FILE_TYPE = 'application/x-console-file-path';

/** 开始拖拽时写入路径（兼容 Electron 内部拖拽） */
export function setFileDragData(dataTransfer, paths) {
  const list = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
  if (!list.length) return;
  dataTransfer.setData('text/plain', list[0]);
  dataTransfer.setData(DRAG_FILE_TYPE, JSON.stringify(list));
  dataTransfer.effectAllowed = 'copyMove';
}

/** 放下时解析拖拽的路径列表 */
export function getFileDragPaths(dataTransfer) {
  const raw = dataTransfer.getData(DRAG_FILE_TYPE);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(Boolean);
    } catch {
      if (raw.trim()) return [raw.trim()];
    }
  }
  const plain = dataTransfer.getData('text/plain')?.trim();
  if (plain && looksLikeFilesystemPath(plain)) return [plain];
  return [];
}

/** 将路径列表解析为文件对象（通过 stat，不依赖当前目录列表） */
export async function resolvePathsToFileItems(paths) {
  const items = [];
  const seen = new Set();
  for (const rawPath of paths) {
    const filePath = rawPath.trim();
    if (!filePath || seen.has(filePath)) continue;
    seen.add(filePath);
    const stat = await window.electronAPI.stat(filePath);
    if (!stat || stat.error || stat.isDirectory) continue;
    items.push({
      name: filePath.split(/[/\\]/).pop(),
      path: filePath,
      isDirectory: false,
      size: stat.size,
    });
  }
  return items;
}
