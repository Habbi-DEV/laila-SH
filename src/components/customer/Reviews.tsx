import { average } from '../../lib/average';
import { useLang } from '../../lib/i18n';
import type { Review } from '../../lib/types';
import Stars from './Stars';

export default function Reviews({ list, className = '' }: { list: Review[]; className?: string }) {
  const { t, dir, lang } = useLang();
  if (!list.length) return null;
  return (
    <section dir={dir} lang={lang} className={className}>
      <h2 className="text-[20px] font-bold">{t('Avis des clientes', 'آراء الزبونات')}</h2>
      <p className="mt-1 mb-4 flex items-center gap-2 text-[15px]"><Stars value={average(list)} /><b>{average(list)}</b><span className="text-[#555]">({list.length})</span></p>
      <ul className="space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0">
        {list.map(r => (
          <li key={r.id} className="rounded-[18px] bg-lavender p-4">
            <div className="flex items-center justify-between gap-3"><bdi className="min-w-0 truncate text-[15px] font-bold">{r.name || t('Cliente', 'زبونة')}</bdi><Stars value={r.rating} /></div>
            {r.text && <p dir="auto" className="mt-1.5 text-[14px] leading-6 text-[#333] whitespace-pre-line [overflow-wrap:anywhere]">{r.text}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
