import React, { useState, useEffect } from 'react';
import { AI_PROVIDERS, PROVIDER_IDS } from '../../services/aiProviders';
import { loadAiConfig, saveAiConfig } from '../../services/aiConfigService';
import { testConnection } from '../../services/aiService';

function ProviderCard({ id, config, isActive, onSelect, onChange, onTest, testing }) {
  const meta = AI_PROVIDERS[id];
  const [showKey, setShowKey] = useState(false);

  return (
    <div className={`card p-4 border-2 transition-colors ${isActive ? 'border-primary-500 bg-primary-50/30' : 'border-transparent'}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h4 className="text-sm font-semibold text-gray-800">{meta.label}</h4>
          {isActive && <span className="tag bg-primary-100 text-primary-700 text-[11px] mt-1">当前使用</span>}
        </div>
        {!isActive && (
          <button onClick={() => onSelect(id)} className="btn-ghost text-xs shrink-0">设为当前</button>
        )}
      </div>
      <div className="space-y-3">
        <div>
          <label className="block text-xs text-gray-500 mb-1">API Key</label>
          <div className="flex gap-2">
            <input
              type={showKey ? 'text' : 'password'}
              className="input-field text-sm flex-1 font-mono"
              value={config.apiKey || ''}
              onChange={(e) => onChange(id, { apiKey: e.target.value })}
              placeholder="sk-..."
            />
            <button type="button" onClick={() => setShowKey((v) => !v)} className="btn-ghost text-xs px-2 shrink-0">
              {showKey ? '隐藏' : '显示'}
            </button>
          </div>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">模型</label>
          <select
            className="input-field text-sm"
            value={config.model || meta.defaultModel}
            onChange={(e) => onChange(id, { model: e.target.value })}
          >
            {meta.models.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
        {(id === 'custom' || !meta.defaultBaseUrl) && (
          <div>
            <label className="block text-xs text-gray-500 mb-1">接口地址</label>
            <input
              className="input-field text-sm font-mono"
              value={config.baseUrl || ''}
              onChange={(e) => onChange(id, { baseUrl: e.target.value })}
              placeholder="https://api.example.com/v1/chat/completions"
            />
          </div>
        )}
        {id !== 'custom' && meta.defaultBaseUrl && (
          <p className="text-[11px] text-gray-400 truncate">接口：{config.baseUrl || meta.defaultBaseUrl}</p>
        )}
        <button
          onClick={() => onTest(id)}
          disabled={testing === id}
          className="btn-secondary text-sm w-full"
        >
          {testing === id ? '测试中...' : '测试连接'}
        </button>
      </div>
    </div>
  );
}

export default function AiProviderSettings({ onMessage }) {
  const [aiConfig, setAiConfig] = useState(null);
  const [testing, setTesting] = useState(null);

  useEffect(() => {
    loadAiConfig().then(setAiConfig);
  }, []);

  const handleChange = (id, updates) => {
    setAiConfig((prev) => ({
      ...prev,
      providers: { ...prev.providers, [id]: { ...prev.providers[id], ...updates } },
    }));
  };

  const handleSelect = async (id) => {
    const next = { ...aiConfig, activeProvider: id };
    setAiConfig(next);
    await saveAiConfig(next);
    onMessage?.('已切换当前 AI 服务商');
  };

  const handleSave = async () => {
    await saveAiConfig(aiConfig);
    onMessage?.('AI 配置已保存');
  };

  const handleTest = async (id) => {
    setTesting(id);
    const result = await testConnection(id, aiConfig.providers[id]);
    setTesting(null);
    onMessage?.(result.success ? `✅ ${AI_PROVIDERS[id].label} 连接成功` : `❌ ${result.error}`);
  };

  if (!aiConfig) return <p className="text-sm text-gray-400">加载中...</p>;

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-gray-800">AI 服务商</h3>
          <p className="text-sm text-gray-500 mt-0.5">选择一个作为当前使用，所有 AI 功能将统一调用该服务商</p>
        </div>
        <button onClick={handleSave} className="btn-primary text-sm shrink-0">保存配置</button>
      </div>
      <div className="space-y-4">
        {PROVIDER_IDS.map((id) => (
          <ProviderCard
            key={id}
            id={id}
            config={aiConfig.providers[id]}
            isActive={aiConfig.activeProvider === id}
            onSelect={handleSelect}
            onChange={handleChange}
            onTest={handleTest}
            testing={testing}
          />
        ))}
      </div>
    </section>
  );
}
