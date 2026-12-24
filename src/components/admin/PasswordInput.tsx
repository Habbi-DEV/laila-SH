import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useLang } from '../../lib/i18n';
import { inputLook } from './ui';

export default function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { t } = useLang();
  const [show, setShow] = useState(false);
  const Icon = show ? EyeOff : Eye;
  return (
    <span className="relative block" dir="ltr">
      <input {...props} type={show ? 'text' : 'password'} className={`${inputLook} pr-12`} />
      <button type="button" onClick={() => setShow(s => !s)} aria-pressed={show} aria-label={t('Afficher le mot de passe', 'إظهار كلمة المرور')}
        className="tap absolute right-0.5 top-0.5 w-11 h-11 flex items-center justify-center text-ink/60"><Icon size={19} /></button>
    </span>
  );
}
