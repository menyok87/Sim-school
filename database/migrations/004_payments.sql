-- =============================================================================
--  Migrasi 004 — Pembayaran SPP via QRIS (payment gateway)
--  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/migrations/004_payments.sql
--  (Instalasi baru cukup menjalankan schema.sql, yang sudah memuat perubahan ini.)
-- =============================================================================
BEGIN;

ALTER TABLE payments
  ADD COLUMN qr_string   TEXT,                                            -- isi QRIS (dirender jadi gambar di app)
  ADD COLUMN created_by  BIGINT REFERENCES users(id) ON DELETE SET NULL;  -- siswa/orang tua yang membuat QR

-- Maksimal SATU pembayaran pending per tagihan: mencegah dua QR aktif untuk tagihan
-- yang sama (mis. siswa & orang tua menekan "Bayar" bersamaan) sehingga tidak ada bayar dobel.
CREATE UNIQUE INDEX uq_payments_one_pending ON payments (invoice_id) WHERE status = 'pending';
CREATE INDEX idx_payments_pending_expiry ON payments (expired_at) WHERE status = 'pending';

-- Log setiap notifikasi (webhook) dari payment gateway — untuk audit & investigasi
CREATE TABLE payment_notifications (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gateway          VARCHAR(30)  NOT NULL,
  order_id         VARCHAR(100),
  transaction_status VARCHAR(30),
  signature_valid  BOOLEAN      NOT NULL,
  payload          JSONB        NOT NULL,
  result           VARCHAR(50),                -- processed / ignored / rejected / error
  error_message    TEXT,
  received_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_payment_notifications_order ON payment_notifications (order_id);

COMMIT;
