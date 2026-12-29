type Item = { id: string; locked?: boolean };

/**
 * Kilidli məhsulları öz yerlərində (0-dan başlayan `slot`) saxlayır, qalanları
 * verilən sıra ilə boş yerlərə düzür. Siyahı qısalıbsa, kilidlilər sona düşür.
 */
export function arrange<T>(free: T[], locked: { item: T; slot: number }[]) {
  const queue = [...locked].sort((a, b) => a.slot - b.slot);
  const rest = [...free];
  const result: T[] = [];
  while (queue.length || rest.length) {
    const fixed = queue.length && (queue[0].slot <= result.length || !rest.length);
    result.push(fixed ? queue.shift()!.item : rest.shift()!);
  }
  return result;
}

/** Məhsulu kilidsizlər arasında `index` yerinə köçürür; kilidlilər tərpənmir. */
export function moveUnlocked<T extends Item>(
  items: T[],
  id: string,
  index: number,
) {
  const moved = items.find((p) => p.id === id);
  if (!moved || moved.locked) return items;
  const free = items.filter((p) => !p.locked && p.id !== id);
  free.splice(index, 0, moved);
  return arrange(
    free,
    items.flatMap((item, slot) => (item.locked ? [{ item, slot }] : [])),
  );
}
