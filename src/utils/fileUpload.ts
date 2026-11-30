export interface ProcessedUpload {
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  dataUrl: string;
}

const MAX_DATAURL_LENGTH = 420000;

/**
 * Memproses file gambar atau PDF agar memenuhi batas ukuran Firestore & aturan keamanan.
 */
export async function processUploadFile(file: File): Promise<ProcessedUpload> {
  const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];

  if (file.type === 'application/pdf') {
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > MAX_DATAURL_LENGTH) {
      throw new Error('Ukuran file PDF melebihi batas maksimal 300 KB. Silakan kompres PDF terlebih dahulu.');
    }
    return {
      fileName: file.name.slice(0, 180),
      mimeType: 'application/pdf',
      dataUrl,
    };
  }

  if (!allowedImageTypes.includes(file.type)) {
    throw new Error('Format file harus berupa JPG, PNG, WebP, atau PDF.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const compressed = await compressImageDataUrl(rawDataUrl, 960, 0.72);
  if (compressed.length > MAX_DATAURL_LENGTH) {
    const tighter = await compressImageDataUrl(rawDataUrl, 720, 0.55);
    if (tighter.length > MAX_DATAURL_LENGTH) {
      throw new Error('Ukuran gambar terlalu besar setelah dikompresi. Gunakan gambar di bawah 2 MB.');
    }
    return {
      fileName: file.name.slice(0, 180),
      mimeType: 'image/jpeg',
      dataUrl: tighter,
    };
  }

  return {
    fileName: file.name.slice(0, 180),
    mimeType: 'image/jpeg',
    dataUrl: compressed,
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(dataUrl: string, maxWidth: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
      const width = Math.round(img.width * ratio);
      const height = Math.round(img.height * ratio);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas tidak tersedia.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Gagal memproses gambar.'));
    img.src = dataUrl;
  });
}
