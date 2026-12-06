/**
 * Remove a flat, near-white or near-black background from a clinic logo and
 * return a transparent PNG data URL. Busy photo backgrounds are rejected so
 * the caller can fall back to uploading the original image.
 */
export function removeLogoBackground(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const size = 512;
      const scale = Math.min(size / img.width, size / img.height, 1);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas unavailable"));
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);

      // Sample the four corners; if already transparent, keep original artwork untouched.
      const cornerOffsets = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4];
      if (cornerOffsets.some((i) => data.data[i + 3] < 200)) {
        return reject(new Error("already-transparent"));
      }
      const corners = cornerOffsets.map((i) => [data.data[i], data.data[i + 1], data.data[i + 2]]);
      const bg = corners[0];

      // If the corners differ too much the background is a photo, not flat.
      const spread = Math.max(
        ...corners.flatMap((c) =>
          corners.map((o) => Math.abs(c[0] - o[0]) + Math.abs(c[1] - o[1]) + Math.abs(c[2] - o[2])),
        ),
      );
      if (spread > 90) return reject(new Error("busy-background"));

      let cleared = 0;
      const total = w * h;
      for (let i = 0; i < total; i++) {
        const j = i * 4;
        const dist =
          Math.abs(data.data[j] - bg[0]) +
          Math.abs(data.data[j + 1] - bg[1]) +
          Math.abs(data.data[j + 2] - bg[2]);
        if (dist < 60) {
          data.data[j + 3] = 0;
          cleared++;
        }
      }
      // Reject when almost nothing was removed (already transparent or a photo).
      if (cleared < total * 0.02) return reject(new Error("no-flat-background"));
      ctx.putImageData(data, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode-failed"));
    };
    img.src = url;
  });
}

export async function dataUrlToFile(dataUrl: string, name: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], name, { type: "image/png" });
}
