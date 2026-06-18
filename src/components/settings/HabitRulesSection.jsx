import React, { useState, useEffect } from 'react';
import {
  getAllRules,
  addRule,
  updateRule,
  deleteRule,
  toggleRule,
  DATE_SUBFOLDER_OPTIONS,
  FILE_TYPE_FILTER_OPTIONS,
  formatRuleSummary,
} from '../../services/aiRulesService';

function RuleCard({ rule, onUpdate, onRemove, onToggle }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    keywords: (rule.triggerKeywords || []).join('、'),
    fileTypeFilter: rule.fileTypeFilter || '',
    targetPath: rule.targetPath || '',
    dateSubfolder: rule.dateSubfolder || 'none',
  });

  const handleSave = async () => {
    const triggerKeywords = form.keywords.split(/[、,，\s]+/).map((k) => k.trim()).filter(Boolean);
    if (!triggerKeywords.length || !form.targetPath.trim()) return;
    await onUpdate(rule.id, {
      triggerKeywords,
      fileTypeFilter: form.fileTypeFilter,
      targetPath: form.targetPath.trim(),
      dateSubfolder: form.dateSubfolder,
    });
    setEditing(false);
  };

  const handleChangePath = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (dir) setForm((prev) => ({ ...prev, targetPath: dir }));
  };

  if (editing) {
    return (
      <div className="card p-4 space-y-3">
        <input
          className="input-field text-sm"
          placeholder="触发关键词，用顿号分隔，如：黄总、杂图、王总"
          value={form.keywords}
          onChange={(e) => setForm({ ...form, keywords: e.target.value })}
        />
        <select
          className="input-field text-sm"
          value={form.fileTypeFilter}
          onChange={(e) => setForm({ ...form, fileTypeFilter: e.target.value })}
        >
          {FILE_TYPE_FILTER_OPTIONS.map((o) => (
            <option key={o.value || 'any'} value={o.value}>{o.label}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <div className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 truncate min-h-[38px] flex items-center">
            {form.targetPath || <span className="text-gray-400">选择目标路径</span>}
          </div>
          <button type="button" onClick={handleChangePath} className="btn-secondary shrink-0 text-sm">选择</button>
        </div>
        <select
          className="input-field text-sm"
          value={form.dateSubfolder}
          onChange={(e) => setForm({ ...form, dateSubfolder: e.target.value })}
        >
          {DATE_SUBFOLDER_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <button type="button" onClick={() => setEditing(false)} className="btn-secondary flex-1 text-sm">取消</button>
          <button type="button" onClick={handleSave} className="btn-primary flex-1 text-sm">保存</button>
        </div>
      </div>
    );
  }

  return (
    <div className={`card p-4 ${rule.enabled === false ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            {(rule.triggerKeywords || []).map((kw) => (
              <span key={kw} className="tag bg-amber-100 text-amber-800">{kw}</span>
            ))}
            {rule.enabled === false && (
              <span className="tag bg-gray-100 text-gray-500">已禁用</span>
            )}
          </div>
          <p className="text-xs text-gray-600">{formatRuleSummary(rule)}</p>
          <p className="text-[11px] text-gray-400 mt-1">
            已使用 {rule.useCount || 0} 次 · 创建于 {new Date(rule.createdAt).toLocaleDateString('zh-CN')}
          </p>
        </div>
        <div className="flex flex-col gap-1 shrink-0">
          <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer">
            <input
              type="checkbox"
              checked={rule.enabled !== false}
              onChange={(e) => onToggle(rule.id, e.target.checked)}
            />
            启用
          </label>
          <button type="button" onClick={() => setEditing(true)} className="btn-ghost text-xs">编辑</button>
          <button type="button" onClick={() => onRemove(rule.id)} className="btn-ghost text-xs text-red-400">删除</button>
        </div>
      </div>
    </div>
  );
}

export default function HabitRulesSection({ onMessage }) {
  const [rules, setRules] = useState([]);
  const [adding, setAdding] = useState(false);
  const [newRule, setNewRule] = useState({
    keywords: '',
    fileTypeFilter: '',
    targetPath: '',
    dateSubfolder: 'none',
  });

  const refresh = async () => {
    setRules(await getAllRules());
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleAdd = async () => {
    const triggerKeywords = newRule.keywords.split(/[、,，\s]+/).map((k) => k.trim()).filter(Boolean);
    if (!triggerKeywords.length) {
      onMessage?.('请填写触发关键词');
      return;
    }
    if (!newRule.targetPath) {
      onMessage?.('请选择目标路径');
      return;
    }
    const result = await addRule({
      triggerKeywords,
      fileTypeFilter: newRule.fileTypeFilter,
      targetPath: newRule.targetPath,
      dateSubfolder: newRule.dateSubfolder,
    });
    if (!result.success) {
      onMessage?.(result.error);
      return;
    }
    setNewRule({ keywords: '', fileTypeFilter: '', targetPath: '', dateSubfolder: 'none' });
    setAdding(false);
    await refresh();
    onMessage?.('习惯规则已添加');
  };

  const handleSelectPath = async () => {
    const dir = await window.electronAPI.selectFolder();
    if (dir) setNewRule((prev) => ({ ...prev, targetPath: dir }));
  };

  return (
    <section className="mt-10">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-gray-800">我的习惯规则</h3>
          <p className="text-sm text-gray-500 mt-0.5">
            AI 文件助手会记住你的归类习惯。执行操作后可选择记住，下次自动匹配并提示。
            数据保存在 /data/ai-rules.json
          </p>
        </div>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="btn-primary text-sm shrink-0">
            + 添加规则
          </button>
        )}
      </div>

      {adding && (
        <div className="card p-4 mb-4 space-y-3">
          <input
            className="input-field text-sm"
            placeholder="触发关键词，如：黄总、杂图、通用素材"
            value={newRule.keywords}
            onChange={(e) => setNewRule({ ...newRule, keywords: e.target.value })}
            autoFocus
          />
          <select
            className="input-field text-sm"
            value={newRule.fileTypeFilter}
            onChange={(e) => setNewRule({ ...newRule, fileTypeFilter: e.target.value })}
          >
            {FILE_TYPE_FILTER_OPTIONS.map((o) => (
              <option key={o.value || 'any'} value={o.value}>{o.label}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <div className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-600 truncate min-h-[38px] flex items-center">
              {newRule.targetPath || <span className="text-gray-400">选择目标路径</span>}
            </div>
            <button type="button" onClick={handleSelectPath} className="btn-secondary shrink-0 text-sm">选择</button>
          </div>
          <select
            className="input-field text-sm"
            value={newRule.dateSubfolder}
            onChange={(e) => setNewRule({ ...newRule, dateSubfolder: e.target.value })}
          >
            {DATE_SUBFOLDER_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAdding(false)} className="btn-secondary flex-1 text-sm">取消</button>
            <button type="button" onClick={handleAdd} className="btn-primary flex-1 text-sm">添加</button>
          </div>
        </div>
      )}

      {rules.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p className="text-sm">暂无习惯规则</p>
          <p className="text-xs mt-1">在文件助手中执行操作后选择「记住」，或直接说「记住：以后XX放到XX路径」</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              onUpdate={async (id, updates) => {
                await updateRule(id, updates);
                await refresh();
                onMessage?.('已保存');
              }}
              onRemove={async (id) => {
                if (!window.confirm('确定删除这条规则？')) return;
                await deleteRule(id);
                await refresh();
                onMessage?.('已删除');
              }}
              onToggle={async (id, enabled) => {
                await toggleRule(id, enabled);
                await refresh();
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}
