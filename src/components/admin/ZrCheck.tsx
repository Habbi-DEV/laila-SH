import { AlertTriangle, Check } from 'lucide-react';
import type { CarrierCheck } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import { Btn, Card } from './ui';

// Résultat du contrôle de la liaison ZR Express (aucun colis créé). Les prix sont dans le tableau.
export default function ZrCheck({ data, busy, disabled, onSync }: { data: CarrierCheck; busy: boolean; disabled: boolean; onSync: () => void }) {
  const { t } = useLang();
  const c = data.communes, changes = c.add.length + c.rename.length + c.remove.length;
  const warn = (text: string) => <p className="flex gap-2"><AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0 text-[#9A6400]" />{text}</p>;
  const list = (title: string, items: string[]) => items.length > 0 && <details><summary className="cursor-pointer py-1.5">{title}</summary><p dir="ltr" className="max-h-40 overflow-y-auto text-sm text-ink/75">{items.join(', ')}</p></details>;
  return (
    <Card className="mb-4 space-y-2 text-[15px]">
      <p className="flex gap-2 font-semibold"><Check size={18} aria-hidden className="mt-0.5 shrink-0 text-[#17663A]" />{t(`ZR Express répond · ${data.hubs} bureaux de retrait`, `الاتصال مع ZR Express يعمل · عدد المكاتب: ${data.hubs}`)}</p>
      {!data.ready_state && warn(t('L’état « prêt à expédier » est introuvable : les colis arriveront en « commande reçue » et devront être validés dans votre espace ZR Express.', 'لم نجد حالة «جاهز للإرسال»: ستصل الطرود كطلبات مستلمة ويجب تأكيدها من حسابك في ZR Express.'))}
      {data.missing_wilayas.length > 0 && warn(t(`Wilayas absentes chez ZR Express : ${data.missing_wilayas.join(', ')}.`, `ولايات غير موجودة لدى ZR Express: ${data.missing_wilayas.join('، ')}.`))}
      {data.extra_wilayas.length > 0 && warn(t(`ZR Express a aussi un tarif pour : ${data.extra_wilayas.join(', ')}. Ces wilayas sont fermées dans la boutique.`, `لدى ZR Express أسعار أيضًا إلى: ${data.extra_wilayas.join('، ')}. هذه الولايات مغلقة في المتجر.`))}
      {data.varied_prices.length > 0 && warn(t(`Dans ces wilayas, le prix ZR change selon la commune. Le plus cher est affiché : ${data.varied_prices.join(', ')}.`, `في هذه الولايات يختلف سعر ZR حسب البلدية، ونعرض الأغلى: ${data.varied_prices.join('، ')}.`))}
      {!data.has_rates && warn(t('ZR Express n’a renvoyé aucun tarif.', 'لم ترسل ZR Express أي أسعار.'))}
      {data.has_rates && !data.prices.length && <p>{t('Vos prix sont identiques aux tarifs ZR Express.', 'أسعارك مطابقة لأسعار ZR Express.')}</p>}
      {list(t(`${data.no_home.length} commune(s) sans livraison à domicile chez ZR`, `بلديات لا توصل إليها ZR إلى المنزل: ${data.no_home.length}`), data.no_home)}
      {changes === 0 ? <p>{t('Vos communes sont les mêmes que chez ZR Express.', 'بلدياتك مطابقة لبلديات ZR Express.')}</p> : (
        <div className="pt-2 border-t border-bordergray">
          <p className="font-semibold">{t('Pour avoir les mêmes communes que ZR Express :', 'لتصبح البلديات مثل ZR Express:')}</p>
          {list(t(`${c.add.length} à ajouter`, `للإضافة: ${c.add.length}`), c.add)}
          {list(t(`${c.rename.length} à renommer`, `لتغيير الاسم: ${c.rename.length}`), c.rename)}
          {list(t(`${c.remove.length} à retirer`, `للحذف: ${c.remove.length}`), c.remove)}
          <Btn small tone="soft" busy={busy} disabled={disabled} onClick={onSync} className="mt-2">{t('Utiliser les communes de ZR', 'استعمال بلديات ZR')}</Btn>
        </div>
      )}
    </Card>
  );
}
