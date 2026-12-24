import { tr } from './i18n';

export const MIN_PASSWORD = 10;

// Messages de Supabase Auth, dans la langue choisie.
export function authMessage(e: unknown, badCredentials?: string) {
  const { code, status, message } = (e || {}) as { code?: string; status?: number; message?: string };
  if (code === 'invalid_credentials') return badCredentials || tr('Email ou mot de passe incorrect.', 'البريد أو كلمة المرور غير صحيحة.');
  if (code === 'same_password') return tr('Le nouveau mot de passe doit être différent de l’ancien.', 'يجب أن تختلف كلمة المرور الجديدة عن القديمة.');
  if (code === 'weak_password') return tr('Ce mot de passe est trop simple. Essayez-en un plus long.', 'كلمة المرور سهلة التخمين. اختر كلمة أطول.');
  if (code === 'over_email_send_rate_limit') return tr('Trop d’emails demandés. Réessayez dans une heure.', 'طلبات بريد كثيرة. حاول بعد ساعة.');
  if (code === 'email_address_not_authorized') return tr('Supabase ne peut pas envoyer d’email à cette adresse : configurez un serveur SMTP.', 'لا يستطيع Supabase إرسال البريد إلى هذا العنوان. يجب إعداد خادم SMTP.');
  if (code === 'mfa_verification_failed' || code === 'mfa_challenge_expired') return tr('Code incorrect ou expiré. Saisissez le code affiché maintenant.', 'الرمز خاطئ أو انتهت مدته. أدخل الرمز الظاهر الآن.');
  if (code === 'reauthentication_needed') return tr('Déconnectez-vous, reconnectez-vous, puis changez le mot de passe.', 'سجّل الخروج ثم ادخل من جديد، وبعدها غيّر كلمة المرور.');
  if (code === 'insufficient_aal') return tr('Saisissez d’abord le code de votre application.', 'أدخل أولًا الرمز من تطبيق التحقق.');
  if (status === 429) return tr('Trop de tentatives. Patientez quelques minutes.', 'محاولات كثيرة. انتظر بضع دقائق.');
  if (status === 0 || /fetch/i.test(message || '')) return tr('Pas de connexion. Vérifiez votre réseau puis réessayez.', 'لا يوجد اتصال بالإنترنت. تحقق من الشبكة ثم حاول مرة أخرى.');
  return tr(message || 'Une erreur est survenue. Réessayez.', 'حدث خطأ. حاول مرة أخرى.');
}
