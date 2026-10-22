// Account requests and leave changes use their authenticated server APIs.
// All direct database writes in the admin panel belong to the main admin.
export function allowDirectRequest(user: { role: string } | null, method: string): boolean {
  return ['GET', 'HEAD'].includes(method.toUpperCase())
    || ['admin', 'school_admin', 'super_admin'].includes(user?.role || '');
}
