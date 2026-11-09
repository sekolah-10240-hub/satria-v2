'use client';

import { Header } from '@/components/layout/sidebar';
import { CalendarManager } from '@/components/calendar/calendar-manager';
import { GroupLeaveManager } from '@/components/calendar/group-leave-manager';

export default function CalendarPage() {
  return <div><Header title="Pengurusan Takwim" subtitle="Cuti Kementerian, cuti sekolah dan cuti khas PPD" /><GroupLeaveManager /><CalendarManager national={false} /></div>;
}
