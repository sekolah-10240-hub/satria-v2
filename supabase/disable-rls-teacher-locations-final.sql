-- Disable RLS untuk teacher_locations (Final)
-- RLS policies tidak berfungsi walaupun dengan simple policy
-- Disable RLS untuk allow sistem berfungsi

ALTER TABLE teacher_locations DISABLE ROW LEVEL SECURITY;
