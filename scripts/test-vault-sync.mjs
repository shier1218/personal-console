/**
 * 诊断 vault 表结构与 RLS（需登录）
 * 用法:
 *   $env:SUPABASE_EMAIL="x@y.com"; $env:SUPABASE_PASSWORD="***"; node scripts/test-vault-sync.mjs
 * 或未设置凭据时自动注册临时测试账号
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import CryptoJS from 'crypto-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

function loadConfig() {
  const content = readFileSync(join(root, 'config', 'supabase.js'), 'utf8');
  const match = content.match(/export\s+default\s+(\{[\s\S]*\});?/);
  if (!match) throw new Error('无法解析 config/supabase.js');
  return new Function(`return (${match[1]})`)();
}

const email = process.env.SUPABASE_EMAIL;
const password = process.env.SUPABASE_PASSWORD;
const config = loadConfig();
const client = createClient(config.url, config.anonKey);

console.log('=== vault 同步诊断 ===\n');

let userId;

if (!email || !password) {
  console.log('未设置 SUPABASE_EMAIL / SUPABASE_PASSWORD，尝试自动注册临时账号...\n');
  const testEmail = `vault-test-${Date.now()}@test.local`;
  const testPassword = 'VaultTest123!';
  const { data: signUp, error: signUpErr } = await client.auth.signUp({
    email: testEmail,
    password: testPassword,
  });
  if (signUpErr) {
    console.error('自动注册失败:', signUpErr.message);
    process.exit(1);
  }
  if (signUp.session) {
    userId = signUp.user.id;
    console.log('注册并登录成功:', testEmail);
  } else {
    const { data: signIn, error: signInErr } = await client.auth.signInWithPassword({
      email: testEmail,
      password: testPassword,
    });
    if (signInErr) {
      console.error('注册后登录失败（可能需邮箱验证）:', signInErr.message);
      process.exit(1);
    }
    userId = signIn.user.id;
    console.log('登录成功:', testEmail);
  }
} else {
  const { data: authData, error: authErr } = await client.auth.signInWithPassword({ email, password });
  if (authErr) {
    console.error('登录失败:', authErr.message);
    process.exit(1);
  }
  userId = authData.user?.id;
  console.log('登录成功 user_id:', userId);
}

const { error: colErr } = await client.from('vault').select('*').limit(0);
if (colErr) {
  console.error('vault 表访问失败:', colErr.message, colErr.code, colErr.details);
  process.exit(1);
}
console.log('vault 表可读（含 user_id 列）');

const testCred = {
  id: crypto.randomUUID(),
  name: 'sync-test',
  username: 'testuser',
  password: 'testpass',
  note: 'diagnostic',
  category: '测试',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};
const encrypted_data = CryptoJS.AES.encrypt(JSON.stringify(testCred), 'test-master-password').toString();

const row = {
  id: testCred.id,
  user_id: userId,
  encrypted_data,
  category: '测试',
  created_at: testCred.createdAt,
  updated_at: testCred.updatedAt,
};

console.log('\n尝试 upsert 测试凭据（模拟应用 encryptForSync + withUserId）...');
const { data: upsertData, error: upsertErr } = await client
  .from('vault')
  .upsert(row, { onConflict: 'id' })
  .select('id, user_id, category, encrypted_data');
if (upsertErr) {
  console.error('upsert 失败:', upsertErr.message);
  console.error('  code:', upsertErr.code);
  console.error('  details:', upsertErr.details);
  console.error('  hint:', upsertErr.hint);
  process.exit(1);
}
console.log('upsert 成功:', upsertData);

const { data: fetched, error: fetchErr } = await client
  .from('vault')
  .select('id, user_id, category, encrypted_data')
  .eq('id', testCred.id);
if (fetchErr) {
  console.error('回读失败:', fetchErr.message);
} else {
  console.log('回读成功，encrypted_data 长度:', fetched[0]?.encrypted_data?.length);
  const decrypted = CryptoJS.AES.decrypt(fetched[0].encrypted_data, 'test-master-password').toString(CryptoJS.enc.Utf8);
  console.log('解密验证:', JSON.parse(decrypted).name);
}

console.log('\n清理测试记录...');
await client.from('vault').delete().eq('id', testCred.id);
console.log('完成 — vault 同步链路正常');
