import { useId } from 'react';

// Lettres et symbole dessinés en tracés : aucune police à charger. Taille réglée par la taille du texte.
const L = 'M0 0h13v1.200l-3.600.9V37.7h7.200c4.500 0 6.800-2.7 8.300-9h1.300L25.500 40H0v-1.200l3.600-.9V2.100L0 1.200z';
const I = 'M0 0h13v1.200l-3.600.9v35.800l3.600.9V40H0v-1.200l3.600-.9V2.100L0 1.200z';
const A = 'M17.5-.6h1.700L33 37.900l3 .9V40H22.800v-1.200l3.800-.9L15.800 7.400 5.200 37.900l3.600.9V40H0v-1.200l3.500-.9zM9 26.500h14v1.300H9z';
const LETTERS: [string, number][] = [[L, 0], [A, 28], [I, 69], [L, 88], [A, 116]];
const line = <span className="h-px flex-1 bg-current opacity-50" />;

export default function Logo({ className = '' }: { className?: string }) {
  // Identifiant propre à chaque logo : celui d'un logo masqué ne colore pas les autres.
  const id = useId();
  return (
    <span dir="ltr" lang="fr" role="img" aria-label="Laila Shoes" className={`inline-flex items-center gap-[0.42em] leading-none whitespace-nowrap ${className}`}>
      {/* Un L à empattement dont la base devient un escarpin */}
      <svg viewBox="0 0 64 64" aria-hidden className="w-[1.95em] h-[1.95em] shrink-0">
        <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#2B1170" /><stop offset=".55" stopColor="#5029BC" /><stop offset="1" stopColor="#8B62DA" /></linearGradient></defs>
        <rect width="64" height="64" rx="19" fill={`url(#${id})`} />
        <path fill="#fff" d="M13.5 9h12.5v1.5l-3.700 1v20.600c5.600.7 9.5 3.900 13.400 7.5 4.900 4.5 10.300 7.300 17.300 9.800 1.700.6 2.5 1.400 2.5 2.5 0 .8-.6 1.300-1.700 1.300H41.5c-4.700 0-7-2.200-9.700-6.200-2.600-3.900-5.200-6.700-9.400-7.700L20.600 55h-1.700L17.200 38V11.5l-3.700-1z" />
      </svg>
      <span aria-hidden className="flex flex-col gap-[0.27em]">
        <svg viewBox="0 -1 152 42" fill="#1B0E3F" className="block h-[1em] w-[3.62em]">
          {LETTERS.map(([d, x]) => <path key={x} d={d} transform={`translate(${x})`} />)}
        </svg>
        <span className="flex items-center gap-[0.32em] text-burgundy">
          {line}<span className="text-[0.46em] leading-none font-semibold tracking-[0.42em] -me-[0.42em] ps-[0.1em] pe-[0.3em]">SHOES</span>{line}
        </span>
      </span>
    </span>
  );
}
