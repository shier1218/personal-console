import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';

const content = readFileSync('config/supabase.js', 'utf8');
const cfg = new Function(`return (${content.match(/export\s+default\s+(\{[\s\S]*\})/)[1]})`)();
const c = createClient(cfg.url, cfg.anonKey);

const r = await c.from('vault').select('id, user_id, encrypted_data, category').limit(3);
console.log('SELECT error:', r.error?.message || 'none');
console.log('rows:', JSON.stringify(r.data, null, 2));

const ins = await c.from('vault').insert({
  id: crypto.randomUUID(),
  encrypted_data: 'test-cipher',
  category: 'probe',
});
console.log('anon INSERT:', ins.error?.message || 'success', ins.error?.code || '');
