import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SATRIA Admin Panel',
  description: 'Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran - Modul Pentadbir',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ms">
      <body>{children}</body>
    </html>
  );
}
