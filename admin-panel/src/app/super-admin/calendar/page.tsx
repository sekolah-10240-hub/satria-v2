'use client';

import { useEffect } from 'react';
import { CalendarManager } from '@/components/calendar/calendar-manager';
import { clearAdminSchoolContext } from '@/lib/auth';

export default function SuperAdminCalendarPage() {
  // Konteks sekolah mesti dikosongkan supaya cuti disimpan sebagai cuti Kementerian.
  useEffect(() => { clearAdminSchoolContext(); }, []);
  return <div>
    <div className="border-b bg-white px-6 py-4"><h1 className="text-xl font-semibold">Takwim Cuti Kementerian Pendidikan Malaysia</h1></div>
    <CalendarManager national />
  </div>;
}
