/**
 * Supabase 云端同步服务（按行同步）
 */

import { getAuthClient, getCurrentUserId, isAuthenticated } from './authService';
import { getSupabaseClientEpoch } from './supabaseClientRegistry';

let supabaseClient = null;
let clientEpoch = -1;

const PRIORITY_TO_CLOUD = { 高: 'high', 中: 'medium', 低: 'low' };
const PRIORITY_FROM_CLOUD = { high: '高', medium: '中', low: '低' };

function isMissingTableError(message = '') {
  return message.includes('Could not find the table') || message.includes('PGRST205');
}

export function resetSupabaseClient() {
  supabaseClient = null;
  clientEpoch = -1;
}

export async function isAuthenticatedForSync() {
  return isAuthenticated();
}

export async function getSupabaseConfig() {
  return window.electronAPI.readConfig('supabase');
}

export async function isSupabaseConfigured() {
  const config = await getSupabaseConfig();
  return !!(config?.url && config?.anonKey);
}

export function isSyncReady() {
  return isAuthenticated();
}

export async function checkSupabaseConnection() {
  const config = await getSupabaseConfig();
  if (!config?.url || !config?.anonKey) {
    return { configured: false, error: 'Supabase URL 或 Key 未配置' };
  }

  const mainCheck = await window.electronAPI.supabaseCheckConnection?.();
  const client = await getClient();
  const { error } = await client.from('devices').select('id').limit(1);
  const tablesReady = !error || !isMissingTableError(error.message);

  return {
    configured: true,
    url: config.url,
    keyLoaded: !!config.anonKey,
    tablesReady,
    apiError: error?.message || null,
    ...mainCheck,
  };
}

export async function ensureSupabaseSchema() {
  if (!window.electronAPI.supabaseEnsureSchema) {
    return { success: false, error: '当前环境不支持自动建表' };
  }
  return window.electronAPI.supabaseEnsureSchema();
}

export async function ensureTablesReady() {
  const probe = await fetchAllDevices();
  if (probe.success) return { success: true, created: false };

  if (!isMissingTableError(probe.error)) {
    return { success: false, error: probe.error || '无法连接 Supabase' };
  }

  return ensureSupabaseSchema();
}

async function getClient() {
  const epoch = getSupabaseClientEpoch();
  const authClient = getAuthClient();

  // 已登录时必须使用带 JWT 的 Auth 客户端，禁止回退到匿名客户端
  if (isAuthenticated()) {
    if (!authClient) {
      console.warn('[Supabase] 已登录但 Auth 客户端未初始化');
      return null;
    }
    if (supabaseClient !== authClient || clientEpoch !== epoch) {
      supabaseClient = authClient;
      clientEpoch = epoch;
    }
    return supabaseClient;
  }

  if (supabaseClient && clientEpoch === epoch) return supabaseClient;

  if (authClient) {
    supabaseClient = authClient;
    clientEpoch = epoch;
    return supabaseClient;
  }

  const config = await getSupabaseConfig();
  if (!config?.url || !config?.anonKey) return null;
  const { createClient } = await import('@supabase/supabase-js');
  supabaseClient = createClient(config.url, config.anonKey);
  clientEpoch = epoch;
  return supabaseClient;
}

/** 写入前校验：必须已登录，并附带 user_id */
function prepareWriteRow(row) {
  const userId = getCurrentUserId();
  if (!userId || !isAuthenticated()) {
    return { success: false, error: '未登录，无法同步到云端' };
  }
  if (!getAuthClient()) {
    return { success: false, error: '认证会话未就绪，请重新登录' };
  }
  return { success: true, row: { ...row, user_id: userId }, userId };
}

async function table(name) {
  const config = await getSupabaseConfig();
  return config.tables[name] || name;
}

// ─── 字段映射 ──────────────────────────────────────────────────

export function deviceToRow(device) {
  return {
    id: device.id,
    name: device.name,
    usage: device.purpose || device.usage || '',
    description: device.description || '',
    software_list: device.software || device.software_list || [],
    machine_id: device.machineId || device.machine_id || null,
    hostname: device.hostname || null,
    last_active: device.lastActiveAt || device.last_active || new Date().toISOString(),
    created_at: device.createdAt || device.created_at || device.registeredAt || new Date().toISOString(),
  };
}

export function deviceFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    purpose: row.usage || '',
    description: row.description || '',
    software: row.software_list || [],
    machineId: row.machine_id || null,
    hostname: row.hostname || null,
    lastActiveAt: row.last_active,
    createdAt: row.created_at,
  };
}

export function noteToRow(note) {
  return {
    id: note.id,
    content: note.content,
    tags: note.tags || [],
    created_at: note.createdAt || note.created_at,
    updated_at: note.updatedAt || note.updated_at || new Date().toISOString(),
  };
}

export function noteFromRow(row) {
  return {
    id: row.id,
    content: row.content,
    tags: row.tags || [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function todoToRow(todo) {
  const tags = todo.tags?.length ? todo.tags : (todo.projectTag ? [todo.projectTag] : []);
  return {
    id: todo.id,
    title: todo.title,
    description: todo.description || '',
    due_date: todo.dueDate || todo.due_date || null,
    priority: PRIORITY_TO_CLOUD[todo.priority] || todo.priority || 'medium',
    tags,
    completed: !!todo.completed,
    created_at: todo.createdAt || todo.created_at,
    updated_at: todo.updatedAt || todo.updated_at || new Date().toISOString(),
  };
}

export function todoFromRow(row) {
  const tags = row.tags || [];
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    dueDate: row.due_date || '',
    priority: PRIORITY_FROM_CLOUD[row.priority] || '中',
    projectTag: tags[0] || '',
    tags,
    completed: !!row.completed,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function vaultToRow(entry) {
  return {
    id: entry.id,
    encrypted_data: entry.encrypted_data,
    category: entry.category || '默认',
    created_at: entry.created_at || entry.createdAt,
    updated_at: entry.updated_at || entry.updatedAt || new Date().toISOString(),
  };
}

function newer(a, b) {
  return new Date(a || 0) >= new Date(b || 0);
}

export function mergeByUpdatedAt(localItems, remoteItems, fromRow) {
  const map = new Map();
  localItems.forEach((item) => map.set(item.id, item));
  remoteItems.forEach((row) => {
    const remote = fromRow(row);
    const local = map.get(remote.id);
    if (!local) {
      map.set(remote.id, remote);
      return;
    }
    const localTs = local.updatedAt || local.lastActiveAt || local.createdAt;
    const remoteTs = remote.updatedAt || remote.lastActiveAt || remote.createdAt;
    map.set(remote.id, newer(remoteTs, localTs) ? remote : local);
  });
  return Array.from(map.values());
}

// ─── 设备 ──────────────────────────────────────────────────────

export async function upsertDevice(device) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置或未登录' };

  const prepared = prepareWriteRow(deviceToRow(device));
  if (!prepared.success) {
    console.error('[Sync] devices:', prepared.error);
    return prepared;
  }

  const tbl = await table('devices');
  const row = prepared.row;
  const payload = {
    name: row.name,
    usage: row.usage,
    description: row.description,
    software_list: row.software_list,
    machine_id: row.machine_id,
    hostname: row.hostname,
    last_active: row.last_active,
    user_id: prepared.userId,
  };

  const { data: updated, error: updateErr } = await client
    .from(tbl)
    .update(payload)
    .eq('id', row.id)
    .select('id');

  if (updateErr) {
    console.error('[Sync] devices update 失败:', updateErr.message);
    return { success: false, error: updateErr.message };
  }
  if (updated?.length) return { success: true };

  const { error: insertErr } = await client.from(tbl).insert({
    id: row.id,
    ...payload,
    created_at: row.created_at || new Date().toISOString(),
  });

  if (insertErr) {
    console.error('[Sync] devices insert 失败:', insertErr.message);
    if (insertErr.code === '23505') {
      return {
        success: false,
        error: '设备 ID 与云端遗留数据冲突。请执行：DELETE FROM devices WHERE user_id IS NULL;',
      };
    }
    return { success: false, error: insertErr.message };
  }
  return { success: true };
}

export async function deleteDeviceFromCloud(id) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置' };
  const tbl = await table('devices');
  const { error } = await client.from(tbl).delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchAllDevices() {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置', devices: [] };
  const tbl = await table('devices');
  const { data, error } = await client.from(tbl).select('*').order('last_active', { ascending: false });
  if (error) return { success: false, error: error.message, devices: [] };
  return { success: true, devices: (data || []).map(deviceFromRow) };
}

// ─── 笔记 ──────────────────────────────────────────────────────

export async function upsertNote(note) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置或未登录' };

  const prepared = prepareWriteRow(noteToRow(note));
  if (!prepared.success) {
    console.error('[Sync] notes:', prepared.error);
    return prepared;
  }

  const tbl = await table('notes');
  const row = prepared.row;
  const { error } = await client.from(tbl).upsert(row, { onConflict: 'id' });
  if (error) {
    console.error('[Sync] notes upsert 失败:', error.message);
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function deleteNoteFromCloud(id) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置' };
  const tbl = await table('notes');
  const { error } = await client.from(tbl).delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchAllNotes() {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置', notes: [] };
  const tbl = await table('notes');
  const { data, error } = await client.from(tbl).select('*').order('updated_at', { ascending: false });
  if (error) return { success: false, error: error.message, notes: [] };
  return { success: true, notes: (data || []).map(noteFromRow) };
}

// ─── 待办 ──────────────────────────────────────────────────────

export async function upsertTodo(todo) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置或未登录' };

  const prepared = prepareWriteRow(todoToRow(todo));
  if (!prepared.success) {
    console.error('[Sync] todos:', prepared.error);
    return prepared;
  }

  const tbl = await table('todos');
  const row = prepared.row;
  const { error } = await client.from(tbl).upsert(row, { onConflict: 'id' });
  if (error) {
    console.error('[Sync] todos upsert 失败:', error.message);
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function deleteTodoFromCloud(id) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置' };
  const tbl = await table('todos');
  const { error } = await client.from(tbl).delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchAllTodos() {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置', todos: [] };
  const tbl = await table('todos');
  const { data, error } = await client.from(tbl).select('*').order('updated_at', { ascending: false });
  if (error) return { success: false, error: error.message, todos: [] };
  return { success: true, todos: (data || []).map(todoFromRow) };
}

// ─── 凭据 ──────────────────────────────────────────────────────

export async function upsertVaultEntry(entry) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置或未登录' };

  const prepared = prepareWriteRow(vaultToRow(entry));
  if (!prepared.success) {
    console.error('[Vault Sync]', prepared.error);
    return prepared;
  }

  const row = prepared.row;
  if (!row.encrypted_data) {
    console.error('[Vault Sync] encrypted_data 为空，entry id:', entry?.id);
    return { success: false, error: '加密数据为空，请确认保险箱已解锁' };
  }

  const tbl = await table('vault');
  const payload = {
    encrypted_data: row.encrypted_data,
    category: row.category,
    updated_at: row.updated_at,
    user_id: prepared.userId,
  };

  const { data: updated, error: updateErr } = await client
    .from(tbl)
    .update(payload)
    .eq('id', row.id)
    .select('id');

  if (updateErr) {
    console.error('[Vault Sync] update 失败:', updateErr.message, updateErr);
    return { success: false, error: updateErr.message };
  }
  if (updated?.length) {
    console.log('[Vault Sync] 已更新:', row.id);
    return { success: true };
  }

  const { error: insertErr } = await client.from(tbl).insert({
    id: row.id,
    ...payload,
    created_at: row.created_at || new Date().toISOString(),
  });

  if (insertErr) {
    console.error('[Vault Sync] insert 失败:', insertErr.message, insertErr);
    if (insertErr.code === '23505') {
      return {
        success: false,
        error:
          '凭据 ID 与云端遗留数据冲突。请在 Supabase SQL Editor 执行：DELETE FROM vault WHERE user_id IS NULL;',
      };
    }
    return { success: false, error: insertErr.message };
  }

  console.log('[Vault Sync] 已新增:', row.id);
  return { success: true };
}

export async function deleteVaultFromCloud(id) {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置' };
  const tbl = await table('vault');
  const { error } = await client.from(tbl).delete().eq('id', id);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function fetchAllVault() {
  const client = await getClient();
  if (!client) return { success: false, error: 'Supabase 未配置', entries: [] };
  const tbl = await table('vault');
  const { data, error } = await client.from(tbl).select('*').order('updated_at', { ascending: false });
  if (error) return { success: false, error: error.message, entries: [] };
  return { success: true, entries: data || [] };
}

// ─── 全量推送 ──────────────────────────────────────────────────

export async function pushAllToCloud({ device, notes, todos, vaultEntries }) {
  const results = {};
  if (device) results.device = await upsertDevice(device);
  if (notes?.length) {
    results.notes = { success: true };
    for (const note of notes) {
      const r = await upsertNote(note);
      if (!r.success) { results.notes = r; break; }
    }
  }
  if (todos?.length) {
    results.todos = { success: true };
    for (const todo of todos) {
      const r = await upsertTodo(todo);
      if (!r.success) { results.todos = r; break; }
    }
  }
  if (vaultEntries?.length) {
    results.vault = { success: true };
    for (const entry of vaultEntries) {
      const r = await upsertVaultEntry(entry);
      if (!r.success) { results.vault = r; break; }
    }
  }
  const allSuccess = Object.values(results).every((r) => r.success);
  return { success: allSuccess, results };
}

/** @deprecated 兼容旧调用 */
export async function syncAll(localDevice, notes, encryptedVault, todos) {
  return pushAllToCloud({ device: localDevice, notes, todos });
}

export async function syncDeviceToCloud(device) {
  return upsertDevice(device);
}

export async function syncNotesToCloud(notes) {
  for (const note of notes) {
    const r = await upsertNote(note);
    if (!r.success) return r;
  }
  return { success: true };
}

export async function syncTodosToCloud(todos) {
  for (const todo of todos) {
    const r = await upsertTodo(todo);
    if (!r.success) return r;
  }
  return { success: true };
}

export async function syncVaultToCloud() {
  return { success: true };
}
