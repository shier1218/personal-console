import React from 'react';

export default function ExternalDropDialog({
  files,
  quickTargets,
  onMoveToTarget,
  onAiClassify,
  onMoveToCustom,
  onCancel,
}) {
  const aiTarget = quickTargets.find((t) => t.aiClassify) || quickTargets[0];

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[60]">
      <div className="card w-full max-w-lg mx-4 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-2">拖入 {files.length} 个文件</h3>
        <div className="max-h-40 overflow-y-auto mb-4 space-y-1 text-sm">
          {files.map((f) => (
            <div key={f.path} className="px-3 py-2 bg-gray-50 rounded-lg">
              <p className="font-medium text-gray-800 truncate">{f.name}</p>
              <p className="text-xs text-gray-400 truncate">{f.path}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500 mb-3">选择操作：</p>
        <div className="space-y-2">
          {quickTargets.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {quickTargets.map((t) => (
                <button
                  key={t.id}
                  onClick={() => onMoveToTarget(t)}
                  className="btn-secondary text-sm"
                >
                  移到 {t.name}
                </button>
              ))}
            </div>
          )}
          {aiTarget && (
            <button onClick={() => onAiClassify(aiTarget)} className="btn-primary w-full text-sm">
              ✨ 归入 {aiTarget.name}（智能归类）
            </button>
          )}
          <button onClick={onMoveToCustom} className="btn-secondary w-full text-sm">
            移到指定位置…
          </button>
          <button onClick={onCancel} className="btn-ghost w-full text-sm">取消</button>
        </div>
      </div>
    </div>
  );
}
