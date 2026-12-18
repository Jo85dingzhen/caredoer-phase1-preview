/* Local-only override template. Copy to config.local.js (gitignored) to test production mode on localhost.
   Only applied on localhost / 127.0.0.1 / [::1]. Use only the publishable (or legacy anon) key - never sb_secret_ or service_role. */
(function (root) {
  'use strict';
  if (!['localhost', '127.0.0.1', '[::1]'].includes(String(root.location?.hostname || '').toLowerCase())) return;
  root.CAREDODO_CONFIG?.applyLocalConfig({
    mode: 'production',
    SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_ANON_KEY: '' // paste the sb_publishable_... key here
  });
})(window);
