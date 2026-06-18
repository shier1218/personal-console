import React, { useState, useEffect } from 'react';
import {
  loadAppConfig,
  getQuickTargets,
  addQuickTarget,
  updateQuickTarget,
  removeQuickTarget,
  getQuickAccessFolders,
  addQuickAccessFolder,
  updateQuickAccessFolder,
  removeQuickAccessFolder,
  resetQuickAccessFolders,
  resolveQuickAccessPath,
  isThisPcQuickAccess,
} from '../services/appConfigService';
import AiProviderSettings from '../components/settings/AiProviderSettings';
import AiUsageStats from '../components/settings/AiUsageStats';
import HabitRulesSection from '../components/settings/HabitRulesSection';

function TargetCard({ target, onUpdate, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(target.name);
  const [aiClassify, setAiClassify] = useState(target.aiClassify);

  const handleSave = async () => {
    if (!name.trim()) return;
    await onUpdate(target.id, { name: name.trim(), aiClassify });
    setEditing(false);
  };

  const handleChangePath = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (!dir) return;
    await onUpdate(target.id, { path: dir });
  };

  if (editing) {
    return (
      <div className="card p-4 space-y-3">
        <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="文件夹名称" />
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={aiClassify} onChange={(e) => setAiClassify(e.target.checked)} />
          启用 AI 智能归类
        </label>
        <div className="flex gap-2">
          <button onClick={() => setEditing(false)} className="btn-secondary flex-1 text-sm">取消</button>
          <button onClick={handleSave} className="btn-primary flex-1 text-sm">保存</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="text-sm font-semibold text-gray-800">{target.name}</h4>
            {target.aiClassify && (
              <span className="tag bg-purple-100 text-purple-700">AI 智能归类</span>
            )}
          </div>
          <p className="text-xs text-gray-400 truncate">{target.path}</p>
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={() => setEditing(true)} className="btn-ghost text-xs">编辑</button>
          <button onClick={handleChangePath} className="btn-ghost text-xs">换路径</button>
          <button onClick={() => onRemove(target.id)} className="btn-ghost text-xs text-red-400">删除</button>
        </div>
      </div>
    </div>
  );
}

const SYSTEM_PRESETS = [
  { systemKey: 'desktop', label: '桌面' },
  { systemKey: 'downloads', label: '下载' },
  { systemKey: 'documents', label: '文档' },
  { systemKey: 'pictures', label: '图片' },
  { systemKey: 'music', label: '音乐' },
  { systemKey: 'videos', label: '视频' },
  { systemKey: 'thispc', label: '此电脑' },
];

function QuickAccessCard({ item, paths, onUpdate, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);

  const displayPath = isThisPcQuickAccess(item)
    ? '打开磁盘根目录'
    : resolveQuickAccessPath(item, paths) || item.path || '（系统路径）';

  const handleSave = async () => {
    if (!name.trim()) return;
    await onUpdate(item.id, { name: name.trim() });
    setEditing(false);
  };

  const handleChangePath = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (!dir) return;
    await onUpdate(item.id, { path: dir });
  };

  if (editing) {
    return (
      <div className="card p-4 space-y-3">
        <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="显示名称" />
        <div className="flex gap-2">
          <button onClick={() => setEditing(false)} className="btn-secondary flex-1 text-sm">取消</button>
          <button onClick={handleSave} className="btn-primary flex-1 text-sm">保存</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-gray-800 mb-1">{item.name}</h4>
          <p className="text-xs text-gray-400 truncate">{displayPath}</p>
          {item.systemKey && (
            <span className="inline-block mt-1 tag bg-blue-50 text-blue-600 text-[11px]">系统预设</span>
          )}
        </div>
        <div className="flex gap-1 shrink-0">
          <button onClick={() => setEditing(true)} className="btn-ghost text-xs">重命名</button>
          {!isThisPcQuickAccess(item) && (
            <button onClick={handleChangePath} className="btn-ghost text-xs">换路径</button>
          )}
          <button onClick={() => onRemove(item.id)} className="btn-ghost text-xs text-red-400">删除</button>
        </div>
      </div>
    </div>
  );
}

export default function Settings() {
  const [targets, setTargets] = useState([]);
  const [quickAccess, setQuickAccess] = useState([]);
  const [paths, setPaths] = useState(null);
  const [message, setMessage] = useState('');
  const [adding, setAdding] = useState(false);
  const [addingQuickAccess, setAddingQuickAccess] = useState(false);
  const [newTarget, setNewTarget] = useState({ name: '', path: '', aiClassify: false });
  const [newQuickAccess, setNewQuickAccess] = useState({ name: '', path: '', preset: '' });

  const refresh = async () => {
    await loadAppConfig();
    setTargets(await getQuickTargets());
    setQuickAccess(await getQuickAccessFolders());
  };

  useEffect(() => {
    refresh();
    window.electronAPI.getPaths().then(setPaths);
  }, []);

  const showMsg = (text) => {
    setMessage(text);
    setTimeout(() => setMessage(''), 3000);
  };

  const handleSelectPath = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (dir) setNewTarget((prev) => ({ ...prev, path: dir }));
  };

  const handleAdd = async () => {
    if (!newTarget.name.trim()) {
      showMsg('请填写文件夹名称');
      return;
    }
    if (!newTarget.path) {
      showMsg('请选择文件夹路径');
      return;
    }
    await addQuickTarget(newTarget);
    setNewTarget({ name: '', path: '', aiClassify: false });
    setAdding(false);
    setTargets(await getQuickTargets());
    showMsg('快捷目标已添加');
  };

  const handleUpdate = async (id, updates) => {
    await updateQuickTarget(id, updates);
    setTargets(await getQuickTargets());
    showMsg('已保存');
  };

  const handleRemove = async (id) => {
    await removeQuickTarget(id);
    setTargets(await getQuickTargets());
    showMsg('已删除');
  };

  const handleSelectQuickAccessPath = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (dir) setNewQuickAccess((prev) => ({ ...prev, path: dir, preset: '' }));
  };

  const handleAddQuickAccess = async () => {
    if (!newQuickAccess.name.trim()) {
      showMsg('请填写显示名称');
      return;
    }
    if (newQuickAccess.preset) {
      await addQuickAccessFolder({ name: newQuickAccess.name.trim(), systemKey: newQuickAccess.preset });
    } else {
      if (!newQuickAccess.path) {
        showMsg('请选择文件夹路径或选用系统预设');
        return;
      }
      await addQuickAccessFolder({ name: newQuickAccess.name.trim(), path: newQuickAccess.path });
    }
    setNewQuickAccess({ name: '', path: '', preset: '' });
    setAddingQuickAccess(false);
    setQuickAccess(await getQuickAccessFolders());
    showMsg('快捷访问已添加');
  };

  const handleUpdateQuickAccess = async (id, updates) => {
    await updateQuickAccessFolder(id, updates);
    setQuickAccess(await getQuickAccessFolders());
    showMsg('已保存');
  };

  const handleRemoveQuickAccess = async (id) => {
    await removeQuickAccessFolder(id);
    setQuickAccess(await getQuickAccessFolders());
    showMsg('已删除');
  };

  const handleResetQuickAccess = async () => {
    if (!window.confirm('恢复为默认快捷访问列表？')) return;
    await resetQuickAccessFolders();
    setQuickAccess(await getQuickAccessFolders());
    showMsg('已恢复默认快捷访问');
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-gray-100 bg-white">
        <h2 className="text-lg font-semibold text-gray-800">设置</h2>
        <p className="text-sm text-gray-500">应用偏好与路径配置，保存于 /data/config.json</p>
      </div>

      {message && (
        <div className="px-6 py-2 bg-green-50 text-green-700 text-sm">{message}</div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-6 max-w-3xl">
        <section>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-gray-800">快捷目标文件夹</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                移动文件时可一键选择。启用「AI 智能归类」后，移入时会自动分析文件名并建议子文件夹。
              </p>
            </div>
            {!adding && (
              <button onClick={() => setAdding(true)} className="btn-primary text-sm shrink-0">
                + 添加
              </button>
            )}
          </div>

          {adding && (
            <div className="card p-4 mb-4 space-y-3">
              <input
                className="input-field"
                placeholder="名称标签，如 Package、工作文档、项目素材"
                value={newTarget.name}
                onChange={(e) => setNewTarget({ ...newTarget, name: e.target.value })}
                autoFocus
              />
              <div className="flex gap-2">
                <div className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 truncate min-h-[38px] flex items-center">
                  {newTarget.path || <span className="text-gray-400">选择文件夹路径</span>}
                </div>
                <button onClick={handleSelectPath} className="btn-secondary shrink-0 text-sm">选择文件夹</button>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={newTarget.aiClassify}
                  onChange={(e) => setNewTarget({ ...newTarget, aiClassify: e.target.checked })}
                />
                启用 AI 智能归类（移入时自动分析文件名，建议子文件夹）
              </label>
              <div className="flex gap-2">
                <button onClick={() => setAdding(false)} className="btn-secondary flex-1 text-sm">取消</button>
                <button onClick={handleAdd} className="btn-primary flex-1 text-sm">添加</button>
              </div>
            </div>
          )}

          {targets.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <p className="text-sm">暂无快捷目标</p>
              <p className="text-xs mt-1">添加常用文件夹，移动文件时一键直达</p>
            </div>
          ) : (
            <div className="space-y-3">
              {targets.map((t) => (
                <TargetCard key={t.id} target={t} onUpdate={handleUpdate} onRemove={handleRemove} />
              ))}
            </div>
          )}
        </section>

        <section className="mt-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-gray-800">快捷访问</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                文件助手左侧栏的快捷入口，可自定义名称和路径，也可使用系统预设文件夹。
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={handleResetQuickAccess} className="btn-ghost text-sm">恢复默认</button>
              {!addingQuickAccess && (
                <button onClick={() => setAddingQuickAccess(true)} className="btn-primary text-sm">+ 添加</button>
              )}
            </div>
          </div>

          {addingQuickAccess && (
            <div className="card p-4 mb-4 space-y-3">
              <input
                className="input-field"
                placeholder="显示名称，如 桌面、项目资料"
                value={newQuickAccess.name}
                onChange={(e) => setNewQuickAccess({ ...newQuickAccess, name: e.target.value })}
                autoFocus
              />
              <select
                className="input-field text-sm"
                value={newQuickAccess.preset}
                onChange={(e) => setNewQuickAccess({ ...newQuickAccess, preset: e.target.value, path: '' })}
              >
                <option value="">自定义路径（手动选择）</option>
                {SYSTEM_PRESETS.map((p) => (
                  <option key={p.systemKey} value={p.systemKey}>{p.label}（系统预设）</option>
                ))}
              </select>
              {!newQuickAccess.preset && (
                <div className="flex gap-2">
                  <div className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 truncate min-h-[38px] flex items-center">
                    {newQuickAccess.path || <span className="text-gray-400">选择文件夹路径</span>}
                  </div>
                  <button onClick={handleSelectQuickAccessPath} className="btn-secondary shrink-0 text-sm">选择文件夹</button>
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={() => setAddingQuickAccess(false)} className="btn-secondary flex-1 text-sm">取消</button>
                <button onClick={handleAddQuickAccess} className="btn-primary flex-1 text-sm">添加</button>
              </div>
            </div>
          )}

          {quickAccess.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <p className="text-sm">暂无快捷访问</p>
              <p className="text-xs mt-1">添加常用文件夹，在文件助手左侧一键跳转</p>
            </div>
          ) : (
            <div className="space-y-3">
              {quickAccess.map((item) => (
                <QuickAccessCard
                  key={item.id}
                  item={item}
                  paths={paths}
                  onUpdate={handleUpdateQuickAccess}
                  onRemove={handleRemoveQuickAccess}
                />
              ))}
            </div>
          )}
        </section>

        <AiProviderSettings onMessage={showMsg} />
        <HabitRulesSection onMessage={showMsg} />
        <AiUsageStats />
      </div>
    </div>
  );
}
