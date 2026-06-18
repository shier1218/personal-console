import React, { useState } from 'react';

export default function NewFolderDialog({ files, onConfirm, onCancel }) {
  const [folderName, setFolderName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!folderName.trim()) {
      setError('请输入文件夹名称');
      return;
    }
    onConfirm(folderName.trim());
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="card w-full max-w-md mx-4 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-2">📁 新建文件夹并移入</h3>
        <p className="text-sm text-gray-500 mb-4">将在当前目录新建文件夹，并移入 {files.length} 个文件</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">文件夹名称</label>
            <input
              className="input-field"
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              placeholder="输入文件夹名"
              autoFocus
            />
          </div>

          <div className="max-h-32 overflow-y-auto text-xs text-gray-400 space-y-0.5">
            {files.map((f) => (
              <div key={f.path} className="truncate">• {f.name}</div>
            ))}
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="btn-secondary flex-1">取消</button>
            <button type="submit" className="btn-primary flex-1">确认</button>
          </div>
        </form>
      </div>
    </div>
  );
}
