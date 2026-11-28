/**
 * WhatsApp Service — client untuk Whacenter API.
 *
 * Endpoint : POST https://app.whacenter.com/api/send
 * Parameter: device_id, number (62xxx), message
 *
 * Fitur:
 *  - Normalisasi nomor (08xx -> 628xx)
 *  - Timeout (AbortSignal) agar request tidak menggantung
 *  - Retry dengan exponential backoff untuk error sementara (network, 429, 5xx)
 *  - Mode dry-run (WHACENTER_ENABLED=false) untuk development/testing
 *
 * Service ini TIDAK pernah melempar error ke pemanggil; selalu mengembalikan
 * { ok, ... } supaya kegagalan WA tidak menggagalkan proses bisnis utama.
 */
import env from '../config/env.js';
import logger from '../utils/logger.js';
import { normalizePhoneID } from '../utils/phone.js';

const MAX_ATTEMPTS = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Error yang layak dicoba ulang (masalah sementara di jaringan/server). */
const isRetryable = (status) => status === undefined || status === 429 || status >= 500;

/**
 * Kirim pesan teks WhatsApp.
 * @param {string} phone    nomor tujuan (format bebas, akan dinormalisasi)
 * @param {string} message  isi pesan (mendukung *bold* & _italic_ WhatsApp)
 * @returns {Promise<{ok: boolean, number?: string, response?: any, error?: string, dryRun?: boolean}>}
 */
export async function sendMessage(phone, message) {
  const number = normalizePhoneID(phone);
  if (!number) {
    return { ok: false, error: `Nomor WhatsApp tidak valid: "${phone ?? ''}"` };
  }

  if (!env.WHACENTER_ENABLED) {
    logger.info('[WA dry-run] pesan tidak benar-benar dikirim', { number, preview: message.slice(0, 80) });
    return { ok: true, number, dryRun: true, response: { dry_run: true } };
  }

  // Whacenter menerima form-urlencoded (juga JSON); form paling kompatibel.
  const body = new URLSearchParams({ device_id: env.WHACENTER_DEVICE_ID, number, message });
  let lastError = 'Unknown error';

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let status;
    try {
      const res = await fetch(env.WHACENTER_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body,
        signal: AbortSignal.timeout(env.WHACENTER_TIMEOUT_MS),
      });
      status = res.status;

      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch { data = { raw: text }; }

      // Whacenter mengembalikan { status: true|false, message: ... }
      if (res.ok && data?.status !== false) {
        return { ok: true, number, response: data };
      }

      lastError = `HTTP ${res.status}: ${data?.message ?? text.slice(0, 200)}`;
      if (!isRetryable(status)) break; // 4xx (device_id salah, nomor tidak terdaftar WA, dll) -> jangan retry
    } catch (err) {
      // Timeout / DNS / koneksi putus
      lastError = err.name === 'TimeoutError' ? `Timeout setelah ${env.WHACENTER_TIMEOUT_MS} ms` : err.message;
    }

    if (attempt < MAX_ATTEMPTS && isRetryable(status)) {
      const delay = 500 * 2 ** (attempt - 1); // 500ms, 1s
      logger.warn('Whacenter gagal, mencoba ulang', { number, attempt, delay, error: lastError });
      await sleep(delay);
    }
  }

  logger.error('Gagal mengirim WhatsApp via Whacenter', { number, error: lastError });
  return { ok: false, number, error: lastError };
}
