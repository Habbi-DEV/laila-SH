// Le « L » de Laila dessiné comme une bottine à talon. Taille réglée par la taille du texte.
export default function Logo({ className = '' }: { className?: string }) {
  return (
    <span dir="ltr" lang="fr" className={`inline-flex items-center gap-[0.36em] font-bold leading-none tracking-[-0.045em] whitespace-nowrap text-black ${className}`}>
      <svg viewBox="0 0 64 64" aria-hidden className="w-[1.5em] h-[1.5em] shrink-0">
        <defs><linearGradient id="logo" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#5029BC" /><stop offset="1" stopColor="#855BD4" /></linearGradient></defs>
        <rect width="64" height="64" rx="19" fill="url(#logo)" />
        <path fill="#fff" transform="translate(-3)" d="M17 12h8.500v14.500c0 7 4 10.500 11 13.500l10.500 4.300c4 1.700 5.800 3.700 5.800 6.200 0 1-.6 1.500-1.600 1.500H39.500c-4.500 0-6.700-1.800-9.200-5.300-2.300-3.300-4.500-5.900-8.300-7.200L21 52h-2.700Z" />
      </svg>
      <span>Laila <span className="text-burgundy">Shoes</span></span>
    </span>
  );
}
