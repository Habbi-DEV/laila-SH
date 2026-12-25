import { Link } from 'react-router-dom';
import { useLang } from '../../lib/i18n';

const link = 'tap min-h-11 px-3 inline-flex items-center text-[14px] font-semibold text-burgundy';

export default function Footer({ className = '' }: { className?: string }) {
  const { t, dir, lang } = useLang();
  return (
    <footer dir={dir} lang={lang} className={`mt-12 border-t border-[#EDE9F8] pt-3 text-center ${className}`}>
      <nav aria-label={t('Informations', 'معلومات')} className="flex flex-wrap justify-center">
        <Link to="/about" className={link}>{t('Qui sommes-nous', 'من نحن')}</Link>
        <Link to="/terms" className={link}>{t('Conditions et confidentialité', 'الشروط والخصوصية')}</Link>
      </nav>
      <p className="text-[13px] text-[#555]"><bdi>© {new Date().getFullYear()} Laila Shoes</bdi></p>
    </footer>
  );
}
