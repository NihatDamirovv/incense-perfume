import { useEffect, useRef, useState } from "react";

type Drop = { id: string; after: boolean };
const EDGE = 90;

/**
 * Cədvəl sətirlərini tutacaqdan (mouse, barmaq, qələm) sürüşdürmək üçün hook.
 * Sətirlərdə `data-row-id` olmalıdır. DOM sırası yalnız buraxanda dəyişir:
 * sürüşdürmə vaxtı sətri köçürmək toxunma hadisəsini kəsir.
 */
export function useRowDrag(
  onDrop: (id: string, target: string, after: boolean) => void,
) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  function start(event: React.PointerEvent<HTMLElement>, id: string) {
    if (event.button !== 0 || stop.current) return;
    const row = event.currentTarget.closest<HTMLElement>("[data-row-id]");
    const body = row?.parentElement;
    if (!row || !body) return;
    event.preventDefault();
    const pointer = event.pointerId;
    const startY = event.clientY + window.scrollY;
    let y = event.clientY;
    let current: Drop | null = null;
    let frame = 0;

    const update = () => {
      row.style.transform = `translateY(${y + window.scrollY - startY}px)`;
      const rows = [
        ...body.querySelectorAll<HTMLElement>("[data-row-id]"),
      ].filter((r) => r !== row);
      let next: Drop | null = null;
      for (const r of rows) {
        const box = r.getBoundingClientRect();
        if (y < box.top + box.height / 2) {
          next = { id: r.dataset.rowId!, after: false };
          break;
        }
      }
      if (!next && rows.length)
        next = { id: rows[rows.length - 1].dataset.rowId!, after: true };
      if (next?.id !== current?.id || next?.after !== current?.after) {
        current = next;
        setDrop(next);
      }
    };
    // Kənara yaxınlaşanda səhifə özü sürüşür ki, uzun siyahıda da işləsin.
    let last = performance.now();
    const tick = (now: number) => {
      const elapsed = Math.min(100, Math.max(0, now - last));
      last = now;
      const speed =
        y < EDGE
          ? -(EDGE - y) / EDGE
          : y > window.innerHeight - EDGE
            ? (y - window.innerHeight + EDGE) / EDGE
            : 0;
      if (speed) {
        window.scrollBy({
          top: Math.max(-1, Math.min(1, speed)) * 1.4 * elapsed,
          behavior: "instant",
        });
        update();
      }
      frame = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      y = e.clientY;
      update();
    };
    const finish = (commit: boolean) => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      row.style.transform = "";
      stop.current = null;
      setDragging(null);
      setDrop(null);
      if (commit && current) onDrop(id, current.id, current.after);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === pointer) finish(true);
    };
    const cancel = (e: PointerEvent) => {
      if (e.pointerId === pointer) finish(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    stop.current = () => finish(false);
    setDragging(id);
    frame = requestAnimationFrame(tick);
  }

  const rowClass = (id: string) =>
    dragging === id
      ? "row-dragging"
      : drop?.id === id
        ? drop.after
          ? "drop-after"
          : "drop-before"
        : undefined;
  return { start, rowClass };
}
