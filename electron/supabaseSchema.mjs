/**
 * Supabase 表检查（仅通过 @supabase/supabase-js，不直连 PostgreSQL）
 */
import { createClient } from '@supabase/supabase-js';

const REQUIRED_TABLES = ['devices', 'notes', 'todos', 'vault'];

function isMissingTableError(message = '') {
  return message.includes('Could not find the table') || message.includes('PGRST205');
}

export function createSupabaseClient(config) {
  if (!config?.url || !config?.anonKey) return null;
  return createClient(config.url, config.anonKey);
}

export async function checkTablesExist(client, tableNames = REQUIRED_TABLES) {
  const existing = [];
  const missing = [];

  for (const table of tableNames) {
    const { error } = await client.from(table).select('id').limit(1);
    if (error && isMissingTableError(error.message)) {
      missing.push(table);
      continue;
    }
    if (error) {
      return {
        success: false,
        error: `${table}: ${error.message}`,
        existing,
        missing,
        tablesReady: false,
      };
    }
    existing.push(table);
  }

  return {
    success: true,
    existing,
    missing,
    tablesReady: missing.length === 0,
  };
}

/**
 * 检查 Supabase 数据表是否已创建（无法通过客户端执行 DDL，需先在 Dashboard 执行 SQL）
 */
export async function ensureSupabaseSchema(config) {
  const client = createSupabaseClient(config);
  if (!client) {
    return { success: false, error: 'Supabase URL 或 Key 未配置' };
  }

  const check = await checkTablesExist(client);
  if (!check.success) return check;

  if (check.missing.length > 0) {
    return {
      success: false,
      error: `数据库表未创建: ${check.missing.join(', ')}。请在 Supabase Dashboard → SQL Editor 中执行 config/supabase-schema.sql`,
      missingTables: check.missing,
      needsManualSetup: true,
    };
  }

  return { success: true, created: false, tables: check.existing };
}
