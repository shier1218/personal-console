export function getFileExtension(filename) {
  if (!filename || !filename.includes('.')) return '';
  return filename.slice(filename.lastIndexOf('.')).toLowerCase();
}

export function getFileIcon(file) {
  if (file?.isDirectory) return '📁';

  const ext = getFileExtension(file?.name || '');

  const iconMap = {
    '.exe': '⚙️',
    '.msi': '⚙️',
    '.zip': '🗜️',
    '.rar': '🗜️',
    '.7z': '🗜️',
    '.tar': '🗜️',
    '.gz': '🗜️',
    '.jpg': '🖼️',
    '.jpeg': '🖼️',
    '.png': '🖼️',
    '.gif': '🖼️',
    '.webp': '🖼️',
    '.svg': '🖼️',
    '.mp4': '🎬',
    '.mov': '🎬',
    '.avi': '🎬',
    '.mkv': '🎬',
    '.mp3': '🎵',
    '.wav': '🎵',
    '.flac': '🎵',
    '.pdf': '📕',
    '.doc': '📘',
    '.docx': '📘',
    '.xls': '📗',
    '.xlsx': '📗',
    '.ppt': '📙',
    '.pptx': '📙',
    '.txt': '📝',
    '.md': '📝',
    '.js': '💻',
    '.ts': '💻',
    '.jsx': '💻',
    '.tsx': '💻',
    '.py': '💻',
    '.java': '💻',
    '.cpp': '💻',
  };

  return iconMap[ext] || '📄';
}

export function getTypeSortKey(file) {
  if (file.isDirectory) return '\x00_folder';
  const ext = getFileExtension(file.name) || '\x01_noext';
  return ext;
}
