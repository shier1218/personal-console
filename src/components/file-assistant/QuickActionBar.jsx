import React from 'react';

const ACTIONS = [
  { id: 'move', label: '📂 移动', desc: '选择目标文件夹移动' },
  { id: 'rename', label: '🗂️ 批量重命名', desc: '前缀/后缀/序号' },
  { id: 'newfolder', label: '📁 新建文件夹并移入', desc: '当前目录新建' },
  { id: 'trash', label: '🗑️ 移到回收站', desc: '移入系统回收站' },
  { id: 'copypath', label: '📋 复制路径', desc: '复制到剪贴板' },
];

export default function QuickActionBar({ selectedCount, onAction, onClear }) {
  if (selectedCount === 0) return null;

  return (
    <div className="px-4 py-2.5 bg-primary-50 border-b border-primary-100 flex items-center gap-2 flex-wrap">
      <span className="text-sm font-medium text-primary-700 mr-2">
        已选 {selectedCount} 项
      </span>
      {ACTIONS.map((action) => (
        <button
          key={action.id}
          onClick={() => onAction(action.id)}
          className="px-3 py-1.5 bg-white border border-primary-200 rounded-lg text-xs font-medium
                     text-primary-700 hover:bg-primary-100 transition-colors"
          title={action.desc}
        >
          {action.label}
        </button>
      ))}
      <button onClick={onClear} className="btn-ghost text-xs ml-auto text-gray-500">
        取消选择
      </button>
    </div>
  );
}
