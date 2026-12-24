import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from '../../lib/i18n';
import { LangSwitch } from '../customer/HeaderButtons';
import Logo from '../customer/Logo';

// Cadre des pages de connexion.
export default function AuthPage({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) {
  const { t, dir, lang } = useLang();
  return (
    <div dir={dir} lang={lang} className="store admin min-h-dvh bg-gradient-to-b from-lavender to-white flex flex-col px-5 py-5">
      <div className="flex justify-between items-center">
        <Link to="/" className="tap h-11 flex items-center text-sm font-semibold text-burgundy">{t('Voir la boutique', 'زيارة المتجر')}</Link>
        <LangSwitch />
      </div>
      <main className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-[400px]">
          <div className="text-center mb-7">
            <Logo className="text-[24px]" />
            <h1 className="mt-7 text-2xl">{title}</h1>
            {text && <p className="mt-1.5 text-[15px] text-ink/70 break-words">{text}</p>}
          </div>
          <div className="bg-white rounded-[24px] border border-bordergray/70 shadow-soft p-5 sm:p-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
