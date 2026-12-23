const SIZE = 256;
/** A 256px JPEG is far below this; the limit protects the app's local storage. */
const MAX_LENGTH = 120_000;

export function isProfilePhoto(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_LENGTH && value.startsWith('data:image/jpeg;base64,');
}

/** Crop a picture from the phone to a small square. It is stored on the device only. */
export async function readProfilePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx || side === 0) throw new Error('Unreadable image');
    ctx.fillStyle = '#ffffff'; // transparent pictures
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE
    );
    const photo = canvas.toDataURL('image/jpeg', 0.85);
    if (!isProfilePhoto(photo)) throw new Error('Image too large');
    return photo;
  } finally {
    URL.revokeObjectURL(url);
  }
}
