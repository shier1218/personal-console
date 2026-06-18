import React, { useRef } from 'react';

import { getFileIcon } from '../../utils/fileIcons';

import { setFileDragData } from '../../utils/fileDrag';

import { looksLikeFilesystemPath, normalizePathInput } from '../../services/fileService';

import {

  addFilesToStaging,

  clearStaging,

  removeStagingItem,

  toggleStagingCheck,

  setStagingCheckAll,

  getStagingStats,

} from '../../services/fileStagingService';



function formatSize(bytes) {

  if (!bytes) return '';

  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;

}



export default function FileStagingTray({ onProcessSingle, onDropFiles, onPastePaths }) {

  const items = onDropFiles.items;

  const dragDepth = useRef(0);



  const stats = getStagingStats();

  const pendingItems = items.filter((i) => !i.completed);

  const allPendingChecked = pendingItems.length > 0 && pendingItems.every((i) => i.checked);



  const handleDragOver = (e) => {

    e.preventDefault();

    e.stopPropagation();

    const isInternal = e.dataTransfer.types?.includes('application/x-console-file-path');

    e.dataTransfer.dropEffect = isInternal ? 'move' : 'copy';

  };



  const handleDragEnter = (e) => {

    e.preventDefault();

    e.stopPropagation();

    dragDepth.current += 1;

  };



  const handleDragLeave = (e) => {

    e.stopPropagation();

    dragDepth.current -= 1;

    if (dragDepth.current <= 0) dragDepth.current = 0;

  };



  const handleDrop = async (e) => {

    e.preventDefault();

    e.stopPropagation();

    dragDepth.current = 0;

    const files = await onDropFiles.resolve(e.dataTransfer);

    if (files.length) addFilesToStaging(files);

  };



  const handlePaste = async (e) => {

    const text = e.clipboardData.getData('text');

    if (!text?.trim() || !onPastePaths) return;

    const lines = text.split(/\r?\n/).map((l) => normalizePathInput(l)).filter(Boolean);

    if (lines.some((line) => looksLikeFilesystemPath(line))) {

      e.preventDefault();

      await onPastePaths(text);

    }

  };



  const handleStagingDragStart = (e, item) => {

    if (item.completed) return;

    e.stopPropagation();

    setFileDragData(e.dataTransfer, [item.path]);

  };



  return (

    <div

      className="border-b border-gray-100 bg-white shrink-0"

      onDragOver={handleDragOver}

      onDragEnter={handleDragEnter}

      onDragLeave={handleDragLeave}

      onDrop={handleDrop}

      onPaste={handlePaste}

    >

      <div className="px-3 py-2 flex items-center justify-between gap-2">

        <div className="min-w-0">

          <h3 className="text-xs font-semibold text-gray-700">待处理文件</h3>

          <p className="text-[11px] text-gray-400 truncate">

            {items.length ? `${stats.pending} 个待处理 · ${stats.completed} 个已完成` : '拖入或粘贴文件路径到此处'}

          </p>

        </div>

        {items.length > 0 && (

          <button

            type="button"

            onClick={clearStaging}

            className="btn-ghost text-[11px] text-red-500 shrink-0 px-2 py-1"

          >

            清空

          </button>

        )}

      </div>



      {items.length === 0 ? (

        <div className="mx-3 mb-3 rounded-lg border border-dashed border-gray-200 bg-gray-50/80 px-3 py-4 text-center">

          <p className="text-[11px] text-gray-400">从资源管理器或左侧文件列表拖入</p>

          <p className="text-[10px] text-gray-300 mt-1">也可粘贴文件路径 · 勾选后由 AI 处理</p>

        </div>

      ) : (

        <div className="max-h-44 overflow-y-auto px-2 pb-2 space-y-1">

          {pendingItems.length > 0 && (

            <label className="flex items-center gap-2 px-2 py-1 text-[11px] text-gray-500 cursor-pointer">

              <input

                type="checkbox"

                checked={allPendingChecked}

                onChange={(e) => setStagingCheckAll(e.target.checked)}

              />

              全选待处理文件

            </label>

          )}

          {items.map((item) => (

            <div

              key={item.id}

              draggable={!item.completed}

              onDragStart={(e) => handleStagingDragStart(e, item)}

              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${

                item.completed

                  ? 'bg-gray-50 opacity-60'

                  : item.checked

                    ? 'bg-primary-50 ring-1 ring-primary-100'

                    : 'bg-gray-50 hover:bg-gray-100'

              } ${!item.completed ? 'cursor-grab active:cursor-grabbing' : ''}`}

            >

              {!item.completed ? (

                <input

                  type="checkbox"

                  checked={!!item.checked}

                  onChange={() => toggleStagingCheck(item.id)}

                  className="shrink-0"

                  onClick={(e) => e.stopPropagation()}

                />

              ) : (

                <span className="text-green-600 text-[11px] shrink-0 w-4 text-center" title="已完成">✓</span>

              )}

              <span className="w-4 shrink-0 text-base leading-none flex items-center justify-center">

                {getFileIcon(item)}

              </span>

              <div className="min-w-0 flex-1">

                <p className={`truncate font-medium ${item.completed ? 'text-gray-400 line-through' : 'text-gray-800'}`}>

                  {item.name}

                  {item.completed && <span className="ml-1 text-green-600 no-underline">已完成</span>}

                </p>

                <p className="text-[10px] text-gray-400 truncate" title={item.path}>{item.path}</p>

              </div>

              {item.size ? (

                <span className="text-[10px] text-gray-400 shrink-0">{formatSize(item.size)}</span>

              ) : null}

              {!item.completed ? (

                <button

                  type="button"

                  onClick={() => onProcessSingle(item.id)}

                  className="btn-primary text-[10px] px-2 py-0.5 shrink-0"

                >

                  处理

                </button>

              ) : (

                <button

                  type="button"

                  onClick={() => removeStagingItem(item.id)}

                  className="btn-ghost text-[10px] text-gray-400 px-1.5 py-0.5 shrink-0"

                  title="从暂存区移除"

                >

                  移除

                </button>

              )}

            </div>

          ))}

        </div>

      )}

    </div>

  );

}


