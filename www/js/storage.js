/**
 * Kinetix Storage, API Client, Android WebView Safe Image Compressor & Telex Guard
 */
window.KinetixStorage = (function () {
  const DB_NAME = 'kinetix_terminal_idb_v1';
  const DB_VER = 1;
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      try {
        const req = indexedDB.open(DB_NAME, DB_VER);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          if (!db.objectStoreNames.contains('candles')) db.createObjectStore('candles');
          if (!db.objectStoreNames.contains('drawings')) db.createObjectStore('drawings');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function idbGet(storeName, key) {
    const db = await openDb();
    if (!db) {
      try {
        const raw = localStorage.getItem(`ktx_${storeName}_${key}`);
        return raw ? JSON.parse(raw) : null;
      } catch (_) { return null; }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch (_) { resolve(null); }
    });
  }

  async function idbSet(storeName, key, val) {
    const db = await openDb();
    if (!db) {
      try { localStorage.setItem(`ktx_${storeName}_${key}`, JSON.stringify(val)); } catch (_) {}
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) { resolve(false); }
    });
  }

  function getDeviceId() {
    let id = localStorage.getItem('kinetix_device_id');
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem('kinetix_device_id', id);
    }
    return id;
  }

  function getApiBase() {
    const saved = localStorage.getItem('kinetix_api_url');
    if (saved) return saved.replace(/\/+$/, '');
    const cfg = window.__KINETIX_CONFIG__ || {};
    if (cfg.API_URL) return String(cfg.API_URL).replace(/\/+$/, '');
    return '';
  }

  function setApiBase(url) {
    localStorage.setItem('kinetix_api_url', String(url || '').trim().replace(/\/+$/, ''));
  }

  function getToken() {
    return localStorage.getItem('kinetix_token') || '';
  }

  function setToken(token) {
    if (token) localStorage.setItem('kinetix_token', token);
    else localStorage.removeItem('kinetix_token');
  }

  async function api(path, options = {}) {
    const base = getApiBase();
    const url = path.startsWith('http') ? path : `${base}${path}`;
    const headers = {
      'X-Device-Id': getDeviceId(),
      ...(options.headers || {})
    };
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body
    });
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    if (!res.ok) {
      const err = new Error(data.error || `Lỗi kết nối (${res.status})`);
      err.status = res.status;
      err.code = data.code || 'API_ERROR';
      err.data = data;
      throw err;
    }
    return data;
  }

  /**
   * Android WebView Safe Image Compression (Prevents Black Canvas Bug):
   * Reads via FileReader.readAsDataURL -> Image -> fills #ffffff -> drawImage -> black-frame verify -> WebP <= 180KB
   * Also computes ideal contrast_text (#FFFFFF or #0F172A) for plan background cards.
   */
  function compressImageSafe(file, maxBytes = 180000, maxWidth = 1200) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
      reader.onload = () => {
        const originalDataUrl = reader.result;
        const img = new Image();
        img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
        img.onload = () => {
          try {
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (w > maxWidth) {
              h = Math.round((h * maxWidth) / w);
              w = maxWidth;
            }
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, w);
            canvas.height = Math.max(1, h);
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            // Detect Android WebView Black Canvas + compute average luminance for text contrast
            const sample = ctx.getImageData(0, 0, Math.min(64, canvas.width), Math.min(64, canvas.height)).data;
            let nonBlack = 0;
            let lumSum = 0;
            const pxCount = sample.length / 4;
            for (let i = 0; i < sample.length; i += 4) {
              const r = sample[i], g = sample[i + 1], b = sample[i + 2];
              if (r > 3 || g > 3 || b > 3) nonBlack++;
              lumSum += (0.299 * r + 0.587 * g + 0.114 * b);
            }
            const avgLum = pxCount ? lumSum / pxCount : 30;
            const contrastText = avgLum > 155 ? '#0F172A' : '#FFFFFF';

            if (nonBlack === 0) {
              // Fallback to original DataURL if WebView rendered black canvas
              return resolve({ data_base64: originalDataUrl, mime_type: file.type || 'image/jpeg', contrast_text: '#FFFFFF' });
            }

            let quality = 0.84;
            let outUrl = canvas.toDataURL('image/webp', quality);
            const mimeOut = outUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
            while (outUrl.length * 0.75 > maxBytes && quality > 0.25) {
              quality -= 0.12;
              outUrl = canvas.toDataURL(mimeOut, quality);
            }
            resolve({ data_base64: outUrl, mime_type: mimeOut, contrast_text: contrastText });
          } catch (_) {
            resolve({ data_base64: originalDataUrl, mime_type: file.type || 'image/jpeg', contrast_text: '#FFFFFF' });
          }
        };
        img.src = originalDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Vietnamese Telex IME composition guard for inputs & textareas on Android APK
   */
  function attachTelexGuard(el, onEnterCallback) {
    if (!el || el.dataset.telexGuarded) return;
    el.dataset.telexGuarded = '1';
    let isComposing = false;
    el.addEventListener('compositionstart', () => { isComposing = true; });
    el.addEventListener('compositionend', () => { isComposing = false; });
    if (typeof onEnterCallback === 'function') {
      el.addEventListener('keydown', (e) => {
        if (isComposing || e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          onEnterCallback(e);
        }
      });
    }
  }

  function triggerHaptic(type = 'light') {
    try {
      const cap = window.Capacitor;
      if (cap && cap.Plugins && cap.Plugins.Haptics) {
        if (type === 'selection') cap.Plugins.Haptics.selectionChanged();
        else cap.Plugins.Haptics.impact({ style: type === 'medium' ? 'MEDIUM' : 'LIGHT' });
        return;
      }
      if (navigator.vibrate) {
        navigator.vibrate(type === 'medium' ? 18 : 8);
      }
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return {
    idbGet,
    idbSet,
    getDeviceId,
    getApiBase,
    setApiBase,
    getToken,
    setToken,
    api,
    compressImageSafe,
    attachTelexGuard,
    triggerHaptic,
    escapeHtml
  };
})();
