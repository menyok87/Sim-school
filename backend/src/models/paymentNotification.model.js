/** Model: payment_notifications — log mentah webhook payment gateway (audit). */
import { pool } from '../config/database.js';

export async function create(n, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO payment_notifications (gateway, order_id, transaction_status, signature_valid, payload, result, error_message)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [n.gateway, n.orderId, n.transactionStatus, n.signatureValid, JSON.stringify(n.payload ?? {}), n.result, n.error ?? null],
  );
  return rows[0].id;
}

export async function setResult(id, result, error, db = pool) {
  await db.query('UPDATE payment_notifications SET result = $2, error_message = $3 WHERE id = $1', [id, result, error ?? null]);
}
