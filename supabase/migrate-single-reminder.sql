-- Reminder tunggal dengan sasaran individu atau pukal.
-- Jalankan sekali selepas notification-calendar-reminders.sql.

ALTER TABLE public.notification_settings
  ADD COLUMN IF NOT EXISTS recipient_mode VARCHAR(20) NOT NULL DEFAULT 'semua'
    CHECK (recipient_mode IN ('individu', 'semua', 'guru', 'akp'));

ALTER TABLE public.notification_settings
  ADD COLUMN IF NOT EXISTS recipient_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;

INSERT INTO public.notification_settings
  (role, notification_type, reminder_time, message, enabled, recipient_mode)
VALUES
  ('guru', 'scheduled_reminder', '06:50', 'Selamat pagi {nama}. Jangan lupa Punch In hari ini.', TRUE, 'semua')
ON CONFLICT (role, notification_type) DO NOTHING;