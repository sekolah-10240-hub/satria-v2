-- Auto-delete historical teacher_locations data
-- Enable pg_cron extension untuk scheduled jobs
-- Delete historical data lebih dari 7 hari
-- Keep latest location per user

-- Enable pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Create function untuk delete historical teacher_locations
CREATE OR REPLACE FUNCTION cleanup_teacher_locations()
RETURNS void AS $$
BEGIN
  -- Delete historical locations lebih dari 7 hari
  -- Keep latest location per user
  DELETE FROM teacher_locations
  WHERE id NOT IN (
    SELECT DISTINCT ON (user_id) id
    FROM teacher_locations
    ORDER BY user_id, last_updated_at DESC
  )
  AND last_updated_at < NOW() - INTERVAL '7 days';
  
  RAISE NOTICE 'Cleanup teacher_locations completed at %', NOW();
END;
$$ LANGUAGE plpgsql;

-- Schedule job untuk run setiap hari Ahad pukul 12:00 AM
SELECT cron.schedule(
  'cleanup_teacher_locations_weekly',
  '0 0 * * 0', -- Setiap hari Ahad pukul 12:00 AM
  'SELECT cleanup_teacher_locations();'
);

-- Test function (optional - uncomment untuk test)
-- SELECT cleanup_teacher_locations();
