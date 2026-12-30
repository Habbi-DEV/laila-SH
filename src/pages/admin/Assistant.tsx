import { useEffect, useRef, useState } from 'react';
import { ExternalLink, ImagePlus, RotateCcw, Send, UserRound } from 'lucide-react';
import AdminShell from '../../components/admin/AdminShell';
import MessengerBot from '../../components/admin/MessengerBot';
import { Btn, Card, Chips, IconBtn, inputLook, Notice, PageHead, type Msg } from '../../components/admin/ui';
import Spinner from '../../components/customer/Spinner';
import { AssistantAPI, type AssistantForm, type AssistantPhoto } from '../../lib/api';
import { adminError, da } from '../../lib/admin';
import { compressImage } from '../../lib/compressImage';
import { useLang } from '../../lib/i18n';

type Provider = 'gemini' | 'claude';
const MODELS: { id: string; by: Provider; fr: string; ar: string }[] = [
  { id: 'gemini-helium', by: 'gemini', fr: 'Gemini', ar: 'Gemini' },
  { id: 'gemini-3.5-flash-lite', by: 'gemini', fr: 'Gemini économique', ar: 'Gemini الاقتصادي' },
  { id: 'claude-opus-5-6', by: 'claude', fr: 'Claude Opus', ar: 'Claude Opus' },
  { id: 'claude-sonnet-5-6', by: 'claude', fr: 'Claude Sonnet', ar: 'Claude Sonnet' },
  { id: 'claude-haiku-5-5', by: 'claude', fr: 'Claude Haiku', ar: 'Claude Haiku' },
];
interface Bubble { role: 'user' | 'assistant'; content: string; form?: AssistantForm | null; photos?: AssistantPhoto[]; note?: string; human?: boolean; picture?: string }

const SAMPLES = ['سلام، واش كاين من الأحذية؟', 'شحال التوصيل لوهران؟', 'Slm, kayen taille 38?', 'Je veux échanger ma commande'];

export default function AdminAssistant() {
  const { t } = useLang();
  const [ready, setReady] = useState<Record<Provider, boolean> | null>(null);
  const [model, setModel] = useState('');
  const [chat, setChat] = useState<Bubble[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [spent, setSpent] = useState({ cost: 0, replies: 0 });
  const [msg, setMsg] = useState<Msg>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { AssistantAPI.status().then(r => { setReady(r); setModel(MODELS.find(m => r[m.by])?.id || ''); }).catch(e => setMsg({ ok: false, text: adminError(e) })); }, []);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [chat, busy]);

  const models = MODELS.filter(m => ready?.[m.by]);
  const free = MODELS.find(m => m.id === model)?.by === 'gemini';

  const reset = () => { setChat([]); setSpent({ cost: 0, replies: 0 }); setMsg(null); };
  const send = async (raw: string, file?: File) => {
    const content = raw.trim();
    if ((!content && !file) || busy) return;
    let next: Bubble[] = [...chat, { role: 'user', content }];
    setDraft(''); setBusy(true); setMsg(null);
    try {
      if (file) {
        const { base64, type } = await compressImage(file);
        const picture = `data:${type};base64,${base64}`;
        setChat([...chat, { role: 'user', content, picture }]);
        const seen = await AssistantAPI.photo(model, base64);
        setSpent(s => ({ ...s, cost: s.cost + seen.cost }));
        next = [...chat, { role: 'user', content: [content, '[أُرسل: صورة]', seen.note].filter(Boolean).join('\n'), picture }]; // exactement ce que lit l'assistant sur Messenger
      }
      setChat(next);
      const r = await AssistantAPI.ask(model, next.filter(m => m.content).slice(-30).map(m => ({ role: m.role, content: m.note ? `${m.content}\n${m.note}` : m.content })));
      setChat([...next, { role: 'assistant', content: r.reply, form: r.form, photos: r.photos, note: r.note, human: r.human }]);
      setSpent(s => ({ cost: s.cost + r.cost, replies: s.replies + 1 }));
    } catch (e) {
      setChat(chat); setDraft(content); // rien n'est perdu : le message revient dans la case
      setMsg({ ok: false, text: adminError(e) });
    }
    setBusy(false);
  };

  return (
    <AdminShell title={t('Réponses intelligentes', 'الرد الذكي')}>
      <PageHead title={t('Réponses intelligentes', 'الرد الذكي')} text={t('Essayez ici : écrivez comme une cliente. Rien n’est envoyé à personne.', 'جرّب هنا: اكتب كأنك زبونة. لا يُرسل شيء إلى أي شخص.')} />
      <Notice msg={msg} onClose={() => setMsg(null)} />
      {!ready && !msg && <Spinner className="py-20" />}
      {ready && !models.length && (
        <Card>
          <h2 className="text-lg">{t('Il manque la clé Gemini', 'ينقص مفتاح Gemini')}</h2>
          <ol className="mt-3 space-y-2 list-decimal ps-5 text-[15px]">
            <li>{t('Ouvrez', 'افتح')} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="font-semibold text-burgundy underline"><bdi>aistudio.google.com/apikey</bdi></a> {t('avec votre compte Google.', 'بحساب Google الخاص بك.')}</li>
            <li>{t('Appuyez sur « Create API key », puis copiez la clé.', 'اضغط «Create API key»، ثم انسخ المفتاح.')}</li>
            <li>{t('Dans Cloudflare, ajoutez-la sous le nom', 'أضفه في Cloudflare بهذا الاسم')} <bdi className="font-mono text-sm">GEMINI_API_KEY</bdi></li>
            <li>{t('Attendez une minute, puis rouvrez cette page.', 'انتظر دقيقة، ثم افتح هذه الصفحة من جديد.')}</li>
          </ol>
          <p className="mt-3 text-[13px] text-ink/70">{t('N’envoyez cette clé à personne. Claude marche aussi, avec', 'لا ترسل هذا المفتاح إلى أي شخص. يعمل Claude أيضًا بمفتاح')} <bdi className="font-mono">ANTHROPIC_API_KEY</bdi>.</p>
        </Card>
      )}
      {models.length > 0 && (
        <div className="max-w-2xl mx-auto space-y-3">
          <Chips label={t('Modèle', 'النموذج')} value={model} onChange={setModel} options={models.map(m => ({ id: m.id, label: t(m.fr, m.ar) }))} />
          <Card className="flex flex-col h-[calc(100dvh-22rem)] min-h-80 lg:h-[34rem]">
            <div ref={listRef} role="log" aria-label={t('Conversation', 'المحادثة')} className="flex-1 min-h-0 overflow-y-auto space-y-3 pb-3">
              {!chat.length && (
                <div className="py-4 text-center">
                  <p className="text-[15px] text-ink/70 mb-3">{t('Essayez une question :', 'جرّب سؤالًا:')}</p>
                  <div className="flex flex-wrap justify-center gap-2">{SAMPLES.map(s => <Btn key={s} small tone="soft" disabled={busy} onClick={() => send(s)}><bdi>{s}</bdi></Btn>)}</div>
                </div>
              )}
              {chat.map((m, i) => (
                <div key={i} className={`flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  {m.picture && <img src={m.picture} alt={t('Photo envoyée', 'الصورة المرسلة')} className="w-40 max-w-[60%] rounded-[18px] border border-bordergray" />}
                  {m.content && <p dir="auto" className={`max-w-[85%] rounded-[18px] px-4 py-2.5 text-[15px] leading-6 whitespace-pre-line break-words ${m.role === 'user' ? 'bg-burgundy text-white' : 'bg-lavender text-ink'}`}>{m.picture ? m.content.replace('[أُرسل: صورة]', '').replace(/ \(product_id[^)]*\)/g, '').trim() || '…' : m.content}</p>}
                  {!!m.photos?.length && (
                    <div className="w-full grid grid-cols-3 gap-2">
                      {m.photos.map(p => (
                        <a key={p.path} href={p.path} target="_blank" rel="noopener noreferrer" className="tap min-w-0 rounded-[16px] border border-bordergray overflow-hidden">
                          <img src={p.image} alt="" className="w-full aspect-square object-cover bg-lavender" />
                          <span className="block p-2 text-[13px] leading-5"><b dir="auto" className="line-clamp-2 break-words rtl:text-right">{p.name}</b><span className="block text-ink/70"><bdi>{p.color}</bdi></span>
                            <span className="block font-semibold text-burgundy"><bdi>{da(p.price)}</bdi></span>{p.old_price && <s className="block text-ink/70"><bdi>{da(p.old_price)}</bdi></s>}</span>
                        </a>
                      ))}
                    </div>
                  )}
                  {m.form && (
                    <a href={m.form.path} target="_blank" rel="noopener noreferrer" className="tap max-w-[85%] rounded-[18px] border border-burgundy/40 p-2.5 flex items-center gap-3">
                      {m.form.image && <img src={m.form.image} alt="" className="w-14 h-14 rounded-[12px] object-cover" />}
                      <span className="min-w-0 text-sm"><b className="block break-words"><bdi>{m.form.name}</bdi></b><bdi>{m.form.color}</bdi> · <bdi>{m.form.size}</bdi> · <bdi>{da(m.form.price)}</bdi>
                        <span className="mt-0.5 flex items-center gap-1.5 font-semibold text-burgundy"><ExternalLink size={14} aria-hidden /> {t('Ouvrir le formulaire', 'فتح الفورم')}</span></span>
                    </a>
                  )}
                  {m.human && <p className="flex items-center gap-1.5 text-[13px] font-semibold text-rose"><UserRound size={15} aria-hidden /> {t('À vous de répondre à cette cliente', 'هنا تُحوَّل المحادثة إليك')}</p>}
                </div>
              ))}
              {busy && <p role="status" className="text-sm text-ink/70">{t('L’assistant écrit…', 'المساعد يكتب…')}</p>}
            </div>
            <form onSubmit={e => { e.preventDefault(); send(draft); }} className="flex items-center gap-2 border-t border-bordergray pt-3">
              <input dir="auto" value={draft} maxLength={1000} onChange={e => setDraft(e.target.value)} aria-label={t('Votre message', 'رسالتك')} placeholder={t('Écrivez comme une cliente', 'اكتب كأنك زبونة')} className={`${inputLook} min-w-0`} />
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) send(draft, f); }} />
              <IconBtn label={t('Envoyer une photo', 'إرسال صورة')} icon={ImagePlus} disabled={busy} onClick={() => fileRef.current?.click()} />
              <Btn type="submit" tone="main" disabled={busy || !draft.trim()} aria-label={t('Envoyer', 'إرسال')} className="px-4!"><Send size={18} aria-hidden className="rtl:-scale-x-100" /></Btn>
              <IconBtn label={t('Nouvelle conversation', 'محادثة جديدة')} icon={RotateCcw} disabled={busy || !chat.length} onClick={reset} />
            </form>
          </Card>
          <p className="text-[13px] text-ink/70">
            {spent.replies > 0 && <>{t('Coût au tarif payant :', 'التكلفة بالسعر المدفوع:')} <bdi>${spent.cost.toFixed(4)}</bdi> ({t(`${spent.replies} réponse(s)`, `عدد الردود: ${spent.replies}`)}). </>}
            {t('Le formulaire est le vrai : si vous l’envoyez, une vraie commande est créée.', 'الفورم حقيقي: إذا أرسلته، يُسجَّل طلب حقيقي.')}
          </p>
          {free && <p className="text-[13px] text-ink/70">{t('Avec l’offre gratuite, Google peut réutiliser les messages : n’écrivez ni nom ni téléphone d’une vraie cliente.', 'في الخطة المجانية قد تستعمل Google الرسائل لتحسين خدماتها: لا تكتب اسم زبونة حقيقية ولا رقمها.')}</p>}
          {(['messenger', 'instagram'] as const).map(c => <MessengerBot key={c} channel={c} model={model} modelName={MODELS.find(m => m.id === model)?.fr || ''} free={free} />)}
        </div>
      )}
    </AdminShell>
  );
}
