import { useLang } from '../../lib/i18n';
import { BadgeIcon, PhoneIcon, TruckIcon } from './ProductIcons';

export default function TrustBoxes({ className = '' }: { className?: string }) {
  const { t, dir, lang } = useLang();
  const boxes = [
    [TruckIcon, t('Livré par ZR\u00a0Express', 'توصيل ZR\u00a0Express')],
    [PhoneIcon, t('On vous appelle', 'نتصل بك للتأكيد')],
    [BadgeIcon, t('Payez à la livraison', 'الدفع عند الاستلام')],
  ] as const;
  return (
    <ul lang={lang} className={`grid grid-cols-3 gap-3 max-[380px]:gap-2 ${className}`}>
      {boxes.map(([Icon, text]) => (
        <li key={text} className="min-h-[63px] py-1.5 px-1 rounded-[14px] bg-[#F4F2FD] shadow-[0_5px_12px_-4px_rgba(60,50,90,0.14)] flex flex-col items-center justify-center gap-[3px] text-center text-burgundy">
          <Icon /><span dir={dir} className={`text-[12px] max-[380px]:text-[11px] leading-[15px] font-semibold text-black ${lang === 'ar' ? 'whitespace-nowrap max-[350px]:whitespace-normal' : 'tight'}`}>{text}</span>
        </li>
      ))}
    </ul>
  );
}
