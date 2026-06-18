/**
 * 解析「刚刚保存的图片」「移到桌面」等自然语言意图，本地精准查找最近文件
 */

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg', '.heic', '.tif', '.tiff'];
const VIDEO_EXTS = ['.mp4', '.mov', '.avi', '.mkv', '.webm'];
const DOC_EXTS = ['.pdf', '.doc', '.docx', '.txt', '.md', '.xlsx', '.pptx'];

const DEST_LABELS = {
  desktop: '桌面',
  downloads: '下载文件夹',
  pictures: '图片文件夹',
  documents: '文档文件夹',
};

export function parseFindFileIntent(message) {
  const text = message.trim();
  if (!text) return null;

  // 追问上一轮操作，不走搜索
  if (/移动之前|原来在|原先在|之前在哪|原来在哪|原来存|原先存|从哪移|刚才那个|之前那个|它原来|它之前/.test(text)) {
    return null;
  }

  const isRecent = /刚刚|刚才|最近|最新|刚保存|刚下载|刚存|刚才存|刚才保存|刚截|刚复制/.test(text);
  const asksLocation = /哪里|在哪|什么地方|存哪|保存到哪|哪儿|何处/.test(text);
  const isImage = /图片|照片|截图|相片|png|jpg|jpeg|gif|webp|image|pic/i.test(text);
  const isVideo = /视频|录像|mp4|mov|video/i.test(text);
  const isDoc = /文档|pdf|word|excel/i.test(text);
  const wantMove = /移动|移到|放到|挪到|转移|搬|移过去/.test(text);

  const destDesktop = /桌面|desktop/i.test(text);
  const destDownloads = /下载文件夹|下载目录|downloads/i.test(text);
  const destPictures = /图片文件夹|相册|pictures/i.test(text);
  const destDocuments = /文档文件夹|documents/i.test(text);

  if (!isRecent && !asksLocation && !(wantMove && (isImage || isVideo || isDoc))) {
    return null;
  }
  if (!isRecent && !asksLocation && !isImage && !isVideo && !isDoc) {
    return null;
  }

  let fileCategory = 'any';
  if (isImage) fileCategory = 'image';
  else if (isVideo) fileCategory = 'video';
  else if (isDoc) fileCategory = 'document';

  let recency = 'today';
  if (/刚刚|刚才|刚保存|刚下载|刚存|刚截|刚复制/.test(text)) recency = 'very_recent';
  else if (/最近|最新/.test(text)) recency = 'recent';

  let destKey = null;
  if (destDesktop) destKey = 'desktop';
  else if (destDownloads) destKey = 'downloads';
  else if (destPictures) destKey = 'pictures';
  else if (destDocuments) destKey = 'documents';

  return {
    fileCategory,
    recency,
    wantMove: wantMove && !!destKey,
    destKey,
    asksLocation: asksLocation || (!wantMove && isRecent),
    destLabel: destKey ? DEST_LABELS[destKey] : null,
  };
}

function getRecencyCutoff(recency) {
  const now = Date.now();
  if (recency === 'very_recent') return new Date(now - 2 * 60 * 60 * 1000);
  if (recency === 'recent') return new Date(now - 24 * 60 * 60 * 1000);
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function getExtensions(category) {
  switch (category) {
    case 'image': return IMAGE_EXTS;
    case 'video': return VIDEO_EXTS;
    case 'document': return DOC_EXTS;
    default: return null;
  }
}

export function getSearchDirs(paths, currentPath) {
  const dirs = new Set();
  const add = (p) => { if (p) dirs.add(p); };

  add(paths?.downloadsDir);
  add(paths?.picturesDir);
  add(paths?.desktopDir);
  add(paths?.documentsDir);

  const home = paths?.homeDir;
  if (home) {
    add(`${home}\\Desktop`);
    add(`${home}\\桌面`);
    add(`${home}\\Downloads`);
    add(`${home}\\下载`);
    add(`${home}\\Pictures`);
    add(`${home}\\图片`);
    add(`${home}\\Documents`);
    add(`${home}\\文档`);
  }

  add(currentPath);
  return [...dirs];
}

export function resolveDestDir(destKey, paths) {
  const map = {
    desktop: paths?.desktopDir,
    downloads: paths?.downloadsDir,
    pictures: paths?.picturesDir,
    documents: paths?.documentsDir,
  };
  const dir = map[destKey];
  if (dir) return dir;
  if (destKey === 'desktop' && paths?.homeDir) {
    return `${paths.homeDir}\\桌面`;
  }
  return null;
}

export async function findRecentFiles(paths, intent, currentPath) {
  const dirs = getSearchDirs(paths, currentPath);
  const modifiedAfter = getRecencyCutoff(intent.recency).toISOString();
  const extensions = getExtensions(intent.fileCategory);

  return window.electronAPI.findRecentFiles({
    dirs,
    extensions,
    modifiedAfter,
    maxResults: intent.wantMove ? 3 : 5,
    maxDepth: 2,
  });
}

export function formatRecentFileList(files, { fileCategory } = {}) {
  const typeLabel = fileCategory === 'image' ? '图片' : fileCategory === 'video' ? '视频' : '文件';
  if (!files.length) return `未在常用目录找到最近的${typeLabel}。`;
  if (files.length === 1) {
    const f = files[0];
    return `📍 最近${typeLabel}：${f.name}\n📁 ${f.path}\n🕐 ${new Date(f.mtime).toLocaleString('zh-CN')}`;
  }
  const lines = files.map((f, i) => {
    const time = new Date(f.mtime).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    return `${i + 1}. ${f.name}（${time}）\n   ${f.path}`;
  });
  return `找到 ${files.length} 个最近${typeLabel}，最可能的是第一个：\n${lines.join('\n')}`;
}
