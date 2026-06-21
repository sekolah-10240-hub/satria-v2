-- Disable RLS untuk teacher_locations sebagai temporary fix
-- Ini akan allow semua authenticated users untuk access table tanpa restrictions

ALTER TABLE teacher_locations DISABLE ROW LEVEL SECURITY;
