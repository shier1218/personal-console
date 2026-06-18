import React from 'react';

export default function FileEditPreviewDialog({
  fileName,
  filePath,
  original,
  modified,
  canSaveInPlace,
  onConfirm,
  onCancel,
}) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[60] p-4">
      <div className="card w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 shrink-0">
          <h3 className="text-lg font-semibold text-gray-800">确认保存修改</h3>
          <p className="text-sm text-gray-500 truncate mt-0.5">{fileName}</p>
          {!canSaveInPlace && (
            <p className="text-xs text-amber-600 mt-1">.docx 暂不支持直接写回，将另存为同目录 .txt 文件</p>
          )}
        </div>
        <div className="flex-1 min-h-0 grid grid-cols-2 divide-x divide-gray-100 overflow-hidden">
          <div className="flex flex-col min-h-0">
            <p className="px-4 py-2 text-xs font-medium text-gray-500 bg-gray-50 shrink-0">修改前</p>
            <pre className="flex-1 overflow-auto p-4 text-xs text-gray-700 whitespace-pre-wrap font-mono">{original}</pre>
          </div>
          <div className="flex flex-col min-h-0">
            <p className="px-4 py-2 text-xs font-medium text-primary-600 bg-primary-50 shrink-0">修改后</p>
            <pre className="flex-1 overflow-auto p-4 text-xs text-gray-800 whitespace-pre-wrap font-mono">{modified}</pre>
          </div>
        </div>
        <div className="px-5 py-4 border-t border-gray-100 flex gap-2 shrink-0">
          <button onClick={onCancel} className="btn-secondary flex-1">取消</button>
          <button onClick={() => onConfirm(filePath, modified, canSaveInPlace)} className="btn-primary flex-1">
            确认保存
          </button>
        </div>
      </div>
    </div>
  );
}
