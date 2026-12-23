import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

export interface CapturedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

const MAX_IMAGE_DIM = 1024;
const JPEG_QUALITY = 0.78;

/**
 * Downscale and JPEG-compress captured images on-device before base64 encoding.
 * Keeps label text sharp while drastically cutting Gemini upload latency, token usage, and WebView memory spikes.
 */
export function compressImageDataUrl(
  dataUrl: string,
  maxDim = MAX_IMAGE_DIM,
  quality = JPEG_QUALITY
): Promise<CapturedImage> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { naturalWidth: w, naturalHeight: h } = img;
        if (!w || !h) throw new Error('Invalid image dimensions');

        const scale = Math.min(1, maxDim / Math.max(w, h));
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        ctx.drawImage(img, 0, 0, w, h);
        const compressedUrl = canvas.toDataURL('image/jpeg', quality);
        const commaIdx = compressedUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl;

        // Free canvas backing store immediately on mobile WebView
        canvas.width = 0;
        canvas.height = 0;

        resolve({ dataUrl: compressedUrl, base64, mimeType: 'image/jpeg' });
      } catch {
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      }
    };
    img.onerror = () => {
      const commaIdx = dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
    };
    img.src = dataUrl;
  });
}

export async function triggerHaptic(
  kind: 'light' | 'medium' | 'success' | 'warning' = 'light',
  enabled = true
): Promise<void> {
  if (!enabled) return;
  try {
    if (Capacitor.isNativePlatform()) {
      if (kind === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (kind === 'warning') {
        await Haptics.notification({ type: NotificationType.Warning });
      } else if (kind === 'medium') {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } else {
        await Haptics.impact({ style: ImpactStyle.Light });
      }
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(kind === 'success' ? [18, 30, 18] : 12);
    }
  } catch {
    // Ignore haptic failures on unsupported environments
  }
}

export async function capturePhotoNative(
  source: 'camera' | 'gallery'
): Promise<CapturedImage | null> {
  if (!Capacitor.isNativePlatform()) {
    return null; // Caller will trigger HTML file input on web
  }

  const photo = await Camera.getPhoto({
    quality: 78,
    allowEditing: false,
    resultType: CameraResultType.Base64,
    source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
    width: MAX_IMAGE_DIM,
    height: MAX_IMAGE_DIM,
    correctOrientation: true,
  });

  if (!photo.base64String) return null;
  const mimeType = photo.format === 'png' ? 'image/png' : 'image/jpeg';
  const rawUrl = `data:${mimeType};base64,${photo.base64String}`;
  return compressImageDataUrl(rawUrl, MAX_IMAGE_DIM, JPEG_QUALITY);
}

export function fileToCapturedImage(file: File): Promise<CapturedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const compressed = await compressImageDataUrl(dataUrl, MAX_IMAGE_DIM, JPEG_QUALITY);
      resolve(compressed);
    };
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}
