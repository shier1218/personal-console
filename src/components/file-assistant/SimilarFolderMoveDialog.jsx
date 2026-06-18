import React, { useState, useEffect, useCallback } from 'react';
import {
  listDirectory,
  createFolder,
  joinPath,
  executeMoveFiles,
} from '../../services/fileService';
import { findSimilarFolders } from '../../utils/folderSimilarity';

/**
 * 移动前相似文件夹检测 + 层级选择 + 最终确认
 *
 * step: similar → browse → confirm
 */
export default function SimilarFolderMoveDialog({
  files = [],
  parentDir,
  plannedFolderName,
  onConfirm,
  onCancel,
}) {
  const [step, setStep] = useState('loading');
  const [similarFolders, setSimilarFolders] = useState([]);
  const [plannedPath, setPlannedPath] = useState('');
  const [browseDir, setBrowseDir] = useState('');
  const [entries, setEntries] = useState([]);
  const [targetDir, setTargetDir] = useState('');
  const [loading, setLoading] = useState(false);
  const [canGoUp, setCanGoUp] = useState(false);
  const [newSubfolderName, setNewSubfolderName] = useState('');
  const [showNewSubfolder, setShowNewSubfolder] = useState(false);
  const [error, setError] = useState('');

  const loadBrowseEntries = useCallback(async (dir) => {
    if (!dir) return;
    setLoading(true);
    const items = await listDirectory(dir);
    setEntries((items || []).filter((e) => e.isDirectory));
    const parent = await window.electronAPI.dirname(dir);
    const normalized = dir.replace(/[/\\]+$/, '');
    const normalizedParent = (parent || '').replace(/[/\\]+$/, '');
    setCanGoUp(!!parent && normalizedParent !== normalized);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const planned = await joinPath(parentDir, plannedFolderName.trim());
      if (cancelled) return;
      setPlannedPath(planned);

      const similar = await findSimilarFolders(parentDir, plannedFolderName, listDirectory);
      if (cancelled) return;
      setSimilarFolders(similar);

      if (similar.length > 0) {
        setStep('similar');
      } else {
        setTargetDir(planned);
        setStep('confirm');
      }
    })();
    return () => { cancelled = true; };
  }, [parentDir, plannedFolderName]);

  const chooseNewFolder = () => {
    setTargetDir(plannedPath);
    setStep('confirm');
  };

  const chooseExistingFolder = async (folder) => {
    setBrowseDir(folder.path);
    setTargetDir(folder.path);
    await loadBrowseEntries(folder.path);
    setStep('browse');
  };

  const navigateInto = async (dir) => {
    setBrowseDir(dir);
    setTargetDir(dir);
    await loadBrowseEntries(dir);
  };

  const goUp = async () => {
    const parent = await window.electronAPI.dirname(browseDir);
    if (!parent || parent === browseDir) return;
    await navigateInto(parent);
  };

  const confirmAtCurrentLevel = () => {
    setTargetDir(browseDir);
    setStep('confirm');
  };

  const handleCreateSubfolder = async () => {
    const name = newSubfolderName.trim();
    if (!name) return;
    const newPath = await joinPath(browseDir, name);
    await createFolder(newPath);
    setNewSubfolderName('');
    setShowNewSubfolder(false);
    await navigateInto(newPath);
  };

  const handleFinalConfirm = async () => {
    if (!targetDir) return;
    setLoading(true);
    setError('');
    try {
      await createFolder(targetDir);
      const results = await executeMoveFiles(files, targetDir);
      const fail = results.filter((r) => r.error);
      if (fail.length) {
        setError(`部分文件移动失败：${fail.map((f) => f.file).join(', ')}`);
        setLoading(false);
        return;
      }
      onConfirm(results, targetDir);
    } catch (err) {
      setError(err.message || '移动失败');
      setLoading(false);
    }
  };

  const fileListPreview = files.map((f) => f.name).join('、');

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="card w-full max-w-lg flex flex-col max-h-[90vh] overflow-hidden">
        {step === 'loading' && (
          <div className="p-8 text-center text-gray-400 text-sm">正在检测相似文件夹...</div>
        )}

        {step === 'similar' && (
          <>
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-800">发现相似文件夹</h3>
              <p className="text-sm text-gray-500 mt-1">请选择操作方式</p>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto flex-1">
              <button
                type="button"
                onClick={chooseNewFolder}
                className="w-full text-left p-4 rounded-xl border-2 border-primary-200 bg-primary-50/50 hover:bg-primary-50 transition-colors"
              >
                <p className="font-medium text-gray-800">新建文件夹</p>
                <p className="text-sm text-gray-500 mt-1">按原计划新建「{plannedFolderName}」并移入</p>
                <p className="text-xs text-gray-400 font-mono mt-1 truncate">{plannedPath}</p>
              </button>

              <p className="text-xs font-medium text-gray-500 pt-2">放入已有文件夹</p>
              {similarFolders.map((folder) => (
                <button
                  key={folder.path}
                  type="button"
                  onClick={() => chooseExistingFolder(folder)}
                  className="w-full text-left p-3 rounded-xl border border-gray-200 hover:border-primary-300 hover:bg-gray-50 transition-colors flex items-center gap-2"
                >
                  <span className="text-amber-500">📁</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-800 truncate">{folder.name}</p>
                    <p className="text-xs text-gray-400 font-mono truncate">{folder.path}</p>
                  </div>
                  <span className="text-xs text-primary-600 shrink-0">选择 →</span>
                </button>
              ))}
            </div>
            <div className="px-5 py-4 border-t border-gray-100">
              <button type="button" onClick={onCancel} className="btn-secondary w-full">取消</button>
            </div>
          </>
        )}

        {step === 'browse' && (
          <>
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-800">选择目标位置</h3>
              <p className="text-xs text-gray-400 font-mono mt-1 truncate" title={browseDir}>
                当前：{browseDir}
              </p>
            </div>

            <div className="px-3 py-2 border-b border-gray-100 flex items-center gap-2 shrink-0">
              <button type="button" onClick={goUp} disabled={!canGoUp || loading} className="btn-ghost text-xs px-2 py-1 disabled:opacity-30">
                ↑ 上级
              </button>
              <button
                type="button"
                onClick={() => setShowNewSubfolder((v) => !v)}
                className="btn-ghost text-xs px-2 py-1"
              >
                + 新建子文件夹
              </button>
              <button
                type="button"
                onClick={confirmAtCurrentLevel}
                className="btn-primary text-xs px-3 py-1 ml-auto"
              >
                确认放入此层
              </button>
            </div>

            {showNewSubfolder && (
              <div className="px-3 py-2 border-b border-gray-100 flex gap-2 shrink-0">
                <input
                  className="input-field text-sm flex-1"
                  placeholder="子文件夹名称"
                  value={newSubfolderName}
                  onChange={(e) => setNewSubfolderName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateSubfolder()}
                  autoFocus
                />
                <button type="button" onClick={handleCreateSubfolder} className="btn-primary text-xs px-3">创建并进入</button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto min-h-[200px] max-h-[40vh]">
              {loading ? (
                <p className="text-sm text-gray-400 text-center py-8">加载中...</p>
              ) : entries.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">此层没有子文件夹，可确认放入当前层或新建子文件夹</p>
              ) : (
                entries.map((entry) => (
                  <button
                    key={entry.path}
                    type="button"
                    onClick={() => navigateInto(entry.path)}
                    className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-gray-700 hover:bg-primary-50 transition-colors text-left"
                  >
                    <span className="text-amber-500">📁</span>
                    <span className="truncate flex-1">{entry.name}</span>
                    <span className="text-gray-300 text-xs">进入 →</span>
                  </button>
                ))
              )}
            </div>

            <div className="px-5 py-2 border-t border-gray-100 bg-gray-50/50">
              <p className="text-xs text-gray-400 truncate">待移动：{fileListPreview}</p>
            </div>
            <div className="px-5 py-4 border-t border-gray-100 flex gap-2">
              <button type="button" onClick={() => setStep('similar')} className="btn-secondary flex-1">返回</button>
              <button type="button" onClick={onCancel} className="btn-secondary flex-1">取消</button>
            </div>
          </>
        )}

        {step === 'confirm' && (
          <>
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-800">确认移动</h3>
              <p className="text-sm text-gray-500 mt-1">请确认最终目标路径</p>
            </div>
            <div className="px-5 py-4 space-y-3 overflow-y-auto flex-1">
              <div>
                <p className="text-xs text-gray-400 mb-1">目标文件夹</p>
                <p className="text-sm font-mono text-gray-800 break-all bg-gray-50 rounded-lg p-3 border border-gray-100">
                  {targetDir}
                </p>
                <p className="text-[11px] text-gray-400 mt-1">路径不存在时将自动创建</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 mb-1">将移动 {files.length} 个文件</p>
                <div className="max-h-32 overflow-y-auto text-sm text-gray-600 space-y-1">
                  {files.map((f) => (
                    <div key={f.path} className="truncate font-mono text-xs">
                      {f.name} → {targetDir}\{f.name}
                    </div>
                  ))}
                </div>
              </div>
              {error && <p className="text-sm text-red-500">{error}</p>}
            </div>
            <div className="px-5 py-4 border-t border-gray-100 flex gap-2">
              <button
                type="button"
                onClick={() => (similarFolders.length > 0 ? setStep('similar') : onCancel())}
                className="btn-secondary flex-1"
                disabled={loading}
              >
                返回
              </button>
              <button type="button" onClick={onCancel} className="btn-secondary flex-1" disabled={loading}>取消</button>
              <button type="button" onClick={handleFinalConfirm} className="btn-primary flex-1" disabled={loading}>
                {loading ? '移动中...' : '确认移动'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
