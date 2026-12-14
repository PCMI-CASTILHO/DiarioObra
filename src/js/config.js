export const PROD_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwXMNaRCQ_XITDr7zZY41JHl4fz_F19POHt9bHLhCuww9RwuCzS74q6ce05y_E6eyRDBA/exec';
export const TEST_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzXhZbnO1G6VkPbMO9OlVypFQORcXsb_bmCC6YEilfpLWMcPK_OzhQJBecN7NuDSawN/exec';

export const PROD_PDF_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzeQr2mk2AOfeN6NQIMqJ0FXpAJPYDixRUHvEA6PZg0yzBZ2fhnihKoqtKvNHHVPGGn0w/exec';
export const TEST_PDF_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxUIjFUf1YzDgHVdFgDo0r_a3Q3aXJTNe-pZP8bd88yvWmg2tno44HN8F48yuk_3PDpsw/exec';

export const MAX_FOTOS = 15;
export const MAX_IMPORT_RECORDS = 50;
export const SYNC_INTERVAL_MS = 30000;
export const PHOTO_MAX_DIM = 1280;
export const PHOTO_QUALITY = 0.75;

export function isLocalhost() {
  if (typeof window === 'undefined' || !window.location) return false;
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);
}

export function getScriptUrl() {
  return isLocalhost() ? TEST_SCRIPT_URL : PROD_SCRIPT_URL;
}

export function getPdfScriptUrl() {
  return isLocalhost() ? TEST_PDF_SCRIPT_URL : PROD_PDF_SCRIPT_URL;
}
