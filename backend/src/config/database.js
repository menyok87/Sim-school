/**
 * Koneksi PostgreSQL menggunakan connection pool (node-postgres).
 *
 * Menyediakan:
 *  - query()            : eksekusi query tunggal dari pool
 *  - withTransaction()  : helper transaksi BEGIN/COMMIT/ROLLBACK otomatis
 *
 * Model menerima parameter opsional `db` (pool atau client transaksi) sehingga
 * fungsi model yang sama bisa dipakai di dalam maupun di luar transaksi.
 */
import pg from 'pg';
import env from './env.js';
import logger from '../utils/logger.js';

const { Pool, types } = pg;

// --- Type parsers ------------------------------------------------------------
// DATE (oid 1082) -> kembalikan string 'YYYY-MM-DD' apa adanya.
// Default pg mengubahnya ke objek Date di timezone server, yang sering
// menggeser tanggal 1 hari (bug klasik WIB vs UTC).
types.setTypeParser(1082, (val) => val);
// BIGINT (oid 20) -> number. Aman untuk ID < 2^53.
types.setTypeParser(20, (val) => Number.parseInt(val, 10));
// NUMERIC (oid 1700) -> number (nilai & nominal uang dalam batas aman float).
types.setTypeParser(1700, (val) => Number.parseFloat(val));

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

// Error pada client idle (mis. DB restart) tidak boleh membuat proses crash diam-diam
pool.on('error', (err) => logger.error('PostgreSQL pool error', { error: err.message }));

/**
 * Eksekusi query dari pool.
 * @param {string} text  SQL dengan placeholder $1, $2, ...
 * @param {Array}  params
 */
export const query = (text, params) => pool.query(text, params);

/**
 * Jalankan callback di dalam satu transaksi database.
 * Jika callback melempar error, transaksi otomatis di-ROLLBACK.
 *
 * @template T
 * @param {(client: pg.PoolClient) => Promise<T>} callback
 * @returns {Promise<T>}
 */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function checkConnection() {
  await pool.query('SELECT 1');
}
