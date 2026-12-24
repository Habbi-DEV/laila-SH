import { useShop } from '../../lib/useShop';
import { useLang } from '../../lib/i18n';

// Règles données par la boutique : à changer ici seulement.
export const DELIVERY_FR = '24 à 72 h';
export const DELIVERY_AR = 'من 24 إلى 72 ساعة';

export default function DeliveryPromise({ shoes, className = '' }: { shoes: boolean; className?: string }) {
  const { t, dir } = useLang();
  const [shop] = useShop();
  const rows = [
    [t('Livraison', 'التوصيل'), t(`${DELIVERY_FR} après la confirmation par téléphone.`, `${DELIVERY_AR} بعد تأكيد الطلب بالهاتف.`)],
    ...(shop?.free_from ? [[t('Offerte', 'مجاني'), t(`Livraison offerte à partir de ${shop.free_from} DA.`, `التوصيل مجاني ابتداءً من ${shop.free_from} DA.`)]] : []),
    ...(shoes ? [
      [t('Pointure', 'المقاس'), t('Prenez votre pointure habituelle.', 'اختر مقاسك المعتاد.')],
      [t('Échange', 'التبديل'), t('La taille ne va pas ? Contactez-nous dans les 24 h après la réception. La livraison de l’échange est à votre charge.', 'المقاس لم يناسبك؟ تواصل معنا خلال 24 ساعة من الاستلام. توصيل التبديل على حسابك.')],
    ] : []),
  ];
  return (
    <dl dir={dir} className={`text-[14px] leading-[21px] divide-y divide-[#EDE9F8] ${className}`}>
      {rows.map(([title, text]) => (
        <div key={title} className="py-2.5 flex gap-3">
          <dt className="w-[68px] shrink-0 font-bold">{title}</dt>
          <dd className="min-w-0 text-[#444]">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
