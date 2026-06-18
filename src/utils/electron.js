export function isElectronEnv() {
  return typeof window !== 'undefined' && !!window.electronAPI;
}

export function getAPI() {
  if (!isElectronEnv()) {
    throw new Error('此功能需要在 Electron 环境中运行');
  }
  return window.electronAPI;
}
