import React, { useRef, useState } from 'react';
import { Camera, CheckCircle2, Sparkles } from 'lucide-react';
import {
  compressProofImage,
  SAMPLE_HANDOVER_PROOF_PHOTO,
  SAMPLE_PICKUP_PROOF_PHOTO,
} from '../../utils/imageProof';

export const PackagePhotoProof: React.FC<{
  label: string;
  subtitle: string;
  kind: 'pickup' | 'handover';
  photoUrl?: string;
  editable?: boolean;
  onSave?: (dataUrl: string) => Promise<void>;
}> = ({ label, subtitle, kind, photoUrl, editable = false, onSave }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file || !onSave) return;
    setUploading(true);
    try {
      const compressed = await compressProofImage(file);
      await onSave(compressed);
    } finally {
      setUploading(false);
    }
  };

  const handleSample = async () => {
    if (!onSave) return;
    setUploading(true);
    try {
      await onSave(
        kind === 'pickup' ? SAMPLE_PICKUP_PROOF_PHOTO : SAMPLE_HANDOVER_PROOF_PHOTO,
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-slate-800">{label}</p>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        {photoUrl ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            <CheckCircle2 className="h-3 w-3" />
            Uploaded
          </span>
        ) : (
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            Pending
          </span>
        )}
      </div>

      {photoUrl ? (
        <img
          src={photoUrl}
          alt={label}
          className="mt-2.5 h-32 w-full rounded-lg border border-slate-200 bg-white object-cover"
        />
      ) : (
        <div className="mt-2.5 flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-[11px] text-slate-400">
          No sealed-package photo yet
        </div>
      )}

      {editable && onSave && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="btn-secondary flex-1 px-2.5 py-1.5 text-[11px]"
          >
            <Camera className="h-3.5 w-3.5" />
            {uploading ? 'Saving...' : photoUrl ? 'Retake Photo' : 'Upload Photo'}
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => void handleSample()}
            className="btn-soft px-2.5 py-1.5 text-[11px]"
            title="Insert sample sealed-bag proof for laptop demo"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Sample Seal
          </button>
        </div>
      )}
    </div>
  );
};
