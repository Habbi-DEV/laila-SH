import { useState } from 'react';
import { da, day, num } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import type { Stats } from '../../lib/types';

const H = 190;
// Graduation « ronde » au-dessus du maximum.
function roof(max: number) {
  if (max <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map(k => k * p).find(v => v >= max)!;
}

// Une seule série : pas de légende, le titre de la carte la nomme.
export default function SalesChart({ series }: { series: Stats['series'] }) {
  const { t, dir } = useLang();
  const [on, setOn] = useState<number | null>(null);
  const top = roof(Math.max(...series.map(d => d.sales)));
  const every = Math.ceil(series.length / 4);
  const name = (d: Stats['series'][number]) => (d.from === d.to ? day(d.from) : `${day(d.from)} – ${day(d.to)}`);
  const count = (n: number) => t(`${n} commande(s)`, `عدد الطلبات: ${n}`);
  const cur = on === null ? null : series[on];

  return (
    <div>
      <div className="flex gap-2">
        <div aria-hidden className="relative w-13 shrink-0 text-xs text-ink/70" style={{ height: H }}>
          {[top, top / 2, 0].map(v => <span key={v} className="absolute end-0 -translate-y-1/2" style={{ top: H - (v / top) * H }}>{num(v)}</span>)}
        </div>
        <div className="relative flex-1 min-w-0" onMouseLeave={() => setOn(null)}>
          <div className="relative" style={{ height: H }}>
            {[0, 0.5, 1].map(f => <span key={f} aria-hidden className={`absolute inset-x-0 h-px ${f === 1 ? 'bg-ink/25' : 'bg-bordergray'}`} style={{ top: H * f }} />)}
            <div className="absolute inset-0 flex">
              {series.map((d, i) => (
                <button key={d.from} type="button" aria-label={`${name(d)} : ${da(d.sales)}, ${count(d.orders)}`}
                  onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} onClick={() => setOn(i)}
                  className="flex-1 min-w-0 h-full flex items-end justify-center px-px">
                  <span className={`block w-full max-w-6 rounded-t-[4px] transition-opacity ${on === null || on === i ? '' : 'opacity-45'}`}
                    style={{ height: d.sales ? Math.max(3, (d.sales / top) * H) : 0, background: '#5029BC' }} />
                </button>
              ))}
            </div>
            {cur && on !== null && (
              <div role="status" className="absolute z-10 -top-2 pointer-events-none rounded-[12px] bg-ink text-white px-3 py-2 text-sm whitespace-nowrap shadow-lift"
                style={(on < series.length / 2) === (dir === 'ltr') ? { left: `${((dir === 'ltr' ? on : series.length - 1 - on) / series.length) * 100}%` } : { right: `${((dir === 'ltr' ? series.length - 1 - on : on) / series.length) * 100}%` }}>
                <span className="block font-bold"><bdi>{da(cur.sales)}</bdi></span>
                <span className="block text-xs opacity-85">{name(cur)}</span>
                <span className="block text-xs opacity-85">{count(cur.orders)}</span>
              </div>
            )}
          </div>
          <div aria-hidden className="flex mt-2 text-xs text-ink/70">
            {series.map((d, i) => <span key={d.from} className="flex-1 min-w-0 h-4 flex justify-center"><span className="whitespace-nowrap">{(series.length - 1 - i) % every === 0 ? day(d.from) : ''}</span></span>)}
          </div>
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer inline-flex items-center h-10 font-semibold text-burgundy">{t('Voir les chiffres', 'عرض الأرقام')}</summary>
        <div className="max-h-64 overflow-auto">
          <table className="w-full text-start">
            <thead className="text-ink/70"><tr><th className="text-start font-medium py-1.5">{t('Date', 'التاريخ')}</th><th className="text-start font-medium">{t('Commandes', 'الطلبات')}</th><th className="text-start font-medium">{t('Montant', 'المبلغ')}</th></tr></thead>
            <tbody>{series.map(d => <tr key={d.from} className="border-t border-bordergray"><td className="py-1.5">{name(d)}</td><td>{d.orders}</td><td><bdi>{da(d.sales)}</bdi></td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
