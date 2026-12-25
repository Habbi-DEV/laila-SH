import type { ReactNode } from 'react';
import { useLang } from '../../lib/i18n';
import BottomNav from './BottomNav';
import Footer from './Footer';
import TopBar from './TopBar';

interface Props { children: ReactNode; showBack?: boolean; nav?: boolean; footer?: boolean; wide?: boolean; langSwitch?: boolean }

export default function Page({ children, showBack, nav = true, footer = true, wide, langSwitch }: Props) {
  const { lang, dir } = useLang();
  return (
    <div className="store min-h-screen bg-white">
      <TopBar showBack={showBack} langSwitch={langSwitch} wide={wide} />
      <main lang={lang} dir={dir} className={`max-w-md mx-auto px-[23px] pb-32 pt-6 short:pt-4 ${wide ? 'sm:max-w-2xl md:max-w-6xl' : ''}`}>{children}{nav && footer && <Footer />}</main>
      {nav && <BottomNav />}
    </div>
  );
}

export function Empty({ icon, text, action }: { icon?: ReactNode; text: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-20 flex flex-col items-center text-center">
      {icon && <span className="w-20 h-20 mb-5 rounded-full bg-lavender text-burgundy flex items-center justify-center [&_svg]:w-8 [&_svg]:h-8">{icon}</span>}
      <p className="text-[16px] text-[#444]">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
