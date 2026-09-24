import { createClient } from '@supabase/supabase-js';
import { getAdminUser } from './auth';
import { allowDirectRequest } from './permissions';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: async (input, init) => {
      const method = init?.method || (input instanceof Request ? input.method : 'GET');
      if (!allowDirectRequest(getAdminUser(), method)) {
        return new Response(JSON.stringify({ message: 'Akses lihat sahaja. Gunakan Permohonan Akaun atau Cuti & Tugas Rasmi untuk perubahan yang dibenarkan.' }), {
          status: 403, headers: { 'Content-Type': 'application/json' },
        });
      }
      return fetch(input, init);
    },
  },
});
