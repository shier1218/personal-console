import React, { useState, useEffect } from 'react';
import { listDirectory, createFolder, joinPath, moveFile, suggestFolderName } from '../../services/fileService';
import { getQuickTargets, findQuickTargetForPath } from '../../services/appConfigService';
import { classifyFilesForMove } from '../../services/aiService';
import { findSimilarFolders } from '../../utils/folderSimilarity';
import AiClassifyDialog from './AiClassifyDialog';

function PathEditor({ pathInput, pathError, loading, onPathChange, onNavigate, onPickFolder }) {
  return (
    <div className="px-5 py-3 border-b border-gray-100 bg-primary-50/30 shrink-0">
      <label className="block text-xs font-medium text-gray-600 mb-1.5">目标路径（可手动输入、浏览或点击下方文件夹）</label>
      <div className="flex gap-2">
        <input
          className={`input-field text-sm flex-1 font-mono ${pathError ? 'border-red-300' : ''}`}
          value={pathInput}
          onChange={(e) => onPathChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate()}
          placeholder="例如 D:\Documents\项目资料"
          disabled={loading}
        />
        <button type="button" onClick={onPickFolder} className="btn-secondary text-xs px-3 shrink-0" disabled={loading}>
          浏览
        </button>
        <button type="button" onClick={onNavigate} className="btn-ghost text-xs px-3 shrink-0" disabled={loading}>
          前往
        </button>
      </div>
      {pathError && <p className="text-xs text-red-500 mt-1.5">{pathError}</p>}
    </div>
  );
}

export default function FolderBrowserDialog({
  title = '📂 移动文件',
  files = [],
  initialDir,
  onConfirm,
  onCancel,
}) {
  const [browseDir, setBrowseDir] = useState('');
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [quickTargets, setQuickTargets] = useState([]);
  const [systemPaths, setSystemPaths] = useState(null);
  const [canGoUp, setCanGoUp] = useState(false);
  const [activeQuickTarget, setActiveQuickTarget] = useState(null);
  const [pathInput, setPathInput] = useState('');
  const [pathError, setPathError] = useState('');

  const [aiState, setAiState] = useState(null);
  const [similarCreatePrompt, setSimilarCreatePrompt] = useState(null);

  const loadEntries = async (dir) => {
    if (!dir) return;
    setLoading(true);
    const items = await listDirectory(dir);
    setEntries(items.filter((e) => e.isDirectory));
    setLoading(false);
  };

  useEffect(() => {
    async function init() {
      const paths = await window.electronAPI.getPaths();
      const targets = await getQuickTargets();
      setSystemPaths(paths);
      setQuickTargets(targets);

      const startDir = initialDir || paths.homeDir;
      setBrowseDir(startDir);
      setPathInput(startDir);
      await loadEntries(startDir);
      await updateCanGoUp(startDir);
    }
    init();
  }, [initialDir]);

  const updateCanGoUp = async (dir) => {
    const parent = await window.electronAPI.dirname(dir);
    const normalized = dir.replace(/[/\\]+$/, '');
    const normalizedParent = (parent || '').replace(/[/\\]+$/, '');
    setCanGoUp(!!parent && normalizedParent !== normalized);
  };

  const navigateTo = async (dir, quickTarget = null) => {
    setBrowseDir(dir);
    setPathInput(dir);
    setPathError('');
    setActiveQuickTarget(quickTarget);
    await loadEntries(dir);
    await updateCanGoUp(dir);
  };

  const validateAndNavigate = async (dir) => {
    const trimmed = (dir || '').trim();
    if (!trimmed) {
      setPathError('请输入目标路径');
      return null;
    }
    const stat = await window.electronAPI.stat(trimmed);
    if (stat?.error || !stat?.isDirectory) {
      setPathError(stat?.error ? `路径无效：${stat.error}` : '路径不存在或不是文件夹');
      return null;
    }
    const resolved = stat.path || trimmed;
    const matched = findQuickTargetForPath(quickTargets, resolved);
    await navigateTo(resolved, matched);
    return resolved;
  };

  const pickFolder = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (!dir) return;
    await validateAndNavigate(dir);
  };

  const selectQuickTarget = (target) => {
    navigateTo(target.path, target);
  };

  const goUp = async () => {
    const parent = await window.electronAPI.dirname(browseDir);
    if (parent && parent !== browseDir) {
      const matched = findQuickTargetForPath(quickTargets, parent);
      await navigateTo(parent, matched);
    }
  };

  const doCreateFolder = async (name) => {
    const newPath = await joinPath(browseDir, name);
    await createFolder(newPath);
    setNewFolderName('');
    setShowNewFolder(false);
    setSimilarCreatePrompt(null);
    await loadEntries(browseDir);
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;

    const similar = await findSimilarFolders(browseDir, name, listDirectory);
    if (similar.length > 0) {
      setSimilarCreatePrompt({ name, similar });
      return;
    }
    await doCreateFolder(name);
  };

  const getAiTarget = () => {
    if (activeQuickTarget?.aiClassify) return activeQuickTarget;
    return findQuickTargetForPath(quickTargets, browseDir);
  };

  const executeDirectMove = async (targetDir) => {
    setLoading(true);
    const results = [];
    for (const file of files) {
      const dest = await joinPath(targetDir, file.name);
      const result = await moveFile(file.path, dest);
      results.push({ file: file.name, dest, ...result });
    }
    setLoading(false);
    onConfirm(results, targetDir);
  };

  const executeAiMoves = async (moves) => {
    setLoading(true);
    const results = [];
    for (const { file, destDir } of moves) {
      await createFolder(destDir);
      const dest = await joinPath(destDir, file.name);
      const result = await moveFile(file.path, dest);
      results.push({ file: file.name, dest, ...result });
    }
    setLoading(false);
    setAiState(null);
    onConfirm(results, moves[0]?.destDir || browseDir);
  };

  const startAiClassify = async (target) => {
    setAiState({ loading: true, target, suggestions: [], error: null });

    const result = await classifyFilesForMove(
      files.map((f) => f.name),
      target.name
    );

    if (!result.success) {
      const fallback = files.map((f) => ({
        filename: f.name,
        subfolder: suggestFolderName(f.name),
        reason: '本地规则识别（AI 不可用）',
      }));
      setAiState({ loading: false, target, suggestions: fallback, error: result.error });
      return;
    }

    setAiState({ loading: false, target, suggestions: result.items, error: null });
  };

  const handleConfirm = async () => {
    if (!files.length) return;

    const targetDir = await validateAndNavigate(pathInput);
    if (!targetDir) return;

    const aiTarget = findQuickTargetForPath(quickTargets, targetDir);
    if (aiTarget?.aiClassify && targetDir.replace(/[/\\]+$/, '') === aiTarget.path.replace(/[/\\]+$/, '')) {
      await startAiClassify(aiTarget);
      return;
    }

    await executeDirectMove(targetDir);
  };

  const aiEnabled = getAiTarget()?.aiClassify
    && browseDir.replace(/[/\\]+$/, '') === getAiTarget().path.replace(/[/\\]+$/, '');

  return (
    <>
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
        <div className="card w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 shrink-0">
            <h3 className="text-lg font-semibold text-gray-800">{title}</h3>
            <p className="text-sm text-gray-500 mt-0.5">移动 {files.length} 个文件到目标位置</p>
          </div>

          <PathEditor
            pathInput={pathInput}
            pathError={pathError}
            loading={loading}
            onPathChange={(value) => {
              setPathInput(value);
              setPathError('');
            }}
            onNavigate={() => validateAndNavigate(pathInput)}
            onPickFolder={pickFolder}
          />

          {quickTargets.length > 0 && (
            <div className="px-5 py-3 border-b border-gray-100 shrink-0">
              <p className="text-xs font-medium text-gray-500 mb-2">快捷目标</p>
              <div className="flex flex-wrap gap-2">
                {quickTargets.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => selectQuickTarget(t)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                      activeQuickTarget?.id === t.id
                        ? 'bg-primary-600 text-white border-primary-600'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-primary-300'
                    }`}
                    title={t.path}
                  >
                    {t.name}
                    {t.aiClassify && <span className="ml-1 text-xs opacity-75">✨</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-1 min-h-0 overflow-hidden">
            <div className="w-40 border-r border-gray-100 bg-gray-50/50 overflow-y-auto py-2 shrink-0">
              <p className="px-3 py-1 text-xs font-medium text-gray-400">系统位置</p>
              {systemPaths && [
                { id: 'desktop', name: '🖥️ 桌面', path: systemPaths.desktopDir },
                { id: 'downloads', name: '⬇️ 下载', path: systemPaths.downloadsDir },
                { id: 'documents', name: '📄 文档', path: systemPaths.documentsDir },
                { id: 'pictures', name: '🖼️ 图片', path: systemPaths.picturesDir },
                { id: 'home', name: '🏠 主目录', path: systemPaths.homeDir },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => navigateTo(s.path, null)}
                  className={`w-full text-left px-3 py-2 text-sm truncate transition-colors ${
                    browseDir.replace(/[/\\]+$/, '') === s.path.replace(/[/\\]+$/, '')
                      ? 'bg-primary-50 text-primary-700 font-medium'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                  title={s.path}
                >
                  {s.name}
                </button>
              ))}
            </div>

            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              <div className="px-3 py-2 border-b border-gray-100 flex items-center gap-2 shrink-0">
                <button onClick={goUp} disabled={!canGoUp} className="btn-ghost text-xs px-2 py-1 disabled:opacity-30">
                  ↑ 上级
                </button>
                <button onClick={() => setShowNewFolder(!showNewFolder)} className="btn-ghost text-xs px-2 py-1">
                  + 新建文件夹
                </button>
                {aiEnabled && (
                  <span className="text-xs text-purple-600 ml-auto">移入此处将启用 AI 智能归类</span>
                )}
              </div>

              {showNewFolder && (
                <div className="px-3 py-2 border-b border-gray-100 flex gap-2 shrink-0">
                  <input
                    className="input-field text-sm flex-1"
                    placeholder="文件夹名称"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
                    autoFocus
                  />
                  <button onClick={handleCreateFolder} className="btn-primary text-xs px-3">创建</button>
                </div>
              )}

              {similarCreatePrompt && (
                <div className="mx-3 my-2 p-3 rounded-lg border border-amber-200 bg-amber-50 shrink-0">
                  <p className="text-xs font-medium text-amber-900 mb-2">发现相似文件夹，请选择：</p>
                  <button
                    type="button"
                    onClick={() => doCreateFolder(similarCreatePrompt.name)}
                    className="w-full text-left text-sm px-2 py-1.5 rounded hover:bg-amber-100 mb-1"
                  >
                    仍新建「{similarCreatePrompt.name}」
                  </button>
                  {similarCreatePrompt.similar.map((folder) => (
                    <button
                      key={folder.path}
                      type="button"
                      onClick={async () => {
                        setSimilarCreatePrompt(null);
                        setNewFolderName('');
                        setShowNewFolder(false);
                        await navigateTo(folder.path, findQuickTargetForPath(quickTargets, folder.path));
                      }}
                      className="w-full text-left text-sm px-2 py-1.5 rounded hover:bg-amber-100 flex items-center gap-2"
                    >
                      <span>📁</span>
                      <span className="truncate">进入已有「{folder.name}」</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSimilarCreatePrompt(null)}
                    className="text-xs text-gray-500 mt-1 px-2"
                  >
                    取消
                  </button>
                </div>
              )}

              <div className="flex-1 overflow-y-auto min-h-0">
                {loading && !aiState ? (
                  <p className="text-sm text-gray-400 text-center py-8">加载中...</p>
                ) : entries.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-8">此文件夹下没有子文件夹，可直接确认移动到当前路径</p>
                ) : (
                  entries.map((entry) => (
                    <button
                      key={entry.path}
                      onClick={() => navigateTo(entry.path, findQuickTargetForPath(quickTargets, entry.path))}
                      className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-gray-700 hover:bg-primary-50 transition-colors text-left"
                    >
                      <span className="text-amber-500">📁</span>
                      <span className="truncate">{entry.name}</span>
                      <span className="text-gray-300 ml-auto text-xs">进入 →</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="px-5 py-2 border-t border-gray-100 bg-gray-50/50 shrink-0">
            <p className="text-xs text-gray-400 truncate">待移动：{files.map((f) => f.name).join('、')}</p>
          </div>

          <div className="px-5 py-4 border-t border-gray-100 shrink-0">
            <div className="flex gap-2">
              <button onClick={onCancel} className="btn-secondary flex-1">取消</button>
              <button onClick={handleConfirm} disabled={loading || !pathInput.trim()} className="btn-primary flex-1">
                {loading ? '处理中...' : aiEnabled ? 'AI 分析并移动' : '确认移动到此'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {aiState && (
        <AiClassifyDialog
          files={files}
          targetDir={aiState.target.path}
          targetName={aiState.target.name}
          suggestions={aiState.suggestions}
          loading={aiState.loading}
          error={aiState.error}
          onConfirm={executeAiMoves}
          onCancel={() => setAiState(null)}
        />
      )}
    </>
  );
}
