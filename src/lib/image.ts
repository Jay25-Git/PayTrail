const MAX_BYTES = 300 * 1024;
const MAX_SIDE = 1600;

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not process the image"))),
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Re-encodes an image as JPEG of roughly 300 KB (browser only) before upload.
 * Shrinks quality first, then dimensions, until it fits.
 */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image format is not supported. Try a JPG or PNG screenshot.");
  }

  try {
    let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    let best: Blob | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not process the image");
      // JPEG has no alpha; paint white so transparent PNGs do not turn black
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.85, 0.75, 0.65, 0.55]) {
        const blob = await toBlob(canvas, quality);
        best = blob;
        if (blob.size <= MAX_BYTES) return blob;
      }
      scale *= 0.8;
    }
    if (!best) throw new Error("Could not process the image");
    return best;
  } finally {
    bitmap.close();
  }
}
