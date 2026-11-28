/**
 * Model: invoices (tagihan)
 *
 * Sisa tagihan = amount - discount - amount_paid
 */
import { pool } from '../config/database.js';

const OUTSTANDING = '(i.amount - i.discount - i.amount_paid)';

const BASE_SELECT = `
  SELECT i.id, i.invoice_number, i.student_id, i.category, i.description,
         i.period_month, i.period_year, i.amount, i.discount, i.amount_paid,
         ${OUTSTANDING} AS outstanding,
         i.status, i.due_date, i.paid_at, i.created_at,
         (i.status IN ('unpaid', 'partial') AND i.due_date < (NOW() AT TIME ZONE 'Asia/Jakarta')::date) AS is_overdue,
         su.name AS student_name, s.nis, c.name AS class_name,
         ap.id AS active_payment_id, ap.expired_at AS active_payment_expires_at
    FROM invoices i
    JOIN students s ON s.id = i.student_id
    JOIN users su   ON su.id = s.user_id
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN LATERAL (
      SELECT p.id, p.expired_at FROM payments p
       WHERE p.invoice_id = i.id AND p.status = 'pending' AND p.expired_at > NOW()
       LIMIT 1
    ) ap ON TRUE`;

/**
 * Daftar tagihan dengan filter + ringkasan.
 * @param {object} f
 * @param {number[]|null} f.studentIds  batasi ke siswa tertentu (null = semua, untuk admin)
 * @param {string} [f.status]           status invoice, atau 'outstanding' (unpaid + partial)
 */
export async function list(f, db = pool) {
  const where = [];
  const params = [];
  // Tambah kondisi; setiap "?" diganti placeholder $n untuk nilai yang sama
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replaceAll('?', `$${params.length}`));
  };

  if (f.studentIds) add('i.student_id = ANY(?::bigint[])', f.studentIds);
  if (f.status === 'outstanding') where.push("i.status IN ('unpaid', 'partial')");
  else if (f.status) add('i.status = ?::invoice_status', f.status);
  if (f.year) add('i.period_year = ?', f.year);
  if (f.month) add('i.period_month = ?', f.month);
  if (f.classId) add('s.class_id = ?', f.classId);
  if (f.search) add('(su.name ILIKE ? OR s.nis ILIKE ? OR i.invoice_number ILIKE ?)', `%${f.search}%`);

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limitIdx = params.length + 1;

  const [items, agg] = await Promise.all([
    db.query(
      `${BASE_SELECT} ${whereSql}
       ORDER BY (i.status IN ('unpaid', 'partial')) DESC, i.due_date DESC, su.name
       LIMIT $${limitIdx} OFFSET $${limitIdx + 1}`,
      [...params, f.limit, f.offset],
    ),
    db.query(
      `SELECT COUNT(*)::int AS total,
              COALESCE(SUM(${OUTSTANDING}) FILTER (WHERE i.status IN ('unpaid', 'partial')), 0) AS total_outstanding,
              COUNT(*) FILTER (WHERE i.status IN ('unpaid', 'partial'))::int AS count_outstanding,
              COALESCE(SUM(i.amount_paid), 0) AS total_paid
         FROM invoices i
         JOIN students s ON s.id = i.student_id
         JOIN users su   ON su.id = s.user_id
         ${whereSql}`,
      params,
    ),
  ]);
  return { items: items.rows, summary: agg.rows[0] };
}

export async function findDetail(id, db = pool) {
  const { rows } = await db.query(`${BASE_SELECT} WHERE i.id = $1`, [id]);
  return rows[0] ?? null;
}

/** Kunci baris tagihan selama transaksi (cegah proses pembayaran bersamaan) */
export async function findForUpdate(id, db) {
  const { rows } = await db.query(
    `SELECT i.*, ${OUTSTANDING} AS outstanding FROM invoices i WHERE i.id = $1 FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Tambahkan pembayaran ke tagihan & hitung ulang status (lunas / sebagian).
 * Dipanggil di dalam transaksi setelah findForUpdate().
 */
export async function applyPayment(id, amount, db) {
  const { rows } = await db.query(
    `UPDATE invoices
        SET amount_paid = amount_paid + $2,
            status = CASE WHEN amount_paid + $2 >= amount - discount THEN 'paid'::invoice_status
                          ELSE 'partial'::invoice_status END,
            paid_at = CASE WHEN amount_paid + $2 >= amount - discount THEN COALESCE(paid_at, NOW()) ELSE paid_at END
      WHERE id = $1
      RETURNING id, status, amount_paid, (amount - discount - amount_paid) AS outstanding`,
    [id, amount],
  );
  return rows[0];
}

/**
 * Buat tagihan SPP satu periode untuk semua siswa aktif (atau satu kelas).
 * Tagihan yang sudah ada untuk periode tsb dilewati (unique index) -> aman diulang.
 */
export async function generateSpp({ year, month, amount, dueDate, classId, createdBy, description }, db = pool) {
  const { rows } = await db.query(
    `WITH p AS (
       -- Tipe parameter ditetapkan sekali di sini (dipakai sebagai angka & teks di bawah)
       SELECT $1::smallint AS y, $2::smallint AS m
     ), target AS (
       SELECT s.id AS student_id, c.academic_year_id
         FROM students s
         JOIN users u   ON u.id = s.user_id AND u.deleted_at IS NULL AND u.is_active
         JOIN classes c ON c.id = s.class_id AND c.deleted_at IS NULL
         JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active
        WHERE ($5::bigint IS NULL OR c.id = $5)
     ), inserted AS (
       INSERT INTO invoices (invoice_number, student_id, academic_year_id, category, description,
                             period_month, period_year, amount, due_date, created_by)
       SELECT 'SPP/' || p.y || '/' || LPAD(p.m::text, 2, '0') || '/' || LPAD(t.student_id::text, 6, '0'),
              t.student_id, t.academic_year_id, 'SPP', $7, p.m, p.y, $3, $4, $6
         FROM target t CROSS JOIN p
       ON CONFLICT DO NOTHING
       RETURNING id
     )
     SELECT (SELECT COUNT(*) FROM target)::int AS targeted,
            (SELECT COUNT(*) FROM inserted)::int AS created`,
    [year, month, amount, dueDate, classId ?? null, createdBy, description],
  );
  return rows[0];
}
