import { useRef, useState } from "react";
import { UploadSimple, X, ImageSquare } from "@phosphor-icons/react";

/**
 * Image upload that converts file → base64 data URL stored in the existing string field.
 * Accepts JPG/PNG. Max ~2 MB so MongoDB doc stays small.
 */
export default function ImageUploadField({ value, onChange, label, hint, testid, maxMB = 2 }) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = () => inputRef.current?.click();
  const clear = () => { onChange(""); setError(""); };

  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting same file
    if (!file) return;
    setError("");
    if (!/^image\/(jpeg|jpg|png|webp)$/.test(file.type)) {
      setError("File must be JPG, PNG, or WebP.");
      return;
    }
    if (file.size > maxMB * 1024 * 1024) {
      setError(`File too large. Max ${maxMB} MB.`);
      return;
    }
    setBusy(true);
    const reader = new FileReader();
    reader.onload = () => {
      onChange(reader.result);
      setBusy(false);
    };
    reader.onerror = () => {
      setError("Failed to read file.");
      setBusy(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div data-testid={testid}>
      {label && <label className="label-flat">{label}</label>}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={onFile}
        data-testid={testid ? `${testid}-file-input` : undefined}
      />
      {value ? (
        <div className="border-2 border-zinc-300 bg-zinc-50 p-2 flex items-center gap-3">
          <img
            src={value}
            alt="preview"
            className="w-16 h-16 object-cover border border-zinc-200 bg-white flex-shrink-0"
            onError={(e) => { e.currentTarget.style.display = "none"; }}
          />
          <div className="flex-1 min-w-0">
            <div className="text-xs uppercase tracking-widest text-zinc-500">Uploaded</div>
            <div className="text-xs text-zinc-600 truncate">
              {value.startsWith("data:") ? `Inline image (${Math.round(value.length / 1024)} KB)` : value}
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
              <span className="text-xs uppercase tracking-widest text-zinc-700 font-bold">Upload JPG / PNG</span>
              <span className="text-[10px] text-zinc-500">Click to choose file (max {maxMB} MB)</span>
            </>
          )}
        </button>
      )}
      {hint && <div className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">{hint}</div>}
      {error && <div className="text-xs text-red-700 border border-red-200 bg-red-50 px-2 py-1 mt-1">{error}</div>}
    </div>
  );
}
