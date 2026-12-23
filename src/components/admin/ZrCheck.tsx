import { useEffect, useState } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { OrdersAPI, type CarrierCheck } from '../../lib/api';

const da = (v: number | null) => (v === null ? '—' : `${v} DA`);

// Contrôle de la liaison ZR Express, sans créer de colis.
export default function ZrCheck({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<CarrierCheck | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { OrdersAPI.checkCarrier().then(setData).catch(e => setErr(e.message)); }, []);

  return (
    <section aria-label="Vérification ZR Express" className="mb-5 rounded-2xl border border-bordergray bg-white p-4 text-sm text-ink">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Vérification ZR Express</h2>
        <button onClick={onClose} aria-label="Fermer" className="tap p-1.5 text-ink/50"><X size={16} /></button>
      </div>
      {!data && !err && <p className="mt-2 text-ink/60">Vérification en cours…</p>}
      {err && <p role="alert" className="mt-2 flex gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-rose" />{err}</p>}
      {data && (
        <div className="mt-2 space-y-3">
          <p className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green-700" />Connexion réussie · {data.hubs} bureaux de retrait.</p>
          {!data.ready_state && <p className="flex gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-gold" />L’état « prêt à expédier » est introuvable : les colis arriveront en « commande reçue » et devront être validés dans votre espace ZR Express.</p>}
          {data.missing_wilayas.length > 0 && <p className="flex gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-gold" />Wilayas absentes chez ZR Express : {data.missing_wilayas.join(', ')}.</p>}
          {data.unknown_communes.length > 0 && (
            <details>
              <summary className="cursor-pointer">{data.unknown_communes.length} commune(s) non reconnue(s) : colis à créer à la main</summary>
              <p className="mt-1.5 max-h-40 overflow-y-auto text-xs text-ink/60">{data.unknown_communes.join(', ')}</p>
            </details>
          )}
          {data.similar_communes.length > 0 && (
            <details>
              <summary className="cursor-pointer">{data.similar_communes.length} commune(s) écrite(s) autrement chez ZR Express : à relire</summary>
              <p className="mt-1.5 max-h-40 overflow-y-auto text-xs text-ink/60">{data.similar_communes.join(', ')}</p>
            </details>
          )}
          {!data.has_rates && <p>ZR Express n’a renvoyé aucun tarif.</p>}
          {data.has_rates && data.prices.length === 0 && <p>Les prix du site sont identiques aux tarifs ZR Express.</p>}
          {data.prices.length > 0 && (
            <div>
              <p>Prix différents dans {data.prices.length} wilaya(s). En rouge : ZR Express coûte plus cher que ce que paie le client.</p>
              <div className="mt-2 max-h-72 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-ink/50"><tr><th className="py-1.5 pr-3">Wilaya</th><th className="pr-3">Domicile site</th><th className="pr-3">Domicile ZR</th><th className="pr-3">Bureau site</th><th>Bureau ZR</th></tr></thead>
                  <tbody>
                    {data.prices.map(p => (
                      <tr key={p.id} className="border-t border-bordergray">
                        <td className="py-1.5 pr-3">{p.id} · {p.name}</td>
                        <td className="pr-3">{da(p.home)}</td><td className={`pr-3 ${(p.zr_home ?? 0) > p.home ? 'font-semibold text-rose' : ''}`}>{da(p.zr_home)}</td>
                        <td className="pr-3">{da(p.desk)}</td><td className={(p.zr_desk ?? 0) > p.desk ? 'font-semibold text-rose' : ''}>{da(p.zr_desk)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
