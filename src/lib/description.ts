const arabic = (s: string) => /[\u0600-\u06FF]/.test(s);

// Une description peut contenir un paragraphe arabe et un français, séparés par une ligne vide :
// on montre celui de la langue choisie. Une seule langue : on montre tout.
export function descriptionIn(lang: 'ar' | 'fr', text = ''): string {
  const parts = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const mine = parts.filter(p => arabic(p) === (lang === 'ar'));
  return (mine.length ? mine : parts).join('\n\n');
}
