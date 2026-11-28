/**
 * Attendance Notification Service
 *
 * Mengirim WhatsApp ke orang tua/wali ketika siswa berstatus 'alpa' atau 'bolos'.
 *
 * Alur:
 *  1. CLAIM  : tandai presensi secara atomik (parent_notified_at = NOW())
 *              -> mencegah pesan ganda walau ada request paralel / guru submit ulang.
 *  2. CONTEXT: ambil data siswa, mapel, jam & nomor HP semua orang tua.
 *  3. SEND   : kirim WA ke setiap orang tua (dibatasi concurrency).
 *  4. LOG    : catat setiap percobaan ke notification_logs.
 *  5. RELEASE: jika SEMUA pengiriman untuk satu presensi gagal, klaim dilepas
 *              (parent_notified_at = NULL) agar bisa dikirim ulang (retry job / submit ulang).
 *
 * Catatan skalabilitas: saat ini dijalankan in-process setelah response dikirim.
 * Untuk beban besar, ganti dispatchAbsenceNotifications() agar mendorong job ke
 * antrean (BullMQ/Redis, RabbitMQ) dan proses di worker terpisah — kode lain tidak berubah.
 */
import env from '../config/env.js';
import logger from '../utils/logger.js';
import { formatDateID, formatTime } from '../utils/date.js';
import * as AttendanceModel from '../models/attendance.model.js';
import * as NotificationLog from '../models/notificationLog.model.js';
import * as WhatsApp from './whatsapp.service.js';

const CONCURRENCY = 5; // jangan membanjiri Whacenter (rate limit & risiko banned nomor)

const STATUS_LABEL = { alpa: 'ALPA (tanpa keterangan)', bolos: 'BOLOS (meninggalkan jam pelajaran)' };

/** Susun pesan WhatsApp yang sopan & informatif. */
export function buildAbsenceMessage(ctx) {
  const lines = [
    `*Notifikasi Presensi — ${env.SCHOOL_NAME}*`,
    '',
    `Yth. Bapak/Ibu ${ctx.parent_name ?? 'Orang Tua/Wali'},`,
    `Kami informasikan bahwa ananda *${ctx.student_name}* (${ctx.class_name}, NIS ${ctx.nis}) ` +
      `tercatat *${STATUS_LABEL[ctx.status] ?? ctx.status.toUpperCase()}* pada:`,
    '',
    `📅 Tanggal : ${formatDateID(ctx.attendance_date)}`,
    `📚 Mapel   : ${ctx.subject_name}`,
    `⏰ Jam     : ${formatTime(ctx.start_time)} – ${formatTime(ctx.end_time)} WIB`,
    `👤 Guru    : ${ctx.teacher_name}`,
  ];
  if (ctx.note) lines.push(`📝 Catatan : ${ctx.note}`);
  lines.push(
    '',
    'Mohon Bapak/Ibu dapat mengonfirmasi kepada wali kelas apabila terdapat keterangan.',
    '',
    `_Pesan otomatis dari ${env.APP_NAME}. Mohon tidak membalas pesan ini._`,
  );
  return lines.join('\n');
}

/** Jalankan fungsi async pada daftar item dengan batas concurrency. */
async function runWithConcurrency(items, limit, worker) {
  const results = [];
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const i = index++;
      results[i] = await worker(items[i]);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * Proses notifikasi untuk daftar attendance ID.
 * @returns {Promise<{claimed:number, sent:number, failed:number}>}
 */
export async function notifyParentsOfAbsence(attendanceIds) {
  const claimedIds = await AttendanceModel.claimForNotification(attendanceIds);
  if (!claimedIds.length) return { claimed: 0, sent: 0, failed: 0 };

  const rows = await AttendanceModel.findNotificationContext(claimedIds);

  // Kelompokkan per presensi -> daftar orang tua yang memiliki nomor HP
  const byAttendance = new Map(claimedIds.map((id) => [id, []]));
  for (const row of rows) {
    if (row.parent_user_id && row.parent_phone) byAttendance.get(row.attendance_id).push(row);
  }

  let sent = 0;
  let failed = 0;

  for (const [attendanceId, recipients] of byAttendance) {
    if (!recipients.length) {
      // Tidak ada kontak orang tua -> lepas klaim agar admin bisa melengkapi data lalu kirim ulang
      logger.warn('Siswa tidak memiliki kontak orang tua untuk notifikasi', { attendanceId });
      await AttendanceModel.releaseNotificationClaim(attendanceId);
      failed += 1;
      continue;
    }

    const results = await runWithConcurrency(recipients, CONCURRENCY, async (ctx) => {
      const message = buildAbsenceMessage(ctx);
      const result = await WhatsApp.sendMessage(ctx.parent_phone, message);

      await NotificationLog.create({
        channel: 'whatsapp',
        recipientUserId: ctx.parent_user_id,
        recipient: result.number ?? ctx.parent_phone,
        eventType: `attendance.${ctx.status}`,
        referenceTable: 'attendances',
        referenceId: attendanceId,
        message,
        status: result.ok ? 'sent' : 'failed',
        providerResponse: result.response,
        errorMessage: result.error,
      }).catch((err) => logger.error('Gagal menulis notification_logs', { error: err.message }));

      return result.ok;
    });

    const okCount = results.filter(Boolean).length;
    sent += okCount;
    failed += results.length - okCount;

    // Minimal satu orang tua menerima pesan = sukses. Jika semua gagal -> lepas klaim.
    if (okCount === 0) await AttendanceModel.releaseNotificationClaim(attendanceId);
  }

  logger.info('Notifikasi presensi selesai diproses', { claimed: claimedIds.length, sent, failed });
  return { claimed: claimedIds.length, sent, failed };
}

/**
 * Fire-and-forget: jalankan notifikasi di background SETELAH response HTTP terkirim,
 * sehingga guru tidak menunggu proses kirim WA (bisa beberapa detik).
 * Error apa pun ditangkap & di-log — tidak pernah membuat proses crash.
 */
export function dispatchAbsenceNotifications(attendanceIds) {
  if (!attendanceIds.length) return;
  setImmediate(() => {
    notifyParentsOfAbsence(attendanceIds).catch((err) =>
      logger.error('Proses notifikasi presensi gagal', { error: err.message, stack: err.stack }));
  });
}
