// Même règle que api/_utils/phone.js
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[\s.\-()]/g, '').replace(/^(\+|00)213/, '0').replace(/^00/, '0');
  return /^0[567]\d{8}$/.test(digits) ? digits : null;
}
