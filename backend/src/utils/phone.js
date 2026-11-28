/**
 * Normalisasi nomor HP Indonesia ke format internasional tanpa '+' (62xxxxxxxxxx)
 * yang dibutuhkan Whacenter.
 *
 *   '0812-3456-7890'  -> '6281234567890'
 *   '+62 812 3456789' -> '628123456789'
 *   '812345678'       -> '62812345678'
 *
 * @returns {string|null} null jika nomor tidak valid
 */
export function normalizePhoneID(raw) {
  if (!raw) return null;
  let digits = String(raw).replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  // Nomor seluler Indonesia: 62 + 8 + 8..11 digit
  return /^628\d{8,11}$/.test(digits) ? digits : null;
}
