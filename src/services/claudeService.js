/**
 * @deprecated 请使用 aiService.js
 */
export {
  sendChat as sendToClaude,
  isAiConfigured as isClaudeConfigured,
  classifyFilesForMove,
  processFileCommand,
} from './aiService';

export async function getClaudeConfig() {
  const { getActiveProviderConfig } = await import('./aiConfigService');
  const active = await getActiveProviderConfig();
  return {
    apiKey: active.apiKey,
    model: active.model,
    baseUrl: active.baseUrl,
    maxTokens: 4096,
  };
}
