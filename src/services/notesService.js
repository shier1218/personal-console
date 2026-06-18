import { scopedDataFile } from './userScope';

const NOTES_FILE = 'notes.json';

function notesPath() {
  return scopedDataFile(NOTES_FILE);
}

let notes = [];

export async function loadNotes() {
  const raw = await window.electronAPI.dataRead(notesPath());
  if (raw) {
    try {
      notes = JSON.parse(raw);
    } catch {
      notes = [];
    }
  } else {
    notes = [];
  }
  return getNotes();
}

async function persist() {
  await window.electronAPI.dataWrite(notesPath(), JSON.stringify(notes, null, 2));
}

export async function replaceAllNotes(merged) {
  notes = merged;
  await persist();
}

export function getNotes() {
  return [...notes].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function addNote(content) {
  const tags = extractTags(content);
  const item = {
    id: crypto.randomUUID(),
    content,
    tags,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  notes.unshift(item);
  await persist();
  import('./syncManager').then((m) => m.syncNoteChange(item)).catch(() => {});
  return item;
}

export async function updateNote(id, content) {
  const index = notes.findIndex((n) => n.id === id);
  if (index === -1) return null;
  notes[index] = {
    ...notes[index],
    content,
    tags: extractTags(content),
    updatedAt: new Date().toISOString(),
  };
  await persist();
  import('./syncManager').then((m) => m.syncNoteChange(notes[index])).catch(() => {});
  return notes[index];
}

export async function deleteNote(id) {
  notes = notes.filter((n) => n.id !== id);
  await persist();
  import('./syncManager').then((m) => m.syncNoteDelete(id)).catch(() => {});
}

export function searchNotes(query, tag) {
  let results = getNotes();
  if (tag) {
    results = results.filter((n) => n.tags.includes(tag));
  }
  if (query) {
    const q = query.toLowerCase();
    results = results.filter(
      (n) => n.content.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  return results;
}

export function getAllTags() {
  const tagSet = new Set();
  notes.forEach((n) => n.tags.forEach((t) => tagSet.add(t)));
  return Array.from(tagSet).sort();
}

function extractTags(content) {
  const matches = content.match(/#[\u4e00-\u9fa5\w-]+/g);
  return matches ? [...new Set(matches)] : [];
}

export async function getNotesForSync() {
  const raw = await window.electronAPI.dataRead(notesPath());
  return raw ? JSON.parse(raw) : [];
}
