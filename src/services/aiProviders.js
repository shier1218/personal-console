export const AI_PROVIDERS = {
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic（Claude）',
    defaultBaseUrl: 'https://api.anthropic.com/v1/messages',
    apiType: 'anthropic',
    models: ['claude-sonnet-4-6', 'claude-opus-4-6', 'claude-haiku-4-5'],
    defaultModel: 'claude-sonnet-4-6',
  },
  openai: {
    id: 'openai',
    label: 'OpenAI（GPT）',
    defaultBaseUrl: 'https://api.openai.com/v1/chat/completions',
    apiType: 'openai',
    models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'o3-mini'],
    defaultModel: 'gpt-4o-mini',
  },
  qwen: {
    id: 'qwen',
    label: '阿里云（千问 Qwen）',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    apiType: 'openai',
    models: ['qwen-plus', 'qwen-turbo', 'qwen-max', 'qwen-long'],
    defaultModel: 'qwen-plus',
  },
  deepseek: {
    id: 'deepseek',
    label: 'DeepSeek',
    defaultBaseUrl: 'https://api.deepseek.com/v1/chat/completions',
    apiType: 'openai',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    defaultModel: 'deepseek-chat',
  },
  custom: {
    id: 'custom',
    label: '自定义（OpenAI 兼容）',
    defaultBaseUrl: '',
    apiType: 'openai',
    models: ['gpt-4o-mini', 'custom-model'],
    defaultModel: 'gpt-4o-mini',
  },
};

export const PROVIDER_IDS = Object.keys(AI_PROVIDERS);

export function getProviderMeta(id) {
  return AI_PROVIDERS[id] || AI_PROVIDERS.anthropic;
}
