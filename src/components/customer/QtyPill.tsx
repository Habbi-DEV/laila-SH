import { useLang } from '../../lib/i18n';

interface Props { qty: number; onLess: () => void; onMore: () => void; maxed?: boolean; className?: string }

export default function QtyPill({ qty, onLess, onMore, maxed, className = '' }: Props) {
  const { t } = useLang();
  return (
    <div dir="ltr" className={`w-[102px] h-11 shrink-0 rounded-full bg-white flex items-center justify-between px-[5px] ${className}`}>
      <button aria-label={t('Augmenter la quantité', 'زيادة الكمية')} disabled={maxed} onClick={onMore} className="tap w-9 h-11 text-[20px] font-medium disabled:opacity-30">+</button>
      <span aria-live="polite" className="text-[18px] font-bold">{qty}</span>
      <button aria-label={t('Diminuer la quantité', 'إنقاص الكمية')} disabled={qty <= 1} onClick={onLess} className="tap w-9 h-11 text-[20px] font-bold">−</button>
    </div>
  );
}
