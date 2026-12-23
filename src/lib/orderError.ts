import { ApiError } from './api';

// Le serveur répond en français ; le parcours d'achat est en arabe.
export function orderError(e: unknown): string {
  if (!(e instanceof ApiError)) return 'حدث خطأ. حاول مرة أخرى.';
  if (e.data.prices) return 'تغيّر السعر قبل قليل. راجع المجموع الجديد ثم أكّد الطلب.';
  if (e.data.code === 'OUT_OF_STOCK' || e.data.code === 'UNAVAILABLE') return 'نفد هذا المقاس أو لم تبق الكمية المطلوبة. اختر مقاسًا أو منتجًا آخر.';
  if (e.status === 0) return 'لا يوجد اتصال بالإنترنت. تحقق من الشبكة ثم حاول مرة أخرى.';
  if (e.status === 403) return 'لا يمكن الطلب عبر الموقع بهذا الرقم. تواصل مع المحل.';
  if (e.status === 404) return 'لا يوجد طلب بهذه المعلومات. تحقق من رقم الطلب ورقم الهاتف.';
  if (e.status === 409) return 'تغيّر المخزون قبل قليل. حاول مرة أخرى.';
  if (e.status === 429) return 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.';
  if (e.status === 400) return 'بعض المعلومات غير صحيحة. راجعها ثم حاول مرة أخرى.';
  return 'حدث خطأ عندنا. حاول مرة أخرى بعد قليل.';
}
