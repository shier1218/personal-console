import React, { useState } from 'react';
import { joinPath } from '../../services/fileService';

export default function AiClassifyDialog({
  files,
  targetDir,
  targetName,
  suggestions,
  loading,
  error,
  onConfirm,
  onCancel,
}) {
  const [items, setItems] = useState(() =>
    files.map((file) => {
      const suggestion = suggestions.find((s) => s.filename === file.name);
      return {
        file,
        subfolder: suggestion?.subfolder || '',
        reason: suggestion?.reason || '',
      };
    })
  );

  const updateSubfolder = (index, value) => {
    setItems((prev) => prev.map((item, i) =>
      i === index ? { ...item, subfolder: value } : item
    ));
  };

  const handleConfirm = async () => {
    const moves = [];
    for (const item of items) {
      if (!item.subfolder.trim()) continue;
      const destDir = await joinPath(targetDir, item.subfolder.trim());
      moves.push({ file: item.file, destDir });
    }
    onConfirm(moves);
  };

  const allValid = items.every((item) => item.subfolder.trim());

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[60]">
      <div className="card w-full max-w-lg mx-4 flex flex-col max-h-[85vh]">
        <div className="px-5 py-4 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800">🤖 AI 智能归类</h3>
          <p className="text-sm text-gray-500 mt-0.5">
            移入「{targetName}」，AI 已为每个文件建议子文件夹
          </p>
        </div>

        {loading && (
          <div className="px-5 py-8 text-center text-sm text-gray-400">
            AI 正在分析文件名...
          </div>
        )}

        {error && (
          <div className="px-5 py-4 bg-amber-50 text-amber-700 text-sm">{error}</div>
        )}

        {!loading && (
          <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
            {items.map((item, i) => (
              <div key={item.file.path} className="border border-gray-100 rounded-lg p-3">
                <p className="text-sm font-medium text-gray-800 truncate mb-1">{item.file.name}</p>
                {item.reason && (
                  <p className="text-xs text-gray-400 mb-2">{item.reason}</p>
                )}
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400 shrink-0">{targetName}/</span>
                  <input
                    className="input-field text-sm flex-1"
                    value={item.subfolder}
                    onChange={(e) => updateSubfolder(i, e.target.value)}
                    placeholder="子文件夹名"
                  />
                  <span className="text-xs text-gray-400 shrink-0">/{item.file.name}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="px-5 py-4 border-t border-gray-100 flex gap-2">
          <button onClick={onCancel} className="btn-secondary flex-1">取消</button>
          <button
            onClick={handleConfirm}
            disabled={loading || !allValid}
            className="btn-primary flex-1"
          >
            确认移动
          </button>
        </div>
      </div>
    </div>
  );
}
