import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { UploadAPI } from '../../lib/api';

// Supprime les photos qui ne servent à aucun produit, catégorie ou commande.
export default function PhotoCleanup() {
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { UploadAPI.unusedImages().then(r => setFiles(r.files)).catch(() => setFiles([])); }, []);

  const size = `${(files.reduce((s, f) => s + f.size, 0) / 1024 / 1024).toFixed(1)} Mo`;

  const run = async () => {
    if (!confirm(`Supprimer définitivement ${files.length} photo(s) inutilisée(s) (${size}) ? Cette action est irréversible.`)) return;
    setBusy(true);
    try {
      const r = await UploadAPI.deleteUnused(files.map(f => f.name));
      setMsg(`${r.deleted} photo(s) supprimée(s).`);
      setFiles([]);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'La suppression a échoué');
    }
    setBusy(false);
  };

  if (!files.length && !msg) return null;
  return (
    <div className="mb-4 rounded-2xl bg-white p-4 shadow-soft flex flex-wrap items-center gap-3">
      <Trash2 size={18} className="text-rose shrink-0" />
      <p role="status" className="flex-1 min-w-48 text-sm text-ink/70">
        {msg || `${files.length} photo(s) ne servent plus (${size}).`}
      </p>
      {files.length > 0 && (
        <button onClick={run} disabled={busy} className="tap h-10 px-4 rounded-xl border border-rose text-rose text-sm font-medium disabled:opacity-50">
          {busy ? 'Suppression…' : 'Supprimer'}
        </button>
      )}
    </div>
  );
}
