/**
 * Model: geofences — titik lokasi sekolah untuk validasi presensi GPS.
 */
import { pool } from '../config/database.js';

export async function findActive(db = pool) {
  const { rows } = await db.query(
    'SELECT id, name, latitude, longitude, radius_m FROM geofences WHERE is_active ORDER BY id',
  );
  return rows;
}
