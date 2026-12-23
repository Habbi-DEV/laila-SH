import { useEffect, useState } from 'react';
import { ImageDown } from 'lucide-react';
import { UploadAPI } from '../../lib/api';

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} Mo`;

// Convertit en WebP les photos envoyées avant la compression automatique. Disparaît ensuite.
export default function PhotoOptimizer({ onDone }: { onDone: () => void }) {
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
    setResult(`${urls.length - failed.length} photo(s) converties : ${mb(before)} → ${mb(after)}.${failed.length ? ` ${failed.length} ont échoué, vous pouvez réessayer.` : ''}`);
    setProgress(null);
    setUrls(failed);
    onDone();
  };

  if (!urls.length && !result) return null;
  return (
    <div className="mb-4 rounded-2xl bg-white p-4 shadow-soft flex flex-wrap items-center gap-3">
      <ImageDown size={18} className="text-burgundy shrink-0" />
      <p role="status" className="flex-1 min-w-48 text-sm text-ink/70">
        {progress ? `Conversion ${progress} / ${urls.length}… Gardez cette page ouverte.` : result || `${urls.length} ancienne(s) photo(s) peuvent être allégées.`}
      </p>
      {urls.length > 0 && (
        <button onClick={run} disabled={!!progress} className="tap h-10 px-4 rounded-xl bg-burgundy text-white text-sm font-medium disabled:opacity-50">
          {result ? 'Réessayer' : 'Convertir en WebP'}
        </button>
      )}
    </div>
  );
}
