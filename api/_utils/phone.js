// Mobiles algériens : 05/06/07 + 8 chiffres. Accepte +213, 00213, espaces, points et tirets.
export function normalizePhone(raw) {
  const digits = String(raw ?? '').replace(/[\s.\-()]/g, '').replace(/^(\+|00)213/, '0').replace(/^00/, '0');
  return /^0[567]\d{8}$/.test(digits) ? digits : null;
}
