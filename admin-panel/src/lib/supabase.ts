import { createClient } from '@supabase/supabase-js';
import { ADMIN_API_BASE } from './auth';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const adminDataFetch: typeof fetch = async (input, init) => {
  const requestUrl = new URL(input instanceof Request ? input.url : input.toString());
  const restPrefix = '/rest/v1/';
  if (requestUrl.origin !== new URL(supabaseUrl).origin || !requestUrl.pathname.startsWith(restPrefix)) {
    return fetch(input, init);
  }

  const restPath = `${requestUrl.pathname.slice(restPrefix.length)}${requestUrl.search}`;
  const proxyUrl = `${ADMIN_API_BASE}/api/admin/users?data_path=${encodeURIComponent(restPath)}`;
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
  try {
    const session = JSON.parse(localStorage.getItem('satria_admin_user') || 'null');
    if (session?.sessionToken) headers.set('x-satria-admin-session', session.sessionToken);
  } catch { /* The API will return an authentication error if no session exists. */ }

  const requestInit: RequestInit = {
    ...init,
    headers,
    cache: 'no-store',
    signal: init?.signal || AbortSignal.timeout(20000),
  };
  if (!requestInit.method && input instanceof Request) requestInit.method = input.method;
  if (requestInit.body === undefined && input instanceof Request && input.body) {
    requestInit.body = await input.clone().text();
  }
  try {
    return await fetch(proxyUrl, requestInit);
  } catch {
    const host = new URL(ADMIN_API_BASE).host;
    throw new Error(`Tidak dapat mencapai API SATRIA (${host}). Semak deployment API, URL NEXT_PUBLIC_SATRIA_API_URL dan tetapan CORS.`);
  }
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: adminDataFetch },
});
