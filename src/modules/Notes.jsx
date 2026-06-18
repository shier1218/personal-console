import React, { useState, useEffect } from 'react';
import {
  loadNotes,
  addNote,
  deleteNote,
  searchNotes,
  getAllTags,
} from '../services/notesService';

function NoteCard({ note, onDelete }) {
  const renderContent = (content) => {
    const parts = content.split(/(#[\u4e00-\u9fa5\w-]+)/g);
    return parts.map((part, i) =>
      part.startsWith('#') ? (
        <span key={i} className="text-primary-600 font-medium">{part}</span>
      ) : (
        <span key={i}>{part}</span>
      )
    );
  };

  const formatTime = (iso) => {
    const d = new Date(iso);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
    return d.toLocaleDateString('zh-CN', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  return (
    <div className="card p-4 group hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <p className="text-sm text-gray-700 whitespace-pre-wrap flex-1 leading-relaxed">
          {renderContent(note.content)}
        </p>
        <button
          onClick={() => onDelete(note.id)}
          className="btn-ghost text-xs text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2"
        >
          删除
        </button>
      </div>
      <div className="flex items-center gap-2 mt-3">
        <span className="text-xs text-gray-400">{formatTime(note.createdAt)}</span>
        {note.tags.map((tag) => (
          <span key={tag} className="tag bg-primary-50 text-primary-600">{tag}</span>
        ))}
      </div>
    </div>
  );
}

export default function Notes() {
  const [notes, setNotes] = useState([]);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [tags, setTags] = useState([]);

  const refresh = async () => {
    await loadNotes();
    setNotes(searchNotes(search, activeTag || undefined));
    setTags(getAllTags());
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    setNotes(searchNotes(search, activeTag || undefined));
  }, [search, activeTag]);

  const handleAdd = async () => {
    if (!input.trim()) return;
    await addNote(input.trim());
    setInput('');
    refresh();
  };

  const handleDelete = async (id) => {
    await deleteNote(id);
    refresh();
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-gray-100 bg-white">
        <h2 className="text-lg font-semibold text-gray-800">快速笔记</h2>
        <p className="text-sm text-gray-500">随时记录想法，用 #标签 分类</p>
      </div>

      {/* 快速输入 */}
      <div className="px-6 py-4 bg-white border-b border-gray-100">
        <div className="flex gap-3">
          <input
            className="input-field flex-1 text-base"
            placeholder="记录一个想法... 使用 #标签 分类，如 #南阳项目 #灵感 #待办"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            autoFocus
          />
          <button onClick={handleAdd} disabled={!input.trim()} className="btn-primary shrink-0 px-6">
            记录
          </button>
        </div>
      </div>

      {/* 搜索与标签筛选 */}
      <div className="px-6 py-3 bg-white border-b border-gray-100 flex gap-3 items-center flex-wrap">
        <input
          className="input-field max-w-xs"
          placeholder="搜索笔记..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {tags.length > 0 && (
          <div className="flex gap-1.5 flex-wrap">
            <button
              onClick={() => setActiveTag('')}
              className={`tag cursor-pointer ${
                !activeTag ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              全部
            </button>
            {tags.map((tag) => (
              <button
                key={tag}
                onClick={() => setActiveTag(activeTag === tag ? '' : tag)}
                className={`tag cursor-pointer ${
                  activeTag === tag ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 笔记列表 */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {notes.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-lg">还没有笔记</p>
            <p className="text-sm mt-1">在上方输入框记录你的第一个想法</p>
          </div>
        ) : (
          <div className="space-y-3 max-w-3xl">
            {notes.map((note) => (
              <NoteCard key={note.id} note={note} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
