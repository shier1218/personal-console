import { scopedDataFile } from './userScope';

const SYNC_STATE_FILE = 'sync-state.json';

function syncStatePath() {
  return scopedDataFile(SYNC_STATE_FILE);
}

export async function getLastSyncAt() {
  const raw = await window.electronAPI.dataRead(syncStatePath());
  if (!raw) return null;
  try {
    return JSON.parse(raw).lastSyncAt || null;
  } catch {
    return null;
  }
}

export async function setLastSyncAt(iso) {
  const state = { lastSyncAt: iso || new Date().toISOString() };
  await window.electronAPI.dataWrite(syncStatePath(), JSON.stringify(state, null, 2));
  return state.lastSyncAt;
}
