const USAGE_FILE = 'ai-usage.json';

const EMPTY_USAGE = {
  records: [],
  totals: { calls: 0, inputTokens: 0, outputTokens: 0 },
};

export async function loadUsage() {
  const raw = await window.electronAPI.dataRead(USAGE_FILE);
  if (!raw) return { ...EMPTY_USAGE, records: [] };
  try {
    const data = JSON.parse(raw);
    return {
      records: data.records || [],
      totals: data.totals || { calls: 0, inputTokens: 0, outputTokens: 0 },
    };
  } catch {
    return { ...EMPTY_USAGE, records: [] };
  }
}

export async function recordUsage({ provider, model, inputTokens, outputTokens, feature = 'chat' }) {
  const data = await loadUsage();
  const record = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    provider,
    model,
    inputTokens: inputTokens || 0,
    outputTokens: outputTokens || 0,
    feature,
  };
  data.records.push(record);
  data.totals = {
    calls: (data.totals?.calls || 0) + 1,
    inputTokens: (data.totals?.inputTokens || 0) + record.inputTokens,
    outputTokens: (data.totals?.outputTokens || 0) + record.outputTokens,
  };
  if (data.records.length > 500) {
    data.records = data.records.slice(-500);
  }
  await window.electronAPI.dataWrite(USAGE_FILE, JSON.stringify(data, null, 2));
  return data;
}

export function getLast7DaysStats(records) {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, label: `${d.getMonth() + 1}/${d.getDate()}`, inputTokens: 0, outputTokens: 0, total: 0 });
  }
  const map = Object.fromEntries(days.map((d) => [d.date, d]));
  records.forEach((r) => {
    const key = r.timestamp?.slice(0, 10);
    if (map[key]) {
      map[key].inputTokens += r.inputTokens || 0;
      map[key].outputTokens += r.outputTokens || 0;
      map[key].total += (r.inputTokens || 0) + (r.outputTokens || 0);
    }
  });
  return days;
}

export function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(String(text).length / 3);
}
