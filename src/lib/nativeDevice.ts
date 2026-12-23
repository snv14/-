import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeDevicePlugin {
  /** Opens Android's "save as" dialog. `saved` is false when the user cancels. */
  saveFile(options: { fileName: string; mimeType: string; data: string }): Promise<{ saved: boolean }>;
  /** Opens Android's print dialog; resolves once the print job is done with the page. */
  print(options: { jobName: string }): Promise<void>;
}

// Implemented in android/app/src/main/java/dz/mizaniyati/app/NativeDevicePlugin.java
const NativeDevice = registerPlugin<NativeDevicePlugin>('NativeDevice');

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Save a generated file: a download in the browser, a "save as" dialog in the
 * Android app (WebView ignores blob downloads). Resolves to false if cancelled.
 */
export async function saveFile(blob: Blob, fileName: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const { saved } = await NativeDevice.saveFile({
      fileName,
      mimeType: blob.type.split(';')[0] || 'application/octet-stream',
      data: await blobToBase64(blob),
    });
    return saved;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/** Print the current page (window.print() does nothing inside Android WebView). */
export async function printPage(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await NativeDevice.print({ jobName: document.title });
    return;
  }
  window.print();
}
