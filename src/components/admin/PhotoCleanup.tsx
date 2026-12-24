import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { UploadAPI } from '../../lib/api';
import { adminError } from '../../lib/admin';
import { useLang } from '../../lib/i18n';
import { Btn, Card, useConfirm } from './ui';

// Supprime les photos qui ne servent à aucun produit, catégorie ou commande.
export default function PhotoCleanup() {
  const { t } = useLang();
  const [dialog, ask] = useConfirm();
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { UploadAPI.unusedImages().then(r => setFiles(r.files)).catch(() => setFiles([])); }, []);

  const mb = (files.reduce((s, f) => s + f.size, 0) / 1024 / 1024).toFixed(1);

  const run = async () => {
    if (!await ask({
      title: t('Supprimer ces photos ?', 'حذف هذه الصور؟'), action: t('Supprimer', 'حذف نهائي'), danger: true,
      text: t(`${files.length} photo(s) inutilisée(s) (${mb} Mo) seront supprimées définitivement.`, `ستُحذف ${files.length} صورة غير مستعملة (${mb} ميغا) نهائيًا.`),
    })) return;
    setBusy(true);
    try {
      const r = await UploadAPI.deleteUnused(files.map(f => f.name));
      setMsg(t(`${r.deleted} photo(s) supprimée(s).`, `عدد الصور المحذوفة: ${r.deleted}.`));
      setFiles([]);
    } catch (e) { setMsg(adminError(e)); }
    setBusy(false);
  };

  if (!files.length && !msg) return null;
  return (
    <Card className="mb-4 flex flex-wrap items-center gap-3">
      <Trash2 size={19} aria-hidden className="text-rose shrink-0" />
      <p role="status" className="flex-1 min-w-48 text-[15px]">{msg || t(`${files.length} photo(s) ne servent plus (${mb} Mo).`, `${files.length} صورة لم تعد مستعملة (${mb} ميغا).`)}</p>
      {files.length > 0 && <Btn small tone="danger" busy={busy} onClick={run}>{t('Supprimer', 'حذف')}</Btn>}
      {dialog}
    </Card>
  );
}
