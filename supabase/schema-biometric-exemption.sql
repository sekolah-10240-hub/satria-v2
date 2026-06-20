-- ============================================
-- BIOMETRIC EXEMPTION PER USER
-- ============================================
-- Tambah column untuk biometric exemption per user
-- Membenarkan admin untuk off biometrik untuk user tertentu

ALTER TABLE users ADD COLUMN IF NOT EXISTS biometric_exemption BOOLEAN DEFAULT FALSE;

-- ============================================
-- COMMENT
-- ============================================
COMMENT ON COLUMN users.biometric_exemption IS 'Jika TRUE, user dikecualikan dari keperluan biometrik walaupun setting global biometric_required = TRUE';
