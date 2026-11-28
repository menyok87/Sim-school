/**
 * Model: payments — satu baris = satu percobaan pembayaran (satu QR) ke gateway.
 */
import { pool } from '../config/database.js';

const PUBLIC_COLUMNS = `id, invoice_id, gateway, gateway_order_id, method, amount, status,
  qr_string, payment_url, paid_at, expired_at, created_at`;

export async function create(p, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO payments (invoice_id, gateway, gateway_order_id, gateway_trx_id, method, amount,
                           status, qr_string, payment_url, raw_response, expired_at, created_by)
     VALUES ($1, $2, $3, $4, 'qris', $5, 'pending', $6, $7, $8, $9, $10)
     RETURNING ${PUBLIC_COLUMNS}`,
    [p.invoiceId, p.gateway, p.orderId, p.trxId, p.amount, p.qrString, p.qrImageUrl,
      JSON.stringify(p.raw ?? {}), p.expiresAt, p.createdBy],
  );
  return rows[0];
}

/** Pembayaran pending untuk tagihan (dikunci) — maksimal satu berkat unique index */
export async function findPendingByInvoiceForUpdate(invoiceId, db) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM payments WHERE invoice_id = $1 AND status = 'pending' FOR UPDATE`,
    [invoiceId],
  );
  return rows[0] ?? null;
}

export async function findById(id, db = pool) {
  const { rows } = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM payments WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function findByOrderIdForUpdate(orderId, db) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM payments WHERE gateway_order_id = $1 FOR UPDATE`,
    [orderId],
  );
  return rows[0] ?? null;
}

export async function updateStatus(id, { status, raw, trxId }, db = pool) {
  const { rows } = await db.query(
    `UPDATE payments
        SET status = $2::payment_status,
            paid_at = CASE WHEN $2::payment_status = 'success' THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
            raw_response = COALESCE($3::jsonb, raw_response),
            gateway_trx_id = COALESCE($4, gateway_trx_id)
      WHERE id = $1
      RETURNING ${PUBLIC_COLUMNS}`,
    [id, status, raw ? JSON.stringify(raw) : null, trxId ?? null],
  );
  return rows[0];
}

export async function listByInvoice(invoiceId, db = pool) {
  const { rows } = await db.query(
    `SELECT id, gateway, method, amount, status, paid_at, expired_at, created_at
       FROM payments WHERE invoice_id = $1 ORDER BY created_at DESC`,
    [invoiceId],
  );
  return rows;
}

/** Tandai kedaluwarsa secara atomik hanya jika masih pending (null jika status sudah berubah) */
export async function expireIfPending(id, db = pool) {
  const { rows } = await db.query(
    `UPDATE payments SET status = 'expired' WHERE id = $1 AND status = 'pending' RETURNING ${PUBLIC_COLUMNS}`,
    [id],
  );
  return rows[0] ?? null;
}

/** Pembayaran pending yang masa berlaku QR-nya sudah lewat */
export async function findExpiredPendingByInvoice(invoiceId, db = pool) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM payments
      WHERE invoice_id = $1 AND status = 'pending' AND expired_at <= NOW()`,
    [invoiceId],
  );
  return rows;
}
