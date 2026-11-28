/**
 * Generate access token untuk testing cepat tanpa login.
 *   npm run token:dev -- <user_id> <role> [name]
 *   npm run token:dev -- 2 guru "Budi Santoso"
 * (Untuk alur normal gunakan POST /api/v1/auth/login.)
 */
import { signAccessToken } from '../src/utils/token.js';

const [, , userId, role, name = 'Dev User'] = process.argv;
if (!userId || !role) {
  console.error('Usage: npm run token:dev -- <user_id> <role> [name]');
  process.exit(1);
}
console.log(signAccessToken({ id: Number(userId), role, name }));
