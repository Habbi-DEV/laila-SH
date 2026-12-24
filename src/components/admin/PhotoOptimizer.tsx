import { useEffect, useState } from 'react';
import { ImageDown } from 'lucide-react';
import { UploadAPI } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import { Btn, Card } from './ui';

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

// Convertit en WebP les photos envoyées avant la compression automatique. Disparaît ensuite.
export default function PhotoOptimizer({ onDone }: { onDone: () => void }) {
  const { t } = useLang();
  const [urls, setUrls] = useState<string[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState('');

  useEffect(() => { UploadAPI.pendingImages().then(r => setUrls(r.urls)).catch(() => setUrls([])); }, []);

  const run = async () => {
    let before = 0, after = 0;
    const failed: string[] = [];
    for (const [i, url] of urls.entries()) {
      setProgress(i + 1);
      try {
        const r = await UploadAPI.convertImage(url);
        before += r.before; after += r.after;
      } catch { failed.push(url); }
    }
    const done = urls.length - failed.length;
    setResult(t(`${done} photo(s) converties : ${mb(before)} → ${mb(after)} Mo.`, `الصور المحوّلة: ${done}، من ${mb(before)} إلى ${mb(after)} ميغا.`)
      + (failed.length ? t(` ${failed.length} ont échoué, vous pouvez réessayer.`, ` فشلت ${failed.length}، يمكنك إعادة المحاولة.`) : ''));
    setProgress(null);
    setUrls(failed);
    onDone();
  };

  if (!urls.length && !result) return null;
  return (
    <Card className="mb-4 flex flex-wrap items-center gap-3">
      <ImageDown size={19} aria-hidden className="text-burgundy shrink-0" />
      <p role="status" className="flex-1 min-w-48 text-[15px]">
        {progress ? t(`Conversion ${progress} / ${urls.length}… Gardez cette page ouverte.`, `جارٍ التحويل ${progress} من ${urls.length}… أبقِ الصفحة مفتوحة.`) : result || t(`${urls.length} ancienne(s) photo(s) peuvent être allégées.`, `يمكن تخفيف ${urls.length} صورة قديمة.`)}
      </p>
      {urls.length > 0 && <Btn small tone="main" busy={!!progress} onClick={run}>{result ? t('Réessayer', 'إعادة المحاولة') : t('Alléger', 'تخفيف')}</Btn>}
    </Card>
  );
}
