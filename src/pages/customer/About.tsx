import { Link } from 'react-router-dom';
import Page from '../../components/customer/Page';
import TrustBoxes from '../../components/customer/TrustBoxes';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { DELIVERY_AR, DELIVERY_FR } from '../../components/customer/DeliveryPromise';
import { useLang } from '../../lib/i18n';
import { usePageMeta } from '../../lib/usePageMeta';

export default function About() {
  const { t } = useLang();
  const intro = t('Laila Shoes est une boutique en ligne algérienne de chaussures et de sacs pour femme.', 'Laila Shoes متجر جزائري على الإنترنت للأحذية والحقائب النسائية.');
  usePageMeta(t('Qui sommes-nous', 'من نحن'), intro);
  const steps = [
    [t('Vous choisissez', 'تختار'), t('Le modèle, la couleur et la pointure. Pas de compte à créer.', 'الموديل واللون والمقاس. لا تحتاج إلى إنشاء حساب.')],
    [t('Nous vous appelons', 'نتصل بك'), t('Nous confirmons la commande avec vous par téléphone. Rien n’est envoyé sans votre accord.', 'نؤكد الطلب معك بالهاتف. لا نرسل شيئًا قبل موافقتك.')],
    [t('ZR Express vous livre', 'ZR Express توصل طلبك'), t(`En ${DELIVERY_FR} après la confirmation, à domicile ou dans un bureau.`, `${DELIVERY_AR} بعد التأكيد، إلى المنزل أو إلى المكتب.`)],
    [t('Vous payez à la réception', 'تدفع عند الاستلام'), t('En espèces, quand la commande est entre vos mains.', 'نقدًا، عندما يصل الطلب إلى يدك.')],
  ];
  return (
    <Page showBack>
      <h1 className="text-[26px] leading-9 font-bold">{t('Qui sommes-nous', 'من نحن')}</h1>
      <p className="mt-3 text-[16px] leading-7 text-[#333]">{intro} {t('Nous livrons dans les wilayas proposées au moment de la commande.', 'نوصل إلى الولايات التي تظهر عند إتمام الطلب.')}</p>
      <TrustBoxes className="mt-6" />
      <h2 className="mt-9 mb-4 text-[20px] font-bold">{t('Comment se passe une commande', 'كيف يتم الطلب')}</h2>
      <ol className="space-y-4">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span aria-hidden className="w-8 h-8 shrink-0 rounded-full bg-lavender text-burgundy text-[15px] font-bold flex items-center justify-center">{i + 1}</span>
            <div className="min-w-0"><h3 className="text-[16px] leading-8 font-bold">{title}</h3><p className="text-[15px] leading-6 text-[#444]">{text}</p></div>
          </li>
        ))}
      </ol>
      <Link to="/shop" className="tap store-main mt-8 h-12 rounded-full text-[16px] font-semibold flex items-center justify-center">{t('Voir la boutique', 'تصفّح المتجر')}</Link>
      <WhatsAppButton message={t('Bonjour, j’ai une question.', 'السلام عليكم، عندي سؤال.')} />
    </Page>
  );
}
