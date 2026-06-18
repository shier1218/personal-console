import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  getDrives,
  listDirectory,
  detectInstallers,
  executeFileAction,
  resolveCurrentDir,
  executeBatchRename,
  executeMoveToFolder,
  executeTrash,
  copyPathsToClipboard,
  loadAppConfig,
  getQuickTargets,
  createFolder,
  joinPath,
  moveFile,
  getParentDir,
  suggestFolderName,
  parseRenameTarget,
  isContentEditCommand,
  executeRenameToNewName,
  looksLikeFilesystemPath,
  normalizePathInput,
} from '../services/fileService';
import { processFileCommand, isAiConfigured, editFileContent, classifyFilesForMove } from '../services/aiService';
import {
  parseFindFileIntent,
  findRecentFiles,
  resolveDestDir,
  formatRecentFileList,
} from '../services/recentFileService';
import {
  answerFollowUpFromHistory,
  formatOperationsForAi,
  recordMove,
  recordFind,
  recordRename,
} from '../services/fileOperationHistory';
import {
  parseRememberCommand,
  parseForgetCommand,
  forgetRulesByKeyword,
  addRule,
  findBestRule,
  buildRuleDraftFromMove,
  resolveRuleTargetPath,
  incrementUseCount,
  formatRuleSummary,
} from '../services/aiRulesService';
import QuickActionBar from '../components/file-assistant/QuickActionBar';
import ContextMenu from '../components/file-assistant/ContextMenu';
import BatchRenameDialog from '../components/file-assistant/BatchRenameDialog';
import NewFolderDialog from '../components/file-assistant/NewFolderDialog';
import SimilarFolderMoveDialog from '../components/file-assistant/SimilarFolderMoveDialog';
import ConfirmDialog from '../components/file-assistant/ConfirmDialog';
import MoveConfirmDialog from '../components/file-assistant/MoveConfirmDialog';
import FolderBrowserDialog from '../components/file-assistant/FolderBrowserDialog';
import AddFolderShortcutDialog from '../components/file-assistant/AddFolderShortcutDialog';
import ExternalDropDialog from '../components/file-assistant/ExternalDropDialog';
import FileStagingTray from '../components/file-assistant/FileStagingTray';
import FileEditPreviewDialog from '../components/file-assistant/FileEditPreviewDialog';
import AiClassifyDialog from '../components/file-assistant/AiClassifyDialog';
import {
  getFavoriteFolders,
  addFavoriteFolder,
  removeFavoriteFolder,
  getQuickAccessFolders,
  addQuickAccessFolder,
  removeQuickAccessFolder,
  resolveQuickAccessPath,
  isThisPcQuickAccess,
} from '../services/appConfigService';
import { getFileIcon, getTypeSortKey } from '../utils/fileIcons';
import { setFileDragData, getFileDragPaths, resolvePathsToFileItems } from '../utils/fileDrag';
import { useFileStaging } from '../hooks/useFileStaging';
import {
  addFilesToStaging,
  getCheckedStagingItems,
  markStagingCompleted,
  selectOnlyStagingItem,
  getStagingStats,
  updateStagingItemByPath,
} from '../services/fileStagingService';

const EDITABLE_EXTS = ['.txt', '.md', '.markdown', '.docx'];

function isEditableFile(file) {
  if (!file || file.isDirectory) return false;
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  return EDITABLE_EXTS.includes(ext);
}

function FolderTreeNode({
  node, depth, selectedPath, expandedPaths, onToggle, onSelect,
  dropTargetPath, onFolderDragOver, onFolderDrop, onFolderDragLeave,
}) {
  const isExpanded = expandedPaths.has(node.path);
  const isSelected = selectedPath === node.path;
  const isDropTarget = dropTargetPath === node.path && node.isDirectory;

  const handleClick = () => {
    onSelect(node.path);
    if (node.isDirectory) onToggle(node.path);
  };

  const handleDragOver = (e) => {
    if (!node.isDirectory) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    onFolderDragOver?.(node.path);
  };

  const handleDrop = (e) => {
    if (!node.isDirectory) return;
    e.preventDefault();
    e.stopPropagation();
    onFolderDrop?.(node.path, e);
  };

  return (
    <div>
      <button
        onClick={handleClick}
        onDragOver={handleDragOver}
        onDragLeave={() => onFolderDragLeave?.()}
        onDrop={handleDrop}
        className={`w-full flex items-center gap-1.5 px-2 py-1 text-sm rounded-md transition-colors ${
          isDropTarget ? 'bg-primary-100 ring-2 ring-primary-400' :
          isSelected ? 'bg-primary-50 text-primary-700' : 'text-gray-600 hover:bg-gray-50'
        }`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
      >
        {node.isDirectory ? (
          <svg className={`w-3.5 h-3.5 shrink-0 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
            fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" />
          </svg>
        ) : <span className="w-3.5" />}
        <span className="w-4 h-4 shrink-0 text-base leading-none flex items-center justify-center">
          {getFileIcon(node)}
        </span>
        <span className="truncate">{node.name}</span>
      </button>
      {node.isDirectory && isExpanded && node.children?.map((child) => (
        <FolderTreeNode key={child.path} node={child} depth={depth + 1}
          selectedPath={selectedPath} expandedPaths={expandedPaths}
          onToggle={onToggle} onSelect={onSelect}
          dropTargetPath={dropTargetPath}
          onFolderDragOver={onFolderDragOver}
          onFolderDrop={onFolderDrop}
          onFolderDragLeave={onFolderDragLeave} />
      ))}
    </div>
  );
}

function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function FileAssistant() {
  const [tree, setTree] = useState([]);
  const [selectedPath, setSelectedPath] = useState('');
  const [currentDir, setCurrentDir] = useState('');
  const [dirFiles, setDirFiles] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState(new Set());
  const [expandedPaths, setExpandedPaths] = useState(new Set());
  const [messages, setMessages] = useState([{
    role: 'assistant',
    content: '你好！我是文件助手，可以用中文告诉我你想做什么文件操作。\n\n例如：\n• "把下载文件夹里的 exe 文件移到快捷目标文件夹"\n• "昨天下载的图片在哪里"\n• "记住：以后黄总的图片放到 D:/素材/黄总"\n• "忘掉黄总规则"',
  }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [claudeReady, setClaudeReady] = useState(false);
  const [dropTargetPath, setDropTargetPath] = useState(null);
  const [dragOverExternal, setDragOverExternal] = useState(false);
  const [fileEditPreview, setFileEditPreview] = useState(null);
  const [externalAiState, setExternalAiState] = useState(null);
  const [paths, setPaths] = useState(null);
  const [quickTargets, setQuickTargets] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [quickAccess, setQuickAccess] = useState([]);
  const [canGoUp, setCanGoUp] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [shortcutDialog, setShortcutDialog] = useState(null);
  const [actionResult, setActionResult] = useState('');
  const [sortBy, setSortBy] = useState('mtime');
  const [sortDir, setSortDir] = useState('desc');
  const [pathInput, setPathInput] = useState('');
  const chatEndRef = useRef(null);
  const aiInputRef = useRef(null);
  const stagingItems = useFileStaging();

  const loadChildren = useCallback(async (dirPath) => {
    const entries = await listDirectory(dirPath);
    return entries.map((e) => ({ ...e, children: e.isDirectory ? [] : undefined }));
  }, []);

  const refreshDirFiles = useCallback(async (dir) => {
    if (!dir) return;
    const files = await listDirectory(dir);
    const withStats = await Promise.all(
      files.map(async (f) => {
        const stat = await window.electronAPI.stat(f.path);
        return { ...f, size: stat?.size, mtime: stat?.mtime };
      })
    );
    setDirFiles(withStats);
  }, []);

  const buildTree = useCallback(async () => {
    const drives = await getDrives();
    const nodes = [];
    for (const drive of drives) {
      const children = await loadChildren(drive.path);
      nodes.push({ ...drive, children });
    }
    setTree(nodes);
    if (drives.length > 0 && !selectedPath) {
      setSelectedPath(drives[0].path);
      setExpandedPaths(new Set([drives[0].path]));
    }
  }, [loadChildren, selectedPath]);

  useEffect(() => {
    buildTree();
    window.electronAPI.getPaths().then(setPaths);
    isAiConfigured().then(setClaudeReady);
    loadAppConfig().then(async () => {
      setQuickTargets(await getQuickTargets());
      setFavorites(await getFavoriteFolders());
      setQuickAccess(await getQuickAccessFolders());
    });
  }, [buildTree]);

  useEffect(() => {
    if (!currentDir) return;
    setPathInput(currentDir);
    window.electronAPI.dirname(currentDir).then((parent) => {
      const norm = currentDir.replace(/[/\\]+$/, '');
      const normParent = (parent || '').replace(/[/\\]+$/, '');
      setCanGoUp(!!parent && normParent !== norm);
    });
  }, [currentDir]);

  useEffect(() => {
    if (!selectedPath) return;
    resolveCurrentDir(selectedPath).then((dir) => {
      setCurrentDir(dir);
      refreshDirFiles(dir);
      setSelectedFiles(new Set());
    });
  }, [selectedPath, refreshDirFiles]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (paths?.downloadsDir) detectInstallers(paths.downloadsDir).then(setSuggestions);
  }, [paths]);

  const loadTreeChildren = async (dirPath) => {
    const children = await loadChildren(dirPath);
    const updateNode = (nodes) =>
      nodes.map((node) => {
        if (node.path === dirPath) return { ...node, children };
        if (node.children) return { ...node, children: updateNode(node.children) };
        return node;
      });
    setTree((prev) => updateNode(prev));
  };

  const handleToggle = async (dirPath) => {
    const newExpanded = new Set(expandedPaths);
    if (newExpanded.has(dirPath)) newExpanded.delete(dirPath);
    else { newExpanded.add(dirPath); await loadTreeChildren(dirPath); }
    setExpandedPaths(newExpanded);
  };

  const handleSelectPath = (path) => setSelectedPath(path);

  const navigateUp = async () => {
    if (!currentDir) return;
    const parent = await window.electronAPI.dirname(currentDir);
    if (parent && parent !== currentDir) setSelectedPath(parent);
  };

  const navigateToPath = async (rawPath) => {
    let path = normalizePathInput(rawPath);
    if (!path) return false;

    if (path.startsWith('~')) {
      const home = paths?.homeDir || (await window.electronAPI.getPaths()).homeDir;
      path = path.replace(/^~[\\/]?/, `${home}\\`);
    }

    const stat = await window.electronAPI.stat(path);
    if (stat?.error) {
      showResult(`⚠️ 路径不存在：${path}`);
      return false;
    }

    if (stat.isDirectory) {
      setSelectedPath(path);
      setExpandedPaths((prev) => new Set([...prev, path]));
      return true;
    }

    const parent = await window.electronAPI.dirname(path);
    setSelectedPath(parent);
    setSelectedFiles(new Set([path]));
    return true;
  };

  const handlePathSubmit = async () => {
    await navigateToPath(pathInput);
  };

  const handleRenameFiles = async (files, newBaseName) => {
    if (!files.length || !newBaseName) {
      showResult('⚠️ 请指定新文件名');
      return false;
    }

    const results = [];
    for (const file of files) {
      const result = await executeRenameToNewName(file, newBaseName);
      results.push({ file, result });
      if (result?.error) continue;
      if (result.dest) {
        updateStagingItemByPath(file.path, {
          path: result.dest,
          name: result.newName || result.dest.split(/[/\\]/).pop(),
        });
      }
    }

    const ok = results.filter((r) => !r.result?.error).length;
    const fail = results.filter((r) => r.result?.error);
    if (fail.length) {
      showResult(`⚠️ 重命名完成 ${ok} 个，失败 ${fail.length} 个：${fail.map((f) => f.result.error).join('; ')}`);
      return ok > 0;
    }

    const sample = results[0]?.result;
    const file = results[0]?.file;
    if (sample?.dest && file) {
      recordRename({
        oldName: file.name,
        newName: sample.newName || sample.dest.split(/[/\\]/).pop(),
        src: file.path,
        dest: sample.dest,
      });
    }
    showResult(`✅ 已重命名为「${sample?.newName || newBaseName}」`);
    await afterOperation();
    if (sample?.dest) {
      setSelectedFiles(new Set([sample.dest]));
      setPathInput(await getParentDir(sample.dest));
    }
    return true;
  };

  const handleFileDoubleClick = (file) => {
    if (file.isDirectory) setSelectedPath(file.path);
    else window.electronAPI.openPath(file.path);
  };

  const handleAddFavorite = async () => {
    setShortcutDialog({
      type: 'favorite',
      path: '',
      name: '',
    });
  };

  const handleRemoveFavorite = async (id) => {
    await removeFavoriteFolder(id);
    setFavorites(await getFavoriteFolders());
  };

  const handleQuickAccessClick = async (item) => {
    if (isThisPcQuickAccess(item)) {
      const drives = await getDrives();
      if (drives[0]) handleSelectPath(drives[0].path);
      return;
    }
    const targetPath = resolveQuickAccessPath(item, paths);
    if (targetPath) handleSelectPath(targetPath);
  };

  const handleAddQuickAccess = () => {
    setShortcutDialog({
      type: 'quickAccess',
      path: '',
      name: '',
    });
  };

  const handlePickShortcutPath = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (!dir) return;
    setShortcutDialog((prev) => ({
      ...prev,
      path: dir,
      name: prev.name || dir.split(/[/\\]/).pop() || '',
    }));
  };

  const handleConfirmShortcut = async ({ name, path }) => {
    if (shortcutDialog?.type === 'favorite') {
      await addFavoriteFolder({ name, path });
      setFavorites(await getFavoriteFolders());
      showResult('✅ 已添加收藏文件夹');
    } else {
      await addQuickAccessFolder({ name, path });
      setQuickAccess(await getQuickAccessFolders());
      showResult('✅ 已添加快捷访问');
    }
    setShortcutDialog(null);
  };

  const handleRemoveQuickAccess = async (id) => {
    await removeQuickAccessFolder(id);
    setQuickAccess(await getQuickAccessFolders());
  };

  const toggleFileSelect = (path) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedFiles.size === dirFiles.length) setSelectedFiles(new Set());
    else setSelectedFiles(new Set(dirFiles.map((f) => f.path)));
  };

  const getSelectedFileObjects = () => dirFiles.filter((f) => selectedFiles.has(f.path));

  const sortedFiles = useMemo(() => {
    const list = [...dirFiles];
    list.sort((a, b) => {
      if (sortBy === 'type') {
        const aFolder = a.isDirectory ? 0 : 1;
        const bFolder = b.isDirectory ? 0 : 1;
        if (aFolder !== bFolder) return aFolder - bFolder;
        const typeCmp = getTypeSortKey(a).localeCompare(getTypeSortKey(b), 'zh-CN');
        if (typeCmp !== 0) return sortDir === 'asc' ? typeCmp : -typeCmp;
        return a.name.localeCompare(b.name, 'zh-CN');
      }

      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.name.localeCompare(b.name, 'zh-CN');
      } else if (sortBy === 'size') {
        cmp = (a.size || 0) - (b.size || 0);
      } else {
        cmp = new Date(a.mtime || 0) - new Date(b.mtime || 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [dirFiles, sortBy, sortDir]);

  const applySort = (field) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      if (field === 'mtime') setSortDir('desc');
      else if (field === 'type') setSortDir('asc');
      else setSortDir('asc');
    }
  };

  const showResult = (text) => {
    setActionResult(text);
    setMessages((prev) => [...prev, { role: 'assistant', content: text }]);
    setTimeout(() => setActionResult(''), 5000);
  };

  const appendAssistant = (content, buttons) => {
    setMessages((prev) => [...prev, { role: 'assistant', content, buttons }]);
  };

  const offerLearnRule = ({ files = [], destPath, userMsg = '' }) => {
    if (!files.length || !destPath) return;
    const draft = buildRuleDraftFromMove({ files, destPath, userMsg });
    if (!draft.triggerKeywords.length || !draft.targetPath) return;
    const typeHint = draft.fileTypeFilter ? `（仅${draft.fileTypeFilter}）` : '';
    appendAssistant(
      `是否记住这个规则？下次遇到类似文件时，我会自动提示并帮你移动。\n\n触发词：${draft.triggerKeywords.join('、')}\n目标：${draft.targetPath}${typeHint}`,
      [
        { id: 'habit_remember', label: '记住', payload: { draft } },
        { id: 'habit_dismiss', label: '不用了' },
      ],
    );
  };

  const promptHabitExecute = async (files, rule) => {
    const destDir = await resolveRuleTargetPath(rule);
    appendAssistant(
      `根据你之前的习惯，这类文件应该放到：\n📁 ${destDir}\n\n匹配规则：${formatRuleSummary(rule)}\n\n是否直接执行？`,
      [
        { id: 'habit_execute', label: '直接执行', payload: { rule, files, destDir } },
        { id: 'habit_dismiss', label: '取消' },
      ],
    );
  };

  const checkHabitMatchForFiles = async (files) => {
    if (!files?.length) return;
    const rule = await findBestRule({ files });
    if (rule) await promptHabitExecute(files, rule);
  };

  const executeHabitMove = async ({ rule, files, destDir }) => {
    await createFolder(destDir);
    let ok = 0;
    for (const file of files) {
      const dest = await joinPath(destDir, file.name);
      const result = await moveFile(file.path, dest);
      if (!result?.error) {
        recordMove({ fileName: file.name, src: file.path, dest });
        ok += 1;
      }
    }
    await incrementUseCount(rule.id);
    await afterOperation();
    return ok;
  };

  const handleHabitButton = async (btn, messageIndex) => {
    setMessages((prev) => prev.map((msg, i) => (
      i === messageIndex ? { ...msg, buttons: undefined } : msg
    )));

    if (btn.id === 'habit_dismiss') return;

    if (btn.id === 'habit_remember') {
      const result = await addRule(btn.payload.draft);
      appendAssistant(result.success
        ? `✅ 已记住规则：${formatRuleSummary(result.rule)}`
        : `⚠️ ${result.error}`);
      return;
    }

    if (btn.id === 'habit_execute') {
      const { rule, files, destDir } = btn.payload;
      const ok = await executeHabitMove({ rule, files, destDir });
      appendAssistant(ok > 0
        ? `✅ 已按习惯规则移动 ${ok} 个文件到\n📁 ${destDir}`
        : '⚠️ 移动失败，请检查目标路径是否存在');
    }
  };

  const afterOperation = async () => {
    setSelectedFiles(new Set());
    await refreshDirFiles(currentDir);
    buildTree();
  };

  const handleQuickAction = async (actionId) => {
    const files = getSelectedFileObjects();
    if (!files.length) return;

    switch (actionId) {
      case 'move':
        setDialog({ type: 'move', files });
        break;
      case 'rename':
        setDialog({ type: 'rename', files });
        break;
      case 'newfolder':
        setDialog({ type: 'newfolder', files });
        break;
      case 'trash':
        setDialog({
          type: 'confirm',
          title: '🗑️ 移到回收站',
          message: `确定将以下 ${files.length} 个文件移到回收站吗？\n\n${files.map((f) => f.name).join('\n')}`,
          danger: true,
          confirmLabel: '移到回收站',
          onConfirm: async () => {
            const results = await executeTrash(files);
            const ok = results.filter((r) => r.success).length;
            const fail = results.filter((r) => r.error);
            showResult(fail.length
              ? `⚠️ 完成 ${ok} 个，失败 ${fail.length} 个：${fail.map((f) => f.file).join(', ')}`
              : `✅ 已将 ${ok} 个文件移到回收站`);
            setDialog(null);
            await afterOperation();
          },
        });
        break;
      case 'copypath':
        copyPathsToClipboard(files).then(() => {
          showResult(`✅ 已复制 ${files.length} 个文件路径到剪贴板`);
        });
        break;
      default:
        break;
    }
  };

  const handleContextMenu = (e, file) => {
    e.preventDefault();
    if (!selectedFiles.has(file.path)) setSelectedFiles(new Set([file.path]));
    setContextMenu({ x: e.clientX, y: e.clientY });
  };

  const handleRenameConfirm = async (renames) => {
    const results = await executeBatchRename(renames);
    const ok = results.filter((r) => r.success).length;
    const fail = results.filter((r) => r.error);
    showResult(fail.length
      ? `⚠️ 重命名完成 ${ok} 个，失败 ${fail.length} 个`
      : `✅ 已重命名 ${ok} 个文件`);
    setDialog(null);
    await afterOperation();
  };

  const handleMoveConfirm = async (results, targetDir) => {
    const files = dialog?.files || [];
    const ok = results.filter((r) => r.success).length;
    const fail = results.filter((r) => r.error);
    showResult(fail.length
      ? `⚠️ 移动完成 ${ok} 个，失败 ${fail.length} 个`
      : `✅ 已将 ${ok} 个文件移动到 ${targetDir}`);
    setDialog(null);
    await afterOperation();
    if (!fail.length && files.length) {
      offerLearnRule({ files, destPath: targetDir });
    }
  };

  const handleNewFolderConfirm = (folderName) => {
    const files = dialog.files;
    setDialog({
      type: 'similarMove',
      files,
      parentDir: currentDir,
      plannedFolderName: folderName,
    });
  };

  const handleSimilarMoveConfirm = async (results, targetDir) => {
    const movedFiles = dialog?.files || [];
    const ok = results.filter((r) => !r.error).length;
    const fail = results.filter((r) => r.error);
    showResult(fail.length
      ? `⚠️ 移动完成 ${ok} 个，失败 ${fail.length} 个`
      : `✅ 已将 ${ok} 个文件移动到 ${targetDir}`);
    setDialog(null);
    await afterOperation();
    if (!fail.length && movedFiles.length) {
      offerLearnRule({ files: movedFiles, destPath: targetDir });
    }
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: userMsg }]);
    setLoading(true);

    if (looksLikeFilesystemPath(userMsg)) {
      const ok = await navigateToPath(userMsg);
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: ok ? `✅ 已跳转到：${normalizePathInput(userMsg)}` : '⚠️ 无法跳转到该路径',
      }]);
      setLoading(false);
      return;
    }

    const rememberDraft = parseRememberCommand(userMsg);
    if (rememberDraft) {
      const result = await addRule(rememberDraft);
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: result.success
          ? `✅ 已记住规则：${formatRuleSummary(result.rule)}`
          : `⚠️ ${result.error || '无法保存规则，请检查关键词和目标路径'}`,
      }]);
      setLoading(false);
      return;
    }

    const forgetKeyword = parseForgetCommand(userMsg);
    if (forgetKeyword) {
      const result = await forgetRulesByKeyword(forgetKeyword);
      setMessages((prev) => [...prev, {
        role: 'assistant',
        content: result.success
          ? `✅ 已删除与「${forgetKeyword}」相关的 ${result.removed} 条规则`
          : `⚠️ ${result.error}`,
      }]);
      setLoading(false);
      return;
    }

    const stagedFiles = getStagedFilesForAi();
    const selected = stagedFiles.length ? stagedFiles : getSelectedFileObjects();
    const stagedIds = stagedFiles.map((f) => f.id);

    const renameTarget = parseRenameTarget(userMsg);
    if (renameTarget && selected.length > 0) {
      const renameFiles = selected.filter((f) => !f.isDirectory);
      if (!renameFiles.length) {
        setMessages((prev) => [...prev, { role: 'assistant', content: '⚠️ 请选择要重命名的文件' }]);
        setLoading(false);
        return;
      }
      const ok = await handleRenameFiles(renameFiles, renameTarget);
      if (ok && stagedIds.length) markStagingCompleted(stagedIds);
      setLoading(false);
      return;
    }

    const followUpAnswer = answerFollowUpFromHistory(userMsg);
    if (followUpAnswer) {
      setMessages((prev) => [...prev, { role: 'assistant', content: followUpAnswer }]);
      setLoading(false);
      return;
    }

    if (selected.length === 1 && isEditableFile(selected[0]) && isContentEditCommand(userMsg)) {
      const file = selected[0];
      const read = await window.electronAPI.readTextFile(file.path);
      if (!read?.success) {
        setMessages((prev) => [...prev, { role: 'assistant', content: `⚠️ ${read?.error || '无法读取文件'}` }]);
        setLoading(false);
        return;
      }
      const editResult = await editFileContent(read.text, userMsg, file.name);
      if (!editResult.success) {
        setMessages((prev) => [...prev, { role: 'assistant', content: `⚠️ ${editResult.error}` }]);
        setLoading(false);
        return;
      }
      const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
      const canSaveInPlace = ['.txt', '.md', '.markdown'].includes(ext);
      setFileEditPreview({
        file,
        stagedIds,
        original: read.text,
        modified: editResult.text,
        canSaveInPlace,
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: '已生成修改预览，请确认后保存。' }]);
      setLoading(false);
      return;
    }

    const habitRule = await findBestRule({ message: userMsg, files: selected });
    if (habitRule && selected.length > 0) {
      await promptHabitExecute(selected, habitRule);
      setLoading(false);
      return;
    }

    const findIntent = parseFindFileIntent(userMsg);
    if (findIntent) {
      let recentFiles = await findRecentFiles(paths, findIntent, currentDir || selectedPath);
      if (!recentFiles.length && findIntent.recency === 'very_recent') {
        recentFiles = await findRecentFiles(
          paths,
          { ...findIntent, recency: 'recent' },
          currentDir || selectedPath,
        );
      }
      if (!recentFiles.length) {
        const typeLabel = findIntent.fileCategory === 'image' ? '图片' : '文件';
        setMessages((prev) => [...prev, {
          role: 'assistant',
          content: `⚠️ 在下载、图片、桌面等常用目录未找到最近 24 小时内的${typeLabel}。\n可尝试拖入文件到待处理区，或提供更具体的文件名。`,
        }]);
        setLoading(false);
        return;
      }

      const best = recentFiles[0];
      let reply = '';

      if (findIntent.wantMove) {
        const destDir = resolveDestDir(findIntent.destKey, paths);
        if (!destDir) {
          setMessages((prev) => [...prev, { role: 'assistant', content: '⚠️ 无法确定目标文件夹' }]);
          setLoading(false);
          return;
        }
        const dest = await joinPath(destDir, best.name);
        const moveResult = await moveFile(best.path, dest);
        if (moveResult?.error) {
          reply = `❌ 找到文件但移动失败：${moveResult.error}\n📁 原路径：${best.path}`;
        } else {
          recordMove({ fileName: best.name, src: best.path, dest });
          reply = `✅ 已找到并移动到${findIntent.destLabel}：\n• ${best.name}\n📁 ${dest}\n🕐 原保存时间：${new Date(best.mtime).toLocaleString('zh-CN')}\n\n（原路径：${best.path}）`;
          await afterOperation();
          await navigateToPath(destDir);
          offerLearnRule({ files: [best], destPath: destDir, userMsg });
        }
      } else {
        recordFind({ fileName: best.name, path: best.path });
        reply = formatRecentFileList(recentFiles, findIntent);
      }

      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
      setLoading(false);
      return;
    }

    const result = await processFileCommand(userMsg, {
      ...paths,
      quickTargets,
      currentPath: currentDir || selectedPath,
      stagedFiles: selected.map((f) => ({ name: f.name, path: f.path })),
      chatHistory: [...messages, { role: 'user', content: userMsg }],
      operationHistory: formatOperationsForAi(),
    });

    if (!result.success) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `⚠️ ${result.error}` }]);
      setLoading(false);
      return;
    }

    let replyText = result.text.replace(/```json[\s\S]*?```/g, '').trim();

    if (result.actions?.length) {
      const actionResults = [];
      let lastSearchHits = [];
      const movedFiles = [];
      let lastMoveDest = '';
      for (const action of result.actions) {
        if (action.type === 'reply') { actionResults.push(action.message); continue; }
        if (action.type === 'navigate') {
          const ok = await navigateToPath(action.path || action.dirPath);
          actionResults.push(ok ? `✅ 已跳转到：${action.path || action.dirPath}` : '❌ 跳转失败：路径不存在');
          continue;
        }
        if (action.type === 'rename') {
          const execResult = await window.electronAPI.rename(action.src, action.dest);
          if (execResult?.error) actionResults.push(`❌ 重命名失败: ${execResult.error}`);
          else {
            actionResults.push(`✅ 已重命名为 ${action.dest.split(/[/\\]/).pop()}`);
            updateStagingItemByPath(action.src, {
              path: action.dest,
              name: action.dest.split(/[/\\]/).pop(),
            });
          }
          continue;
        }
        if (action.type === 'move' && !action.src && lastSearchHits.length) {
          action.src = lastSearchHits[0].path;
          if (!action.dest && action.destDir) {
            action.dest = await joinPath(action.destDir, lastSearchHits[0].name);
          }
        }
        const execResult = await executeFileAction(action);
        if (execResult?.error) actionResults.push(`❌ 操作失败: ${execResult.error}`);
        else if (action.type === 'search' && Array.isArray(execResult)) {
          lastSearchHits = execResult;
          if (execResult.length === 0) {
            actionResults.push('未找到匹配的文件。');
          } else {
            recordFind({ fileName: execResult[0].name, path: execResult[0].path });
            actionResults.push(formatRecentFileList(execResult.slice(0, 3), { fileCategory: 'any' }));
          }
        } else if (action.type === 'move' && !execResult?.error) {
          const fileName = action.src?.split(/[/\\]/).pop();
          recordMove({ fileName, src: action.src, dest: action.dest });
          movedFiles.push({ name: fileName, path: action.src });
          lastMoveDest = action.dest;
          actionResults.push(`✅ 已移动：${fileName}\n📂 原路径：${action.src}\n📂 现路径：${action.dest}`);
        } else actionResults.push('✅ 操作完成');
      }
      if (actionResults.length) replyText = replyText ? `${replyText}\n\n${actionResults.join('\n')}` : actionResults.join('\n');
      if (movedFiles.length && lastMoveDest) {
        const destDir = await getParentDir(lastMoveDest);
        offerLearnRule({ files: movedFiles, destPath: destDir || lastMoveDest, userMsg });
      }
      await refreshDirFiles(currentDir);
      buildTree();
    }

    if (stagedIds.length) {
      markStagingCompleted(stagedIds);
    }

    setMessages((prev) => [...prev, { role: 'assistant', content: replyText || '已处理您的请求。' }]);
    setLoading(false);
  };

  const executeSuggestionMove = async (suggestion, destPath) => {
    try {
      const finalPath = destPath || suggestion.suggestedPath;
      const parentDir = await getParentDir(finalPath);
      const mk = await createFolder(parentDir);
      if (mk?.error) throw new Error(mk.error);
      const result = await moveFile(suggestion.file.path, finalPath);
      if (result?.error) throw new Error(result.error);
      setSuggestions((prev) => prev.filter((s) => s.file.path !== suggestion.file.path));
      showResult('✅ 移动成功');
      offerLearnRule({ files: [suggestion.file], destPath: parentDir });
      if (paths?.downloadsDir) {
        setSuggestions(await detectInstallers(paths.downloadsDir));
      }
      await afterOperation();
    } catch (err) {
      showResult(`⚠️ 移动失败：${err.message}`);
    }
  };

  const handleApplySuggestion = (suggestion) => {
    setDialog({ type: 'moveConfirm', suggestion });
  };

  const resolveDroppedPaths = async (dataTransfer) => {
    const items = [];
    if (dataTransfer.files?.length) {
      for (const file of dataTransfer.files) {
        const filePath = await window.electronAPI.getPathForFile(file);
        if (filePath && !filePath.error) {
          const stat = await window.electronAPI.stat(filePath);
          if (stat && !stat.error && !stat.isDirectory) {
            items.push({
              name: file.name || filePath.split(/[/\\]/).pop(),
              path: filePath,
              isDirectory: false,
              size: stat.size,
            });
          }
        }
      }
    }
    if (!items.length) {
      const paths = getFileDragPaths(dataTransfer);
      if (paths.length) {
        return resolvePathsToFileItems(paths);
      }
    }
    return items;
  };

  const handlePastePathsToStaging = async (text) => {
    const lines = text.split(/\r?\n/).map((l) => normalizePathInput(l)).filter(Boolean);
    const paths = lines.filter((line) => looksLikeFilesystemPath(line));
    if (!paths.length) return false;
    const files = await resolvePathsToFileItems(paths);
    if (!files.length) {
      showResult('⚠️ 未找到有效文件路径');
      return false;
    }
    addFilesToStaging(files);
    showResult(`✅ 已添加 ${files.length} 个文件到待处理区`);
    await checkHabitMatchForFiles(files);
    return true;
  };

  const handleExternalDragOver = (e) => {
    e.preventDefault();
    const isInternal = getFileDragPaths(e.dataTransfer).length > 0
      || e.dataTransfer.types?.includes('application/x-console-file-path');
    e.dataTransfer.dropEffect = isInternal ? 'move' : 'copy';
    setDragOverExternal(true);
  };

  const handleExternalDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setDragOverExternal(false);
  };

  const handleExternalDrop = async (e) => {
    e.preventDefault();
    setDragOverExternal(false);
    const files = await resolveDroppedPaths(e.dataTransfer);
    if (files.length) {
      addFilesToStaging(files);
      await checkHabitMatchForFiles(files);
    }
  };

  const handleProcessStagingSingle = (id) => {
    selectOnlyStagingItem(id);
    aiInputRef.current?.focus();
  };

  const getStagedFilesForAi = () => {
    const checked = getCheckedStagingItems();
    if (checked.length) {
      return checked.map((item) => ({
        id: item.id,
        name: item.name,
        path: item.path,
        size: item.size,
        isDirectory: false,
      }));
    }
    return [];
  };

  const handleInternalDragStart = (e, file) => {
    if (file.isDirectory) return;
    e.stopPropagation();
    const paths = selectedFiles.has(file.path) && selectedFiles.size > 1
      ? [...selectedFiles]
      : [file.path];
    setFileDragData(e.dataTransfer, paths);
  };

  const handleFolderDrop = async (folderPath, e) => {
    setDropTargetPath(null);
    const files = await resolveDroppedPaths(e.dataTransfer);
    if (!files.length) return;
    const file = files[0];
    setDialog({
      type: 'confirm',
      title: '确认移动',
      message: `将「${file.name}」移动到\n${folderPath}？`,
      confirmLabel: '确认移动',
      onConfirm: async () => {
        setDialog(null);
        const dest = await joinPath(folderPath, file.name);
        const result = await moveFile(file.path, dest);
        if (!result?.error) {
          recordMove({ fileName: file.name, src: file.path, dest });
          offerLearnRule({ files: [file], destPath: folderPath });
        }
        showResult(result?.error ? `⚠️ 移动失败：${result.error}` : `✅ 已移动到 ${folderPath}`);
        await afterOperation();
      },
    });
  };

  const handleExternalMoveToTarget = async (target) => {
    const files = dialog.files;
    setDialog(null);
    for (const file of files) {
      const dest = await joinPath(target.path, file.name);
      await createFolder(target.path);
      const result = await moveFile(file.path, dest);
      if (!result?.error) {
        recordMove({ fileName: file.name, src: file.path, dest });
      }
    }
    showResult(`✅ 已将 ${files.length} 个文件移动到 ${target.name}`);
    await afterOperation();
    offerLearnRule({ files, destPath: target.path });
  };

  const startExternalAiClassify = async (target) => {
    const files = dialog.files;
    setDialog(null);
    setExternalAiState({ loading: true, target, suggestions: [], files, error: null });
    const result = await classifyFilesForMove(files.map((f) => f.name), target.name);
    if (!result.success) {
      const fallback = files.map((f) => ({
        filename: f.name,
        subfolder: suggestFolderName(f.name),
        reason: '本地规则识别（AI 不可用）',
      }));
      setExternalAiState({ loading: false, target, suggestions: fallback, files, error: result.error });
      return;
    }
    setExternalAiState({ loading: false, target, suggestions: result.items, files, error: null });
  };

  const executeExternalAiMoves = async (moves) => {
    const { files, target } = externalAiState;
    let lastDest = target.path;
    for (const { file, destDir } of moves) {
      await createFolder(destDir);
      const src = files.find((f) => f.name === file.name);
      if (!src) continue;
      const dest = await joinPath(destDir, file.name);
      const result = await moveFile(src.path, dest);
      if (!result?.error) {
        recordMove({ fileName: file.name, src: src.path, dest });
        lastDest = destDir;
      }
    }
    setExternalAiState(null);
    showResult(`✅ 已智能归类 ${moves.length} 个文件到 ${target.name}`);
    await afterOperation();
    offerLearnRule({ files, destPath: lastDest });
  };

  const handleFileEditSave = async (filePath, content, canSaveInPlace) => {
    let savePath = filePath;
    if (!canSaveInPlace) {
      savePath = filePath.replace(/\.docx$/i, '.edited.txt');
    }
    const result = await window.electronAPI.writeTextFile(savePath, content);
    if (result?.error) {
      showResult(`⚠️ 保存失败：${result.error}`);
      return;
    }
    if (fileEditPreview?.stagedIds?.length) {
      markStagingCompleted(fileEditPreview.stagedIds);
    }
    setFileEditPreview(null);
    showResult(canSaveInPlace ? '✅ 文件已保存' : `✅ 已另存为 ${savePath.split(/[/\\]/).pop()}`);
    await afterOperation();
  };

  return (
    <div className="flex h-full">
      {/* 左：文件夹树 */}
      <div className="w-52 border-r border-gray-100 bg-white flex flex-col shrink-0">
        <div className="px-3 py-2.5 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-700">文件夹</h2>
          <button onClick={buildTree} className="btn-ghost text-xs">刷新</button>
        </div>
        <div className="flex-1 overflow-y-auto py-1">
          <div className="px-2 py-2 border-b border-gray-100">
            <div className="flex items-center justify-between px-2 mb-1">
              <p className="text-[11px] text-gray-400">快捷访问</p>
              <button onClick={handleAddQuickAccess} className="text-[11px] text-primary-600 hover:underline">+ 添加</button>
            </div>
            {quickAccess.length === 0 ? (
              <p className="px-2 text-[11px] text-gray-300">暂无快捷访问</p>
            ) : (
              <div className="space-y-1">
                {quickAccess.map((item) => (
                  <div key={item.id} className="flex items-center gap-1 px-1">
                    <button
                      onClick={() => handleQuickAccessClick(item)}
                      className="flex-1 text-left px-1.5 py-1 rounded text-xs text-gray-600 hover:bg-gray-50 truncate"
                      title={resolveQuickAccessPath(item, paths) || item.name}
                    >
                      {item.name}
                    </button>
                    <button
                      onClick={() => handleRemoveQuickAccess(item.id)}
                      className="text-[11px] text-red-400 hover:text-red-500 px-1 shrink-0"
                      title="移除"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="px-2 py-2 border-b border-gray-100">
            <div className="flex items-center justify-between px-2 mb-1">
              <p className="text-[11px] text-gray-400">我的收藏</p>
              <button onClick={handleAddFavorite} className="text-[11px] text-primary-600 hover:underline">+ 添加收藏</button>
            </div>
            {favorites.length === 0 ? (
              <p className="px-2 text-[11px] text-gray-300">暂无收藏</p>
            ) : (
              <div className="space-y-1">
                {favorites.map((fav) => (
                  <div key={fav.id} className="flex items-center gap-1 px-1">
                    <button
                      onClick={() => handleSelectPath(fav.path)}
                      className="flex-1 text-left px-1.5 py-1 rounded text-xs text-gray-600 hover:bg-gray-50 truncate"
                      title={fav.path}
                    >
                      {fav.name}
                    </button>
                    <button
                      onClick={() => handleRemoveFavorite(fav.id)}
                      className="text-[11px] text-red-400 hover:text-red-500 px-1"
                      title="取消固定"
                    >
                      取消固定
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {tree.map((node) => (
            <FolderTreeNode key={node.path} node={node} depth={0}
              selectedPath={selectedPath} expandedPaths={expandedPaths}
              onToggle={handleToggle} onSelect={handleSelectPath}
              dropTargetPath={dropTargetPath}
              onFolderDragOver={setDropTargetPath}
              onFolderDrop={handleFolderDrop}
              onFolderDragLeave={() => setDropTargetPath(null)} />
          ))}
        </div>
      </div>

      {/* 中：文件列表 + 快捷操作 */}
      <div
        className={`flex-1 flex flex-col min-w-0 border-r border-gray-100 relative ${dragOverExternal ? 'ring-2 ring-inset ring-primary-400 bg-primary-50/20' : ''}`}
        onDragOver={handleExternalDragOver}
        onDragLeave={handleExternalDragLeave}
        onDrop={handleExternalDrop}
      >
        <div className="px-4 py-2.5 border-b border-gray-100 bg-white flex items-center gap-2">
          <button
            onClick={navigateUp}
            disabled={!canGoUp}
            className="btn-ghost text-xs px-2 py-1 shrink-0 disabled:opacity-30"
            title="返回上一级"
          >
            ↑ 上级
          </button>
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <h2 className="text-sm font-semibold text-gray-700 shrink-0">文件列表</h2>
            <input
              className="input-field text-xs py-1.5 min-w-0 flex-1 font-mono"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handlePathSubmit();
                }
              }}
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                if (looksLikeFilesystemPath(text)) {
                  e.preventDefault();
                  const normalized = normalizePathInput(text);
                  setPathInput(normalized);
                  navigateToPath(normalized);
                }
              }}
              placeholder="粘贴或输入路径后按 Enter 跳转"
              spellCheck={false}
              title="支持粘贴文件/文件夹路径后按 Enter 跳转"
            />
            <button onClick={handlePathSubmit} className="btn-secondary text-xs px-2 py-1 shrink-0">
              跳转
            </button>
          </div>
        </div>
        <div className="px-4 py-2 border-b border-gray-100 bg-white flex items-center gap-2 text-xs">
          <span className="text-gray-400">排序：</span>
          <button onClick={() => applySort('name')} className={`btn-ghost text-xs ${sortBy === 'name' ? 'text-primary-600' : ''}`}>
            名称 {sortBy === 'name' ? (sortDir === 'asc' ? 'A-Z' : 'Z-A') : ''}
          </button>
          <button onClick={() => applySort('size')} className={`btn-ghost text-xs ${sortBy === 'size' ? 'text-primary-600' : ''}`}>
            大小 {sortBy === 'size' ? (sortDir === 'asc' ? '小→大' : '大→小') : ''}
          </button>
          <button onClick={() => applySort('mtime')} className={`btn-ghost text-xs ${sortBy === 'mtime' ? 'text-primary-600' : ''}`}>
            修改时间 {sortBy === 'mtime' ? (sortDir === 'asc' ? '最旧在前' : '最新在前') : ''}
          </button>
          <button onClick={() => applySort('type')} className={`btn-ghost text-xs ${sortBy === 'type' ? 'text-primary-600' : ''}`}>
            类型 {sortBy === 'type' ? (sortDir === 'asc' ? 'A-Z' : 'Z-A') : ''}
          </button>
        </div>

        {dragOverExternal && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-primary-50/80 pointer-events-none">
            <p className="text-primary-700 font-medium text-sm">松开以添加到待处理区</p>
          </div>
        )}

        <QuickActionBar
          selectedCount={selectedFiles.size}
          onAction={handleQuickAction}
          onClear={() => setSelectedFiles(new Set())}
        />

        {actionResult && (
          <div className="px-4 py-2 bg-green-50 text-green-700 text-sm border-b border-green-100">
            {actionResult}
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {dirFiles.length === 0 ? (
            <div className="text-center py-16 text-gray-400 text-sm">此文件夹为空</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 sticky top-0">
                <tr>
                  <th className="w-8 px-3 py-2">
                    <input type="checkbox"
                      checked={selectedFiles.size === dirFiles.length && dirFiles.length > 0}
                      onChange={toggleSelectAll} />
                  </th>
                  <th className="text-left px-2 py-2 text-gray-500 font-medium">名称</th>
                  <th className="text-right px-3 py-2 text-gray-500 font-medium w-20">大小</th>
                </tr>
              </thead>
              <tbody>
                {sortedFiles.map((file) => (
                  <tr
                    key={file.path}
                    draggable={!file.isDirectory}
                    onDragStart={(e) => handleInternalDragStart(e, file)}
                    onDragOver={(e) => {
                      if (!file.isDirectory) e.preventDefault();
                    }}
                    onDoubleClick={() => handleFileDoubleClick(file)}
                    onContextMenu={(e) => handleContextMenu(e, file)}
                    className={`border-t border-gray-50 cursor-pointer transition-colors ${
                      selectedFiles.has(file.path) ? 'bg-primary-50' : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()} onDragStart={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selectedFiles.has(file.path)}
                        onChange={() => toggleFileSelect(file.path)}
                        draggable={false} />
                    </td>
                    <td className="px-2 py-2 select-none">
                      <div className="flex items-center gap-2">
                        <span className="w-5 shrink-0 text-base leading-none flex items-center justify-center" title={file.isDirectory ? '文件夹' : '文件'}>
                          {getFileIcon(file)}
                        </span>
                        <span className="truncate text-gray-700">{file.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right text-xs text-gray-400">
                      {file.isDirectory ? '' : formatSize(file.size)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* 右：暂存区 + AI 对话 */}
      <div className="w-96 flex flex-col shrink-0 bg-surface-50">
        <FileStagingTray
          onProcessSingle={handleProcessStagingSingle}
          onDropFiles={{ items: stagingItems, resolve: resolveDroppedPaths }}
          onPastePaths={handlePastePathsToStaging}
        />

        <div className="px-4 py-3 border-b border-gray-100 bg-white shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-gray-800">AI 文件助手</h2>
              <p className="text-xs text-gray-500">中文描述，自动执行</p>
            </div>
            <span className={`tag text-xs ${claudeReady ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
              {claudeReady ? 'AI 已配置' : 'AI 未配置'}
            </span>
          </div>
        </div>

        {getSelectedFileObjects().length === 1 && isEditableFile(getSelectedFileObjects()[0]) && !getCheckedStagingItems().length && (
          <div className="px-4 py-2 bg-blue-50 border-b border-blue-100 text-xs text-blue-800">
            已选中可编辑文件，输入中文描述即可 AI 修改内容
          </div>
        )}

        {suggestions.length > 0 && (
          <div className="px-4 py-2 bg-amber-50 border-b border-amber-100">
            <p className="text-xs font-medium text-amber-800 mb-1.5">✨ 安装包智能归类建议</p>
            {suggestions.slice(0, 3).map((s) => (
              <div key={s.file.path} className="flex items-center justify-between bg-white rounded px-2 py-1.5 text-xs mb-1">
                <div className="truncate flex-1 mr-2">
                  <span className="font-medium">{s.file.name}</span>
                  <span className="text-gray-400 ml-1">→ {s.target.name}/{s.subfolder}</span>
                </div>
                <button onClick={() => handleApplySuggestion(s)} className="btn-primary text-xs px-2 py-0.5 shrink-0">移动</button>
              </div>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-0">
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[90%] rounded-xl px-3 py-2 text-xs whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-primary-600 text-white'
                  : 'bg-white border border-gray-100 text-gray-700'
              }`}>
                {msg.content}
                {msg.buttons?.length > 0 && (
                  <div className="flex gap-2 mt-2 pt-2 border-t border-gray-100">
                    {msg.buttons.map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleHabitButton(btn, i)}
                        className={btn.id === 'habit_dismiss'
                          ? 'btn-secondary text-xs px-2 py-1'
                          : 'btn-primary text-xs px-2 py-1'}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-white border border-gray-100 rounded-xl px-3 py-2 text-xs text-gray-400">
                思考中...
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="px-4 py-3 border-t border-gray-100 bg-white shrink-0">
          {getStagingStats().checked > 0 && (
            <p className="text-[11px] text-primary-600 mb-2">
              当前处理：已选中 {getStagingStats().checked} 个文件
            </p>
          )}
          <textarea
            ref={aiInputRef}
            className="input-field resize-none text-sm mb-2"
            rows={3}
            placeholder={
              getStagingStats().checked > 0
                ? '输入指令，将针对暂存区已选文件执行…'
                : '输入中文指令，如：把下载文件夹里的安装包移到快捷目标...'
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
            }}
            disabled={loading}
          />
          <button onClick={handleSend} disabled={loading || !input.trim()}
            className="btn-primary w-full text-sm py-2">
            {loading ? '执行中...' : '发送指令'}
          </button>
        </div>
      </div>

      {/* 右键菜单 */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onAction={handleQuickAction}
          onClose={() => setContextMenu(null)}
        />
      )}

      {/* 对话框 */}
      {dialog?.type === 'move' && (
        <FolderBrowserDialog
          files={dialog.files}
          initialDir={currentDir}
          onConfirm={handleMoveConfirm}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'rename' && (
        <BatchRenameDialog
          files={dialog.files}
          currentDir={currentDir}
          onConfirm={handleRenameConfirm}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'newfolder' && (
        <NewFolderDialog
          files={dialog.files}
          onConfirm={handleNewFolderConfirm}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'similarMove' && (
        <SimilarFolderMoveDialog
          files={dialog.files}
          parentDir={dialog.parentDir}
          plannedFolderName={dialog.plannedFolderName}
          onConfirm={handleSimilarMoveConfirm}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'moveConfirm' && dialog.suggestion?.subfolder && (
        <SimilarFolderMoveDialog
          files={[dialog.suggestion.file]}
          parentDir={dialog.suggestion.target.path}
          plannedFolderName={dialog.suggestion.subfolder}
          onConfirm={async (results, targetDir) => {
            const suggestion = dialog.suggestion;
            setDialog(null);
            const ok = results.filter((r) => !r.error).length;
            if (ok > 0) {
              setSuggestions((prev) => prev.filter((s) => s.file.path !== suggestion.file.path));
              showResult('✅ 移动成功');
              offerLearnRule({ files: [suggestion.file], destPath: targetDir });
              if (paths?.downloadsDir) {
                setSuggestions(await detectInstallers(paths.downloadsDir));
              }
              await afterOperation();
            } else {
              showResult('⚠️ 移动失败');
            }
          }}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'moveConfirm' && !dialog.suggestion?.subfolder && (
        <MoveConfirmDialog
          fileName={dialog.suggestion.file.name}
          sourcePath={dialog.suggestion.file.path}
          destPath={dialog.suggestion.suggestedPath}
          onConfirm={async (destPath) => {
            const suggestion = dialog.suggestion;
            setDialog(null);
            await executeSuggestionMove(suggestion, destPath);
          }}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'confirm' && (
        <ConfirmDialog
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirmLabel}
          danger={dialog.danger}
          onConfirm={dialog.onConfirm}
          onCancel={() => setDialog(null)}
        />
      )}
      {shortcutDialog && (
        <AddFolderShortcutDialog
          key={`${shortcutDialog.type}-${shortcutDialog.path}`}
          title={shortcutDialog.type === 'favorite' ? '添加收藏文件夹' : '添加快捷访问'}
          path={shortcutDialog.path}
          defaultName={shortcutDialog.name}
          onPickPath={handlePickShortcutPath}
          onConfirm={handleConfirmShortcut}
          onCancel={() => setShortcutDialog(null)}
        />
      )}
      {dialog?.type === 'externalDrop' && (
        <ExternalDropDialog
          files={dialog.files}
          quickTargets={quickTargets}
          onMoveToTarget={handleExternalMoveToTarget}
          onAiClassify={startExternalAiClassify}
          onMoveToCustom={() => {
            const files = dialog.files;
            setDialog({ type: 'move', files });
          }}
          onCancel={() => setDialog(null)}
        />
      )}
      {fileEditPreview && (
        <FileEditPreviewDialog
          fileName={fileEditPreview.file.name}
          filePath={fileEditPreview.file.path}
          original={fileEditPreview.original}
          modified={fileEditPreview.modified}
          canSaveInPlace={fileEditPreview.canSaveInPlace}
          onConfirm={handleFileEditSave}
          onCancel={() => setFileEditPreview(null)}
        />
      )}
      {externalAiState && (
        <AiClassifyDialog
          files={externalAiState.files}
          targetDir={externalAiState.target.path}
          targetName={externalAiState.target.name}
          suggestions={externalAiState.suggestions}
          loading={externalAiState.loading}
          error={externalAiState.error}
          onConfirm={executeExternalAiMoves}
          onCancel={() => setExternalAiState(null)}
        />
      )}
    </div>
  );
}
