/**
 * electron-updater 自动更新（GitHub Releases）
 */
import { createRequire } from 'module';
import { app, dialog } from 'electron';

const require = createRequire(import.meta.url);
const { autoUpdater } = require('electron-updater');

let checking = false;

function formatReleaseNotes(releaseNotes) {
  if (!releaseNotes) return '暂无更新说明';
  if (typeof releaseNotes === 'string') return releaseNotes;
  if (Array.isArray(releaseNotes)) {
    return releaseNotes.map((n) => (typeof n === 'string' ? n : n?.note || '')).filter(Boolean).join('\n');
  }
  return '暂无更新说明';
}

export function setupAutoUpdater(getMainWindow) {
  if (!app.isPackaged) {
    console.log('[Updater] 开发模式，跳过自动更新');
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => {
    console.log('[Updater] 正在检查更新...');
  });

  autoUpdater.on('update-not-available', (info) => {
    console.log('[Updater] 当前已是最新版本', info?.version);
    checking = false;
  });

  autoUpdater.on('update-available', async (info) => {
    checking = false;
    const win = getMainWindow();
    const notes = formatReleaseNotes(info.releaseNotes);
    const result = await dialog.showMessageBox(win || undefined, {
      type: 'info',
      title: '发现新版本',
      message: `发现新版本 v${info.version}`,
      detail: `当前版本: v${app.getVersion()}\n\n更新内容:\n${notes}`,
      buttons: ['立即更新', '稍后'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });

    if (result.response === 0) {
      console.log('[Updater] 用户确认更新，开始下载...');
      autoUpdater.downloadUpdate().catch((err) => {
        console.error('[Updater] 下载失败:', err);
        dialog.showErrorBox('更新失败', err?.message || '下载更新失败');
      });
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    const percent = Math.round(progress.percent || 0);
    if (percent % 20 === 0) {
      console.log(`[Updater] 下载进度: ${percent}%`);
    }
  });

  autoUpdater.on('update-downloaded', async (info) => {
    const win = getMainWindow();
    const result = await dialog.showMessageBox(win || undefined, {
      type: 'info',
      title: '更新已就绪',
      message: `新版本 v${info.version} 已下载完成`,
      detail: '重启应用以完成安装。',
      buttons: ['立即重启', '稍后'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });

    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  });

  autoUpdater.on('error', (err) => {
    checking = false;
    console.error('[Updater] 错误:', err);
  });
}

export function checkForAppUpdates() {
  if (!app.isPackaged || checking) return;
  checking = true;
  autoUpdater.checkForUpdates().catch((err) => {
    checking = false;
    console.error('[Updater] 检查更新失败:', err?.message || err);
  });
}
