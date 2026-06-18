import React, { useState, useEffect } from 'react';
import { loadUsage, getLast7DaysStats } from '../../services/aiUsageService';

function UsageChart({ days }) {
  const max = Math.max(...days.map((d) => d.total), 1);
  return (
    <div className="flex items-end gap-2 h-32 mt-3">
      {days.map((d) => (
        <div key={d.date} className="flex-1 flex flex-col items-center gap-1 min-w-0">
          <div className="w-full flex flex-col justify-end h-24 gap-0.5">
            <div
              className="w-full bg-primary-400 rounded-t"
              style={{ height: `${(d.outputTokens / max) * 100}%`, minHeight: d.outputTokens ? 4 : 0 }}
              title={`输出 ${d.outputTokens}`}
            />
            <div
              className="w-full bg-primary-200 rounded-t"
              style={{ height: `${(d.inputTokens / max) * 100}%`, minHeight: d.inputTokens ? 4 : 0 }}
              title={`输入 ${d.inputTokens}`}
            />
          </div>
          <span className="text-[10px] text-gray-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function AiUsageStats() {
  const [usage, setUsage] = useState(null);

  useEffect(() => {
    loadUsage().then(setUsage);
  }, []);

  if (!usage) return <p className="text-sm text-gray-400">加载中...</p>;

  const days = getLast7DaysStats(usage.records);
  const totalTokens = (usage.totals?.inputTokens || 0) + (usage.totals?.outputTokens || 0);

  return (
    <section className="mt-10">
      <h3 className="text-base font-semibold text-gray-800 mb-1">用量统计</h3>
      <p className="text-xs text-gray-400 mb-4">实际费用以服务商后台为准，此处仅为本地调用记录</p>
      <div className="card p-5">
        <div className="grid grid-cols-3 gap-4 mb-4">
          <div className="text-center p-3 bg-gray-50 rounded-lg">
            <p className="text-2xl font-semibold text-gray-800">{usage.totals?.calls || 0}</p>
            <p className="text-xs text-gray-500 mt-1">累计调用</p>
          </div>
          <div className="text-center p-3 bg-gray-50 rounded-lg">
            <p className="text-2xl font-semibold text-gray-800">{usage.totals?.inputTokens?.toLocaleString() || 0}</p>
            <p className="text-xs text-gray-500 mt-1">输入 Token</p>
          </div>
          <div className="text-center p-3 bg-gray-50 rounded-lg">
            <p className="text-2xl font-semibold text-gray-800">{usage.totals?.outputTokens?.toLocaleString() || 0}</p>
            <p className="text-xs text-gray-500 mt-1">输出 Token</p>
          </div>
        </div>
        <p className="text-sm text-gray-600">累计 Token：<span className="font-medium">{totalTokens.toLocaleString()}</span></p>
        <p className="text-xs font-medium text-gray-500 mt-4 mb-0">最近 7 天用量</p>
        <UsageChart days={days} />
        <div className="flex gap-4 mt-2 text-[11px] text-gray-400">
          <span className="flex items-center gap-1"><span className="w-3 h-3 bg-primary-200 rounded" /> 输入</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 bg-primary-400 rounded" /> 输出</span>
        </div>
      </div>
    </section>
  );
}
