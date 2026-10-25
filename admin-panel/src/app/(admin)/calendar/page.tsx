'use client';

import { Header } from '@/components/layout/sidebar';
import { CalendarManager } from '@/components/calendar/calendar-manager';

export default function CalendarPage() {
  return <div><Header title="Pengurusan Takwim" subtitle="Cuti Kementerian dan cuti sekolah" /><CalendarManager national={false} /></div>;
}
