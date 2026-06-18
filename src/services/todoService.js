import { scopedDataFile } from './userScope';

const TODOS_FILE = 'todos.json';

function todosPath() {
  return scopedDataFile(TODOS_FILE);
}

let todos = [];

function byPriority(priority) {
  if (priority === '高') return 0;
  if (priority === '中') return 1;
  return 2;
}

function isDueSoon(todo) {
  if (!todo.dueDate) return false;
  const due = new Date(todo.dueDate);
  const now = new Date();
  return due.toDateString() === now.toDateString();
}

function sortTodos(items) {
  return [...items].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const p = byPriority(a.priority) - byPriority(b.priority);
    if (p !== 0) return p;
    if (a.dueDate && b.dueDate) return new Date(a.dueDate) - new Date(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

async function persist() {
  await window.electronAPI.dataWrite(todosPath(), JSON.stringify(todos, null, 2));
}

export async function replaceAllTodos(merged) {
  todos = merged;
  await persist();
}

export async function loadTodos() {
  const raw = await window.electronAPI.dataRead(todosPath());
  if (raw) {
    try {
      todos = JSON.parse(raw);
    } catch {
      todos = [];
    }
  } else {
    todos = [];
  }
  return getTodos();
}

export function getTodos() {
  return sortTodos(todos);
}

export function getOpenTodoCount() {
  return todos.filter((t) => !t.completed).length;
}

export async function addTodo(title) {
  const item = {
    id: crypto.randomUUID(),
    title: title.trim(),
    description: '',
    dueDate: '',
    priority: '中',
    projectTag: '',
    completed: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  todos.push(item);
  await persist();
  import('./syncManager').then((m) => m.syncTodoChange(item)).catch(() => {});
  return item;
}

export async function updateTodo(id, updates) {
  const index = todos.findIndex((t) => t.id === id);
  if (index === -1) return null;
  todos[index] = { ...todos[index], ...updates, updatedAt: new Date().toISOString() };
  await persist();
  const { syncTodoChange } = await import('./syncManager');
  await syncTodoChange(todos[index]);
  return todos[index];
}

export async function toggleTodo(id) {
  const todo = todos.find((t) => t.id === id);
  if (!todo) return null;
  todo.completed = !todo.completed;
  todo.updatedAt = new Date().toISOString();
  await persist();
  const { syncTodoChange } = await import('./syncManager');
  await syncTodoChange(todo);
  return todo;
}

export async function deleteTodo(id) {
  todos = todos.filter((t) => t.id !== id);
  await persist();
  const { syncTodoDelete } = await import('./syncManager');
  await syncTodoDelete(id);
}

export function filterTodos({ projectTag = '', priority = '', dueFilter = 'all' }) {
  let list = getTodos();
  if (projectTag) list = list.filter((t) => t.projectTag === projectTag);
  if (priority) list = list.filter((t) => t.priority === priority);
  if (dueFilter === 'today') {
    const today = new Date();
    list = list.filter((t) => t.dueDate && new Date(t.dueDate).toDateString() === today.toDateString());
  }
  if (dueFilter === 'week') {
    const now = new Date();
    const week = new Date(now);
    week.setDate(now.getDate() + 7);
    list = list.filter((t) => t.dueDate && new Date(t.dueDate) <= week);
  }
  return list;
}

export function getProjectTags() {
  return [...new Set(todos.map((t) => t.projectTag).filter(Boolean))];
}

export function getDueTodayTodos() {
  return todos.filter((t) => !t.completed && isDueSoon(t));
}

export async function getTodosForSync() {
  const raw = await window.electronAPI.dataRead(todosPath());
  return raw ? JSON.parse(raw) : [];
}
