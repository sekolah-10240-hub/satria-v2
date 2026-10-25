import { AuthGuard } from '@/components/layout/auth-guard';
import { SuperAdminShell } from '@/components/layout/super-admin-shell';

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return <AuthGuard role="super_admin"><SuperAdminShell>{children}</SuperAdminShell></AuthGuard>;
}
