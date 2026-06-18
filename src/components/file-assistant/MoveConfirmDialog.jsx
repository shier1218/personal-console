import React, { useState } from 'react';
import { joinPath, getParentDir } from '../../services/fileService';

export default function MoveConfirmDialog({
  fileName,
  sourcePath,
  destPath,
  onConfirm,
  onCancel,
}) {
  const [dest, setDest] = useState(destPath);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const pickFolder = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (!dir) return;
    const newDest = await joinPath(dir, fileName);
    setDest(newDest);
    setError('');
  };

  const handleConfirm = async () => {
    const trimmed = dest.trim();
    if (!trimmed) {
      setError('请输入目标路径');
      return;
    }

    setLoading(true);
    const parent = await getParentDir(trimmed);
    const stat = await window.electronAPI.stat(parent);
    setLoading(false);

    if (stat?.error || !stat?.isDirectory) {
      setError(stat?.error ? `目标文件夹无效：${stat.error}` : '目标文件夹不存在');
      return;
    }

    onConfirm(trimmed);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="card w-full max-w-lg mx-4 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">确认移动</h3>

        <div className="space-y-3 mb-4">
          <div>
            <p className="text-xs text-gray-400 mb-0.5">文件名</p>
            <p className="text-sm text-gray-800 break-all">{fileName}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400 mb-0.5">从</p>
            <p className="text-sm text-gray-600 break-all font-mono">{sourcePath}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">到（可编辑）</label>
            <div className="flex gap-2">
              <input
                className={`input-field text-sm flex-1 font-mono ${error ? 'border-red-300' : ''}`}
                value={dest}
                onChange={(e) => {
                  setDest(e.target.value);
                  setError('');
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleConfirm()}
                autoFocus
              />
              <button type="button" onClick={pickFolder} className="btn-secondary text-xs px-3 shrink-0">
                浏览
              </button>
            </div>
            <p className="text-[11px] text-gray-400 mt-1">可修改完整路径，或点「浏览」选择目标文件夹</p>
          </div>
        </div>

        {error && <p className="text-sm text-red-500 mb-3">{error}</p>}

        <div className="flex gap-2">
          <button onClick={onCancel} className="btn-secondary flex-1" disabled={loading}>取消</button>
          <button onClick={handleConfirm} className="btn-primary flex-1" disabled={loading}>
            {loading ? '校验中...' : '确认移动'}
          </button>
        </div>
      </div>
    </div>
  );
}
