/**
 * Generate JWT untuk testing lokal (sebelum modul auth/login dibuat).
 *   npm run token:dev -- <user_id> <role> [name]
 *   npm run token:dev -- 2 guru "Budi Santoso"
 */
import 'dotenv/config';
import jwt from 'jsonwebtoken';

const [, , userId, role, name = 'Dev User'] = process.argv;
if (!userId || !role) {
  console.error('Usage: npm run token:dev -- <user_id> <role> [name]');
  process.exit(1);
}
console.log(jwt.sign({ sub: String(userId), role, name }, process.env.JWT_SECRET, { expiresIn: '7d' }));
