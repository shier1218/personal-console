import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { existsSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import os from 'os';
import { execSync } from 'child_process';
import { ensureSupabaseSchema, createSupabaseClient, checkTablesExist } from './supabaseSchema.mjs';
import { setupAutoUpdater, checkForAppUpdates } from './updater.mjs';
import { getMachineIdentity } from './machineId.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = !app.isPackaged;
const PROJECT_ROOT = isDev
  ? path.resolve(__dirname, '..')
  : path.resolve(process.resourcesPath, '..');

const DATA_DIR = path.join(PROJECT_ROOT, 'data');
const CONFIG_DIR = path.join(PROJECT_ROOT, 'config');

function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    fs.mkdir(DATA_DIR, { recursive: true });
  }
}

function getDataPath(filename) {
  return path.join(DATA_DIR, filename);
}

let mainWindow = null;

async function copyDirectoryRecursive(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDirectoryRecursive(srcPath, destPath);
    } else {
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.copyFile(srcPath, destPath);
    }
  }
}

async function movePathCrossDeviceSafe(src, dest) {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  try {
    await fs.rename(src, dest);
    return;
  } catch (err) {
    if (err?.code !== 'EXDEV') throw err;
  }

  const srcStat = await fs.stat(src);
  if (srcStat.isDirectory()) {
    await copyDirectoryRecursive(src, dest);
    await fs.rm(src, { recursive: true, force: true });
  } else {
    await fs.copyFile(src, dest);
    await fs.unlink(src);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: '个人控制台',
    backgroundColor: '#fafbfc',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    checkForAppUpdates();
  });

  mainWindow.webContents.on('will-navigate', (e) => {
    e.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ─── IPC: 路径与配置 ───────────────────────────────────────────

ipcMain.handle('app:getPaths', () => ({
  projectRoot: PROJECT_ROOT,
  dataDir: DATA_DIR,
  configDir: CONFIG_DIR,
  homeDir: os.homedir(),
  desktopDir: path.join(os.homedir(), 'Desktop'),
  downloadsDir: path.join(os.homedir(), 'Downloads'),
  documentsDir: path.join(os.homedir(), 'Documents'),
  picturesDir: path.join(os.homedir(), 'Pictures'),
  musicDir: path.join(os.homedir(), 'Music'),
  videosDir: path.join(os.homedir(), 'Videos'),
}));

ipcMain.handle('app:getMachineIdentity', () => getMachineIdentity());

ipcMain.handle('app:readConfig', async (_, configName) => {
  const configPath = path.join(CONFIG_DIR, `${configName}.js`);
  if (!existsSync(configPath)) return null;
  const content = await fs.readFile(configPath, 'utf-8');
  const match = content.match(/export\s+default\s+(\{[\s\S]*\});?/);
  if (!match) return null;
  try {
    // eslint-disable-next-line no-new-func
    return new Function(`return (${match[1]})`)();
  } catch {
    return null;
  }
});

async function readConfigFile(configName) {
  const configPath = path.join(CONFIG_DIR, `${configName}.js`);
  if (!existsSync(configPath)) return null;
  const content = await fs.readFile(configPath, 'utf-8');
  const match = content.match(/export\s+default\s+(\{[\s\S]*\});?/);
  if (!match) return null;
  try {
    // eslint-disable-next-line no-new-func
    return new Function(`return (${match[1]})`)();
  } catch {
    return null;
  }
}

ipcMain.handle('supabase:ensureSchema', async () => {
  const config = await readConfigFile('supabase');
  const result = await ensureSupabaseSchema(config);
  console.log('[Supabase] ensureSchema:', result);
  return result;
});

ipcMain.handle('supabase:checkConnection', async () => {
  const config = await readConfigFile('supabase');
  if (!config?.url || !config?.anonKey) {
    return { configured: false, error: 'Supabase URL 或 Key 未配置' };
  }

  const client = createSupabaseClient(config);
  const check = await checkTablesExist(client);

  return {
    configured: true,
    url: config.url,
    tables: check.existing || [],
    missingTables: check.missing || [],
    tablesReady: check.tablesReady ?? false,
    error: check.error || null,
  };
});

// ─── IPC: 数据文件读写 ─────────────────────────────────────────

ipcMain.handle('data:read', async (_, filename) => {
  ensureDataDir();
  const filePath = getDataPath(filename);
  if (!existsSync(filePath)) return null;
  return fs.readFile(filePath, 'utf-8');
});

ipcMain.handle('data:write', async (_, filename, content) => {
  ensureDataDir();
  const filePath = getDataPath(filename);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, 'utf-8');
  return true;
});

ipcMain.handle('data:exists', async (_, filename) => {
  return existsSync(getDataPath(filename));
});

// ─── IPC: 文件系统操作 ─────────────────────────────────────────

ipcMain.handle('fs:readDir', async (_, dirPath) => {
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return entries
      .filter((e) => !e.name.startsWith('.'))
      .map((e) => ({
        name: e.name,
        path: path.join(dirPath, e.name),
        isDirectory: e.isDirectory(),
      }))
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name, 'zh-CN');
      });
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:getDrives', async () => {
  if (process.platform === 'win32') {
    const drives = [];
    for (let i = 65; i <= 90; i++) {
      const drive = `${String.fromCharCode(i)}:\\`;
      if (existsSync(drive)) {
        drives.push({ name: drive, path: drive, isDirectory: true });
      }
    }
    return drives;
  }
  return [{ name: '/', path: '/', isDirectory: true }];
});

ipcMain.handle('fs:stat', async (_, filePath) => {
  try {
    const normalized = path.normalize(String(filePath || '').trim());
    const stat = statSync(normalized);
    return {
      path: normalized,
      isDirectory: stat.isDirectory(),
      isFile: stat.isFile(),
      size: stat.size,
      mtime: stat.mtime.toISOString(),
      ctime: stat.ctime.toISOString(),
    };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:mkdir', async (_, dirPath) => {
  try {
    await fs.mkdir(dirPath, { recursive: true });
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:move', async (_, src, dest) => {
  try {
    await movePathCrossDeviceSafe(src, dest);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:rename', async (_, src, dest) => {
  try {
    await fs.rename(src, dest);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:trash', async (_, filePath) => {
  try {
    await shell.trashItem(filePath);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:dirname', async (_, filePath) => {
  return path.dirname(filePath);
});

ipcMain.handle('fs:join', async (_, ...parts) => {
  return path.join(...parts);
});

ipcMain.handle('fs:basename', async (_, filePath) => {
  return path.basename(filePath);
});

ipcMain.handle('fs:copy', async (_, src, dest) => {
  try {
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(src, dest);
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:delete', async (_, filePath) => {
  try {
    const stat = statSync(filePath);
    if (stat.isDirectory()) {
      await fs.rm(filePath, { recursive: true });
    } else {
      await fs.unlink(filePath);
    }
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:search', async (_, options) => {
  const {
    rootDir,
    pattern,
    extensions,
    modifiedAfter,
    maxResults = 20,
    maxDepth = 4,
  } = options;
  const results = [];
  const cutoff = modifiedAfter ? new Date(modifiedAfter).getTime() : 0;

  async function walk(dir, depth = 0) {
    if (depth > maxDepth) return;
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath, depth + 1);
        } else {
          let match = true;
          if (pattern && !entry.name.toLowerCase().includes(pattern.toLowerCase())) {
            match = false;
          }
          if (extensions?.length) {
            const ext = path.extname(entry.name).toLowerCase();
            if (!extensions.includes(ext)) match = false;
          }
          if (match) {
            const stat = statSync(fullPath);
            if (cutoff && stat.mtimeMs < cutoff) match = false;
          }
          if (match) {
            const stat = statSync(fullPath);
            results.push({
              name: entry.name,
              path: fullPath,
              size: stat.size,
              mtime: stat.mtime.toISOString(),
              mtimeMs: stat.mtimeMs,
            });
          }
        }
      }
    } catch {
      // skip inaccessible dirs
    }
  }

  await walk(rootDir);
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results.slice(0, maxResults).map(({ mtimeMs, ...rest }) => rest);
});

/** 在指定目录浅层扫描最近修改的文件（用于「刚刚保存的图片」等） */
ipcMain.handle('fs:findRecentFiles', async (_, options) => {
  const {
    dirs = [],
    extensions = null,
    modifiedAfter = null,
    maxResults = 5,
    maxDepth = 2,
  } = options;
  const results = [];
  const cutoff = modifiedAfter ? new Date(modifiedAfter).getTime() : 0;

  async function walk(dir, depth = 0) {
    if (depth > maxDepth) return;
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath, depth + 1);
        } else {
          if (extensions?.length) {
            const ext = path.extname(entry.name).toLowerCase();
            if (!extensions.includes(ext)) continue;
          }
          try {
            const stat = statSync(fullPath);
            if (cutoff && stat.mtimeMs < cutoff) continue;
            results.push({
              name: entry.name,
              path: fullPath,
              size: stat.size,
              mtime: stat.mtime.toISOString(),
              mtimeMs: stat.mtimeMs,
            });
          } catch {
            // skip
          }
        }
      }
    } catch {
      // skip inaccessible dirs
    }
  }

  for (const dir of dirs) {
    if (dir && existsSync(dir)) {
      await walk(dir, 0);
    }
  }

  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results.slice(0, maxResults).map(({ mtimeMs, ...rest }) => rest);
});

ipcMain.handle('fs:openPath', async (_, filePath) => {
  await shell.openPath(filePath);
});

ipcMain.handle('fs:showInFolder', async (_, filePath) => {
  shell.showItemInFolder(filePath);
});

ipcMain.handle('fs:selectFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('fs:selectFile', async (_, filters) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: filters || [{ name: '所有文件', extensions: ['*'] }],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

function readDocxText(filePath) {
  const escaped = filePath.replace(/'/g, "''");
  const script = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [IO.Compression.ZipFile]::OpenRead('${escaped}')
$e = $z.GetEntry('word/document.xml')
if (-not $e) { $z.Dispose(); exit 1 }
$r = New-Object IO.StreamReader($e.Open())
$xml = $r.ReadToEnd()
$r.Close(); $z.Dispose()
($xml -replace '</w:p>', [char]10) -replace '<[^>]+>', '' -replace '&lt;','<' -replace '&gt;','>' -replace '&amp;','&'
`;
  return execSync(`powershell -NoProfile -Command "${script.replace(/"/g, '\\"')}"`, {
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
}

ipcMain.handle('fs:readTextFile', async (_, filePath) => {
  try {
    const normalized = path.normalize(String(filePath || '').trim());
    const ext = path.extname(normalized).toLowerCase();
    if (ext === '.docx') {
      if (process.platform !== 'win32') {
        return { error: 'docx 读取当前仅支持 Windows' };
      }
      const text = readDocxText(normalized);
      return { success: true, text, format: 'docx' };
    }
    if (!['.txt', '.md', '.markdown'].includes(ext)) {
      return { error: '仅支持 .txt / .md / .docx 文件' };
    }
    const text = await fs.readFile(normalized, 'utf-8');
    return { success: true, text, format: ext.slice(1) };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('fs:writeTextFile', async (_, filePath, content) => {
  try {
    const normalized = path.normalize(String(filePath || '').trim());
    const ext = path.extname(normalized).toLowerCase();
    if (!['.txt', '.md', '.markdown'].includes(ext)) {
      return { error: '仅支持直接保存 .txt / .md 文件' };
    }
    await fs.writeFile(normalized, content, 'utf-8');
    return { success: true };
  } catch (err) {
    return { error: err.message };
  }
});

// ─── IPC: 剪贴板 ───────────────────────────────────────────────

ipcMain.handle('clipboard:write', async (_, text) => {
  const { clipboard } = await import('electron');
  clipboard.writeText(text);
  return true;
});

// ─── App lifecycle ─────────────────────────────────────────────

app.whenReady().then(() => {
  ensureDataDir();
  createWindow();
  setupAutoUpdater(() => mainWindow);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
