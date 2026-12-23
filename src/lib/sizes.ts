export const isEu = (s: string) => /^\d{2}$/.test(s);

export function sizeLabel(size: string, t: (fr: string, ar: string) => string) {
  return isEu(size) ? `EU ${size}` : size === 'Unique' ? t('Taille unique', 'مقاس واحد') : size;
}
