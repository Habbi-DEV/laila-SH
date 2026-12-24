import { useLang } from '../../lib/i18n';
import { inputLook } from './ui';

const digits = (v: string) => v.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, '').slice(0, 6);

export default function CodeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useLang();
  return (
    <input value={value} onChange={e => onChange(digits(e.target.value))} aria-label={t('Code à 6 chiffres', 'الرمز المكوّن من 6 أرقام')}
      inputMode="numeric" autoComplete="one-time-code" dir="ltr" placeholder="000000" autoFocus
      className={`${inputLook} h-14 text-center text-2xl font-semibold tracking-[0.35em]`} />
  );
}
