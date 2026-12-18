/* Public runtime configuration. Keep this file in preview mode for GitHub Pages. */
(function (root) {
  'use strict';
  function decodeJwtPayload(token) {
    try {
      const part = String(token || '').split('.')[1];
      if (!part) return null;
      const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
      const text = typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('utf8');
      return JSON.parse(text);
    } catch (_) { return null; }
  }
  function looksLikeServiceRoleKey(key) {
    const payload = decodeJwtPayload(key);
    return /service[_-]?role/i.test(String(key || '')) || payload?.role === 'service_role';
  }
  function isPublishableKey(key) {
    return /^sb_publishable_[A-Za-z0-9_-]+$/.test(String(key || ''));
  }
  function isUnsupportedSupabaseKey(key) {
    const value = String(key || '');
    return value.startsWith('sb_') && !isPublishableKey(value);
  }
  function validateConfig(candidate) {
    const input = candidate || {};
    const requested = input.mode === 'production' ? 'production' : 'preview';
    const url = String(input.SUPABASE_URL || input.supabaseUrl || '').trim();
    const anonKey = String(input.SUPABASE_ANON_KEY || input.supabaseAnonKey || '').trim();
    if (requested !== 'production') return { mode: 'preview', supabaseUrl: '', supabaseAnonKey: '', warning: '' };
    let validUrl = false;
    try { validUrl = /^https:$/.test(new URL(url).protocol) && /\.supabase\.co$/i.test(new URL(url).hostname); } catch (_) { /* invalid */ }
    if (!validUrl || !anonKey || looksLikeServiceRoleKey(anonKey) || isUnsupportedSupabaseKey(anonKey)) return { mode: 'preview', supabaseUrl: '', supabaseAnonKey: '', warning: 'Production configuration is missing, invalid, or contains a prohibited service_role key. Falling back to preview mode.' };
    return { mode: 'production', supabaseUrl: url.replace(/\/$/, ''), supabaseAnonKey: anonKey, warning: '' };
  }
  const isLocalHost = () => ['localhost', '127.0.0.1', '[::1]'].includes(String(root.location?.hostname || '').toLowerCase());
  function installRuntime(candidate) {
    const runtime = validateConfig(candidate);
    root.CAREDODO_RUNTIME_CONFIG = Object.freeze(runtime);
    // Compatibility for the existing local-only intake demo; it remains disabled in production.
    root.CARE_INTAKE_CONFIG = Object.freeze({ mode: runtime.mode, endpoint: '' });
    if (runtime.warning && root.console) root.console.warn('[CareDoDo]', runtime.warning);
    return runtime;
  }
  // Deliberately empty. Add only the Project URL and anon public key when going live.
  installRuntime({ mode: 'preview', SUPABASE_URL: '', SUPABASE_ANON_KEY: '' });
  root.CAREDODO_CONFIG = Object.freeze({
    validateConfig,
    looksLikeServiceRoleKey,
    applyLocalConfig: candidate => isLocalHost() ? installRuntime(candidate) : root.CAREDODO_RUNTIME_CONFIG
  });

  // A dynamically added script does not block deferred scripts. App startup awaits this Promise,
  // so a local override is applied before the first render while public hosts never request it.
  root.CAREDODO_CONFIG_READY = new Promise(resolve => {
    if (!isLocalHost() || !root.document) return resolve();
    const script = root.document.createElement('script');
    script.src = 'config.local.js';
    script.async = false;
    script.onload = script.onerror = () => resolve();
    (root.document.head || root.document.documentElement).appendChild(script);
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = { validateConfig, looksLikeServiceRoleKey, isPublishableKey };
})(typeof window !== 'undefined' ? window : globalThis);
