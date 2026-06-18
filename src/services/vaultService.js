import { encryptVault, decryptVault, encryptForSync } from '../utils/crypto';
import { scopedDataFile } from './userScope';

const VAULT_FILE = 'vault.enc';

function vaultPath() {
  return scopedDataFile(VAULT_FILE);
}

let masterPassword = null;
let cachedCredentials = [];

export function isVaultUnlocked() {
  return masterPassword !== null;
}

export function getMasterPassword() {
  return masterPassword;
}

export function lockVault() {
  masterPassword = null;
  cachedCredentials = [];
}

export async function vaultExists() {
  return window.electronAPI.dataExists(vaultPath());
}

export async function setupVault(password, initialCredentials = []) {
  cachedCredentials = initialCredentials;
  masterPassword = password;
  await saveVault();
  return true;
}

export async function unlockVault(password) {
  const encrypted = await window.electronAPI.dataRead(vaultPath());
  if (!encrypted) return { success: false, error: '保险箱文件不存在' };

  const credentials = decryptVault(encrypted, password);
  if (!credentials) return { success: false, error: '主密码错误' };

  masterPassword = password;
  cachedCredentials = credentials;
  return { success: true, credentials };
}

export async function saveVault() {
  if (!masterPassword) throw new Error('保险箱未解锁');
  const encrypted = encryptVault(cachedCredentials, masterPassword);
  await window.electronAPI.dataWrite(vaultPath(), encrypted);
}

export function getCredentials() {
  return [...cachedCredentials];
}

export function getCredentialById(id) {
  return cachedCredentials.find((c) => c.id === id) || null;
}

export async function addCredential(credential) {
  const item = {
    id: crypto.randomUUID(),
    name: credential.name,
    username: credential.username || '',
    password: credential.password || '',
    note: credential.note || '',
    category: credential.category || '默认',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  cachedCredentials.push(item);
  await saveVault();
  const sync = await trySyncVaultCredential(item);
  return { item, sync };
}

export async function updateCredential(id, updates) {
  const index = cachedCredentials.findIndex((c) => c.id === id);
  if (index === -1) return null;
  cachedCredentials[index] = {
    ...cachedCredentials[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  await saveVault();
  const sync = await trySyncVaultCredential(cachedCredentials[index]);
  return { item: cachedCredentials[index], sync };
}

async function trySyncVaultCredential(credential) {
  try {
    const { syncVaultCredential } = await import('./syncManager');
    return await syncVaultCredential(credential);
  } catch (err) {
    console.error('[Vault] 云端同步异常:', err);
    return { success: false, error: err.message || '云端同步失败' };
  }
}

export async function deleteCredential(id) {
  cachedCredentials = cachedCredentials.filter((c) => c.id !== id);
  await saveVault();
  const { syncVaultDelete } = await import('./syncManager');
  await syncVaultDelete(id);
}

export function searchCredentials(query, category) {
  let results = cachedCredentials;
  if (category && category !== '全部') {
    results = results.filter((c) => c.category === category);
  }
  if (query) {
    const q = query.toLowerCase();
    results = results.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.note.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
    );
  }
  return results;
}

export function getCategories() {
  const cats = new Set(cachedCredentials.map((c) => c.category));
  return ['全部', ...Array.from(cats).sort()];
}

export async function getEncryptedVaultForSync() {
  return window.electronAPI.dataRead(vaultPath());
}

export async function mergeCredentialsFromCloud(remoteCreds) {
  if (!isVaultUnlocked()) return;
  const map = new Map(cachedCredentials.map((c) => [c.id, c]));
  remoteCreds.forEach((remote) => {
    const local = map.get(remote.id);
    if (!local) {
      map.set(remote.id, remote);
      return;
    }
    const localTs = new Date(local.updatedAt || 0);
    const remoteTs = new Date(remote.updatedAt || 0);
    map.set(remote.id, remoteTs >= localTs ? remote : local);
  });
  cachedCredentials = Array.from(map.values());
  await saveVault();
}

export async function getVaultEntriesForSync() {
  if (!isVaultUnlocked()) return [];
  const password = getMasterPassword();
  return cachedCredentials.map((c) => ({
    id: c.id,
    encrypted_data: encryptForSync(c, password),
    category: c.category || '默认',
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }));
}
