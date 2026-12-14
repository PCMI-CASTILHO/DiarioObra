import { PHOTO_MAX_DIM, PHOTO_QUALITY } from './config.js';

const inFlightPhotos = new WeakSet();

export function extractDriveFileId(url) {
  if (!url || typeof url !== 'string') return null;
  const matchPath = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchPath) return matchPath[1];
  const matchQuery = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchQuery) return matchQuery[1];
  return null;
}

export function getDriveThumbUrl(url, size = 400) {
  const id = extractDriveFileId(url);
  if (id) return `https://drive.google.com/thumbnail?id=${id}&sz=w${size}`;
  return url || '';
}

export function getPhotoPreviewSrc(foto) {
  if (!foto) return '';
  if (foto.dataUrl && foto.dataUrl.startsWith('data:image/')) {
    return foto.dataUrl;
  }
  const sourceUrl = foto.link || foto.dataUrl || '';
  return getDriveThumbUrl(sourceUrl);
}

function readAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Falha ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Imagem inválida'));
    img.src = src;
  });
}

function ensureJpgName(name) {
  const base = (name || 'foto').replace(/\.[^.]+$/, '');
  return `${base}.jpg`;
}

export async function compressImage(file, maxDim = PHOTO_MAX_DIM, quality = PHOTO_QUALITY) {
  const rawDataUrl = await readAsDataURL(file);
  try {
    const img = await loadImageElement(rawDataUrl);
    let { width, height } = img;
    if (!width || !height) {
      return { dataUrl: rawDataUrl, nome: file.name || 'foto.jpg' };
    }

    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: rawDataUrl, nome: file.name || 'foto.jpg' };
    }

    ctx.drawImage(img, 0, 0, width, height);
    const compressedUrl = canvas.toDataURL('image/jpeg', quality);
    return {
      dataUrl: compressedUrl,
      nome: ensureJpgName(file.name)
    };
  } catch {
    return { dataUrl: rawDataUrl, nome: file.name || 'foto.jpg' };
  }
}

export function isPhotoUploading(foto) {
  return inFlightPhotos.has(foto);
}

/**
 * Envia fotos pendentes uma por vez ao Apps Script via CORS.
 * Usa WeakSet por referência de objeto para impedir uploads duplicados ou desalinhamento de índices.
 */
export async function uploadPendingPhotos(fotos, { endpoint, token, onProgress, onPhotoUploaded } = {}) {
  if (!Array.isArray(fotos) || fotos.length === 0) {
    return { ok: true, unauthorized: false, uploaded: 0, failed: 0 };
  }

  const pendentes = fotos.filter(
    f => !f.link && !inFlightPhotos.has(f) && f.dataUrl && f.dataUrl.startsWith('data:')
  );

  if (pendentes.length === 0) {
    return { ok: true, unauthorized: false, uploaded: 0, failed: 0 };
  }

  pendentes.forEach(f => inFlightPhotos.add(f));

  let uploaded = 0;
  let failed = 0;
  let unauthorized = false;

  try {
    for (let i = 0; i < pendentes.length; i++) {
      const foto = pendentes[i];
      if (typeof onProgress === 'function') {
        onProgress(i + 1, pendentes.length);
      }

      const parts = foto.dataUrl.split(',');
      const mimeMatch = (parts[0] || '').match(/:(.*?);/);
      const mime = (mimeMatch && mimeMatch[1]) || 'image/jpeg';
      const base64 = parts[1] || '';

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          mode: 'cors',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({
            action: 'uploadFotos',
            token: token || '',
            fotos: [{ base64, mime, nome: foto.nome || 'foto.jpg' }]
          })
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        if (data.code === 'UNAUTHORIZED') {
          unauthorized = true;
          failed += pendentes.length - i;
          break;
        }

        if (data.status === 'ok' && Array.isArray(data.links) && data.links[0]) {
          foto.link = data.links[0];
          uploaded++;
          if (typeof onPhotoUploaded === 'function') {
            await onPhotoUploaded(foto, uploaded, pendentes.length);
          }
        } else {
          throw new Error(data.message || 'Resposta inválida ao enviar foto');
        }
      } catch (err) {
        console.warn('Falha ao enviar foto:', foto.nome, err);
        failed++;
      } finally {
        inFlightPhotos.delete(foto);
      }
    }
  } finally {
    pendentes.forEach(f => inFlightPhotos.delete(f));
  }

  return {
    ok: failed === 0 && !unauthorized,
    unauthorized,
    uploaded,
    failed
  };
}
