import Page from '../../components/customer/Page';
import WhatsAppButton from '../../components/customer/WhatsAppButton';
import { DELIVERY_AR, DELIVERY_FR } from '../../components/customer/DeliveryPromise';
import { useLang } from '../../lib/i18n';
import { usePageMeta } from '../../lib/usePageMeta';
import { useShop } from '../../lib/useShop';

// Décrit ce que fait vraiment le site. À revoir si une règle de la boutique ou un service change.
export default function Terms() {
  const { t } = useLang();
  const [shop] = useShop();
  const title = t('Conditions et confidentialité', 'الشروط والخصوصية');
  usePageMeta(title, t('Commande, livraison, échange et données personnelles chez Laila Shoes.', 'الطلب والتوصيل والتبديل والمعلومات الشخصية في Laila Shoes.'));
  const ads = [shop?.meta_pixel && t('Facebook', 'فيسبوك'), shop?.tiktok_pixel && t('TikTok', 'تيك توك')].filter(Boolean).join(t(' et ', ' و'));

  const sections: [string, string[]][] = [
    [t('Commande', 'الطلب'), [
      t('Vous commandez sans compte. Nous vous appelons ensuite pour confirmer.', 'تطلب من دون حساب، ثم نتصل بك لتأكيد الطلب.'),
      t('La commande n’est envoyée qu’après votre accord au téléphone. Vous pouvez la refuser à ce moment-là, sans frais.', 'لا نرسل الطلب إلا بعد موافقتك بالهاتف. يمكنك رفضه عندها دون أي تكلفة.'),
    ]],
    [t('Prix et paiement', 'السعر والدفع'), [
      t('Les prix sont en dinars algériens. Le prix de la livraison et le total sont affichés avant la confirmation.', 'الأسعار بالدينار الجزائري. يظهر سعر التوصيل والمجموع قبل تأكيد الطلب.'),
      t('Vous payez en espèces à la réception. Nous ne demandons jamais de numéro de carte bancaire.', 'تدفع نقدًا عند الاستلام. لا نطلب رقم بطاقة بنكية أبدًا.'),
    ]],
    [t('Livraison', 'التوصيل'), [
      t(`ZR Express livre en ${DELIVERY_FR} après la confirmation par téléphone, à domicile ou dans un bureau.`, `توصل ZR Express الطلب ${DELIVERY_AR} بعد تأكيده بالهاتف، إلى المنزل أو إلى المكتب.`),
    ]],
    [t('Échange', 'التبديل'), [
      t('Pour un échange, contactez-nous dans les 24 h après la réception.', 'للتبديل، تواصل معنا خلال 24 ساعة من الاستلام.'),
      t('Si l’erreur vient de nous (article différent de votre commande ou défectueux), nous payons la livraison de l’échange.', 'إذا كان الخطأ منا (منتج مختلف عن طلبك أو فيه عيب)، ندفع نحن توصيل التبديل.'),
      t('Si la pointure que vous avez choisie ne vous va pas, la livraison de l’échange est à votre charge.', 'إذا لم يناسبك المقاس الذي اخترته، يكون توصيل التبديل على حسابك.'),
    ]],
    [t('Vos données', 'معلوماتك الشخصية'), [
      t('Pour traiter la commande, nous enregistrons votre nom, votre téléphone, votre wilaya, votre commune, votre adresse si vous l’écrivez, et les articles commandés.', 'لتجهيز طلبك نسجّل الاسم ورقم الهاتف والولاية والبلدية، والعنوان إذا كتبته، والمنتجات المطلوبة.'),
      t('Elles servent à vous appeler, à livrer et à suivre la commande. Nous ne les vendons pas.', 'نستعملها للاتصال بك وتوصيل الطلب ومتابعته. لا نبيعها لأحد.'),
      t('ZR Express les reçoit pour la livraison. Elles passent aussi par les services techniques du site : hébergement, base de données et alertes de commande par Telegram.', 'تصل إلى ZR Express من أجل التوصيل. وتمر أيضًا عبر الخدمات التقنية للموقع: الاستضافة وقاعدة البيانات وتنبيهات الطلبات على Telegram.'),
      t('Si vous laissez un avis, le prénom et le texte que vous écrivez peuvent être publiés sur le site.', 'إذا كتبت رأيًا، فقد ننشر الاسم والنص اللذين كتبتهما في الموقع.'),
      t('Pour consulter, corriger ou supprimer vos données, écrivez-nous.', 'لمعرفة معلوماتك أو تصحيحها أو حذفها، راسلنا.'),
    ]],
    [t('Messages et assistant automatique', 'الرسائل والمساعد الآلي'), [
      t('Sur Messenger et Instagram, un assistant automatique peut répondre à vos questions. Il se présente dès sa première réponse, et une personne de la boutique prend le relais si vous le demandez.', 'في Messenger وInstagram قد يرد على أسئلتك مساعد آلي. يعرّف بنفسه في أول رد، ويتولى المحادثة شخص من المتجر إذا طلبت ذلك.'),
      t('Pour répondre, vos messages et vos photos passent par Meta et par un service d’intelligence artificielle (Google ou Anthropic). Si une personne doit vous répondre, la boutique en est avertie par Telegram, avec votre dernier message.', 'من أجل الرد، تمر رسائلك وصورك عبر Meta وعبر خدمة ذكاء اصطناعي (Google أو Anthropic). إذا احتجت إلى رد من شخص، يصل تنبيه إلى المتجر عبر Telegram وفيه رسالتك الأخيرة.'),
      t('Nous gardons ces messages 30 jours, sans les photos. Pour les faire supprimer avant, demandez-le dans la conversation ou par WhatsApp. N’y écrivez ni adresse ni numéro de carte : le formulaire suffit.', 'نحتفظ بهذه الرسائل 30 يومًا، دون الصور. لحذفها قبل ذلك، اطلبه في المحادثة أو عبر واتساب. لا تكتب فيها عنوانك ولا رقم بطاقة: الفورم يكفي.'),
    ]],
    [t('Sur votre téléphone', 'على هاتفك'), [
      t('Le site garde sur votre appareil votre langue, votre panier, vos favoris, et le numéro de vos commandes avec votre téléphone. Vous pouvez les effacer depuis votre navigateur.', 'يحفظ الموقع في جهازك اللغة والسلة والمفضلة وأرقام طلباتك مع رقم هاتفك. يمكنك حذفها من المتصفح.'),
      ...(ads ? [t(`Le site utilise un outil de mesure publicitaire de ${ads}. Il reçoit les pages vues, les produits et le montant de la commande, pas votre nom ni votre téléphone.`, `يستعمل الموقع أداة لقياس الإعلانات من ${ads}. تصلها الصفحات التي زرتها والمنتجات ومبلغ الطلب، ولا نرسل إليها اسمك ولا رقم هاتفك.`)] : []),
    ]],
  ];

  return (
    <Page showBack>
      <h1 className="text-[26px] leading-9 font-bold">{title}</h1>
      {sections.map(([name, lines]) => (
        <section key={name} className="mt-7">
          <h2 className="text-[19px] font-bold">{name}</h2>
          {lines.map(line => <p key={line} className="mt-2 text-[15px] leading-7 text-[#333]">{line}</p>)}
        </section>
      ))}
      <div className="mt-8"><WhatsAppButton message={t('Bonjour, j’ai une question.', 'السلام عليكم، عندي سؤال.')} /></div>
      <a href="/privacy.html" className="mt-4 inline-flex min-h-11 items-center text-[15px] font-semibold text-burgundy underline underline-offset-2">{t('Politique de confidentialité complète', 'سياسة الخصوصية الكاملة')}</a>
      <p className="mt-3 text-[13px] text-[#555]">{t('Dernière mise à jour : 29 décembre 2026', 'آخر تحديث: 29 ديسمبر 2026')}</p>
    </Page>
  );
}
