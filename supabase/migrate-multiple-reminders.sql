-- Benarkan lebih daripada satu reminder scheduled tanpa memadam data sedia ada.
ALTER TABLE public.notification_settings
  DROP CONSTRAINT IF EXISTS notification_settings_role_notification_type_key;

CREATE INDEX IF NOT EXISTS idx_notification_settings_type
  ON public.notification_settings(notification_type, enabled);