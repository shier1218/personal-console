/**
 * 拖入文件暂存区（会话级持久，切换模块不丢失）
 */

let items = [];
const listeners = new Set();

function snapshot() {
  return items.map((item) => ({ ...item }));
}

function notify() {
  const data = snapshot();
  listeners.forEach((fn) => fn(data));
}

export function subscribeFileStaging(listener) {
  listeners.add(listener);
  listener(snapshot());
  return () => listeners.delete(listener);
}

export function getStagingItems() {
  return snapshot();
}

export function getCheckedStagingItems() {
  return items.filter((item) => item.checked && !item.completed);
}

function normalizeFile(file) {
  return {
    id: crypto.randomUUID(),
    name: file.name,
    path: file.path,
    size: file.size,
    isDirectory: !!file.isDirectory,
    checked: true,
    completed: false,
  };
}

export function addFilesToStaging(files) {
  if (!files?.length) return;
  const existing = new Set(items.map((i) => i.path));
  let added = false;
  files.forEach((file) => {
    if (!file?.path || file.isDirectory || existing.has(file.path)) return;
    items.unshift(normalizeFile(file));
    existing.add(file.path);
    added = true;
  });
  if (added) notify();
}

export function clearStaging() {
  if (!items.length) return;
  items = [];
  notify();
}

export function removeStagingItem(id) {
  const next = items.filter((i) => i.id !== id);
  if (next.length === items.length) return;
  items = next;
  notify();
}

export function toggleStagingCheck(id) {
  const item = items.find((i) => i.id === id);
  if (!item || item.completed) return;
  item.checked = !item.checked;
  notify();
}

export function setStagingCheckAll(checked) {
  let changed = false;
  items.forEach((item) => {
    if (item.completed) return;
    if (item.checked !== checked) {
      item.checked = checked;
      changed = true;
    }
  });
  if (changed) notify();
}

export function selectOnlyStagingItem(id) {
  let changed = false;
  items.forEach((item) => {
    const next = item.id === id && !item.completed;
    if (item.checked !== next) {
      item.checked = next;
      changed = true;
    } else if (item.id !== id && item.checked && !item.completed) {
      item.checked = false;
      changed = true;
    }
  });
  if (changed) notify();
}

export function markStagingCompleted(ids) {
  const idSet = new Set(ids);
  let changed = false;
  items.forEach((item) => {
    if (idSet.has(item.id) && !item.completed) {
      item.completed = true;
      item.checked = false;
      changed = true;
    }
  });
  if (changed) notify();
}

export function updateStagingItemByPath(oldPath, updates) {
  const item = items.find((i) => i.path === oldPath);
  if (!item) return;
  if (updates.path) item.path = updates.path;
  if (updates.name) item.name = updates.name;
  notify();
}

export function getStagingStats() {
  const pending = items.filter((i) => !i.completed);
  const checked = pending.filter((i) => i.checked);
  return {
    total: items.length,
    pending: pending.length,
    checked: checked.length,
    completed: items.filter((i) => i.completed).length,
  };
}
