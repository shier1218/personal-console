import React, { useState } from 'react';

export default function DeviceRegistrationModal({ onComplete }) {
  const [form, setForm] = useState({
    name: '',
    purpose: '',
    description: '',
  });
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('请填写设备名称');
      return;
    }
    if (!form.purpose.trim()) {
      setError('请填写设备用途');
      return;
    }

    const device = {
      name: form.name.trim(),
      purpose: form.purpose.trim(),
      description: form.description.trim(),
      software: [],
      registeredAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };

    onComplete(device);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="card w-full max-w-md mx-4 p-6">
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-primary-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <svg className="w-7 h-7 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">欢迎使用个人控制台</h2>
          <p className="text-sm text-gray-500 mt-1">请先登记本台设备信息</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">设备名称</label>
            <input
              className="input-field"
              placeholder="例如：工作笔记本、家用台式机"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">设备用途</label>
            <input
              className="input-field"
              placeholder="例如：开发、办公、娱乐"
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">主要用途描述</label>
            <textarea
              className="input-field resize-none"
              rows={3}
              placeholder="简要描述这台设备的主要使用场景..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <button type="submit" className="btn-primary w-full py-2.5">
            完成登记，开始使用
          </button>
        </form>
      </div>
    </div>
  );
}
