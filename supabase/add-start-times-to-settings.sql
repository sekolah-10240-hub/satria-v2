-- Add start time fields to settings table
-- This allows configurable work start times for Guru and AKP

-- Add guru_start_time field
ALTER TABLE settings 
ADD COLUMN IF NOT EXISTS guru_start_time TIME DEFAULT '07:00:00';

-- Add akp_start_time field
ALTER TABLE settings 
ADD COLUMN IF NOT EXISTS akp_start_time TIME DEFAULT '08:00:00';

-- Update existing settings row if it exists
UPDATE settings 
SET guru_start_time = '07:00:00', akp_start_time = '08:00:00'
WHERE guru_start_time IS NULL OR akp_start_time IS NULL;
