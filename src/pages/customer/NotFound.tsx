import { Link } from 'react-router-dom';
import Page, { Empty } from '../../components/customer/Page';
import { useLang } from '../../lib/i18n';
import { usePageMeta } from '../../lib/usePageMeta';

export default function NotFound() {
  const { t } = useLang();
  usePageMeta(t('Page introuvable', 'الصفحة غير موجودة'));
  return (
    <Page>
      <h1 className="pt-10 text-center text-[24px] font-bold -mb-16">{t('Page introuvable', 'الصفحة غير موجودة')}</h1>
      <Empty text={t('Ce lien n’existe pas ou n’est plus disponible.', 'هذا الرابط غير صحيح أو لم يعد متوفرًا.')}
        action={<Link to="/shop" className="tap store-main h-12 px-7 rounded-full text-[16px] font-semibold flex items-center">{t('Voir la boutique', 'تصفّح المتجر')}</Link>} />
    </Page>
  );
}
