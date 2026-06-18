const CONFIG_FILE = 'config.json';

const SYSTEM_KEY_TO_PATH = {
  desktop: 'desktopDir',
  downloads: 'downloadsDir',
  documents: 'documentsDir',
  pictures: 'picturesDir',
  music: 'musicDir',
  videos: 'videosDir',
};

export const DEFAULT_QUICK_ACCESS_ITEMS = [
  { id: 'qa-desktop', name: '桌面', systemKey: 'desktop' },
  { id: 'qa-downloads', name: '下载', systemKey: 'downloads' },
  { id: 'qa-documents', name: '文档', systemKey: 'documents' },
  { id: 'qa-pictures', name: '图片', systemKey: 'pictures' },
  { id: 'qa-music', name: '音乐', systemKey: 'music' },
  { id: 'qa-videos', name: '视频', systemKey: 'videos' },
  { id: 'qa-thispc', name: '此电脑', systemKey: 'thispc' },
];

const DEFAULT_CONFIG = {
  quickTargets: [],
  favoriteFolders: [],
  quickAccessFolders: [],
};

let cachedConfig = null;

function migrateConfig(raw) {
  const config = { ...DEFAULT_CONFIG, ...raw };

  // 从旧版 packageDir / favorites 迁移
  if (!config.quickTargets?.length) {
    const targets = [];
    if (config.packageDir?.trim()) {
      targets.push({
        id: crypto.randomUUID(),
        name: 'Package',
        path: config.packageDir.trim(),
        aiClassify: true,
      });
    }
    if (config.favorites?.length) {
      config.favorites.forEach((f) => {
        if (!targets.some((t) => t.path === f.path)) {
          targets.push({
            id: f.id || crypto.randomUUID(),
            name: f.name,
            path: f.path,
            aiClassify: false,
          });
        }
      });
    }
    if (targets.length) config.quickTargets = targets;
  }

  if (!config.favoriteFolders?.length && config.favorites?.length) {
    config.favoriteFolders = config.favorites.map((f) => ({
      id: f.id || crypto.randomUUID(),
      name: f.name || f.path,
      path: f.path,
    }));
  }

  delete config.packageDir;
  delete config.favorites;
  return config;
}

export async function loadAppConfig() {
  const raw = await window.electronAPI.dataRead(CONFIG_FILE);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      cachedConfig = migrateConfig(parsed);
      if (!('quickAccessFolders' in parsed)) {
        cachedConfig.quickAccessFolders = DEFAULT_QUICK_ACCESS_ITEMS.map((item) => ({ ...item }));
      }
    } catch {
      cachedConfig = {
        ...DEFAULT_CONFIG,
        quickAccessFolders: DEFAULT_QUICK_ACCESS_ITEMS.map((item) => ({ ...item })),
      };
    }
  } else {
    cachedConfig = {
      ...DEFAULT_CONFIG,
      quickAccessFolders: DEFAULT_QUICK_ACCESS_ITEMS.map((item) => ({ ...item })),
    };
  }
  return { ...cachedConfig };
}

export async function saveAppConfig(config) {
  cachedConfig = migrateConfig({ ...config });
  await window.electronAPI.dataWrite(CONFIG_FILE, JSON.stringify(cachedConfig, null, 2));
  return { ...cachedConfig };
}

export function getAppConfig() {
  return cachedConfig ? { ...cachedConfig } : { ...DEFAULT_CONFIG };
}

export async function getQuickTargets() {
  const config = cachedConfig || await loadAppConfig();
  return config.quickTargets || [];
}

export async function addQuickTarget(target) {
  const config = await loadAppConfig();
  const item = {
    id: crypto.randomUUID(),
    name: target.name.trim(),
    path: target.path,
    aiClassify: !!target.aiClassify,
  };
  config.quickTargets = [...(config.quickTargets || []), item];
  return saveAppConfig(config);
}

export async function updateQuickTarget(id, updates) {
  const config = await loadAppConfig();
  config.quickTargets = (config.quickTargets || []).map((t) =>
    t.id === id ? { ...t, ...updates } : t
  );
  return saveAppConfig(config);
}

export async function removeQuickTarget(id) {
  const config = await loadAppConfig();
  config.quickTargets = (config.quickTargets || []).filter((t) => t.id !== id);
  return saveAppConfig(config);
}

export async function getAiClassifyTargets() {
  const targets = await getQuickTargets();
  return targets.filter((t) => t.aiClassify);
}

export function findQuickTargetForPath(targets, dirPath) {
  if (!dirPath) return null;
  const normalized = dirPath.replace(/[/\\]+$/, '');
  return targets.find((t) => t.path.replace(/[/\\]+$/, '') === normalized) || null;
}

export async function getFavoriteFolders() {
  const config = cachedConfig || await loadAppConfig();
  return config.favoriteFolders || [];
}

export async function addFavoriteFolder(folder) {
  const config = await loadAppConfig();
  const favorites = config.favoriteFolders || [];
  if (favorites.some((f) => f.path === folder.path)) return config;
  favorites.push({
    id: crypto.randomUUID(),
    name: folder.name?.trim() || folder.path,
    path: folder.path,
  });
  config.favoriteFolders = favorites;
  return saveAppConfig(config);
}

export async function removeFavoriteFolder(id) {
  const config = await loadAppConfig();
  config.favoriteFolders = (config.favoriteFolders || []).filter((f) => f.id !== id);
  return saveAppConfig(config);
}

export function resolveQuickAccessPath(item, paths) {
  if (!item) return null;
  if (item.systemKey === 'thispc') return null;
  if (item.systemKey && paths) {
    const pathKey = SYSTEM_KEY_TO_PATH[item.systemKey];
    if (pathKey && paths[pathKey]) return paths[pathKey];
  }
  return item.path || null;
}

export function isThisPcQuickAccess(item) {
  return item?.systemKey === 'thispc';
}

export async function getQuickAccessFolders() {
  const config = cachedConfig || await loadAppConfig();
  return config.quickAccessFolders || [];
}

export async function addQuickAccessFolder(folder) {
  const config = await loadAppConfig();
  const item = {
    id: crypto.randomUUID(),
    name: folder.name.trim(),
    ...(folder.systemKey ? { systemKey: folder.systemKey } : { path: folder.path }),
  };
  config.quickAccessFolders = [...(config.quickAccessFolders || []), item];
  return saveAppConfig(config);
}

export async function updateQuickAccessFolder(id, updates) {
  const config = await loadAppConfig();
  config.quickAccessFolders = (config.quickAccessFolders || []).map((item) => {
    if (item.id !== id) return item;
    const next = { ...item, ...updates };
    if (updates.path !== undefined) {
      delete next.systemKey;
    }
    if (updates.systemKey !== undefined) {
      delete next.path;
    }
    return next;
  });
  return saveAppConfig(config);
}

export async function removeQuickAccessFolder(id) {
  const config = await loadAppConfig();
  config.quickAccessFolders = (config.quickAccessFolders || []).filter((f) => f.id !== id);
  return saveAppConfig(config);
}

export async function resetQuickAccessFolders() {
  const config = await loadAppConfig();
  config.quickAccessFolders = DEFAULT_QUICK_ACCESS_ITEMS.map((item) => ({ ...item }));
  return saveAppConfig(config);
}
