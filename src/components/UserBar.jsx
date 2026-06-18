import React, { useState } from 'react';

export default function UserBar({ email, onSignOut }) {
  const [loading, setLoading] = useState(false);

  const handleSignOut = async () => {
    if (!window.confirm('确定退出登录？本地将切换账号数据。')) return;
    setLoading(true);
    try {
      await onSignOut?.();
    } finally {
      setLoading(false);
    }
  };

  if (!email) return null;

  return (
    <div className="h-10 shrink-0 border-b border-gray-100 bg-white flex items-center justify-end px-4 gap-3">
      <span className="text-xs text-gray-500 truncate max-w-[240px]" title={email}>
        {email}
      </span>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={loading}
        className="btn-ghost text-xs text-gray-600 hover:text-red-600 px-2 py-1"
      >
        {loading ? '退出中...' : '退出登录'}
      </button>
    </div>
  );
}
