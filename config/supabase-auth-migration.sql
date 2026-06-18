-- ============================================================
-- Supabase Auth 迁移 + RLS 完整修复脚本
-- 在 Supabase Dashboard → SQL Editor 中执行（可重复执行）
--
-- 策略说明：
--   • 已登录用户（auth.uid() 有值）：只能读写 user_id = auth.uid() 的行
--   • 未登录用户（auth.uid() 为 NULL）：不能读写任何行
-- ============================================================

-- 1. 为四张表添加 user_id（关联 auth.users）
ALTER TABLE devices ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE notes   ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE todos   ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE vault   ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. 索引（按用户查询）
CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices(user_id);
CREATE INDEX IF NOT EXISTS idx_notes_user_id   ON notes(user_id);
CREATE INDEX IF NOT EXISTS idx_todos_user_id   ON todos(user_id);
CREATE INDEX IF NOT EXISTS idx_vault_user_id   ON vault(user_id);

-- 3. 清理 Auth 迁移前的遗留数据（user_id 为空，会导致 RLS 冲突 / 主键冲突）
DELETE FROM devices WHERE user_id IS NULL;
DELETE FROM notes   WHERE user_id IS NULL;
DELETE FROM todos   WHERE user_id IS NULL;
DELETE FROM vault   WHERE user_id IS NULL;

-- 4. 启用 RLS
ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE todos   ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault   ENABLE ROW LEVEL SECURITY;

-- 5. 删除旧的「允许全部」策略（匿名可读写）
DROP POLICY IF EXISTS "Allow all on devices" ON devices;
DROP POLICY IF EXISTS "Allow all on notes"   ON notes;
DROP POLICY IF EXISTS "Allow all on todos"   ON todos;
DROP POLICY IF EXISTS "Allow all on vault"   ON vault;

-- 6. 每张表：仅允许已登录用户读写自己的数据
-- ── devices ──
DROP POLICY IF EXISTS "devices_select_own" ON devices;
DROP POLICY IF EXISTS "devices_insert_own" ON devices;
DROP POLICY IF EXISTS "devices_update_own" ON devices;
DROP POLICY IF EXISTS "devices_delete_own" ON devices;

CREATE POLICY "devices_select_own" ON devices
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "devices_insert_own" ON devices
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "devices_update_own" ON devices
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "devices_delete_own" ON devices
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ── notes ──
DROP POLICY IF EXISTS "notes_select_own" ON notes;
DROP POLICY IF EXISTS "notes_insert_own" ON notes;
DROP POLICY IF EXISTS "notes_update_own" ON notes;
DROP POLICY IF EXISTS "notes_delete_own" ON notes;

CREATE POLICY "notes_select_own" ON notes
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "notes_insert_own" ON notes
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "notes_update_own" ON notes
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "notes_delete_own" ON notes
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ── todos ──
DROP POLICY IF EXISTS "todos_select_own" ON todos;
DROP POLICY IF EXISTS "todos_insert_own" ON todos;
DROP POLICY IF EXISTS "todos_update_own" ON todos;
DROP POLICY IF EXISTS "todos_delete_own" ON todos;

CREATE POLICY "todos_select_own" ON todos
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "todos_insert_own" ON todos
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "todos_update_own" ON todos
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "todos_delete_own" ON todos
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- ── vault ──
DROP POLICY IF EXISTS "vault_select_own" ON vault;
DROP POLICY IF EXISTS "vault_insert_own" ON vault;
DROP POLICY IF EXISTS "vault_update_own" ON vault;
DROP POLICY IF EXISTS "vault_delete_own" ON vault;

CREATE POLICY "vault_select_own" ON vault
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "vault_insert_own" ON vault
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "vault_update_own" ON vault
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "vault_delete_own" ON vault
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- 7. 刷新 PostgREST schema 缓存
NOTIFY pgrst, 'reload schema';
