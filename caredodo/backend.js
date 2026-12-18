/* Production-only Supabase adapter. The CDN dependency is imported only after config validation. */
(function (root) {
  'use strict';
  const normalizeZip = value => {
    const match = String(value || '').trim().match(/^(\d{5})(?:-\d{4})?$/);
    return match ? match[1] : '';
  };
  const lookupSampleZip = (zip, data) => {
    const normalized = normalizeZip(zip);
    const city = data?.cities?.find(item => item.zips.includes(normalized));
    return city ? { zip: normalized, city, empty: false } : { zip: normalized, city: null, empty: true };
  };
  const config = () => root.CAREDODO_RUNTIME_CONFIG || { mode: 'preview' };
  let clientPromise;
  async function client() {
    const runtime = config();
    if (runtime.mode !== 'production') return null;
    if (!clientPromise) clientPromise = import('https://esm.sh/@supabase/supabase-js@2.120.1?bundle').then(({ createClient }) => createClient(runtime.supabaseUrl, runtime.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));
    return clientPromise;
  }
  async function getSession() { const c = await client(); if (!c) return null;
    const { data, error } = await c.auth.getSession();
    if (error) throw error;
    return data.session; }
  async function getProfile() { const c = await client(); const session = await getSession(); if (!c || !session) return null; const { data, error } = await c.from('profiles').select('id,role,display_name,preferred_language').eq('id', session.user.id).single(); if (error) throw error; return data; }
  // Supabase uses the URL fragment for confirmation tokens, as does our router.
  const accountRedirect = () => location.origin + location.pathname;
  async function signInWithMagicLink(email, requestedRole, createAccount) { const c = await client(); if (!c) return { mode: 'preview' }; const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: Boolean(createAccount), emailRedirectTo: accountRedirect(), data: { requested_role: requestedRole } } }); if (error) throw error; return { sent: true }; }
  async function signInWithPassword(email, password, requestedRole, createAccount) { const c = await client(); if (!c) return { mode: 'preview' }; const response = createAccount ? await c.auth.signUp({ email, password, options: { emailRedirectTo: accountRedirect(), data: { requested_role: requestedRole } } }) : await c.auth.signInWithPassword({ email, password }); if (response.error) throw response.error; return response.data; }
  async function signOut() { const c = await client(); if (c) { const { error } = await c.auth.signOut(); if (error) throw error; } }
  async function updateProfile(values) { const c = await client(); const session = await getSession(); if (!c || !session) throw new Error('Please sign in first.'); const { error } = await c.from('profiles').update({ display_name: values.display_name || null, preferred_language: values.preferred_language || null }).eq('id', session.user.id).select('id').single(); if (error) throw error; }
  // The first page never downloads private notes or contact information.
  // RLS remains authoritative for both the list and individual detail reads.
  async function requestPage({ staff, page, size, status, zip, service, reference, oldest }) {
    const c = await client();
    const session = await getSession();
    if (!c || !session) throw new Error('Session required');
    let query = c.from('intake_requests')
      .select('id,zip,service,status,created_at,updated_at', { count: 'exact' });
    if (!staff) query = query.eq('user_id', session.user.id);
    if (zip) query = query.eq('zip', zip);
    if (service) query = query.eq('service', service);
    if (reference) {
      // The displayed reference is the first 32 bits. Return every matching UUID.
      if (!/^[0-9a-f]{8}$/.test(reference)) throw new Error('Invalid reference');
      query = query.gte('id', reference + '-0000-0000-0000-000000000000')
        .lte('id', reference + '-ffff-ffff-ffff-ffffffffffff');
    }
    if (status) query = query.eq('status', status);
    const { data, error, count } = await query.order('created_at', { ascending: oldest })
      .order('id', { ascending: oldest }).range(page * size, (page + 1) * size - 1);
    if (error && error.code !== 'PGRST103') throw error;
    return { rows: data || [], count: count ?? 0 };
  }

  async function requestDetails(id) {
    const c = await client();
    if (!c) throw new Error('Session required');
    const fields = 'id,status,updated_at,preferred_language,contact_email,contact_phone,message';
    const get = columns => c.from('intake_requests').select(columns).eq('id', id).single();
    let result = await get(fields + ',status_history');
    // Older databases still support the original details and status editor.
    if (result.error?.code === '42703') result = await get(fields);
    if (result.error) throw result.error;
    return result.data;
  }

  const noteFields = 'id,author_id,created_at,body';
  async function staffNotes(id) {
    const c = await client();
    const { data, error } = await c.from('intake_staff_notes').select(noteFields)
      .eq('request_id', id).order('created_at', { ascending: false })
      .order('id', { ascending: false }).limit(21);
    if (error) throw error;
    return data;
  }

  async function addStaffNote(requestId, noteId, body) {
    const c = await client();
    const { data, error } = await c.from('intake_staff_notes')
      .insert({ request_id: requestId, id: noteId, body }).select(noteFields).single();
    if (!error) return data;
    if (error.code === '23505') {
      // A previous attempt may have committed before the response was interrupted.
      const saved = await c.from('intake_staff_notes').select(noteFields)
        .eq('request_id', requestId).eq('id', noteId).single();
      if (!saved.error && saved.data.body === body) return saved.data;
    }
    throw error;
  }

  async function submitIntake(values) {
    const c = await client();
    if (!c) return { mode: 'preview' };
    if (!values.consent) throw new Error('Consent is required.');
    const session = await getSession();
    const userId = session?.user?.id ?? null;
    if (userId !== values.accountId) throw new Error('Account changed');
    const payload = {
      user_id: userId, zip: normalizeZip(values.zip), service: values.service || null,
      preferred_language: values.preferred_language || null, contact_email: values.contact_email || null,
      contact_phone: values.contact_phone || null, message: values.message || null,
      consent: true, consent_version: 'draft-pending-legal-review'
    };
    if (!payload.zip) throw new Error('A valid five-digit ZIP code is required.');
    const insert = c.from('intake_requests').insert(payload);
    // Anonymous users have no read access, even to the row they just submitted.
    const { error, data } = await (session ? insert.select('id').single() : insert);
    if (error) throw error;
    return { submitted: true, linked: Boolean(session), id: data?.id };
  }
  async function lookupServiceAreas(zip) { const c = await client(); const normalized = normalizeZip(zip); if (!c || !normalized) return []; const { data, error } = await c.from('service_areas').select('zip,city,service,status,approved_by,effective_date').eq('zip', normalized); if (error) throw error; return data || []; }
  async function updateRequestStatus(id, status, updatedAt) {
    if (config().mode !== 'production') return { mode: 'preview' };
    const c = await client();
    const { data, error } = await c.from('intake_requests').update({ status })
      .eq('id', id).eq('updated_at', updatedAt).select('id,status,updated_at').maybeSingle();
    if (error) throw error;
    // RLS or a concurrent edit can produce a successful response with zero changed rows.
    if (!data || data.status !== status) throw new Error('Update not confirmed');
    return data;
  }
  const api = { isProduction: () => config().mode === 'production', normalizeZip, lookupSampleZip, getSession, getProfile, signInWithMagicLink, signInWithPassword, signOut, updateProfile, requestPage, requestDetails, staffNotes, addStaffNote, submitIntake, lookupServiceAreas, updateRequestStatus };
  root.CareBackend = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) module.exports = { normalizeZip, lookupSampleZip };
})(typeof window !== 'undefined' ? window : globalThis);
