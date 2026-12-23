// Même règle que api/_utils/phone.js
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[\s.\-()]/g, '').replace(/^(\+|00)213/, '0').replace(/^00/, '0');
  return /^0[567]\d{8}$/.test(digits) ? digits : null;
}
