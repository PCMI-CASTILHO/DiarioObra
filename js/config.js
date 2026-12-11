export const PROD_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwXMNaRCQ_XITDr7zZY41JHl4fz_F19POHt9bHLhCuww9RwuCzS74q6ce05y_E6eyRDBA/exec';
export const TEST_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzXhZbnO1G6VkPbMO9OlVypFQORcXsb_bmCC6YEilfpLWMcPK_OzhQJBecN7NuDSawN/exec';

export const PROD_PDF_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzeQr2mk2AOfeN6NQIMqJ0FXpAJPYDixRUHvEA6PZg0yzBZ2fhnihKoqtKvNHHVPGGn0w/exec';
export const TEST_PDF_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxUIjFUf1YzDgHVdFgDo0r_a3Q3aXJTNe-pZP8bd88yvWmg2tno44HN8F48yuk_3PDpsw/exec';

export const MAX_FOTOS = 15;
export const SYNC_INTERVAL_MS = 30000;
export const PHOTO_MAX_DIM = 1280;
export const PHOTO_QUALITY = 0.75;

const KEY_API_TOKEN = 'diarioApiToken';
const KEY_CUSTOM_SCRIPT_URL = 'diarioCustomScriptUrl';
const KEY_CUSTOM_PDF_URL = 'diarioCustomPdfUrl';

function readLS(key) {
  try {
    return (localStorage.getItem(key) || '').trim();
  } catch {
    return '';
  }
}

function writeLS(key, value) {
  try {
    const clean = (value || '').trim();
    if (clean) localStorage.setItem(key, clean);
    else localStorage.removeItem(key);
  } catch {}
}

export function isLocalhost() {
  if (typeof window === 'undefined' || !window.location) return false;
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);
}

export function getDefaultScriptUrl() {
  return isLocalhost() ? TEST_SCRIPT_URL : PROD_SCRIPT_URL;
}

export function getDefaultPdfScriptUrl() {
  return isLocalhost() ? TEST_PDF_SCRIPT_URL : PROD_PDF_SCRIPT_URL;
}

export const DEFAULT_SCRIPT_URL = getDefaultScriptUrl();
export const DEFAULT_PDF_SCRIPT_URL = getDefaultPdfScriptUrl();

export function getApiToken() {
  return readLS(KEY_API_TOKEN);
}

export function getCustomScriptUrl() {
  return readLS(KEY_CUSTOM_SCRIPT_URL);
}

export function getCustomPdfUrl() {
  return readLS(KEY_CUSTOM_PDF_URL);
}

export function getScriptUrl() {
  return getCustomScriptUrl() || getDefaultScriptUrl();
}

export function getPdfScriptUrl() {
  return getCustomPdfUrl() || getDefaultPdfScriptUrl();
}

export function isUsingCustomEndpoints() {
  return Boolean(getCustomScriptUrl() || getCustomPdfUrl());
}

export function isTestEnvironment() {
  return Boolean(isLocalhost() || getCustomScriptUrl() || getCustomPdfUrl());
}

export function saveSettings({ apiToken, customScriptUrl, customPdfUrl }) {
  writeLS(KEY_API_TOKEN, apiToken);
  writeLS(KEY_CUSTOM_SCRIPT_URL, customScriptUrl);
  writeLS(KEY_CUSTOM_PDF_URL, customPdfUrl);
}

export function resetCustomUrls() {
  writeLS(KEY_CUSTOM_SCRIPT_URL, '');
  writeLS(KEY_CUSTOM_PDF_URL, '');
}
