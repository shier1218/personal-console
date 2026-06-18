import React, { useEffect, useRef } from 'react';

const MENU_ITEMS = [
  { id: 'move', label: '📂 移动', divider: false },
  { id: 'rename', label: '🗂️ 批量重命名', divider: false },
  { id: 'newfolder', label: '📁 新建文件夹并移入', divider: false },
  { id: 'trash', label: '🗑️ 移到回收站', divider: true },
  { id: 'copypath', label: '📋 复制路径', divider: false },
];

export default function ContextMenu({ x, y, onAction, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const handleKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className="fixed z-50 bg-white rounded-lg shadow-lg border border-gray-100 py-1 min-w-[180px]"
      style={{ left: x, top: y }}
    >
      {MENU_ITEMS.map((item) => (
        <React.Fragment key={item.id}>
          {item.divider && <div className="border-t border-gray-100 my-1" />}
          <button
            onClick={() => { onAction(item.id); onClose(); }}
            className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-700"
          >
            {item.label}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
}
