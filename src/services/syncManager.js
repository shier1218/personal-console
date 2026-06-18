/**
 * 云端同步编排：启动拉取合并 + CRUD 后自动推送
 */
import { getAuthClient } from './authService';
import {
  isSupabaseConfigured,
  isSyncReady,
  mergeByUpdatedAt,
  deviceFromRow,
  noteFromRow,
  todoFromRow,
  fetchAllDevices,
  fetchAllNotes,
  fetchAllTodos,
  fetchAllVault,
  upsertDevice,
  upsertNote,
  upsertTodo,
  upsertVaultEntry,
  deleteNoteFromCloud,
  deleteTodoFromCloud,
  deleteVaultFromCloud,
  deleteDeviceFromCloud,
  pushAllToCloud,
  ensureTablesReady,
  resetSupabaseClient,
} from './supabaseService';
import { loadLocalDevice, saveLocalDevice, getLocalDevice, getMachineIdentity } from './deviceService';
import { getNotesForSync, replaceAllNotes } from './notesService';
import { getTodosForSync, replaceAllTodos } from './todoService';
import {
  isVaultUnlocked,
  getMasterPassword,
  mergeCredentialsFromCloud,
  getVaultEntriesForSync,
} from './vaultService';
import { getLastSyncAt, setLastSyncAt } from './syncStateService';
import { encryptForSync, decryptFromSync } from '../utils/crypto';

let syncing = false;

async function guard() {
  if (!(await isSupabaseConfigured())) return false;
  if (!isSyncReady()) return false;
  if (!getAuthClient()) return false;
  return true;
}

export async function syncDeviceChange(device) {
  if (!(await guard()) || !device) return { skipped: true };
  const result = await upsertDevice(device);
  if (!result.success) console.error('[Sync] 设备同步失败:', result.error);
  return result;
}

export async function syncNoteChange(note) {
  if (!(await guard()) || !note) return;
  await upsertNote(note);
}

export async function syncNoteDelete(id) {
  if (!(await guard()) || !id) return;
  await deleteNoteFromCloud(id);
}

export async function syncTodoChange(todo) {
  if (!(await guard()) || !todo) return;
  await upsertTodo(todo);
}

export async function syncTodoDelete(id) {
  if (!(await guard()) || !id) return;
  await deleteTodoFromCloud(id);
}

export async function syncVaultCredential(credential) {
  if (!(await guard())) {
    return { success: true, skipped: true, reason: '未登录或未配置 Supabase' };
  }
  if (!credential || !isVaultUnlocked()) {
    const msg = '保险箱未解锁';
    console.error('[Vault Sync]', msg);
    return { success: false, error: msg };
  }
  const password = getMasterPassword();
  const encrypted_data = encryptForSync(credential, password);
  if (!encrypted_data) {
    const msg = '凭据加密失败';
    console.error('[Vault Sync]', msg);
    return { success: false, error: msg };
  }
  const result = await upsertVaultEntry({
    id: credential.id,
    encrypted_data,
    category: credential.category || '默认',
    createdAt: credential.createdAt,
    updatedAt: credential.updatedAt,
  });
  if (!result.success) {
    console.error('[Vault Sync] upsert 失败:', result.error, { id: credential.id, name: credential.name });
  } else {
    console.log('[Vault Sync] 同步成功:', credential.name, credential.id);
  }
  return result;
}

export async function syncVaultDelete(id) {
  if (!(await guard()) || !id) return;
  await deleteVaultFromCloud(id);
}

async function mergeVaultFromCloud(entries) {
  if (!isVaultUnlocked()) return;
  const password = getMasterPassword();
  const remoteCreds = [];
  entries.forEach((row) => {
    const cred = decryptFromSync(row.encrypted_data, password);
    if (cred) remoteCreds.push(cred);
  });
  if (remoteCreds.length) {
    await mergeCredentialsFromCloud(remoteCreds);
  }
}

function deviceToRowForMerge(device) {
  return {
    ...device,
    usage: device.purpose,
    software_list: device.software,
    machine_id: device.machineId,
    last_active: device.lastActiveAt,
    created_at: device.createdAt || device.registeredAt,
  };
}

/** 找出应删除的重复设备 ID（同 machine_id、同 hostname 或历史 ID） */
export function pickDuplicateDeviceIds(cloudDevices, { deviceId, machineId, hostname }, previousDeviceIds = []) {
  const toDelete = new Set();

  for (const legacyId of previousDeviceIds) {
    if (legacyId && legacyId !== deviceId) toDelete.add(legacyId);
  }

  const byMachineId = new Map();
  for (const d of cloudDevices) {
    const mid = d.machineId || d.machine_id;
    if (!mid) continue;
    if (!byMachineId.has(mid)) byMachineId.set(mid, []);
    byMachineId.get(mid).push(d);
  }

  for (const [mid, group] of byMachineId) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort(
      (a, b) => new Date(b.lastActiveAt || 0) - new Date(a.lastActiveAt || 0),
    );
    const keep = (mid === machineId && group.find((d) => d.id === deviceId))
      || sorted[0];
    for (const d of group) {
      if (d.id !== keep.id) toDelete.add(d.id);
    }
  }

  const legacy = cloudDevices.filter(
    (d) => !(d.machineId || d.machine_id) && !toDelete.has(d.id),
  );
  const byHostname = new Map();
  for (const d of legacy) {
    if (!d.hostname) continue;
    if (!byHostname.has(d.hostname)) byHostname.set(d.hostname, []);
    byHostname.get(d.hostname).push(d);
  }

  const localGroup = byHostname.get(hostname) || [];
  if (localGroup.length > 1) {
    const sorted = [...localGroup].sort(
      (a, b) => new Date(b.lastActiveAt || 0) - new Date(a.lastActiveAt || 0),
    );
    const keep = localGroup.find((d) => d.id === deviceId) || sorted[0];
    for (const d of localGroup) {
      if (d.id !== keep.id) toDelete.add(d.id);
    }
  }

  return [...toDelete];
}

async function reconcileLocalDevice(localDevice, cloudDevices) {
  const identity = await getMachineIdentity();
  const { deviceId, machineId, hostname } = identity;
  const previousDeviceIds = localDevice.previousDeviceIds || [];

  const toDelete = pickDuplicateDeviceIds(cloudDevices, identity, previousDeviceIds);
  for (const id of toDelete) {
    await deleteDeviceFromCloud(id);
    console.log('[Sync] 已删除重复设备记录:', id);
  }

  const activeCloud = cloudDevices.filter((d) => !toDelete.includes(d.id));
  const remote = activeCloud.find(
    (d) => d.id === deviceId || (d.machineId || d.machine_id) === machineId,
  ) || activeCloud.find(
    (d) => previousDeviceIds.includes(d.id),
  ) || activeCloud.find(
    (d) => !(d.machineId || d.machine_id) && d.hostname === hostname,
  );

  let device = {
    ...localDevice,
    id: deviceId,
    machineId,
    hostname,
    lastActiveAt: new Date().toISOString(),
  };

  if (remote) {
    const merged = mergeByUpdatedAt(
      [device],
      [deviceToRowForMerge(remote)],
      deviceFromRow,
    )[0];
    device = {
      ...merged,
      id: deviceId,
      machineId,
      hostname,
      purpose: merged.purpose || remote.purpose,
      software: merged.software?.length ? merged.software : remote.software,
      name: merged.name || remote.name,
    };
    if (remote.id !== deviceId) {
      await deleteDeviceFromCloud(remote.id);
      console.log('[Sync] 已将遗留设备记录迁移至硬件 ID:', remote.id, '→', deviceId);
    }
  }

  const deletedLegacy = new Set([...toDelete, remote?.id !== deviceId ? remote?.id : null].filter(Boolean));
  device.previousDeviceIds = previousDeviceIds.filter((id) => !deletedLegacy.has(id));

  await saveLocalDevice(device, { skipSync: true });
  return device;
}

function formatPushErrors(push) {
  if (!push?.results) return '推送云端失败';
  const parts = Object.entries(push.results)
    .filter(([, v]) => !v.success)
    .map(([k, v]) => `${k}: ${v.error}`);
  return parts.length ? parts.join('; ') : '推送云端失败';
}

export async function pullAndMergeFromCloud() {
  const configured = await isSupabaseConfigured();
  if (!configured) return { success: false, error: 'Supabase 未配置' };
  if (!isSyncReady() || !getAuthClient()) {
    console.log('[Sync] 未登录，跳过云端同步（仅本地存储）');
    return { success: true, skipped: true, reason: '未登录' };
  }
  if (syncing) return { success: false, error: '同步正在进行中', skipped: true };
  syncing = true;
  try {
    const tables = await ensureTablesReady();
    if (!tables.success) {
      console.error('[Sync] 数据表未就绪:', tables.error);
      return { success: false, error: tables.error };
    }
    if (tables.created) {
      console.log('[Sync] 已自动创建 Supabase 数据表');
    }

    const [devRes, notesRes, todosRes, vaultRes] = await Promise.all([
      fetchAllDevices(),
      fetchAllNotes(),
      fetchAllTodos(),
      fetchAllVault(),
    ]);

    const localDevice = await loadLocalDevice();
    if (localDevice && devRes.success) {
      await reconcileLocalDevice(localDevice, devRes.devices);
    }

    if (notesRes.success) {
      const localNotes = await getNotesForSync();
      const merged = mergeByUpdatedAt(
        localNotes,
        notesRes.notes.map((n) => ({ ...n, updated_at: n.updatedAt, created_at: n.createdAt })),
        noteFromRow,
      );
      await replaceAllNotes(merged);
    }

    if (todosRes.success) {
      const localTodos = await getTodosForSync();
      const merged = mergeByUpdatedAt(
        localTodos,
        todosRes.todos.map((t) => ({ ...t, updated_at: t.updatedAt, created_at: t.createdAt })),
        todoFromRow,
      );
      await replaceAllTodos(merged);
    }

    if (!vaultRes.success) {
      console.error('[Sync] vault 拉取失败:', vaultRes.error);
      if (isVaultUnlocked()) {
        return { success: false, error: `vault: ${vaultRes.error}` };
      }
    } else if (vaultRes.entries?.length) {
      await mergeVaultFromCloud(vaultRes.entries);
    }

    const device = getLocalDevice();
    const notes = await getNotesForSync();
    const todos = await getTodosForSync();
    const vaultEntries = await getVaultEntriesForSync();
    const push = await pushAllToCloud({ device, notes, todos, vaultEntries });

    if (!push.success) {
      const error = formatPushErrors(push);
      console.error('[Sync] 推送失败:', error, push.results);
      return { success: false, error, push };
    }

    const syncedAt = await setLastSyncAt(new Date().toISOString());
    console.log('[Sync] 同步成功', syncedAt);
    return { success: true, push, lastSyncAt: syncedAt };
  } catch (err) {
    console.error('[Sync] 异常:', err);
    return { success: false, error: err.message };
  } finally {
    syncing = false;
  }
}

export async function pullVaultOnUnlock() {
  if (!(await guard())) {
    const msg = '未登录或未配置 Supabase';
    console.error('[Vault Sync]', msg);
    return { success: false, error: msg };
  }
  if (!isVaultUnlocked()) {
    const msg = '保险箱未解锁';
    console.error('[Vault Sync]', msg);
    return { success: false, error: msg };
  }

  const vaultRes = await fetchAllVault();
  if (!vaultRes.success) {
    console.error('[Vault Sync] 拉取失败:', vaultRes.error);
    return { success: false, error: vaultRes.error };
  }
  if (vaultRes.entries?.length) {
    await mergeVaultFromCloud(vaultRes.entries);
  }

  const vaultEntries = await getVaultEntriesForSync();
  for (const entry of vaultEntries) {
    const r = await upsertVaultEntry(entry);
    if (!r.success) {
      console.error('[Vault Sync] 推送失败:', entry.id, r.error);
      return { success: false, error: r.error };
    }
  }
  console.log('[Vault Sync] 解锁后同步完成，推送', vaultEntries.length, '条');
  return { success: true, pushed: vaultEntries.length };
}

export async function pushAllLocalToCloud() {
  if (!(await guard())) {
    return { success: true, skipped: true, reason: '未登录或未配置' };
  }
  const device = getLocalDevice() || await loadLocalDevice();
  const notes = await getNotesForSync();
  const todos = await getTodosForSync();
  const vaultEntries = await getVaultEntriesForSync();
  return pushAllToCloud({ device, notes, todos, vaultEntries });
}
