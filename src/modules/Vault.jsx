import React, { useState, useEffect } from 'react';
import {
  vaultExists,
  setupVault,
  unlockVault,
  lockVault,
  isVaultUnlocked,
  getCredentials,
  searchCredentials,
  getCategories,
  addCredential,
  updateCredential,
  deleteCredential,
  getCredentialById,
} from '../services/vaultService';
import { pullVaultOnUnlock } from '../services/syncManager';

function UnlockScreen({ onUnlock, onSetup, isFirstTime }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isFirstTime) {
      if (password.length < 6) {
        setError('主密码至少 6 位');
        return;
      }
      if (password !== confirm) {
        setError('两次密码不一致');
        return;
      }
      setLoading(true);
      await onSetup(password);
      setLoading(false);
    } else {
      setLoading(true);
      const result = await onUnlock(password);
      if (!result.success) setError(result.error);
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center h-full">
      <div className="card w-full max-w-sm p-8">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-primary-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-800">
            {isFirstTime ? '设置主密码' : '解锁保险箱'}
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            {isFirstTime
              ? '主密码仅用于本地解密，不会上传或存储'
              : '请输入主密码以访问凭据'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">主密码</label>
            <input
              type="password"
              className="input-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入主密码"
              autoFocus
            />
          </div>
          {isFirstTime && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">确认密码</label>
              <input
                type="password"
                className="input-field"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="再次输入主密码"
              />
            </div>
          )}
          {error && <p className="text-sm text-red-500">{error}</p>}
          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? '处理中...' : isFirstTime ? '创建保险箱' : '解锁'}
          </button>
        </form>
      </div>
    </div>
  );
}

function CredentialForm({ credential, onSave, onCancel }) {
  const isEdit = !!credential?.id;
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    note: '',
    category: '默认',
  });

  useEffect(() => {
    setForm({
      name: credential?.name || '',
      username: credential?.username || '',
      password: credential?.password || '',
      note: credential?.note || '',
      category: credential?.category || '默认',
    });
    setShowPassword(false);
  }, [credential]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        username: form.username.trim(),
        password: form.password,
        note: form.note.trim(),
        category: form.category.trim() || '默认',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="card w-full max-w-md mx-4 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          {isEdit ? '编辑凭据' : '添加凭据'}
        </h3>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">名称 *</label>
            <input
              className="input-field"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="例如：GitHub"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">账号</label>
            <input
              className="input-field"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              placeholder="用户名或邮箱"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
            <div className="flex gap-2">
              <input
                className="input-field flex-1"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="登录密码"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="btn-secondary text-xs px-3 shrink-0"
              >
                {showPassword ? '隐藏' : '显示'}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">分类标签</label>
            <input
              className="input-field"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="例如：工作、个人"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
            <textarea
              className="input-field resize-none"
              rows={2}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="可选备注信息"
            />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onCancel} className="btn-secondary flex-1" disabled={saving}>取消</button>
            <button type="submit" className="btn-primary flex-1" disabled={saving}>
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CredentialCard({ credential, onEdit, onDelete, onCopyPassword }) {
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await onCopyPassword(credential.password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="card p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-2">
        <div>
          <h3 className="font-semibold text-gray-800">{credential.name}</h3>
          <span className="tag bg-primary-50 text-primary-600 mt-1">{credential.category}</span>
        </div>
        <div className="flex gap-1">
          <button onClick={() => onEdit(credential)} className="btn-ghost text-xs">编辑</button>
          <button onClick={() => onDelete(credential.id)} className="btn-ghost text-xs text-red-500">删除</button>
        </div>
      </div>

      {credential.username && (
        <p className="text-sm text-gray-600 mt-2">
          <span className="text-gray-400">账号：</span>{credential.username}
        </p>
      )}

      <div className="flex items-center gap-2 mt-2">
        <span className="text-sm text-gray-400">密码：</span>
        <span className="text-sm font-mono text-gray-700">
          {showPassword ? credential.password : '••••••••'}
        </span>
        <button onClick={() => setShowPassword(!showPassword)} className="btn-ghost text-xs">
          {showPassword ? '隐藏' : '显示'}
        </button>
        <button onClick={handleCopy} className="btn-ghost text-xs text-primary-600">
          {copied ? '已复制' : '复制'}
        </button>
      </div>

      {credential.note && (
        <p className="text-xs text-gray-400 mt-2 border-t border-gray-50 pt-2">{credential.note}</p>
      )}
    </div>
  );
}

export default function Vault() {
  const [unlocked, setUnlocked] = useState(false);
  const [firstTime, setFirstTime] = useState(false);
  const [credentials, setCredentials] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('全部');
  const [categories, setCategories] = useState(['全部']);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [syncNotice, setSyncNotice] = useState('');

  useEffect(() => {
    vaultExists().then((exists) => {
      setFirstTime(!exists);
      if (exists && isVaultUnlocked()) {
        setUnlocked(true);
        refreshList();
      }
    });
  }, []);

  const refreshList = () => {
    setCredentials(searchCredentials(search, category));
    setCategories(getCategories());
  };

  useEffect(() => {
    if (unlocked) refreshList();
  }, [search, category, unlocked]);

  const handleSetup = async (password) => {
    await setupVault(password);
    setUnlocked(true);
    setFirstTime(false);
    refreshList();
  };

  const handleUnlock = async (password) => {
    const result = await unlockVault(password);
    if (result.success) {
      setUnlocked(true);
      refreshList();
      const vaultSync = await pullVaultOnUnlock();
      if (!vaultSync.success) {
        console.error('[Vault] 云端同步失败:', vaultSync.error);
      }
    }
    return result;
  };

  const handleLock = () => {
    lockVault();
    setUnlocked(false);
  };

  const handleSave = async (form) => {
    try {
      const result = editing?.id
        ? await updateCredential(editing.id, form)
        : await addCredential(form);

      if (editing?.id && !result) {
        window.alert('凭据不存在，请刷新页面后重试');
        return;
      }

      setShowForm(false);
      setEditing(null);
      refreshList();

      if (result?.sync && !result.sync.success && !result.sync.skipped) {
        setSyncNotice(`已保存到本地，云端同步失败：${result.sync.error}`);
        setTimeout(() => setSyncNotice(''), 8000);
      } else {
        setSyncNotice('');
      }
    } catch (err) {
      window.alert(`保存失败：${err.message}`);
    }
  };

  const handleEdit = (cred) => {
    const full = getCredentialById(cred.id) || cred;
    setEditing(full);
    setShowForm(true);
  };

  const handleCancelForm = () => {
    setShowForm(false);
    setEditing(null);
  };

  const handleDelete = async (id) => {
    if (confirm('确定删除这条凭据？')) {
      await deleteCredential(id);
      refreshList();
    }
  };

  const handleCopyPassword = async (password) => {
    await window.electronAPI.clipboardWrite(password);
  };

  if (!unlocked) {
    return (
      <UnlockScreen
        isFirstTime={firstTime}
        onSetup={handleSetup}
        onUnlock={handleUnlock}
      />
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-gray-100 bg-white flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">凭据保险箱</h2>
          <p className="text-sm text-gray-500">AES-256 加密存储于 /data/vault.enc</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setEditing(null); setShowForm(true); }} className="btn-primary">
            + 添加凭据
          </button>
          <button onClick={handleLock} className="btn-secondary">锁定</button>
        </div>
      </div>

      {syncNotice && (
        <div className="px-6 py-2 bg-amber-50 text-amber-800 text-sm border-b border-amber-100">
          {syncNotice}
        </div>
      )}

      <div className="px-6 py-3 bg-white border-b border-gray-100 flex gap-3 items-center">
        <input
          className="input-field max-w-xs"
          placeholder="搜索凭据..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex gap-1.5 flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`tag cursor-pointer transition-colors ${
                category === cat ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {credentials.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-lg">暂无凭据</p>
            <p className="text-sm mt-1">点击"添加凭据"开始记录</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {credentials.map((cred) => (
              <CredentialCard
                key={cred.id}
                credential={cred}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onCopyPassword={handleCopyPassword}
              />
            ))}
          </div>
        )}
      </div>

      {showForm && (
        <CredentialForm
          key={editing?.id || 'new'}
          credential={editing}
          onSave={handleSave}
          onCancel={handleCancelForm}
        />
      )}
    </div>
  );
}
