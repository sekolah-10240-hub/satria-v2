// Account requests and leave changes use their authenticated server APIs.
// Other writes are still scoped to the admin's school by the server proxy.
export function allowDirectRequest(user: { role: string } | null, method: string): boolean {
  return ['GET', 'HEAD'].includes(method.toUpperCase())
    || ['admin', 'school_admin', 'system_admin', 'super_admin'].includes(user?.role || '');
}
