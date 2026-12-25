import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import Page from '../../components/customer/Page';
import TrustBoxes from '../../components/customer/TrustBoxes';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { DELIVERY_AR, DELIVERY_FR } from '../../components/customer/DeliveryPromise';
import { MAP, SOCIAL } from '../../lib/contact';
import { useLang } from '../../lib/i18n';
import { usePageMeta } from '../../lib/usePageMeta';

export default function About() {
  const { t } = useLang();
  const intro = t('Laila Shoes vend des chaussures et des sacs pour femme, en magasin à Sidi Bel Abbès et en ligne.', 'يبيع Laila Shoes الأحذية والحقائب النسائية، في محله بسيدي بلعباس وعلى الإنترنت.');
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
      <h2 className="mt-9 mb-3 text-[20px] font-bold">{t('Notre magasin', 'محلنا')}</h2>
      <a href={MAP} target="_blank" rel="noopener noreferrer" className="tap rounded-[18px] bg-lavender p-4 flex items-center gap-3">
        <span aria-hidden className="w-11 h-11 shrink-0 rounded-full bg-white text-burgundy flex items-center justify-center"><MapPin size={21} /></span>
        <span className="min-w-0"><b className="block text-[16px]">{t('Sidi Bel Abbès', 'سيدي بلعباس')}</b><span className="block text-[14px] font-semibold text-burgundy">{t('Voir sur Google Maps', 'افتح الموقع في خرائط Google')}</span></span>
      </a>
      <h2 className="mt-9 mb-3 text-[20px] font-bold">{t('Suivez-nous', 'تابعنا')}</h2>
      <div className="grid grid-cols-3 gap-2">
        {SOCIAL.map(s => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="tap h-12 rounded-full border border-burgundy text-burgundy text-[14px] font-semibold flex items-center justify-center">{t(s.fr, s.ar)}</a>)}
      </div>
      <Link to="/shop" className="tap store-main mt-8 h-12 rounded-full text-[16px] font-semibold flex items-center justify-center">{t('Voir la boutique', 'تصفّح المتجر')}</Link>
      <WhatsAppButton message={t('Bonjour, j’ai une question.', 'السلام عليكم، عندي سؤال.')} />
    </Page>
  );
}
