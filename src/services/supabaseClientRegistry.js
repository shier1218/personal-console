/** 避免 authService 与 supabaseService 循环依赖 */

let clientEpoch = 0;

export function bumpSupabaseClientEpoch() {
  clientEpoch += 1;
}

export function getSupabaseClientEpoch() {
  return clientEpoch;
}
