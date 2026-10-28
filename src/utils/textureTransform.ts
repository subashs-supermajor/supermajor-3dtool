/**
 * Helper to rotate and transform diffuse texture images using HTML5 Canvas
 */
export async function createTransformedTexture(
  imageUrl: string,
  rotationDeg: number = 0,
  scale: number = 1,
  flipH: boolean = false,
  flipV: boolean = false
): Promise<string> {
  if (rotationDeg === 0 && scale === 1 && !flipH && !flipV) {
    return imageUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageUrl);
        return;
      }

      const w = img.width || 1024;
      const h = img.height || 1024;
      canvas.width = w;
      canvas.height = h;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      ctx.scale(scale * (flipH ? -1 : 1), scale * (flipV ? -1 : 1));
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(imageUrl);
    img.src = imageUrl;
  });
}
