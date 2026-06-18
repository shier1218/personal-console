import { getActiveProviderConfig } from './aiConfigService';
import { recordUsage, estimateTokens } from './aiUsageService';
import { AI_PROVIDERS } from './aiProviders';

function parseJsonFromResponse(text) {
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  try {
    return JSON.parse(jsonMatch[1] || jsonMatch[0]);
  } catch {
    return null;
  }
}

function parseActionsFromResponse(text) {
  const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (!jsonMatch) return [];
  try {
    const parsed = JSON.parse(jsonMatch[1]);
    if (Array.isArray(parsed)) return parsed;
    if (parsed.actions) return parsed.actions;
    if (parsed.type) return [parsed];
    return [];
  } catch {
    return [];
  }
}

async function callAnthropic({ apiKey, model, baseUrl, maxTokens }, messages, systemPrompt) {
  const response = await fetch(baseUrl || AI_PROVIDERS.anthropic.defaultBaseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: model || AI_PROVIDERS.anthropic.defaultModel,
      max_tokens: maxTokens || 4096,
      system: systemPrompt,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    return { success: false, error: err.error?.message || `API 请求失败 (${response.status})` };
  }
  const data = await response.json();
  const text = data.content?.[0]?.text || '';
  return {
    success: true,
    text,
    raw: data,
    usage: {
      inputTokens: data.usage?.input_tokens || estimateTokens(systemPrompt + messages.map((m) => m.content).join('')),
      outputTokens: data.usage?.output_tokens || estimateTokens(text),
    },
  };
}

async function callOpenAICompatible({ apiKey, model, baseUrl, maxTokens }, messages, systemPrompt) {
  const url = baseUrl?.trim();
  if (!url) return { success: false, error: '请填写接口地址' };
  const body = {
    model: model || 'gpt-4o-mini',
    max_tokens: maxTokens || 4096,
    messages: [
      ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
  };
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    return { success: false, error: err.error?.message || err.message || `API 请求失败 (${response.status})` };
  }
  const data = await response.json();
  const text = data.choices?.[0]?.message?.content || '';
  return {
    success: true,
    text,
    raw: data,
    usage: {
      inputTokens: data.usage?.prompt_tokens || estimateTokens(systemPrompt + messages.map((m) => m.content).join('')),
      outputTokens: data.usage?.completion_tokens || estimateTokens(text),
    },
  };
}

export async function sendChat(messages, systemPrompt, options = {}) {
  const active = await getActiveProviderConfig();
  if (!active.apiKey?.trim()) {
    return { success: false, error: '请先在设置中配置 AI 服务商 API Key' };
  }

  const maxTokens = options.maxTokens || 4096;
  const apiType = active.meta?.apiType || 'anthropic';
  const result = apiType === 'anthropic'
    ? await callAnthropic({ ...active, maxTokens }, messages, systemPrompt)
    : await callOpenAICompatible({ ...active, maxTokens }, messages, systemPrompt);

  if (result.success && !options.skipUsage) {
    await recordUsage({
      provider: active.id,
      model: active.model,
      inputTokens: result.usage?.inputTokens,
      outputTokens: result.usage?.outputTokens,
      feature: options.feature || 'chat',
    });
  }
  return result;
}

export async function testConnection(providerId, providerConfig) {
  const meta = AI_PROVIDERS[providerId] || AI_PROVIDERS.anthropic;
  const cfg = {
    apiKey: providerConfig.apiKey,
    model: providerConfig.model || meta.defaultModel,
    baseUrl: providerConfig.baseUrl || meta.defaultBaseUrl,
    maxTokens: 64,
    meta,
  };
  if (!cfg.apiKey?.trim()) return { success: false, error: '请先填写 API Key' };
  const apiType = meta.apiType;
  const result = apiType === 'anthropic'
    ? await callAnthropic(cfg, [{ role: 'user', content: '请回复：连接成功' }], '只回复四个字：连接成功')
    : await callOpenAICompatible(cfg, [{ role: 'user', content: '请回复：连接成功' }], '只回复四个字：连接成功');
  if (result.success) {
    await recordUsage({
      provider: providerId,
      model: cfg.model,
      inputTokens: result.usage?.inputTokens || 10,
      outputTokens: result.usage?.outputTokens || 4,
      feature: 'test',
    });
  }
  return result;
}

export async function isAiConfigured() {
  const active = await getActiveProviderConfig();
  return !!active.apiKey?.trim();
}

const CLASSIFY_SYSTEM = `你是文件归类助手。根据文件名分析其所属软件或文件类型，为每个文件建议一个子文件夹名称。
返回 JSON 格式：
{
  "items": [
    { "filename": "原始文件名", "subfolder": "建议的子文件夹名", "reason": "简短中文说明" }
  ]
}
规则：
- 子文件夹名简洁，如软件名「AdsPower」「Chrome」，或类型「图片」「文档」「安装包」
- 去掉版本号、setup、install 等后缀
- 只返回 JSON，不要其他文字`;

export async function classifyFilesForMove(filenames, targetLabel) {
  const result = await sendChat(
    [{
      role: 'user',
      content: `目标文件夹：${targetLabel}\n\n请分析以下文件名，为每个文件建议归类子文件夹：\n${filenames.map((f) => `- ${f}`).join('\n')}`,
    }],
    CLASSIFY_SYSTEM,
    { feature: 'classify' }
  );
  if (!result.success) return result;
  const parsed = parseJsonFromResponse(result.text);
  if (!parsed?.items?.length) return { success: false, error: 'AI 未能解析归类建议，请重试' };
  return { success: true, items: parsed.items };
}

const FILE_ASSISTANT_SYSTEM = `你是一个 Windows 文件管理助手。用户会用中文描述文件操作需求。
你需要理解用户意图，并返回 JSON 格式的操作指令。

可执行的操作类型：
1. move - 移动文件: { "type": "move", "src": "源路径", "dest": "目标路径" }
2. rename - 重命名文件: { "type": "rename", "src": "源完整路径", "dest": "目标完整路径（含新文件名）" }
3. mkdir - 创建文件夹: { "type": "mkdir", "dirPath": "文件夹路径" }
4. navigate - 跳转到目录: { "type": "navigate", "path": "目录完整路径" }
5. search - 搜索文件: { "type": "search", "rootDir": "搜索根目录", "pattern": "文件名关键词", "extensions": [".jpg"], "modifiedAfter": "ISO日期" }
6. reply - 仅回复信息: { "type": "reply", "message": "回复内容" }

搜索规则（非常重要）：
- 禁止搜索 C:\\ 或整个用户目录，只能在单个具体文件夹内搜索（如「下载」「图片」「桌面」「文档」）
- 用户说「刚刚/刚才/最近」时，modifiedAfter 设为当前时间往前 2 小时（ISO 格式）
- 找图片必须加 extensions: [".jpg",".jpeg",".png",".gif",".webp"]
- pattern 只在用户明确给出文件名关键词时填写，否则留空
- 找最近文件时 rootDir 优先用「下载目录」或「图片目录」，不要递归太深
- 若用户要找最近文件并移动，应返回 search 后立即跟 move，且 move 的 src 用搜索结果中最新的那个文件路径（由应用自动处理时只返回 search）

如果用户要求重命名文件，使用 rename（dest 必须包含新文件名；若用户未写扩展名则保留原扩展名）。
如果用户给出文件夹路径要求跳转/打开，使用 navigate。
如果用户询问「刚刚保存的图片在哪」或要找最近文件，使用 search 且严格遵守上述规则。
如果用户追问上一轮操作（如「移动之前在哪」「原来存在哪里」），不要 search，只用 reply 根据「近期文件操作记录」直接回答。
如果涉及多个操作，返回数组: { "actions": [...] }

回答要求：
- 必须直接回应用户问题的核心（问移动前的路径就只答原路径，不要重新列一堆文件）
- 结合对话历史和操作记录理解「它」「刚才那个」「这个文件」指什么
- 不要答非所问，不要重复用户已知的信息

始终用中文回复用户。在 JSON 之前或之后用自然语言解释你将要做什么。
JSON 部分用 \`\`\`json 代码块包裹。`;

export async function processFileCommand(userMessage, context) {
  const quickTargetsInfo = context?.quickTargets?.length
    ? context.quickTargets.map((t) => `- ${t.name}: ${t.path}${t.aiClassify ? ' (AI归类)' : ''}`).join('\n')
    : '未配置';

  const opHistory = context?.operationHistory || '（暂无近期操作记录）';

  const contextInfo = context
    ? `\n\n当前上下文：\n- 用户主目录: ${context.homeDir}\n- 桌面: ${context.desktopDir}\n- 下载目录: ${context.downloadsDir}\n- 图片目录: ${context.picturesDir}\n- 文档目录: ${context.documentsDir}\n- 快捷目标文件夹:\n${quickTargetsInfo}\n- 当前浏览路径: ${context.currentPath || '未选择'}\n- 当前时间: ${new Date().toISOString()}${context.stagedFiles?.length ? `\n- 用户选中的待处理文件（优先针对这些文件操作）:\n${context.stagedFiles.map((f) => `  - ${f.name}: ${f.path}`).join('\n')}` : ''}\n\n近期文件操作记录：\n${opHistory}`
    : '';

  const chatMessages = [];
  const history = context?.chatHistory || [];
  for (const msg of history.slice(-10)) {
    if (msg.role === 'user' || msg.role === 'assistant') {
      chatMessages.push({ role: msg.role, content: msg.content });
    }
  }
  chatMessages.push({ role: 'user', content: userMessage });

  const result = await sendChat(
    chatMessages,
    FILE_ASSISTANT_SYSTEM + contextInfo,
    { feature: 'chat' }
  );
  if (!result.success) return result;
  const actions = parseActionsFromResponse(result.text);
  return { success: true, text: result.text, actions };
}

const FILE_EDIT_SYSTEM = `你是文档编辑助手。用户会提供文件全文和中文修改指令。
请理解指令后输出修改后的完整文件内容。
要求：
- 只输出修改后的完整正文，不要解释，不要 markdown 代码块包裹
- 保持原文格式与风格
- 精确定位并修改用户要求的部分
- 若用户要求的是重命名文件（改文件名），不要修改正文，原样返回全文`;

export async function editFileContent(fileContent, instruction, fileName) {
  const result = await sendChat(
    [{
      role: 'user',
      content: `文件名：${fileName}\n\n修改指令：${instruction}\n\n--- 文件内容 ---\n${fileContent}`,
    }],
    FILE_EDIT_SYSTEM,
    { feature: 'fileEdit', maxTokens: 8192 }
  );
  if (!result.success) return result;
  let text = result.text.trim();
  if (text.startsWith('```')) {
    text = text.replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '');
  }
  return { success: true, text, original: fileContent };
}
