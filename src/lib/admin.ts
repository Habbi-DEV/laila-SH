import { ApiError } from './api';
import { tr } from './i18n';
import { normalizePhone } from './phone';
import type { CartItem, Order } from './types';

// --- Statuts ---

export const STATUS: Record<string, { fr: string; ar: string; look: string }> = {
  pending: { fr: 'À appeler', ar: 'في انتظار الاتصال', look: 'bg-[#FFF3D6] text-[#7A4B00]' },
  confirmed: { fr: 'Confirmée', ar: 'مؤكَّد', look: 'bg-burgundy/10 text-burgundy' },
  shipped: { fr: 'En route', ar: 'في الطريق', look: 'bg-[#E1EEFD] text-[#134F92]' },
  delivered: { fr: 'Livrée', ar: 'تم التسليم', look: 'bg-[#DFF5E6] text-[#17663A]' },
  returned: { fr: 'Retournée', ar: 'مُرجع', look: 'bg-rose/10 text-rose' },
  cancelled: { fr: 'Annulée', ar: 'ملغى', look: 'bg-ink/8 text-ink/70' },
  merged: { fr: 'Regroupée', ar: 'جُمع مع طلب آخر', look: 'bg-ink/8 text-ink/70' },
};
export const FLOW = ['pending', 'confirmed', 'shipped', 'delivered'];
export const STATUSES = [...FLOW, 'returned', 'cancelled'];
export const statusName = (s: string) => (STATUS[s] ? tr(STATUS[s].fr, STATUS[s].ar) : s);

export const CALLS: Record<string, { fr: string; ar: string }> = {
  no_answer: { fr: 'Pas de réponse', ar: 'لم يرد' },
  later: { fr: 'À rappeler', ar: 'طلب الاتصال لاحقًا' },
  reached: { fr: 'A répondu', ar: 'تم الحديث معه' },
  wrong_number: { fr: 'Mauvais numéro', ar: 'الرقم خاطئ' },
};

// --- Nombres et dates : chiffres latins dans les deux langues ---

export const num = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/\s/g, '\u00A0');
export const da = (n: number) => `${num(n)}\u00A0DA`;
const locale = () => tr('fr-FR', 'ar-DZ-u-nu-latn');
export const day = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
export const dateTime = (iso: string) => new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

export function ago(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return tr('à l’instant', 'الآن');
  if (min < 60) return tr(`il y a ${min} min`, `منذ ${min} د`);
  if (min < 1440) return tr(`il y a ${Math.floor(min / 60)} h`, `منذ ${Math.floor(min / 60)} سا`);
  if (min < 43_200) return tr(`il y a ${Math.floor(min / 1440)} j`, `منذ ${Math.floor(min / 1440)} يوم`);
  return day(iso);
}

// --- Commandes ---

export const itemsTotal = (items: Pick<CartItem, 'qty' | 'price'>[] = []) => items.reduce((s, i) => s + Number(i.qty || 0) * Number(i.price || 0), 0);
export const pieces = (items: Pick<CartItem, 'qty'>[] = []) => items.reduce((s, i) => s + Number(i.qty || 0), 0);
export const phoneKey = (p: string) => normalizePhone(p || '') || (p || '').replace(/\s/g, '');
export const hasParcel = (o: Order) => !!o.tracking_number && !o.tracking_is_fake;
export const canEdit = (o: Order) => ['pending', 'confirmed'].includes(o.status) && !hasParcel(o);

export function whatsapp(phone: string, message = '') {
  const p = normalizePhone(phone || '');
  return p ? `https://wa.me/213${p.slice(1)}${message ? `?text=${encodeURIComponent(message)}` : ''}` : null;
}

// Écrit en arabe quelle que soit la langue de l'administration : c'est le client qui le lit.
export function orderMessage(o: Order) {
  const hello = `السلام عليكم ${o.customer_name}، معكم متجر Laila Shoes.`;
  const total = `${Number(o.total).toFixed(0)} دج`;
  if (o.status === 'shipped') return `${hello}\nطلبكم رقم ${o.id} في الطريق إليكم.${hasParcel(o) ? `\nرقم التتبع لدى ZR Express: ${o.tracking_number}` : ''}\nالمبلغ عند الاستلام: ${total}.`;
  if (o.status !== 'pending') return `${hello}\nبخصوص طلبكم رقم ${o.id}.`;
  const list = (o.items || []).map(i => `- ${i.name}، ${i.colorName}، ${/^\d{2}$/.test(i.size) ? `المقاس ${i.size}` : 'مقاس واحد'}، العدد ${i.qty}`).join('\n');
  const place = o.shipping ? `\nالتوصيل: ${o.shipping.delivery_type === 'desk' ? 'الاستلام من المكتب' : 'إلى المنزل'}، ${o.city}` : '';
  return `${hello}\nاستلمنا طلبكم رقم ${o.id}:\n${list}${place}\nالمجموع مع التوصيل: ${total}، والدفع عند الاستلام.\nهل تؤكدون الطلب؟`;
}

// --- Export ---

// Un nom de client peut commencer par « = » : Excel l'exécuterait comme une formule.
const cell = (v: string | number) => {
  const text = typeof v === 'number' ? String(v) : /^[\s]*[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return `"${text.replace(/"/g, '""')}"`;
};
export function downloadCsv(name: string, rows: Record<string, string | number>[]) {
  if (!rows.length) return;
  const head = Object.keys(rows[0]);
  const csv = [head.map(cell).join(';'), ...rows.map(r => head.map(h => cell(r[h] ?? '')).join(';'))].join('\r\n');
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- Erreurs : le serveur répond en français ---

const CODES: Record<string, [string, string]> = {
  AI_KEY: ['La clé de ce modèle manque dans Cloudflare.', 'مفتاح هذا النموذج غير موجود في Cloudflare.'],
  AI_REFUSED: ['La clé de ce modèle est refusée. Vérifiez-la dans Cloudflare. Une clé toute neuve demande une minute.', 'المفتاح مرفوض. تحقق منه في Cloudflare. المفتاح الجديد يحتاج إلى دقيقة ليعمل.'],
  AI_CREDIT: ['Le crédit Claude est épuisé. Rechargez votre compte.', 'انتهى رصيد Claude. أضف رصيدًا إلى حسابك.'],
  AI_BUSY: ['Limite de messages atteinte. Réessayez dans une minute, ou demain si elle revient.', 'وصلت إلى حد الرسائل. حاول بعد دقيقة، وإذا تكرر ذلك فحاول غدًا.'],
  FB_KEYS: ['Une clé Meta manque dans Cloudflare.', 'ينقص مفتاح Meta في Cloudflare.'],
  FB_TOKEN: ['Facebook refuse la clé de la page. Vérifiez META_PAGE_TOKEN et META_APP_SECRET dans Cloudflare.', 'Facebook يرفض مفتاح الصفحة. تحقق من META_PAGE_TOKEN وMETA_APP_SECRET في Cloudflare.'],
  FB_RIGHTS: ['Cette clé ne permet pas de répondre au nom de la page. Recréez-la dans Meta avec pages_messaging.', 'هذا المفتاح لا يسمح بالرد باسم الصفحة. أنشئه من جديد في Meta مع صلاحية pages_messaging.'],
  FB_REFUSED: ['Facebook a refusé la demande. Vérifiez les autorisations de la clé.', 'رفض Facebook الطلب. تحقق من صلاحيات المفتاح.'],
  IG_KEYS: ['Une clé Instagram manque dans Cloudflare.', 'ينقص مفتاح Instagram في Cloudflare.'],
  IG_TOKEN: ['Instagram refuse la clé. Refaites INSTAGRAM_TOKEN dans Meta, puis mettez-la dans Cloudflare.', 'Instagram يرفض المفتاح. أنشئ INSTAGRAM_TOKEN من جديد في Meta ثم ضعه في Cloudflare.'],
  IG_RIGHTS: ['Cette clé ne permet pas de lire le compte Instagram. Refaites-la dans Meta.', 'هذا المفتاح لا يسمح بقراءة حساب Instagram. أنشئه من جديد في Meta.'],
  IG_REFUSED: ['Instagram a refusé la demande. Vérifiez les autorisations de la clé.', 'رفض Instagram الطلب. تحقق من صلاحيات المفتاح.'],
  IG_DOWN: ['Instagram ne répond pas. Réessayez dans un instant.', 'Instagram لا يرد الآن. حاول بعد قليل.'],
  FB_DOWN: ['Facebook ne répond pas. Réessayez dans un instant.', 'Facebook لا يرد الآن. حاول بعد قليل.'],
  AI_DOWN: ['Le service ne répond pas. Réessayez dans un instant.', 'الخدمة لا ترد الآن. حاول بعد قليل.'],
  STOCK_CHANGED: ['Le stock vient de changer (une vente, sans doute). Vérifiez la nouvelle valeur puis recommencez.', 'تغيّر المخزون قبل قليل، ربما بسبب بيع. راجع العدد الجديد ثم أعد المحاولة.'],
  ORDER_CHANGED: ['Cette commande vient d’être modifiée ailleurs. Rouvrez-la puis recommencez.', 'عُدِّل هذا الطلب قبل قليل من مكان آخر. افتحه من جديد ثم أعد المحاولة.'],
  ZR_CHANGED: ['La liste ZR Express vient de changer. Relancez la comparaison.', 'تغيّرت قائمة ZR Express قبل قليل. أعد المقارنة.'],
  ZR_PARTIAL: ['La liste ZR Express semble incomplète. Rien n’a été changé.', 'تبدو قائمة ZR Express ناقصة. لم يتغير شيء.'],
  ORDER_LOCKED: ['Cette commande est déjà expédiée : elle ne peut plus être modifiée.', 'أُرسل هذا الطلب، ولا يمكن تعديله.'],
  UNAVAILABLE: ['Un des articles n’existe plus. Retirez-le puis réessayez.', 'أحد المنتجات لم يعد موجودًا. احذفه ثم أعد المحاولة.'],
  MFA_REQUIRED: ['Saisissez le code de votre application de validation.', 'أدخل الرمز من تطبيق التحقق.'],
  NOT_ADMIN: ['Votre session a expiré. Reconnectez-vous.', 'انتهت الجلسة. سجّل الدخول من جديد.'],
};
const MESSAGES: [RegExp, string][] = [
  [/bot n’a pas encore reçu/, 'لم تصل رسالتك إلى البوت بعد. افتح Telegram واضغط «ابدأ» ثم ارجع إلى هنا.'],
  [/Telegram refuse la clé|TELEGRAM_BOT_TOKEN/, 'رفض Telegram مفتاح البوت. راجع TELEGRAM_BOT_TOKEN في Cloudflare.'],
  [/bot est bloqué/, 'البوت محظور في Telegram. ارفع الحظر عنه ثم حاول مرة أخرى.'],
  [/Telegram (ne répond|a refusé)/, 'لا يستجيب Telegram الآن. حاول بعد قليل.'],
  [/Aucun téléphone n’est lié/, 'لا يوجد هاتف مربوط.'],
  [/taille (.+?)\) est épuisé/, 'نفد المقاس $1.'],
  [/taille (.+?)\) : il n'en reste que (\d+)/, 'بقي $2 فقط من المقاس $1.'],
  [/taille (.+?)\) n'est plus disponible/, 'المقاس $1 لم يعد متوفرًا.'],
  [/Montant de livraison offerte/, 'مبلغ التوصيل المجاني غير صحيح.'],
  [/Pixel Facebook/, 'رقم Pixel فيسبوك غير صحيح. يتكون من أرقام فقط.'],
  [/Pixel TikTok/, 'رقم Pixel تيك توك غير صحيح.'],
  [/Code promo invalide/, 'اكتب الكود بالحروف اللاتينية والأرقام، من 3 إلى 20 رمزًا.'],
  [/Pourcentage du code/, 'يجب أن تكون نسبة الكود بين 1 و70%.'],
  [/Date du code/, 'تاريخ الكود غير صحيح.'],
  [/Code promo en double/, 'هذا الكود مكرر.'],
  [/indiquer votre nom/, 'اكتب اسم الزبون.'],
  [/Numéro de téléphone/, 'رقم الهاتف غير صحيح. مثال: 0550 12 34 56'],
  [/sélectionner votre wilaya|Commune invalide|Wilaya invalide/, 'اختر الولاية والبلدية.'],
  [/livraison n’est pas disponible à (.+) pour/, 'التوصيل غير متوفر حاليًا إلى $1.'],
  [/panier est vide/, 'أضف منتجًا واحدًا على الأقل.'],
  [/Maximum (\d+) pièces/, 'الحد الأقصى $1 قطع من كل منتج.'],
  [/remise doit être/, 'يجب أن يكون التخفيض بين 0 و99%.'],
  [/^Prix/, 'السعر غير صحيح.'],
  [/Nom requis/, 'اكتب اسم المنتج.'],
  [/Stock invalide/, 'العدد غير صحيح.'],
  [/Couleur invalide/, 'اسم اللون أو رمزه غير صحيح.'],
  [/note est vide/, 'الملاحظة فارغة.'],
  [/Note non enregistrée/, 'لم تُحفظ الملاحظة. حاول مرة أخرى.'],
  [/lisible|illisible|Format non accepté/, 'لا يمكن قراءة هذه الصورة. استعمل JPG أو PNG أو WebP.'],
  [/pas le même numéro/, 'هذه الطلبات ليست بنفس رقم الهاتف.'],
  [/a été fusionnée/, 'جُمع هذا الطلب مع طلب آخر. عدّل الطلب الرئيسي.'],
  [/colis existe déjà pour/, 'يوجد طرد لهذا الطلب.'],
  [/Un colis de (\S+) DA existe déjà/, 'يوجد طرد بمبلغ $1 دج لهذا الطلب لدى ZR Express، والمبلغ هنا مختلف. صحّحه أو احذفه من حسابك في ZR Express.'],
  [/Commune « (.+?) » introuvable chez ZR/, 'البلدية $1 غير موجودة لدى ZR Express. أنشئ هذا الطرد من حسابك في ZR Express.'],
  [/ne dessert pas la wilaya (.+?)\. Aucun/, 'لا توصل ZR Express إلى ولاية $1. لم يُنشأ أي طرد.'],
  [/ne livre pas à domicile à (.+?)\. Aucun/, 'لا توصل ZR Express إلى المنزل في $1. لم يُنشأ أي طرد.'],
  [/aucun bureau dans la wilaya (.+?)\. Aucun/, 'ليس لدى ZR Express مكتب في ولاية $1. لم يُنشأ أي طرد.'],
  [/limite un colis à (\S+)/, 'لا تقبل ZR Express طردًا يتجاوز $1 دج. لم يُنشأ أي طرد.'],
  [/numéro n’est pas encore disponible/, 'أُنشئ الطرد لدى ZR Express لكن رقمه لم يظهر بعد. اضغط مرة أخرى بعد لحظات، ولن يُنشأ مرتين.'],
  [/pas fourni le bordereau/, 'لم ترسل ZR Express الملصق. اطبعه من حسابك لديهم.'],
  [/refuse la clé|refuse l’accès|ZR_API_KEY|ZR_TENANT_ID/, 'رفضت ZR Express الاتصال. راجع مفتاح ZR_API_KEY ورقم ZR_TENANT_ID في Cloudflare.'],
  [/ZR Express ne répond/, 'لا تستجيب ZR Express الآن. حاول بعد قليل.'],
];

export function adminError(e: unknown): string {
  if (!(e instanceof ApiError)) return (e instanceof Error && e.message) ? translate(e.message) : tr('Une erreur est survenue. Réessayez.', 'حدث خطأ. حاول مرة أخرى.');
  if (e.data.code && CODES[e.data.code]) return tr(...CODES[e.data.code]);
  if (e.status === 0) return tr('Pas de connexion. Vérifiez votre réseau puis réessayez.', 'لا يوجد اتصال بالإنترنت. تحقق من الشبكة ثم حاول مرة أخرى.');
  if (e.status === 429) return tr('Trop de tentatives. Patientez quelques minutes.', 'محاولات كثيرة. انتظر بضع دقائق.');
  return translate(e.message);
}

function translate(message: string) {
  for (const [re, ar] of MESSAGES) {
    const m = re.exec(message);
    if (m) return tr(message, ar.replace(/\$(\d)/g, (_, i) => m[Number(i)] || ''));
  }
  return tr(message, `تعذّرت العملية. رسالة الخادم: ${message}`);
}

// Garde un numéro de suivi dans le bon sens au milieu d'un texte arabe.
export const ltr = (s: unknown) => `\u2066${s}\u2069`;

// --- Journal ---

type Row = { action: string; target: string; order_id: number | null; detail: Record<string, unknown> };
const pair = (v: unknown) => (Array.isArray(v) ? v : []) as (string | number)[];

export function describeEvent(e: Row): string {
  const d = e.detail || {};
  switch (e.action) {
    case 'order.create': return tr('Commande ajoutée par la boutique', 'أُضيف الطلب من لوحة التحكم');
    case 'order.edit': return Number(d.from) === Number(d.to) ? tr('Commande modifiée', 'عُدِّل الطلب') : tr(`Commande modifiée : ${da(Number(d.from))} → ${da(Number(d.to))}`, `عُدِّل الطلب، وصار المجموع ${da(Number(d.to))} بعد أن كان ${da(Number(d.from))}`);
    case 'order.status': return tr(`${statusName(String(d.from))} → ${statusName(String(d.to))}`, `من «${statusName(String(d.from))}» إلى «${statusName(String(d.to))}»`);
    case 'order.call': { const c = CALLS[String(d.result)]; return tr(`Appel : ${c?.fr || ''}`, `اتصال: ${c?.ar || ''}`); }
    case 'order.note': return tr(`Note : ${d.text}`, `ملاحظة: ${d.text}`);
    case 'order.ship': return tr(`Colis créé chez ZR Express : ${d.tracking}`, `أُنشئ طرد لدى ZR Express برقم ${ltr(d.tracking)}`);
    case 'order.merge': return tr(`Regroupée avec : ${pair(d.merged).join(', ')}`, `جُمعت معه الطلبات: ${pair(d.merged).join('، ')}`);
    case 'product.create': return tr(`Produit ajouté : ${e.target}`, `أُضيف المنتج ${e.target}`);
    case 'product.delete': return tr(`Produit supprimé : ${e.target}`, `حُذف المنتج ${e.target}`);
    case 'product.update': {
      const more: string[] = [];
      if (d.price) more.push(tr(`prix ${da(Number(pair(d.price)[0]))} → ${da(Number(pair(d.price)[1]))}`, `السعر من ${da(Number(pair(d.price)[0]))} إلى ${da(Number(pair(d.price)[1]))}`));
      if (d.discount) more.push(tr(`remise ${pair(d.discount)[0]}% → ${pair(d.discount)[1]}%`, `التخفيض من ${pair(d.discount)[0]}% إلى ${pair(d.discount)[1]}%`));
      if (d.status) more.push(pair(d.status)[1] === 'active' ? tr('mis en ligne', 'صار معروضًا') : tr('masqué', 'صار مخفيًا'));
      return tr(`Produit modifié : ${e.target}`, `عُدِّل المنتج ${e.target}`) + (more.length ? tr(` (${more.join(', ')})`, ` (${more.join('، ')})`) : '');
    }
    case 'shipping.price': return tr(`Prix de livraison modifiés : ${e.target}`, `غُيِّر سعر التوصيل إلى ${e.target}`);
    case 'communes.sync': return tr('Communes alignées sur ZR Express', 'طُبّقت قائمة بلديات ZR Express');
    case 'customer.block': return tr(`Client bloqué : ${e.target}`, `حُظر الزبون ${e.target}`);
    case 'customer.unblock': return tr(`Client débloqué : ${e.target}`, `رُفع الحظر عن ${e.target}`);
    case 'security.login': return tr('Connexion à l’administration', 'دخول إلى لوحة التحكم');
    case 'security.password': return tr('Mot de passe changé', 'غُيّرت كلمة المرور');
    case 'security.mfa_on': return tr('Validation en deux étapes activée', 'فُعّل التحقق بخطوتين');
    case 'security.mfa_off': return tr('Appareil de validation retiré', 'أُزيل جهاز من التحقق بخطوتين');
    case 'telegram.link': return tr(`Alertes Telegram activées : ${e.target}`, `فُعّلت تنبيهات Telegram: ${e.target}`);
    case 'settings.update': return tr('Offres et suivi publicitaire modifiés', 'عُدِّلت العروض وتتبّع الإعلانات');
    case 'review.show': return tr(`Avis publié : ${e.target}`, `نُشر رأي ${e.target}`);
    case 'review.hide': return tr(`Avis masqué : ${e.target}`, `أُخفي رأي ${e.target}`);
    case 'review.delete': return tr(`Avis supprimé : ${e.target}`, `حُذف رأي ${e.target}`);
    case 'messenger.on': return tr(`Assistant allumé sur Messenger : ${e.target}`, `شُغّل البوت في Messenger: ${e.target}`);
    case 'messenger.delete': return tr('Conversation Messenger supprimée', 'حُذفت محادثة Messenger');
    case 'messenger.off': return tr('Assistant éteint sur Messenger', 'أُوقف البوت في Messenger');
    case 'instagram.on': return tr(`Assistant allumé sur Instagram : ${e.target}`, `شُغّل البوت في Instagram: ${e.target}`);
    case 'instagram.delete': return tr('Conversation Instagram supprimée', 'حُذفت محادثة Instagram');
    case 'instagram.off': return tr('Assistant éteint sur Instagram', 'أُوقف البوت في Instagram');
    case 'telegram.off': return tr('Alertes Telegram coupées', 'أُوقفت تنبيهات Telegram');
    default: return e.action;
  }
}
