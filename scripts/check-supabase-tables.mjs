/**
 * 检查 Supabase 数据表是否已创建（通过 supabase-js）
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

function loadConfig() {
  const content = readFileSync(join(root, 'config', 'supabase.js'), 'utf8');
  const match = content.match(/export\s+default\s+(\{[\s\S]*\});?/);
  if (!match) throw new Error('无法解析 config/supabase.js');
  // eslint-disable-next-line no-new-func
  return new Function(`return (${match[1]})`)();
}

const config = loadConfig();
const client = createClient(config.url, config.anonKey);
const tables = ['devices', 'notes', 'todos', 'vault'];

for (const t of tables) {
  const { error } = await client.from(t).select('id').limit(1);
  console.log(`${t}: ${error ? `缺失或不可访问 (${error.message})` : 'OK'}`);
}
