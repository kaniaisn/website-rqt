import { useEffect, useState } from 'react';
import { X, Download, FileText } from 'lucide-react';
import { Attachment } from '../types';
import { fetchAttachment, fetchPortalAttachment } from '../services/firestoreService';

interface AttachmentViewerModalProps {
  attachmentId: string | null;
  title?: string;
  isPublicPortal?: boolean;
  onClose: () => void;
}

export function AttachmentViewerModal({
  attachmentId,
  title,
  isPublicPortal = false,
  onClose,
}: AttachmentViewerModalProps) {
  const [loading, setLoading] = useState(false);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!attachmentId) {
      setAttachment(null);
      return;
    }
    setLoading(true);
    setError(null);
    const loader = isPublicPortal ? fetchPortalAttachment : fetchAttachment;
    loader(attachmentId)
      .then((res) => {
        if (!res) setError('Lampiran tidak ditemukan.');
        setAttachment(res);
      })
      .catch(() => setError('Gagal memuat lampiran.'))
      .finally(() => setLoading(false));
  }, [attachmentId, isPublicPortal]);

  if (!attachmentId) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate">
              {title || attachment?.fileName || 'Pratinjau Dokumen / Foto'}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {attachment && (
              <a
                href={attachment.dataUrl}
                download={attachment.fileName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg cursor-pointer"
              aria-label="Tutup"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 bg-slate-50 max-h-[75vh] overflow-auto flex items-center justify-center min-h-[260px]">
          {loading && <p className="text-sm text-slate-500">Memuat berkas bukti...</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          {!loading && !error && attachment && (
            attachment.mimeType === 'application/pdf' ? (
              <div className="w-full flex flex-col items-center gap-3">
                <iframe
                  src={attachment.dataUrl}
                  title={attachment.fileName}
                  className="w-full h-[55vh] rounded-lg border border-slate-200 bg-white"
                />
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <FileText className="w-4 h-4 text-teal-700" />
                  <span>{attachment.fileName}</span>
                </div>
              </div>
            ) : (
              <img
                src={attachment.dataUrl}
                alt={attachment.fileName}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[65vh] rounded-lg border border-slate-200 object-contain bg-white"
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
