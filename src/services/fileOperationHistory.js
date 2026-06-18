/**
 * 文件操作历史（会话内），供追问「移动之前在哪」等上下文回答
 */

let operations = [];

export function recordFileOperation(op) {
  operations.unshift({
    ...op,
    at: op.at || new Date().toISOString(),
  });
  if (operations.length > 30) operations.length = 30;
}

export function getRecentFileOperations(limit = 8) {
  return operations.slice(0, limit);
}

export function getLastFileOperation(type) {
  return operations.find((o) => !type || o.type === type);
}

export function formatOperationsForAi() {
  if (!operations.length) return '（暂无近期操作记录）';
  return operations.slice(0, 6).map((op, i) => {
    if (op.type === 'move') {
      return `${i + 1}. [移动] ${op.fileName}：${op.src} → ${op.dest}（${formatTime(op.at)}）`;
    }
    if (op.type === 'rename') {
      return `${i + 1}. [重命名] ${op.oldName} → ${op.newName}，现路径 ${op.dest}（${formatTime(op.at)}）`;
    }
    if (op.type === 'find') {
      return `${i + 1}. [查找] ${op.fileName} 位于 ${op.path}（${formatTime(op.at)}）`;
    }
    return `${i + 1}. ${op.summary || op.type}`;
  }).join('\n');
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleString('zh-CN', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/** 是否在追问上一轮操作（不应重新搜索） */
export function isFollowUpAboutLastOperation(message) {
  const text = message.trim();
  return /移动之前|之前存|原来在|原先在|之前在哪|原来在哪|原来存|原先存|之前的位置|原来的位置|从哪移|从哪儿移|从什么地方移|刚才移动|刚才那个|上一个文件|之前那个|刚才的文件|它原来|它之前|存哪里了/.test(text)
    && !/刚刚保存|刚下载|刚存|找一下|帮我找|搜索/.test(text);
}

/** 根据操作历史直接回答追问 */
export function answerFollowUpFromHistory(message) {
  if (!isFollowUpAboutLastOperation(message)) return null;

  const lastMove = getLastFileOperation('move');
  const lastFind = getLastFileOperation('find');
  const lastRename = getLastFileOperation('rename');
  const ref = lastMove || lastRename || lastFind;

  if (!ref) {
    return '我这边没有记录到最近的文件操作。你可以再说一下要查哪个文件，或重新执行一次移动/查找。';
  }

  if (lastMove && /移动之前|原来|原先|之前|从哪|存哪|哪里/.test(message)) {
    return `刚才移动的「${lastMove.fileName}」：\n\n📂 移动前：${lastMove.src}\n📂 现在在：${lastMove.dest}\n🕐 操作时间：${new Date(lastMove.at).toLocaleString('zh-CN')}`;
  }

  if (lastRename && /之前|原来|原先|改名前/.test(message)) {
    return `刚才重命名的文件：\n\n📂 原文件名：${lastRename.oldName}\n📂 原路径：${lastRename.src}\n📂 现路径：${lastRename.dest}`;
  }

  if (lastFind && /哪|位置|路径/.test(message)) {
    return `刚才查到的文件「${lastFind.fileName}」位于：\n📁 ${lastFind.path}`;
  }

  if (ref.type === 'move') {
    return `最近一次操作是移动「${ref.fileName}」：\n📂 原路径：${ref.src}\n📂 现路径：${ref.dest}`;
  }

  return null;
}

export function recordMove({ fileName, src, dest }) {
  recordFileOperation({ type: 'move', fileName, src, dest });
}

export function recordFind({ fileName, path }) {
  recordFileOperation({ type: 'find', fileName, path });
}

export function recordRename({ oldName, newName, src, dest }) {
  recordFileOperation({ type: 'rename', oldName, newName, src, dest });
}
