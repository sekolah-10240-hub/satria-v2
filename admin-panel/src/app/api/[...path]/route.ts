import { proxyAdminApiRequest } from '@/lib/admin-api-proxy';

type RouteContext = { params: Promise<{ path: string[] }> };

async function handle(request: Request, context: RouteContext) {
  const { path } = await context.params;
  return proxyAdminApiRequest(request, path);
}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
