import { AuthGuard } from '@/components/layout/auth-guard';

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return <AuthGuard role="super_admin">{children}</AuthGuard>;
}
