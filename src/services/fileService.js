import {
  loadAppConfig,
  getQuickTargets,
  getAiClassifyTargets,
} from './appConfigService';

const INSTALLER_EXTS = ['.exe', '.msi', '.zip', '.7z', '.rar'];

export async function getInitialPath() {
  const paths = await window.electronAPI.getPaths();
  return paths.homeDir;
}

export async function listDirectory(dirPath) {
  const result = await window.electronAPI.readDir(dirPath);
  if (result?.error) return [];
  return result;
}

export async function getDrives() {
  return window.electronAPI.getDrives();
}

export async function getPaths() {
  return window.electronAPI.getPaths();
}

export async function createFolder(dirPath) {
  return window.electronAPI.mkdir(dirPath);
}

export async function moveFile(src, dest) {
  return window.electronAPI.move(src, dest);
}

export async function renameFile(src, dest) {
  return window.electronAPI.rename(src, dest);
}

export async function trashFile(filePath) {
  return window.electronAPI.trash(filePath);
}

export async function joinPath(...parts) {
  return window.electronAPI.joinPath(...parts);
}

export async function getParentDir(filePath) {
  return window.electronAPI.dirname(filePath);
}

export async function resolveCurrentDir(selectedPath) {
  if (!selectedPath) return '';
  const stat = await window.electronAPI.stat(selectedPath);
  if (stat?.isDirectory) return selectedPath;
  return window.electronAPI.dirname(selectedPath);
}

export async function searchFiles(options) {
  return window.electronAPI.search({
    maxResults: 10,
    maxDepth: 4,
    ...options,
  });
}

export async function findRecentFiles(options) {
  return window.electronAPI.findRecentFiles(options);
}

export function isInstallerFile(filename) {
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  return INSTALLER_EXTS.includes(ext);
}

export function suggestFolderName(filename) {
  const baseName = filename.replace(/\.(exe|msi|zip|7z|rar|dmg|pkg)$/i, '');
  const cleanName = baseName
    .replace(/[-_.]?(setup|install|installer|x64|x86|win64|win32|\d+(\.\d+)+)/gi, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  const firstWord = cleanName.split(/\s+/)[0];
  return firstWord || baseName || '其他';
}

export async function detectInstallers(dirPath) {
  const entries = await listDirectory(dirPath);
  if (!entries.length) return [];

  const aiTargets = await getAiClassifyTargets();
  if (!aiTargets.length) return [];

  const target = aiTargets[0];
  const suggestions = [];

  for (const entry of entries) {
    if (!entry.isDirectory && isInstallerFile(entry.name)) {
      const subfolder = suggestFolderName(entry.name);
      suggestions.push({
        file: entry,
        target,
        subfolder,
        suggestedPath: await joinPath(target.path, subfolder, entry.name),
      });
    }
  }
  return suggestions;
}

export async function executeMoveFiles(files, targetDir) {
  const results = [];
  for (const file of files) {
    const dest = await joinPath(targetDir, file.name);
    const result = await moveFile(file.path, dest);
    results.push({ file: file.name, dest, ...result });
  }
  return results;
}

export async function executeAiClassifyMove(moves) {
  const results = [];
  for (const { file, destDir } of moves) {
    await createFolder(destDir);
    const dest = await joinPath(destDir, file.name);
    const result = await moveFile(file.path, dest);
    results.push({ file: file.name, dest, ...result });
  }
  return results;
}

export { loadAppConfig, getQuickTargets, getAiClassifyTargets };

export function getFileExtension(filename) {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(idx) : '';
}

/** 从中文指令中解析重命名目标（不含扩展名或含完整文件名） */
export function parseRenameTarget(message) {
  const patterns = [
    /(?:文件)?名(?:称)?(?:改|换|重命名)(?:为|成|到)?\s*[:：]?\s*["'「]?([^"'」\n]+?)["'」]?\s*$/i,
    /重命名(?:为|到)?\s*[:：]?\s*["'「]?([^"'」\n]+?)["'」]?\s*$/i,
    /(?:rename|name)\s+(?:to\s+)?["']?([^"'\n]+?)["']?\s*$/i,
  ];
  for (const re of patterns) {
    const match = message.trim().match(re);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

export function isRenameCommand(message) {
  return parseRenameTarget(message) !== null
    || /重命名|改名|文件名改|名字改/i.test(message);
}

export function isContentEditCommand(message) {
  if (isRenameCommand(message)) return false;
  return /内容|文本|写入|段落|替换|添加|删除|修改|append|content/i.test(message)
    || !/(?:文件)?名|重命名|rename/i.test(message);
}

export async function executeRenameToNewName(file, newBaseName) {
  const ext = getFileExtension(file.name);
  let newName = newBaseName.trim();
  if (!newName) return { error: '新文件名为空' };
  if (!newName.includes('.') && ext) newName += ext;
  const parent = await getParentDir(file.path);
  const dest = await joinPath(parent, newName);
  if (dest === file.path) return { success: true, dest, skipped: true };
  const result = await renameFile(file.path, dest);
  return { ...result, dest, newName };
}

export function looksLikeFilesystemPath(text) {
  const trimmed = text.trim().replace(/^["']|["']$/g, '');
  return /^[a-zA-Z]:[\\/]/.test(trimmed)
    || /^\\\\[^\\]+\\[^\\]+/.test(trimmed)
    || /^\/[^/]/.test(trimmed)
    || /^~\//.test(trimmed);
}

export function normalizePathInput(text) {
  return text.trim().replace(/^["']|["']$/g, '').replace(/\//g, '\\');
}

export function previewBatchRename(files, options) {
  const { prefix = '', suffix = '', useSequence = true, startNumber = 1, padding = 2 } = options;
  return files.map((file, i) => {
    const ext = getFileExtension(file.name);
    let newName;
    if (useSequence) {
      const num = String(startNumber + i).padStart(padding, '0');
      newName = `${prefix}${num}${suffix}${ext}`;
    } else {
      const base = getFileBaseName(file.name);
      newName = `${prefix}${base}${suffix}${ext}`;
    }
    return { ...file, newName };
  });
}

export async function executeBatchRename(renames) {
  const results = [];
  for (const { path: src, newName, dir } of renames) {
    const dest = await joinPath(dir, newName);
    const result = await renameFile(src, dest);
    results.push({ src, dest, ...result });
  }
  return results;
}

export async function executeMoveToFolder(files, folderName, currentDir) {
  const targetDir = await joinPath(currentDir, folderName.trim());
  await createFolder(targetDir);
  const results = [];
  for (const file of files) {
    const dest = await joinPath(targetDir, file.name);
    const result = await moveFile(file.path, dest);
    results.push({ file: file.name, dest, ...result });
  }
  return results;
}

export async function executeTrash(files) {
  const results = [];
  for (const file of files) {
    const result = await trashFile(file.path);
    results.push({ file: file.name, ...result });
  }
  return results;
}

export async function copyPathsToClipboard(files) {
  const text = files.map((f) => f.path).join('\n');
  await window.electronAPI.clipboardWrite(text);
  return text;
}

export async function executeFileAction(action) {
  const { type, src, dest, dirPath } = action;
  switch (type) {
    case 'move':
      return moveFile(src, dest);
    case 'rename':
      return renameFile(src, dest);
    case 'mkdir':
      return createFolder(dirPath);
    case 'navigate': {
      const target = action.path || dirPath;
      if (!target) return { error: '缺少路径' };
      const stat = await window.electronAPI.stat(target);
      if (stat?.error) return { error: `路径不存在: ${target}` };
      return { success: true, path: target, isDirectory: stat.isDirectory };
    }
    case 'search': {
      const paths = await window.electronAPI.getPaths();
      return searchFiles({
        rootDir: action.rootDir || paths.downloadsDir,
        pattern: action.pattern,
        extensions: action.extensions,
        modifiedAfter: action.modifiedAfter,
      });
    }
    default:
      return { error: '未知操作类型' };
  }
}
