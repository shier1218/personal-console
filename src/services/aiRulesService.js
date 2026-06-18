/**
 * AI 自学习习惯规则库 — 存储于 /data/ai-rules.json
 */
import { joinPath } from './fileService';

const RULES_FILE = 'ai-rules.json';

const FILE_TYPE_EXTS = {
  image: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg', '.heic', '.tif', '.tiff'],
  video: ['.mp4', '.mov', '.avi', '.mkv', '.webm'],
  exe: ['.exe', '.msi'],
  document: ['.pdf', '.doc', '.docx', '.txt', '.md', '.xlsx', '.pptx'],
  archive: ['.zip', '.7z', '.rar'],
};

export const DATE_SUBFOLDER_OPTIONS = [
  { value: 'none', label: '不新建子文件夹' },
  { value: 'day', label: '按今天日期（YYYY-MM-DD）' },
  { value: 'month', label: '按月份（YYYY-MM）' },
];

export const FILE_TYPE_FILTER_OPTIONS = [
  { value: '', label: '不限类型' },
  { value: 'image', label: '仅图片' },
  { value: 'video', label: '仅视频' },
  { value: 'exe', label: '仅安装包 (exe/msi)' },
  { value: 'document', label: '仅文档' },
  { value: 'archive', label: '仅压缩包' },
];

let cachedRules = null;

function defaultStore() {
  return { rules: [] };
}

export async function loadAiRules() {
  const raw = await window.electronAPI.dataRead(RULES_FILE);
  if (raw) {
    try {
      cachedRules = JSON.parse(raw);
      if (!Array.isArray(cachedRules.rules)) cachedRules = defaultStore();
    } catch {
      cachedRules = defaultStore();
    }
  } else {
    cachedRules = defaultStore();
  }
  return cachedRules;
}

async function persist() {
  if (!cachedRules) cachedRules = defaultStore();
  await window.electronAPI.dataWrite(RULES_FILE, JSON.stringify(cachedRules, null, 2));
}

export async function getAllRules() {
  await loadAiRules();
  return [...cachedRules.rules].sort((a, b) => (b.useCount || 0) - (a.useCount || 0));
}

export async function getEnabledRules() {
  const rules = await getAllRules();
  return rules.filter((r) => r.enabled !== false);
}

function normalizeKeywords(keywords) {
  return [...new Set(
    (keywords || [])
      .map((k) => String(k).trim())
      .filter((k) => k.length >= 1),
  )];
}

export async function addRule(rule) {
  await loadAiRules();
  const item = {
    id: crypto.randomUUID(),
    triggerKeywords: normalizeKeywords(rule.triggerKeywords),
    fileTypeFilter: rule.fileTypeFilter || '',
    targetPath: (rule.targetPath || '').trim(),
    dateSubfolder: rule.dateSubfolder || 'none',
    useCount: 0,
    enabled: rule.enabled !== false,
    createdAt: new Date().toISOString(),
  };
  if (!item.triggerKeywords.length || !item.targetPath) {
    return { success: false, error: '触发关键词和目标路径不能为空' };
  }
  cachedRules.rules.push(item);
  await persist();
  return { success: true, rule: item };
}

export async function updateRule(id, updates) {
  await loadAiRules();
  const index = cachedRules.rules.findIndex((r) => r.id === id);
  if (index === -1) return { success: false, error: '规则不存在' };
  const current = cachedRules.rules[index];
  cachedRules.rules[index] = {
    ...current,
    ...updates,
    triggerKeywords: updates.triggerKeywords
      ? normalizeKeywords(updates.triggerKeywords)
      : current.triggerKeywords,
    id: current.id,
    createdAt: current.createdAt,
  };
  await persist();
  return { success: true, rule: cachedRules.rules[index] };
}

export async function deleteRule(id) {
  await loadAiRules();
  cachedRules.rules = cachedRules.rules.filter((r) => r.id !== id);
  await persist();
  return { success: true };
}

export async function toggleRule(id, enabled) {
  return updateRule(id, { enabled });
}

export async function incrementUseCount(id) {
  await loadAiRules();
  const rule = cachedRules.rules.find((r) => r.id === id);
  if (!rule) return;
  rule.useCount = (rule.useCount || 0) + 1;
  await persist();
}

export function fileMatchesTypeFilter(filename, filter) {
  if (!filter) return true;
  const ext = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  const exts = FILE_TYPE_EXTS[filter];
  return exts ? exts.includes(ext) : true;
}

function textContainsKeyword(text, keyword) {
  return text.toLowerCase().includes(keyword.toLowerCase());
}

function scoreRuleMatch(rule, { message = '', files = [] }) {
  if (rule.enabled === false) return 0;
  let score = 0;
  const msg = message || '';
  const names = files.map((f) => f.name || '').join(' ');

  for (const kw of rule.triggerKeywords) {
    if (textContainsKeyword(msg, kw)) score += 10;
    for (const file of files) {
      if (textContainsKeyword(file.name || '', kw)) score += 8;
    }
    if (!msg && !files.length && textContainsKeyword(names, kw)) score += 5;
  }

  if (score === 0) return 0;

  if (files.length && rule.fileTypeFilter) {
    const allMatch = files.every((f) => fileMatchesTypeFilter(f.name, rule.fileTypeFilter));
    if (!allMatch) return 0;
    score += 3;
  }

  score += Math.min(rule.useCount || 0, 50) * 0.1;
  return score;
}

export async function matchRules({ message = '', files = [] } = {}) {
  const rules = await getEnabledRules();
  const ranked = rules
    .map((rule) => ({ rule, score: scoreRuleMatch(rule, { message, files }) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked;
}

export async function findBestRule({ message = '', files = [] } = {}) {
  const ranked = await matchRules({ message, files });
  return ranked[0]?.rule || null;
}

export async function resolveRuleTargetPath(rule) {
  let dir = rule.targetPath;
  const now = new Date();
  if (rule.dateSubfolder === 'day') {
    const folder = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    dir = await joinPath(rule.targetPath, folder);
  } else if (rule.dateSubfolder === 'month') {
    const folder = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    dir = await joinPath(rule.targetPath, folder);
  }
  return dir;
}

function extractPathFromText(text) {
  const win = text.match(/[A-Za-z]:[\\/](?:[^\\/\s"'，,；;]+[\\/])*[^\\/\s"'，,；;]+/);
  if (win) return win[0].replace(/\//g, '\\');
  const unc = text.match(/\\\\[^\s"'，,；;]+/);
  if (unc) return unc[0];
  return null;
}

function detectDateSubfolderFromPath(path) {
  if (/\d{4}-\d{2}-\d{2}$/.test(path.replace(/[/\\]+$/, ''))) return 'day';
  if (/\d{4}-\d{2}$/.test(path.replace(/[/\\]+$/, ''))) return 'month';
  return 'none';
}

function stripDateSubfolder(path) {
  const normalized = path.replace(/[/\\]+$/, '');
  if (/\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return normalized.replace(/[/\\]\d{4}-\d{2}-\d{2}$/, '');
  }
  if (/\d{4}-\d{2}$/.test(normalized)) {
    return normalized.replace(/[/\\]\d{4}-\d{2}$/, '');
  }
  return path;
}

function detectFileTypeFromFiles(files) {
  if (!files?.length) return '';
  const types = new Set();
  for (const file of files) {
    const ext = (file.name || '').slice((file.name || '').lastIndexOf('.')).toLowerCase();
    for (const [type, exts] of Object.entries(FILE_TYPE_EXTS)) {
      if (exts.includes(ext)) types.add(type);
    }
  }
  return types.size === 1 ? [...types][0] : '';
}

function extractKeywordsFromText(text) {
  const keywords = [];
  const chinese = text.match(/[\u4e00-\u9fff]{2,8}/g) || [];
  chinese.forEach((w) => {
    if (!/文件|文件夹|路径|以后|记住|放到|移动|图片|素材|通用/.test(w)) keywords.push(w);
  });
  return keywords;
}

function extractKeywordsFromFiles(files) {
  const keywords = [];
  for (const file of files) {
    const base = (file.name || '').replace(/\.[^.]+$/, '');
    const parts = base.split(/[-_.\s]+/).filter((p) => p.length >= 2);
    parts.forEach((p) => {
      if (/[\u4e00-\u9fff]/.test(p)) keywords.push(p);
      else if (p.length >= 3 && !/^\d+$/.test(p)) keywords.push(p);
    });
  }
  return keywords;
}

function extractKeywordsFromPath(targetPath) {
  if (!targetPath) return [];
  const seg = targetPath.replace(/[/\\]+$/, '').split(/[/\\]/).pop();
  if (seg && seg.length >= 2 && /[\u4e00-\u9fff]/.test(seg)) return [seg];
  return [];
}

/** 从一次移动操作推断可学习的规则草稿 */
export function buildRuleDraftFromMove({ files = [], destPath, userMsg = '' }) {
  const dateSubfolder = detectDateSubfolderFromPath(destPath);
  const targetPath = stripDateSubfolder(destPath) || destPath;
  const fromMsg = extractKeywordsFromText(userMsg);
  const fromFiles = extractKeywordsFromFiles(files);
  const fromPath = extractKeywordsFromPath(targetPath);
  const triggerKeywords = normalizeKeywords([...fromMsg, ...fromFiles, ...fromPath]).slice(0, 5);

  return {
    triggerKeywords,
    fileTypeFilter: detectFileTypeFromFiles(files),
    targetPath,
    dateSubfolder,
  };
}

export function formatRuleSummary(rule) {
  const kws = (rule.triggerKeywords || []).join('、') || '（无）';
  const typeLabel = FILE_TYPE_FILTER_OPTIONS.find((o) => o.value === rule.fileTypeFilter)?.label || '不限';
  const dateLabel = DATE_SUBFOLDER_OPTIONS.find((o) => o.value === rule.dateSubfolder)?.label || '不新建';
  return `「${kws}」→ ${rule.targetPath}（${typeLabel}，${dateLabel}）`;
}

/** 解析「记住：以后XX放到XX」 */
export function parseRememberCommand(message) {
  const text = message.trim();
  const m = text.match(/^记住[：:]\s*(.+)$/);
  if (!m) return null;
  const body = m[1].trim();

  const path = extractPathFromText(body);
  if (!path) return null;

  let fileTypeFilter = '';
  if (/图片|照片|截图/.test(body)) fileTypeFilter = 'image';
  else if (/视频/.test(body)) fileTypeFilter = 'video';
  else if (/安装包|exe|msi/.test(body)) fileTypeFilter = 'exe';
  else if (/文档|pdf|word/.test(body)) fileTypeFilter = 'document';
  else if (/压缩包|zip|rar|7z/.test(body)) fileTypeFilter = 'archive';

  let dateSubfolder = 'none';
  if (/今天日期|按天|每日|当天/.test(body)) dateSubfolder = 'day';
  else if (/按月份|每月|月份/.test(body)) dateSubfolder = 'month';

  const keywords = [];
  const kwMatch = body.match(/(?:含有|包含|带|含)[「"']?([^「"'\s，,放到]+)[」"']?/);
  if (kwMatch) keywords.push(kwMatch[1]);
  const nameMatch = body.match(/([\u4e00-\u9fff]{2,8})(?:的)?(?:文件|图片|素材)/);
  if (nameMatch) keywords.push(nameMatch[1]);
  keywords.push(...extractKeywordsFromText(body));
  keywords.push(...extractKeywordsFromPath(path));

  const triggerKeywords = normalizeKeywords(keywords);
  if (!triggerKeywords.length) {
    const fallback = path.split(/[/\\]/).pop();
    if (fallback && fallback.length >= 2) triggerKeywords.push(fallback);
  }

  return {
    triggerKeywords,
    fileTypeFilter,
    targetPath: stripDateSubfolder(path),
    dateSubfolder: dateSubfolder !== 'none' ? dateSubfolder : detectDateSubfolderFromPath(path),
  };
}

/** 解析「忘掉XX规则」 */
export function parseForgetCommand(message) {
  const text = message.trim();
  const m = text.match(/^(?:忘掉|忘记|删除|移除)\s*[「"']?(.+?)[」"']?\s*规则?$/);
  if (!m) return null;
  return m[1].trim();
}

export async function forgetRulesByKeyword(keyword) {
  await loadAiRules();
  const kw = keyword.trim().toLowerCase();
  if (!kw) return { success: false, error: '请说明要删除哪条规则' };
  const before = cachedRules.rules.length;
  cachedRules.rules = cachedRules.rules.filter((rule) => {
    const inKw = (rule.triggerKeywords || []).some((k) => k.toLowerCase().includes(kw) || kw.includes(k.toLowerCase()));
    const inPath = (rule.targetPath || '').toLowerCase().includes(kw);
    return !(inKw || inPath);
  });
  const removed = before - cachedRules.rules.length;
  await persist();
  if (!removed) return { success: false, error: `未找到与「${keyword}」相关的规则` };
  return { success: true, removed };
}

export function formatRulesForAi(rules) {
  if (!rules?.length) return '';
  return rules
    .filter((r) => r.enabled !== false)
    .slice(0, 20)
    .map((r) => `- ${formatRuleSummary(r)}（已用 ${r.useCount || 0} 次）`)
    .join('\n');
}
