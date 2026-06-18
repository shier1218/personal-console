import React, { useEffect, useMemo, useState } from 'react';
import {
  loadTodos,
  addTodo,
  updateTodo,
  toggleTodo,
  deleteTodo,
  filterTodos,
  getProjectTags,
} from '../services/todoService';
import { isSupabaseConfigured } from '../services/supabaseService';
import { pullAndMergeFromCloud } from '../services/syncManager';

export default function Todos({ onTodoCountChange }) {
  const [todos, setTodos] = useState([]);
  const [input, setInput] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [dueFilter, setDueFilter] = useState('all');
  const [syncMsg, setSyncMsg] = useState('');

  const refresh = async () => {
    await loadTodos();
    const list = filterTodos({ projectTag: projectFilter, priority: priorityFilter, dueFilter });
    setTodos(list);
    onTodoCountChange?.(list.filter((t) => !t.completed).length);
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    const list = filterTodos({ projectTag: projectFilter, priority: priorityFilter, dueFilter });
    setTodos(list);
    onTodoCountChange?.(list.filter((t) => !t.completed).length);
  }, [projectFilter, priorityFilter, dueFilter]);

  const tags = useMemo(() => getProjectTags(), [todos.length]);

  const handleAdd = async () => {
    if (!input.trim()) return;
    await addTodo(input.trim());
    setInput('');
    await refresh();
  };

  const handleSync = async () => {
    if (!(await isSupabaseConfigured())) {
      setSyncMsg('请先配置 Supabase');
      return;
    }
    const result = await pullAndMergeFromCloud();
    await refresh();
    setSyncMsg(result.success ? '待办同步成功' : `同步失败：${result.error || '未知错误'}`);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-gray-100 bg-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">待办清单</h2>
            <p className="text-sm text-gray-500">按优先级和截止日期自动排序</p>
          </div>
          <button onClick={handleSync} className="btn-secondary text-sm">同步到云端</button>
        </div>
        {syncMsg && <p className="text-xs text-gray-400 mt-1">{syncMsg}</p>}
      </div>

      <div className="px-6 py-3 bg-white border-b border-gray-100 flex gap-2 flex-wrap">
        <input
          className="input-field flex-1 min-w-[280px]"
          placeholder="回车快速添加任务..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
        />
        <select className="input-field w-28" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
          <option value="">全部优先级</option>
          <option value="高">高</option>
          <option value="中">中</option>
          <option value="低">低</option>
        </select>
        <select className="input-field w-28" value={dueFilter} onChange={(e) => setDueFilter(e.target.value)}>
          <option value="all">全部日期</option>
          <option value="today">今天</option>
          <option value="week">本周</option>
        </select>
        <select className="input-field w-36" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
          <option value="">全部项目</option>
          {tags.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
        {todos.map((todo) => (
          <div key={todo.id} className="card p-3">
            <div className="flex items-center gap-2">
              <input type="checkbox" checked={todo.completed} onChange={() => toggleTodo(todo.id).then(refresh)} />
              <button
                onClick={() => setExpandedId(expandedId === todo.id ? '' : todo.id)}
                className={`text-left flex-1 ${todo.completed ? 'line-through text-gray-400' : 'text-gray-700'}`}
              >
                {todo.title}
              </button>
              <span className={`tag ${todo.priority === '高' ? 'bg-red-100 text-red-600' : todo.priority === '中' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>
                {todo.priority}
              </span>
            </div>
            {expandedId === todo.id && (
              <div className="mt-3 pl-6 space-y-2">
                <textarea className="input-field resize-none" rows={2} placeholder="描述"
                  value={todo.description || ''}
                  onChange={(e) => updateTodo(todo.id, { description: e.target.value }).then(refresh)} />
                <div className="flex gap-2">
                  <input type="date" className="input-field w-44" value={todo.dueDate || ''}
                    onChange={(e) => updateTodo(todo.id, { dueDate: e.target.value }).then(refresh)} />
                  <select className="input-field w-24" value={todo.priority}
                    onChange={(e) => updateTodo(todo.id, { priority: e.target.value }).then(refresh)}>
                    <option value="高">高</option>
                    <option value="中">中</option>
                    <option value="低">低</option>
                  </select>
                  <input className="input-field w-40" placeholder="项目标签"
                    value={todo.projectTag || ''}
                    onChange={(e) => updateTodo(todo.id, { projectTag: e.target.value }).then(refresh)} />
                  <button className="btn-ghost text-red-400" onClick={() => deleteTodo(todo.id).then(refresh)}>删除</button>
                </div>
              </div>
            )}
          </div>
        ))}
        {todos.length === 0 && <p className="text-center text-gray-400 py-10">暂无待办任务</p>}
      </div>
    </div>
  );
}
