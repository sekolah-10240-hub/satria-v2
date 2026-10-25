'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { CalendarManager } from '@/components/calendar/calendar-manager';
import { clearAdminSchoolContext } from '@/lib/auth';

export default function SuperAdminCalendarPage() {
  // Konteks sekolah mesti dikosongkan supaya cuti disimpan sebagai cuti Kementerian.
  useEffect(() => { clearAdminSchoolContext(); }, []);
  return <div className="min-h-screen bg-gray-50">
    <div className="bg-slate-900 p-4 text-white"><Link href="/super-admin" className="inline-flex items-center gap-2 text-sm"><ArrowLeft className="h-4 w-4" />Kembali</Link><h1 className="mt-2 text-xl font-semibold">Takwim Cuti Kementerian Pendidikan Malaysia</h1></div>
    <CalendarManager national />
  </div>;
}
