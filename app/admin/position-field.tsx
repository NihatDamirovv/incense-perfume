import { useEffect, useRef, useState } from "react";

/** Məhsulun sıra nömrəsi: yazandan az sonra, Enter-də və ya çıxanda tətbiq olunur. */
export default function PositionField({
  value,
  max,
  disabled,
  label,
  onMove,
}: {
  value: number;
  max: number;
  disabled: boolean;
  label: string;
  onMove: (position: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(text: string | null) {
    clearTimeout(timer.current);
    setDraft(null);
    const wanted = Number(text || 0);
    if (!wanted) return;
    const position = Math.min(max, wanted);
    if (position !== value) onMove(position);
  }
  // Taymer işə düşəndə siyahının ən son vəziyyəti ilə işləsin.
  const latest = useRef(apply);
  useEffect(() => {
    latest.current = apply;
  });
  return (
    <input
      className="position-field"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      disabled={disabled}
      aria-label={label}
      title="Sıra nömrəsini yazın"
      value={draft ?? value}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const text = e.target.value.replace(/\D/g, "");
        setDraft(text);
        clearTimeout(timer.current);
        // İkirəqəmli ədədi yazıb bitirməyə vaxt veririk.
        if (text) timer.current = setTimeout(() => latest.current(text), 1200);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") apply(draft);
        if (e.key === "Escape") apply(null);
      }}
      onBlur={() => apply(draft)}
    />
  );
}
