/**
 * Model: notification_logs — jejak audit setiap notifikasi yang dikirim.
 */
import { pool } from '../config/database.js';

export async function create(log, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO notification_logs
       (channel, recipient_user, recipient, event_type, reference_table, reference_id,
        message, status, provider_response, error_message, sent_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      log.channel ?? 'whatsapp',
      log.recipientUserId ?? null,
      log.recipient,
      log.eventType,
      log.referenceTable ?? null,
      log.referenceId ?? null,
      log.message,
      log.status,
      log.providerResponse ? JSON.stringify(log.providerResponse) : null,
      log.errorMessage ?? null,
      log.status === 'sent' ? new Date() : null,
    ],
  );
  return rows[0].id;
}
