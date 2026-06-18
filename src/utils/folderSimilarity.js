/**
 * 文件夹名称模糊相似度匹配（忽略大小写与特殊符号）
 */

export function normalizeFolderName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[\s_\-.·]+/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

function extractNameParts(name) {
  return String(name || '')
    .split(/[-_\s.·]+/)
    .map((p) => normalizeFolderName(p))
    .filter((p) => p.length >= 2);
}

/** 判断两个文件夹名是否相似 */
export function areFolderNamesSimilar(targetName, existingName) {
  const a = normalizeFolderName(targetName);
  const b = normalizeFolderName(existingName);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;

  const aParts = extractNameParts(targetName);
  const bParts = extractNameParts(existingName);

  for (const kw of aParts) {
    if (kw.length >= 2 && (b.includes(kw) || bParts.some((p) => p.includes(kw) || kw.includes(p)))) {
      return true;
    }
  }
  for (const kw of bParts) {
    if (kw.length >= 2 && (a.includes(kw) || aParts.some((p) => p.includes(kw) || kw.includes(p)))) {
      return true;
    }
  }
  return false;
}

/**
 * 在父目录下查找与目标名称相似的文件夹
 * @returns {Promise<Array<{ name: string, path: string }>>}
 */
export async function findSimilarFolders(parentDir, targetFolderName, listDirectoryFn) {
  if (!parentDir || !targetFolderName?.trim()) return [];
  const entries = await listDirectoryFn(parentDir);
  const folders = (entries || []).filter((e) => e.isDirectory);
  return folders
    .filter((f) => areFolderNamesSimilar(targetFolderName, f.name))
    .sort((x, y) => x.name.localeCompare(y.name, 'zh-CN'));
}
