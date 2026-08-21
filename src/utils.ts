// Auto crop flat status bar / nav bars from mobile screenshots
export function autoCropScreenshotBorders(img: HTMLImageElement): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    try {
      const sw = img.naturalWidth || img.width;
      const sh = img.naturalHeight || img.height;
      if (!sw || !sh) {
        resolve(img);
        return;
      }

      const probe = document.createElement('canvas');
      const sample = 300;
      const ratio = sample / Math.max(sw, sh);
      const pw = Math.max(1, Math.round(sw * ratio));
      const ph = Math.max(1, Math.round(sh * ratio));
      probe.width = pw;
      probe.height = ph;
      const pctx = probe.getContext('2d');
      if (!pctx) {
        resolve(img);
        return;
      }

      pctx.drawImage(img, 0, 0, pw, ph);
      const imgData = pctx.getImageData(0, 0, pw, ph).data;

      const rowStd = (y: number) => {
        let sum = 0,
          sumSq = 0,
          n = 0;
        for (let x = 0; x < pw; x++) {
          const i = (y * pw + x) * 4;
          const g = (imgData[i] + imgData[i + 1] + imgData[i + 2]) / 3;
          sum += g;
          sumSq += g * g;
          n++;
        }
        const mean = sum / n;
        return Math.sqrt(Math.max(0, sumSq / n - mean * mean));
      };

      const colStd = (x: number) => {
        let sum = 0,
          sumSq = 0,
          n = 0;
        for (let y = 0; y < ph; y++) {
          const i = (y * pw + x) * 4;
          const g = (imgData[i] + imgData[i + 1] + imgData[i + 2]) / 3;
          sum += g;
          sumSq += g * g;
          n++;
        }
        const mean = sum / n;
        return Math.sqrt(Math.max(0, sumSq / n - mean * mean));
      };

      const FLAT_THRESHOLD = 9;
      const MAX_TRIM_PCT = 0.12;

      let top = 0;
      const maxTop = Math.floor(ph * MAX_TRIM_PCT);
      while (top < maxTop && rowStd(top) < FLAT_THRESHOLD) top++;

      let bottom = 0;
      const maxBottom = Math.floor(ph * MAX_TRIM_PCT);
      while (bottom < maxBottom && rowStd(ph - 1 - bottom) < FLAT_THRESHOLD) bottom++;

      let left = 0;
      const maxLeft = Math.floor(pw * MAX_TRIM_PCT);
      while (left < maxLeft && colStd(left) < FLAT_THRESHOLD) left++;

      let right = 0;
      const maxRight = Math.floor(pw * MAX_TRIM_PCT);
      while (right < maxRight && colStd(pw - 1 - right) < FLAT_THRESHOLD) right++;

      if (top === 0 && bottom === 0 && left === 0 && right === 0) {
        resolve(img);
        return;
      }

      const cropX = Math.round((left / pw) * sw);
      const cropY = Math.round((top / ph) * sh);
      const cropW = sw - cropX - Math.round((right / pw) * sw);
      const cropH = sh - cropY - Math.round((bottom / ph) * sh);

      if (cropW < sw * 0.5 || cropH < sh * 0.5) {
        resolve(img);
        return;
      }

      const out = document.createElement('canvas');
      out.width = cropW;
      out.height = cropH;
      const octx = out.getContext('2d');
      if (!octx) {
        resolve(img);
        return;
      }

      octx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
      const result = new Image();
      result.onload = () => resolve(result);
      result.onerror = () => resolve(img);
      result.src = out.toDataURL('image/png');
    } catch {
      resolve(img);
    }
  });
}

// Load image safely with proxy fallback to prevent canvas tainting
export function loadImageSafely(srcUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    // If external URL, pass through proxy to ensure CORS headers
    let finalSrc = srcUrl;
    if (srcUrl.startsWith('http://') || srcUrl.startsWith('https://')) {
      finalSrc = `/api/proxy-image?url=${encodeURIComponent(srcUrl)}`;
    }

    img.onload = () => resolve(img);
    img.onerror = () => {
      // Retry direct without proxy
      const directImg = new Image();
      directImg.crossOrigin = 'anonymous';
      directImg.onload = () => resolve(directImg);
      directImg.onerror = () => reject(new Error('Failed to load image'));
      directImg.src = srcUrl;
    };
    img.src = finalSrc;
  });
}
