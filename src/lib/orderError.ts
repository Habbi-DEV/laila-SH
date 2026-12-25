import { ApiError } from './api';
import { tr } from './i18n';

// Le serveur répond en français ; ici, dans la langue choisie.
export function orderError(e: unknown): string {
  if (!(e instanceof ApiError)) return tr('Une erreur est survenue. Réessayez.', 'حدث خطأ. حاول مرة أخرى.');
  if (e.data.prices) return tr('Le prix vient de changer. Vérifiez le nouveau total, puis confirmez.', 'تغيّر السعر قبل قليل. راجع المجموع الجديد ثم أكّد الطلب.');
  if (e.data.code === 'PROMO_INVALID') return tr('Ce code promo n’est pas valable. Le total est affiché sans rabais.', 'كود التخفيض غير صالح. المجموع معروض بدون تخفيض.');
  if (e.data.code === 'SHIPPING_CHANGED') return tr('Le prix de la livraison vient de changer. Vérifiez le nouveau total, puis confirmez.', 'تغيّر سعر التوصيل قبل قليل. راجع المجموع الجديد ثم أكّد الطلب.');
  if (e.data.code === 'OUT_OF_STOCK' || e.data.code === 'UNAVAILABLE') return tr('Cette taille est épuisée, ou la quantité demandée n’est plus disponible. Choisissez une autre taille ou un autre produit.', 'نفد هذا المقاس أو لم تبق الكمية المطلوبة. اختر مقاسًا أو منتجًا آخر.');
  if (e.data.code === 'TOO_MANY') return tr('Maximum 5 pièces par commande et 2 par taille. Réduisez la quantité, ou contactez-nous pour en commander plus.', 'الحد الأقصى 5 قطع في الطلب و2 من كل مقاس. أنقص الكمية، أو تواصل معنا لطلب كمية أكبر.');
  if (e.data.code === 'PENDING_LIMIT') return tr('Vous avez déjà des commandes en attente. Nous allons vous appeler pour les confirmer : dites-nous alors ce que vous voulez ajouter.', 'لديك طلبات قيد الانتظار. سنتصل بك لتأكيدها، فأخبرنا عندها بما تريد إضافته.');
  if (e.status === 0) return tr('Pas de connexion Internet. Vérifiez votre réseau, puis réessayez.', 'لا يوجد اتصال بالإنترنت. تحقق من الشبكة ثم حاول مرة أخرى.');
  if (e.status === 403) return tr('Ce numéro ne peut pas commander sur le site. Contactez la boutique.', 'لا يمكن الطلب عبر الموقع بهذا الرقم. تواصل مع المحل.');
  if (e.status === 404) return tr('Aucune commande ne correspond. Vérifiez le numéro de commande et le téléphone.', 'لا يوجد طلب بهذه المعلومات. تحقق من رقم الطلب ورقم الهاتف.');
  if (e.status === 409) return tr('Le stock vient de changer. Réessayez.', 'تغيّر المخزون قبل قليل. حاول مرة أخرى.');
  if (e.status === 429) return tr('Trop de tentatives. Patientez un peu, puis réessayez.', 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.');
  if (e.status === 400) return tr('Certaines informations sont incorrectes. Vérifiez-les, puis réessayez.', 'بعض المعلومات غير صحيحة. راجعها ثم حاول مرة أخرى.');
  return tr('Une erreur est survenue chez nous. Réessayez dans un instant.', 'حدث خطأ عندنا. حاول مرة أخرى بعد قليل.');
}

export function catalogError(e: unknown): string {
  if (e instanceof ApiError && e.status === 404) return tr('Ce produit n’est plus disponible.', 'هذا المنتج لم يعد متوفرًا.');
  return orderError(e);
}
