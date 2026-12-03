import { createClient } from '@supabase/supabase-js';
import { ADMIN_API_BASE, getAdminContextHeaders, getAdminUser } from './auth';
import { allowDirectRequest } from './permissions';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: async (input, init) => {
      const requestUrl = new URL(input instanceof Request ? input.url : input.toString());
      const restPrefix = '/rest/v1/';
      if (requestUrl.origin !== new URL(supabaseUrl).origin || !requestUrl.pathname.startsWith(restPrefix)) {
        return fetch(input, init);
      }
      const method = init?.method || (input instanceof Request ? input.method : 'GET');
      if (!allowDirectRequest(getAdminUser(), method)) {
        return new Response(JSON.stringify({ message: 'Akses lihat sahaja. Gunakan Permohonan Akaun atau Cuti & Tugas Rasmi untuk perubahan yang dibenarkan.' }), {
          status: 403, headers: { 'Content-Type': 'application/json' },
        });
      }
      const restPath = `${requestUrl.pathname.slice(restPrefix.length)}${requestUrl.search}`;
      const proxyUrl = `${ADMIN_API_BASE}/api/admin/users?data_path=${encodeURIComponent(restPath)}`;
      const headers = new Headers(input instanceof Request ? input.headers : undefined);
      new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
      try {
        const session = JSON.parse(localStorage.getItem('satria_admin_user') || 'null');
        if (session?.sessionToken) headers.set('x-satria-admin-session', session.sessionToken);
      } catch {
        // The API returns an authentication error when no admin session exists.
      }
      for (const [name, value] of Object.entries(getAdminContextHeaders())) headers.set(name, value);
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
      return fetch(proxyUrl, requestInit);
    },
  },
});
