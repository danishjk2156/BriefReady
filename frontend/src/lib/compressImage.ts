export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
  maxBytes?: number;
}

const DEFAULT_MAX_BYTES = 350 * 1024; // 350 KB

async function encodeImageAtScale(
  img: HTMLImageElement,
  width: number,
  height: number,
  maxDimension: number,
  quality: number
): Promise<Blob | null> {
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/**
 * Resizes an image File client-side on an HTML canvas to fit within `maxDimension`
 * and re-encodes it as `image/jpeg`. Uses adaptive compression: if the initial
 * 1280px (0.8 quality) JPEG exceeds 350 KB, re-encodes at 960px (0.7 quality).
 */
export async function compressImage(
  file: File,
  options: CompressImageOptions = {}
): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return file;
  }

  const maxDimension = options.maxDimension ?? 1280;
  const quality = options.quality ?? 0.8;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('Failed to decode image.'));
        element.src = objectUrl;
      });

      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        return file;
      }

      let blob = await encodeImageAtScale(img, width, height, maxDimension, quality);
      if (!blob) {
        return file;
      }

      if (blob.size > maxBytes) {
        const smaller = await encodeImageAtScale(
          img,
          width,
          height,
          Math.min(maxDimension, 960),
          Math.min(quality, 0.7)
        );
        if (smaller && smaller.size < blob.size) {
          blob = smaller;
        }
      }

      const baseName = file.name.replace(/\.[^.]+$/, '') || `screenshot-${Date.now()}`;
      return new File([blob], `${baseName}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}
