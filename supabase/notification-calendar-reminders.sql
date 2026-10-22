-- SATRIA: reminder push berasaskan konfigurasi admin dan takwim sekolah.
-- Jalankan sekali dalam Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.notification_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  role VARCHAR(20) NOT NULL CHECK (role IN ('guru', 'akp')),
  notification_type VARCHAR(50) NOT NULL DEFAULT 'punch_in_reminder',
  reminder_time TIME NOT NULL,
  message TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  UNIQUE (role, notification_type)
);

ALTER TABLE public.notification_settings
  ADD COLUMN IF NOT EXISTS recipient_mode VARCHAR(20) NOT NULL DEFAULT 'semua'
    CHECK (recipient_mode IN ('individu', 'semua', 'guru', 'akp'));

ALTER TABLE public.notification_settings
  ADD COLUMN IF NOT EXISTS recipient_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.notification_weekly_schedule (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  UNIQUE (day_of_week)
);

CREATE TABLE IF NOT EXISTS public.school_calendar (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  calendar_date DATE NOT NULL,
  year INTEGER GENERATED ALWAYS AS (EXTRACT(YEAR FROM calendar_date)::INTEGER) STORED,
  day_type VARCHAR(30) NOT NULL CHECK (day_type IN (
    'working_day', 'non_working_day', 'public_holiday', 'school_holiday',
    'special_holiday', 'event_day', 'other'
  )),
  is_working_day BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  UNIQUE (calendar_date)
);

CREATE INDEX IF NOT EXISTS idx_school_calendar_year ON public.school_calendar(year);
CREATE INDEX IF NOT EXISTS idx_school_calendar_date ON public.school_calendar(calendar_date);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON public.push_subscriptions(user_id, enabled);

CREATE TABLE IF NOT EXISTS public.reminder_deliveries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reminder_date DATE NOT NULL,
  notification_type VARCHAR(50) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, reminder_date, notification_type)
);

ALTER TABLE public.notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_weekly_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_deliveries ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.notification_settings FROM anon, authenticated;
REVOKE ALL ON public.notification_weekly_schedule FROM anon, authenticated;
REVOKE ALL ON public.school_calendar FROM anon, authenticated;
REVOKE ALL ON public.push_subscriptions FROM anon, authenticated;
REVOKE ALL ON public.reminder_deliveries FROM anon, authenticated;
GRANT ALL ON public.notification_settings TO service_role;
GRANT ALL ON public.notification_weekly_schedule TO service_role;
GRANT ALL ON public.school_calendar TO service_role;
GRANT ALL ON public.push_subscriptions TO service_role;
GRANT ALL ON public.reminder_deliveries TO service_role;

INSERT INTO public.notification_settings (role, notification_type, reminder_time, message, enabled)
VALUES
  ('guru', 'punch_in_reminder', '06:50', 'Selamat pagi {nama}. Jangan lupa Punch In hari ini.', TRUE),
  ('akp', 'punch_in_reminder', '07:50', 'Selamat pagi {nama}. Jangan lupa Punch In hari ini.', TRUE)
ON CONFLICT (role, notification_type) DO NOTHING;

INSERT INTO public.notification_weekly_schedule (day_of_week, enabled)
VALUES (0, FALSE), (1, TRUE), (2, TRUE), (3, TRUE), (4, TRUE), (5, TRUE), (6, FALSE)
ON CONFLICT (day_of_week) DO NOTHING;

INSERT INTO public.notification_settings
  (role, notification_type, reminder_time, message, enabled, recipient_mode)
VALUES
  ('guru', 'scheduled_reminder', '06:50', 'Selamat pagi {nama}. Jangan lupa Punch In hari ini.', TRUE, 'semua')
ON CONFLICT (role, notification_type) DO NOTHING;

COMMENT ON TABLE public.notification_settings IS 'Reminder push yang boleh diubah oleh admin sahaja.';
COMMENT ON TABLE public.school_calendar IS 'Override takwim harian; rekod ini mengatasi jadual mingguan.';