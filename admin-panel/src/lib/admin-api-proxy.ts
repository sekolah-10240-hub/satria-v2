const forwardedRequestHeaders = [
  'accept',
  'accept-profile',
  'apikey',
  'authorization',
  'content-profile',
  'content-type',
  'prefer',
  'range',
  'range-unit',
  'x-admin-user-id',
  'x-client-info',
  'x-satria-admin-session',
  'x-satria-school-context',
];

const forwardedResponseHeaders = [
  'accept-ranges',
  'cache-control',
  'content-disposition',
  'content-range',
  'content-type',
  'etag',
  'last-modified',
];

function jsonResponse(status: number, message: string) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
    },
  });
}

function isAllowedPath(path: string[]) {
  if (
    path.length === 1
    && path[0] === 'account-requests'
  ) return true;

  return path.length >= 2
    && path[0] === 'admin'
    && path.every(segment => /^[A-Za-z0-9._-]+$/.test(segment) && segment !== '.' && segment !== '..');
}

export async function proxyAdminApiRequest(
  request: Request,
  path: string[],
  environment: NodeJS.ProcessEnv = process.env,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (environment.VERCEL_ENV !== 'preview') {
    return jsonResponse(404, 'Laluan proxy hanya tersedia dalam Preview.');
  }
  if (!isAllowedPath(path)) {
    return jsonResponse(404, 'Laluan API tidak dibenarkan.');
  }

  const apiOrigin = environment.SATRIA_PREVIEW_API_ORIGIN;
  const bypassSecret = environment.SATRIA_PREVIEW_API_BYPASS_SECRET;
  if (!apiOrigin || !bypassSecret) {
    return jsonResponse(503, 'Konfigurasi proxy API Preview belum lengkap.');
  }

  let upstreamOrigin: URL;
  try {
    upstreamOrigin = new URL(apiOrigin);
  } catch {
    return jsonResponse(503, 'Alamat API Preview tidak sah.');
  }
  if (
    upstreamOrigin.protocol !== 'https:'
    || !upstreamOrigin.hostname.endsWith('.vercel.app')
    || upstreamOrigin.pathname !== '/'
    || upstreamOrigin.search
    || upstreamOrigin.hash
    || upstreamOrigin.username
    || upstreamOrigin.password
  ) {
    return jsonResponse(503, 'Alamat API Preview mesti domain Vercel HTTPS.');
  }

  const incomingUrl = new URL(request.url);
  const upstreamUrl = new URL(
    `/api/${path.map(segment => encodeURIComponent(segment)).join('/')}${incomingUrl.search}`,
    upstreamOrigin.origin,
  );
  const headers = new Headers();
  for (const name of forwardedRequestHeaders) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set('x-vercel-protection-bypass', bypassSecret);

  const method = request.method.toUpperCase();
  let body: ArrayBuffer | undefined;
  try {
    if (method !== 'GET' && method !== 'HEAD') body = await request.arrayBuffer();
    const upstreamResponse = await fetcher(upstreamUrl, {
      method,
      headers,
      ...(body ? { body } : {}),
      cache: 'no-store',
      redirect: 'manual',
    });

    if (upstreamResponse.status >= 300 && upstreamResponse.status < 400) {
      console.error('Preview API proxy was redirected; deployment protection bypass may be invalid.');
      return jsonResponse(502, 'Vercel menolak akses proxy ke API Preview. Semak tetapan bypass.');
    }

    const responseHeaders = new Headers();
    for (const name of forwardedResponseHeaders) {
      const value = upstreamResponse.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set('Cache-Control', 'no-store');
    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error('Preview API proxy request failed.', error);
    return jsonResponse(502, 'Tidak dapat menyambung ke API Preview.');
  }
}
