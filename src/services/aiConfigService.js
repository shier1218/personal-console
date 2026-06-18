import { AI_PROVIDERS, PROVIDER_IDS } from './aiProviders';

const AI_CONFIG_FILE = 'ai-config.json';

const DEFAULT_AI_CONFIG = {
  activeProvider: 'anthropic',
  providers: {},
};

function defaultProviderEntry(id) {
  const meta = AI_PROVIDERS[id];
  return {
    apiKey: '',
    model: meta?.defaultModel || '',
    baseUrl: meta?.defaultBaseUrl || '',
  };
}

function normalizeConfig(raw) {
  const config = { ...DEFAULT_AI_CONFIG, ...raw };
  const providers = { ...config.providers };
  PROVIDER_IDS.forEach((id) => {
    providers[id] = { ...defaultProviderEntry(id), ...providers[id] };
    if (!providers[id].baseUrl) providers[id].baseUrl = AI_PROVIDERS[id].defaultBaseUrl;
  });
  config.providers = providers;
  if (!PROVIDER_IDS.includes(config.activeProvider)) {
    config.activeProvider = 'anthropic';
  }
  return config;
}

export async function loadAiConfig() {
  let raw = await window.electronAPI.dataRead(AI_CONFIG_FILE);
  if (!raw) {
    const legacy = await window.electronAPI.readConfig('claude');
    if (legacy?.apiKey) {
      const migrated = normalizeConfig({
        activeProvider: 'anthropic',
        providers: {
          anthropic: {
            apiKey: legacy.apiKey,
            model: legacy.model || 'claude-sonnet-4-6',
            baseUrl: legacy.baseUrl || AI_PROVIDERS.anthropic.defaultBaseUrl,
          },
        },
      });
      await saveAiConfig(migrated);
      return migrated;
    }
    return normalizeConfig(DEFAULT_AI_CONFIG);
  }
  try {
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return normalizeConfig(DEFAULT_AI_CONFIG);
  }
}

export async function saveAiConfig(config) {
  const normalized = normalizeConfig(config);
  await window.electronAPI.dataWrite(AI_CONFIG_FILE, JSON.stringify(normalized, null, 2));
  return normalized;
}

export async function getActiveProviderConfig() {
  const config = await loadAiConfig();
  const id = config.activeProvider;
  return { id, ...config.providers[id], meta: AI_PROVIDERS[id] };
}

export async function isAiConfigured() {
  const { apiKey } = await getActiveProviderConfig();
  return !!apiKey?.trim();
}
