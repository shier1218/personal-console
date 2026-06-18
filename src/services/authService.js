/**
 * Supabase Auth：登录、注册、会话持久化
 */
import { setActiveUserId, clearActiveUserId } from './userScope';
import { bumpSupabaseClientEpoch } from './supabaseClientRegistry';

async function readSupabaseConfig() {
  return window.electronAPI.readConfig('supabase');
}

let supabase = null;
let currentSession = null;
const listeners = new Set();

function notify(session) {
  currentSession = session;
  if (session?.user?.id) {
    setActiveUserId(session.user.id);
  } else {
    clearActiveUserId();
  }
  listeners.forEach((fn) => {
    try { fn(session); } catch { /* ignore */ }
  });
}

export function getAuthClient() {
  return supabase;
}

export function getCurrentSession() {
  return currentSession;
}

export function getCurrentUser() {
  return currentSession?.user ?? null;
}

export function getCurrentUserId() {
  return currentSession?.user?.id ?? null;
}

export function getCurrentUserEmail() {
  return currentSession?.user?.email ?? null;
}

export function isAuthenticated() {
  return !!currentSession?.user;
}

export function onAuthStateChange(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export async function initAuth() {
  const config = await readSupabaseConfig();
  if (!config?.url || !config?.anonKey) {
    notify(null);
    return null;
  }

  const { createClient } = await import('@supabase/supabase-js');
  supabase = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) console.warn('[Auth] getSession:', error.message);

  supabase.auth.onAuthStateChange((_event, session) => {
    notify(session);
    bumpSupabaseClientEpoch();
  });

  notify(session);
  if (session) bumpSupabaseClientEpoch();
  return session;
}

export async function signUp(email, password) {
  if (!supabase) await initAuth();
  if (!supabase) return { success: false, error: 'Supabase 未配置' };

  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
  if (error) return { success: false, error: error.message };

  if (data.session) {
    notify(data.session);
    return { success: true, session: data.session };
  }
  return {
    success: true,
    needsEmailConfirmation: true,
    message: '注册成功，请查收邮件完成验证后再登录',
  };
}

export async function signIn(email, password) {
  if (!supabase) await initAuth();
  if (!supabase) return { success: false, error: 'Supabase 未配置' };

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) return { success: false, error: error.message };

  notify(data.session);
  bumpSupabaseClientEpoch();
  return { success: true, session: data.session };
}

export async function signOut() {
  if (supabase) {
    await supabase.auth.signOut();
  }
  notify(null);
  bumpSupabaseClientEpoch();
  return { success: true };
}
