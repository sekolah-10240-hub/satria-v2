-- Auto-delete historical audit_logs data
-- Enable pg_cron extension untuk scheduled jobs
-- Delete historical data lebih dari 30 hari
-- Keep audit logs untuk 30 hari untuk compliance

-- Create function untuk delete historical audit_logs
CREATE OR REPLACE FUNCTION cleanup_audit_logs()
RETURNS void AS $$
BEGIN
  -- Delete audit logs lebih dari 30 hari
  DELETE FROM audit_logs
  WHERE created_at < NOW() - INTERVAL '30 days';
  
  RAISE NOTICE 'Cleanup audit_logs completed at %', NOW();
END;
$$ LANGUAGE plpgsql;

-- Schedule job untuk run setiap hari pukul 12:00 AM
SELECT cron.schedule(
  'cleanup_audit_logs_daily',
  '0 0 * * *', -- Setiap hari pukul 12:00 AM
  'SELECT cleanup_audit_logs();'
);

-- Test function (optional - uncomment untuk test)
-- SELECT cleanup_audit_logs();
