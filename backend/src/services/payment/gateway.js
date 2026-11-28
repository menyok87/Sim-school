/**
 * Pemilih payment gateway berdasarkan PAYMENT_PROVIDER.
 *
 * Kontrak setiap adapter:
 *   createQris({ orderId, amount, expiryMinutes, itemName, customer })
 *       -> { trxId, qrString, qrImageUrl, expiresAt, raw }
 *   getStatus(orderId)       -> { status, amount, trxId, raw } | null
 *   parseNotification(body)  -> { signatureValid, orderId, transactionStatus }
 *
 * status memakai enum internal: pending | success | expired | failed | refunded.
 * Menambah gateway baru (Xendit, Tripay, ...) cukup membuat adapter baru di
 * folder providers/ dan mendaftarkannya di sini.
 */
import env from '../../config/env.js';
import * as midtrans from './providers/midtrans.provider.js';
import * as mock from './providers/mock.provider.js';

const PROVIDERS = { midtrans, mock };

export const gatewayName = env.PAYMENT_PROVIDER;
export const gateway = PROVIDERS[gatewayName];
export const providers = PROVIDERS;
