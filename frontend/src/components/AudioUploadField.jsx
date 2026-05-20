import { useRef, useState } from "react";
import { UploadSimple, X, MusicNotes, Play } from "@phosphor-icons/react";

/**
 * Audio upload that converts file → base64 data URL.
 * Use for short welcome sounds. Max ~500 KB recommended.
 */
export default function AudioUploadField({ value, onChange, label, hint, testid, maxKB = 500 }) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const audioRef = useRef(null);

  const pick = () => inputRef.current?.click();
  const clear = () => { onChange(""); setError(""); };
  const preview = () => {
    try {
      if (!value) return;
      if (!audioRef.current) audioRef.current = new Audio(value);
      else audioRef.current.src = value;
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    } catch {
      // ignore
    }
  };

  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!/^audio\/(mpeg|mp3|wav|ogg|webm|aac|x-m4a|mp4)$/.test(file.type)) {
      setError("File must be MP3, WAV, OGG, or M4A.");
      return;
    }
    if (file.size > maxKB * 1024) {
      setError(`File too large. Max ${maxKB} KB. Use a short clip (≤3 seconds).`);
      return;
    }
    setBusy(true);
    const reader = new FileReader();
    reader.onload = () => { onChange(reader.result); setBusy(false); };
    reader.onerror = () => { setError("Failed to read file."); setBusy(false); };
    reader.readAsDataURL(file);
  };

  return (
    <div data-testid={testid}>
      {label && <label className="label-flat">{label}</label>}
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={onFile}
        data-testid={testid ? `${testid}-file-input` : undefined}
      />
      {value ? (
        <div className="border-2 border-zinc-300 bg-zinc-50 p-2 flex items-center gap-3">
          <button type="button" onClick={preview}
            className="w-12 h-12 bg-zinc-950 text-white flex items-center justify-center hover:bg-zinc-800"
            title="Play preview"
            data-testid={testid ? `${testid}-preview` : undefined}>
            <Play size={18} weight="fill" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-xs uppercase tracking-widest text-zinc-500 flex items-center gap-1">
              <MusicNotes size={12} weight="bold" /> Audio file
            </div>
            <div className="text-xs text-zinc-600 truncate">
              {value.startsWith("data:") ? `Inline audio (${Math.round(value.length / 1024)} KB)` : value}
            </div>
          </div>
          <button type="button" onClick={pick}
            className="text-xs uppercase tracking-widest border border-zinc-300 px-2 py-1 hover:bg-zinc-100"
            data-testid={testid ? `${testid}-replace` : undefined}>
            Replace
          </button>
          <button type="button" onClick={clear}
            className="text-xs uppercase tracking-widest border border-red-300 text-red-700 px-2 py-1 hover:bg-red-50"
            data-testid={testid ? `${testid}-clear` : undefined}>
            <X size={12} weight="bold" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={pick}
          disabled={busy}
          className="w-full border-2 border-dashed border-zinc-300 hover:border-zinc-900 bg-zinc-50 hover:bg-white px-4 py-5 flex flex-col items-center justify-center gap-1 transition-colors"
          data-testid={testid ? `${testid}-pick` : undefined}>
          {busy ? (
            <span className="text-xs uppercase tracking-widest text-zinc-500">Reading…</span>
          ) : (
            <>
              <UploadSimple size={20} weight="bold" className="text-zinc-700" />
              <span className="text-xs uppercase tracking-widest text-zinc-700 font-bold">Upload MP3 / WAV</span>
              <span className="text-[10px] text-zinc-500">Short clip ≤3s (max {maxKB} KB)</span>
            </>
          )}
        </button>
      )}
      {hint && <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">{hint}</div>}
      {error && <div className="text-xs text-red-700 border border-red-200 bg-red-50 px-2 py-1 mt-1">{error}</div>}
    </div>
  );
}
