import { AlertTriangle, Check } from 'lucide-react';
import type { CarrierCheck } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import { Card } from './ui';

// Résultat du contrôle de la liaison ZR Express (aucun colis créé). Les prix sont dans le tableau.
export default function ZrCheck({ data }: { data: CarrierCheck }) {
  const { t } = useLang();
  const warn = (text: string) => <p className="flex gap-2"><AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0 text-[#9A6400]" />{text}</p>;
  const list = (title: string, items: string[]) => items.length > 0 && <details><summary className="cursor-pointer py-1.5">{title}</summary><p dir="ltr" className="max-h-40 overflow-y-auto text-sm text-ink/75">{items.join(', ')}</p></details>;
  return (
    <Card className="mb-4 space-y-2 text-[15px]">
      <p className="flex gap-2 font-semibold"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-[#17663A]" />{t(`ZR Express répond · ${data.hubs} bureaux de retrait`, `الاتصال مع ZR Express يعمل · عدد المكاتب: ${data.hubs}`)}</p>
      {!data.ready_state && warn(t('L’état « prêt à expédier » est introuvable : les colis arriveront en « commande reçue » et devront être validés dans votre espace ZR Express.', 'لم نجد حالة «جاهز للإرسال»: ستصل الطرود كطلبات مستلمة ويجب تأكيدها من حسابك في ZR Express.'))}
      {data.missing_wilayas.length > 0 && warn(t(`Wilayas absentes chez ZR Express : ${data.missing_wilayas.join(', ')}.`, `ولايات غير موجودة لدى ZR Express: ${data.missing_wilayas.join('، ')}.`))}
      {!data.has_rates && warn(t('ZR Express n’a renvoyé aucun tarif.', 'لم ترسل ZR Express أي أسعار.'))}
      {data.has_rates && !data.prices.length && <p>{t('Vos prix sont identiques aux tarifs ZR Express.', 'أسعارك مطابقة لأسعار ZR Express.')}</p>}
      {list(t(`${data.unknown_communes.length} commune(s) non reconnue(s) : colis à créer à la main`, `${data.unknown_communes.length} بلدية غير معروفة لديهم، وطرودها تُنشأ يدويًا`), data.unknown_communes)}
      {list(t(`${data.similar_communes.length} commune(s) écrite(s) autrement : à relire`, `${data.similar_communes.length} بلدية مكتوبة بشكل مختلف، يُستحسن مراجعتها`), data.similar_communes)}
    </Card>
  );
}
