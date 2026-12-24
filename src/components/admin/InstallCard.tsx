import { useLang } from '../../lib/i18n';
import { Card } from './ui';

export default function InstallCard() {
  const { t } = useLang();
  if (window.matchMedia('(display-mode: standalone)').matches) return null; // déjà ouverte comme application
  return (
    <Card>
      <h2 className="text-lg">{t('L’administration sur votre écran d’accueil', 'لوحة التحكم على شاشة هاتفك')}</h2>
      <p className="text-[15px] text-ink/75 mt-1">{t('Elle s’ouvre comme une application. Il faudra vous connecter une fois de plus.', 'تفتح مثل تطبيق عادي. قد تحتاج إلى تسجيل الدخول مرة أخرى.')}</p>
      <ul className="mt-3 space-y-2 text-[15px]">
        <li><b>iPhone :</b> {t('dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».', 'في Safari، اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».')}</li>
        <li><b>Android :</b> {t('dans Chrome, touchez ⋮, puis « Ajouter à l’écran d’accueil ».', 'في Chrome، اضغط ⋮ ثم «إضافة إلى الشاشة الرئيسية».')}</li>
      </ul>
    </Card>
  );
}
