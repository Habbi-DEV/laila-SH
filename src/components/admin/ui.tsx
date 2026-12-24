import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { AlertTriangle, Ban, Check, CheckCheck, Phone, Search, Truck, Undo2, X, GitMerge, CircleCheck, type LucideIcon } from 'lucide-react';
import { useLang } from '../../lib/i18n';
import { STATUS, statusName } from '../../lib/admin';

export const inputLook = 'w-full h-12 px-4 rounded-[14px] border border-bordergray bg-white text-base outline-none transition focus:border-burgundy focus:ring-2 focus:ring-burgundy/10 disabled:opacity-60';
const TONES = {
  main: 'store-main',
  soft: 'bg-lavender text-burgundy hover:bg-burgundy/10',
  line: 'border border-bordergray bg-white text-ink hover:border-burgundy/40',
  danger: 'border border-rose/35 bg-white text-rose hover:bg-rose/5',
  red: 'bg-rose text-white',
};
export type Tone = keyof typeof TONES;
export const buttonLook = (tone: Tone = 'line', small = false) =>
  `tap inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap [&_svg]:shrink-0 disabled:opacity-50 ${small ? 'h-10 px-4 text-sm' : 'h-12 px-5 max-[350px]:px-3 text-[15px]'} ${TONES[tone]}`;

export function Btn({ tone = 'line', small, busy, icon: Icon, children, className = '', disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; small?: boolean; busy?: boolean; icon?: LucideIcon }) {
  return (
    <button type="button" {...rest} disabled={disabled || busy} aria-busy={busy || undefined} className={`${buttonLook(tone, small)} ${className}`}>
      {busy ? <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" /> : Icon && <Icon size={small ? 16 : 18} aria-hidden />}
      {children}
    </button>
  );
}

export function IconBtn({ label, icon: Icon, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={`tap w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-ink/70 hover:bg-lavender hover:text-burgundy disabled:opacity-40 ${className}`}>
      <Icon size={19} aria-hidden />
    </button>
  );
}

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <section className={`bg-white rounded-[20px] border border-bordergray/70 shadow-soft p-4 sm:p-5 ${className}`}>{children}</section>;

export function PageHead({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[26px] leading-tight">{title}</h1>
        {text && <p className="mt-1 text-sm text-ink/70">{text}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children, className = '' }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="block mb-1.5 text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block mt-1.5 text-xs text-ink/70">{hint}</span>}
    </label>
  );
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative w-full lg:max-w-md">
      <Search size={18} aria-hidden className="absolute start-4 top-1/2 -translate-y-1/2 text-ink/50 pointer-events-none" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} className={`${inputLook} ps-11`} />
    </div>
  );
}

export function Chips<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; label: string; options: { id: T; label: string; count?: number }[] }) {
  return (
    <div role="group" aria-label={label} className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap py-0.5">
      {options.map(o => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`tap shrink-0 h-10 px-4 rounded-full text-sm font-semibold border ${value === o.id ? 'bg-burgundy border-burgundy text-white' : 'bg-white border-bordergray text-ink/75 hover:border-burgundy/40'}`}>
          {o.label}{o.count !== undefined && <span className="ms-1.5 opacity-75">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

const ICONS: Record<string, LucideIcon> = { pending: Phone, confirmed: Check, shipped: Truck, delivered: CheckCheck, returned: Undo2, cancelled: Ban, merged: GitMerge };
export function StatusBadge({ status }: { status: string }) {
  useLang(); // suit le changement de langue
  const Icon = ICONS[status] || Check;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 h-7 text-[13px] font-semibold whitespace-nowrap ${(STATUS[status] || STATUS.pending).look}`}>
      <Icon size={13} aria-hidden /> {statusName(status)}
    </span>
  );
}

export type Msg = { ok: boolean; text: string } | null;
export function Notice({ msg, onClose, className = 'mb-4' }: { msg: Msg; onClose?: () => void; className?: string }) {
  const { t } = useLang();
  if (!msg) return null;
  const Icon = msg.ok ? CircleCheck : AlertTriangle;
  return (
    <div role={msg.ok ? 'status' : 'alert'} className={`fade-in rounded-[16px] p-3.5 flex items-start gap-3 text-[15px] ${msg.ok ? 'bg-[#DFF5E6] text-[#17663A]' : 'bg-rose/10 text-rose'} ${className}`}>
      <Icon size={19} aria-hidden className="mt-0.5 shrink-0" />
      <p className="flex-1 min-w-0 break-words">{msg.text}</p>
      {onClose && <button type="button" onClick={onClose} aria-label={t('Fermer', 'إغلاق')} className="tap p-1 -m-1"><X size={18} /></button>}
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <Card className="py-14 text-center text-[15px] text-ink/70">{children}</Card>;

// Panneau natif : garde le focus, se ferme avec Échap ou en touchant le fond.
export function Sheet({ title, onClose, children, footer, small }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; small?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t, dir, lang } = useLang();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; el.close(); };
  }, []);
  return (
    <dialog ref={ref} dir={dir} lang={lang} aria-label={typeof title === 'string' ? title : undefined}
      onCancel={e => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onMouseDown={e => { if (e.target === ref.current) onClose(); }}
      className={`sheet ${small ? 'small' : ''} bg-white p-0 text-ink`}>
      <div className={`flex flex-col ${small ? 'max-h-[90dvh]' : 'max-h-[94dvh] md:max-h-none md:h-full'}`}>
        <div className="flex items-center gap-3 border-b border-bordergray ps-5 pe-2.5 h-16 short:h-12 shrink-0">
          <h2 className="flex-1 min-w-0 text-lg truncate">{title}</h2>
          <IconBtn label={t('Fermer', 'إغلاق')} icon={X} onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">{children}</div>
        {footer && <div className="shrink-0 border-t border-bordergray bg-white p-4 short:pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] short:pb-[calc(.5rem+env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </dialog>
  );
}

interface Ask { title: string; text?: ReactNode; action: string; danger?: boolean }

// const [dialog, ask] = useConfirm(); … if (await ask({…})) …
export function useConfirm(): [ReactNode, (a: Ask) => Promise<boolean>] {
  const { t } = useLang();
  const [state, setState] = useState<(Ask & { done: (v: boolean) => void }) | null>(null);
  const ask = useCallback((a: Ask) => new Promise<boolean>(done => setState({ ...a, done })), []);
  const answer = (v: boolean) => { state?.done(v); setState(null); };
  return [state && (
    <Sheet key="confirm" small title={state.title} onClose={() => answer(false)}
      footer={<div className="grid grid-cols-2 gap-2.5">
        <Btn onClick={() => answer(false)}>{t('Annuler', 'رجوع')}</Btn>
        <Btn tone={state.danger ? 'red' : 'main'} onClick={() => answer(true)}>{state.action}</Btn>
      </div>}>
      <div className="text-[15px] leading-relaxed text-ink/80">{state.text}</div>
    </Sheet>
  ), ask];
}
