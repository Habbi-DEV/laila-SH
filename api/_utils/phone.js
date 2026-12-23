// Mobiles algériens : 05/06/07 + 8 chiffres. Accepte +213, 00213, espaces, points et tirets.
export function normalizePhone(raw) {
  const digits = String(raw ?? '').replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[\s.\-()]/g, '').replace(/^(\+|00)213/, '0').replace(/^00/, '0');
  return /^0[567]\d{8}$/.test(digits) ? digits : null;
}
