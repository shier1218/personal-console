import React, { useState } from 'react';
import { previewBatchRename } from '../../services/fileService';

export default function BatchRenameDialog({ files, currentDir, onConfirm, onCancel }) {
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [useSequence, setUseSequence] = useState(true);
  const [startNumber, setStartNumber] = useState(1);
  const [padding, setPadding] = useState(2);
  const [step, setStep] = useState('edit');

  const preview = previewBatchRename(files, { prefix, suffix, useSequence, startNumber, padding });

  const handleConfirm = () => {
    const renames = preview.map((f) => ({
      path: f.path,
      newName: f.newName,
      dir: currentDir,
    }));
    onConfirm(renames);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="card w-full max-w-lg mx-4 p-6 max-h-[85vh] flex flex-col">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">🗂️ 批量重命名</h3>

        {step === 'edit' ? (
          <>
            <div className="space-y-3 mb-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">前缀</label>
                  <input className="input-field" value={prefix}
                    onChange={(e) => setPrefix(e.target.value)} placeholder="例如：备份_" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-500 mb-1">后缀</label>
                  <input className="input-field" value={suffix}
                    onChange={(e) => setSuffix(e.target.value)} placeholder="例如：_v2" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input type="checkbox" checked={useSequence}
                  onChange={(e) => setUseSequence(e.target.checked)} />
                使用序号命名
              </label>
              {useSequence && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">起始序号</label>
                    <input type="number" className="input-field" min={0} value={startNumber}
                      onChange={(e) => setStartNumber(Number(e.target.value))} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">序号位数</label>
                    <input type="number" className="input-field" min={1} max={6} value={padding}
                      onChange={(e) => setPadding(Number(e.target.value))} />
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto border border-gray-100 rounded-lg mb-4">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 text-gray-500 font-medium">原文件名</th>
                    <th className="text-left px-3 py-2 text-gray-500 font-medium">新文件名</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((f) => (
                    <tr key={f.path} className="border-t border-gray-50">
                      <td className="px-3 py-2 text-gray-500 truncate max-w-[180px]">{f.name}</td>
                      <td className="px-3 py-2 text-primary-700 font-medium truncate max-w-[180px]">{f.newName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex gap-2">
              <button onClick={onCancel} className="btn-secondary flex-1">取消</button>
              <button onClick={() => setStep('preview')} className="btn-primary flex-1">预览并确认</button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600 mb-3">即将重命名 {preview.length} 个文件：</p>
            <div className="flex-1 overflow-y-auto border border-gray-100 rounded-lg mb-4 p-3 space-y-1">
              {preview.map((f) => (
                <div key={f.path} className="text-sm">
                  <span className="text-gray-400">{f.name}</span>
                  <span className="mx-2 text-gray-300">→</span>
                  <span className="text-primary-700 font-medium">{f.newName}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setStep('edit')} className="btn-secondary flex-1">返回修改</button>
              <button onClick={handleConfirm} className="btn-primary flex-1">确认执行</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
