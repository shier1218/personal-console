import React, { useState } from 'react';

export default function AddFolderShortcutDialog({
  title = '添加快捷访问',
  path,
  defaultName = '',
  onConfirm,
  onCancel,
  onPickPath,
}) {
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!path) {
      setError('请先选择文件夹');
      return;
    }
    if (!name.trim()) {
      setError('请输入显示名称');
      return;
    }
    onConfirm({ name: name.trim(), path });
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[60]">
      <div className="card w-full max-w-md mx-4 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-2">{title}</h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">文件夹路径</label>
            <div className="flex gap-2">
              <div className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 truncate min-h-[38px] flex items-center">
                {path || <span className="text-gray-400">尚未选择</span>}
              </div>
              <button type="button" onClick={onPickPath} className="btn-secondary shrink-0 text-sm">
                选择文件夹
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">显示名称</label>
            <input
              className="input-field"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="在列表中显示的名称"
              autoFocus
            />
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <div className="flex gap-2">
            <button type="button" onClick={onCancel} className="btn-secondary flex-1">取消</button>
            <button type="submit" className="btn-primary flex-1">添加</button>
          </div>
        </form>
      </div>
    </div>
  );
}
