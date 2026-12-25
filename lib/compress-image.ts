/** Yüklənən hər şəklin serverdə tuta biləcəyi maksimum yer. */
export const TARGET_BYTES = 500 * 1024;
/** Admin paneldə seçilə bilən orijinal faylın limiti (sıxılmadan əvvəl). */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024;
const MAX_SIDE = 2000;
const MIN_SIDE = 320;
const QUALITIES = [0.95, 0.9, 0.82, 0.74, 0.66];

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

function hasTransparency(canvas: HTMLCanvasElement) {
  const { data } = canvas
    .getContext("2d")!
    .getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true;
  return false;
}

function draw(image: HTMLImageElement, side: number) {
  const scale = Math.min(
    1,
    side / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw Error("Brauzer şəkli emal edə bilmədi.");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Şəkli brauzerdə TARGET_BYTES-dan böyük olmayacaq qədər sıxır. Əvvəl keyfiyyət,
 * sonra ölçü azaldılır. Onsuz da kiçik olan fayl olduğu kimi qaytarılır.
 */
export async function compressImage(file: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("JPG, PNG və ya WebP seçin.");
  if (file.size > MAX_SOURCE_BYTES)
    throw Error("Şəkil maksimum 30 MB ola bilər.");
  if (file.size <= TARGET_BYTES) return file;

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw Error("Şəkil açılmadı. Fayl zədəli ola bilər.");
    });
    let side = Math.min(
      MAX_SIDE,
      Math.max(image.naturalWidth, image.naturalHeight),
    );
    let type = "image/webp";
    for (;;) {
      const canvas = draw(image, side);
      for (const quality of QUALITIES) {
        let blob = await toBlob(canvas, type, quality);
        // Safari WebP yaza bilmir və PNG qaytarır: şəffaf fon yoxdursa JPEG.
        if (type === "image/webp" && blob && blob.type !== type) {
          type = hasTransparency(canvas) ? "image/png" : "image/jpeg";
          blob = await toBlob(canvas, type, quality);
        }
        if (!blob) throw Error("Brauzer şəkli emal edə bilmədi.");
        if (blob.size <= TARGET_BYTES) {
          const extension = type === "image/jpeg" ? "jpg" : type.slice(6);
          return new File([blob], "image." + extension, { type });
        }
        if (type === "image/png") break; // PNG-də keyfiyyət parametri yoxdur
      }
      if (side <= MIN_SIDE) throw Error("Şəkli kifayət qədər sıxmaq olmadı.");
      side = Math.max(MIN_SIDE, Math.round(side * 0.8));
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
