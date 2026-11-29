/**
 * Kinetix Bang v0.0.6 — Offline-First Deep History Datafeed
 * - Instant <200ms read from IndexedDB candle cache
 * - Direct Binance API & Auto-Reconnect WebSocket for ALL *USDT pairs
 * - Infinite Backward Lazy-Load (10x–30x deeper history: 10,000–25,000+ bars)
 * - Live Connection Status indicator ('live' | 'reconnecting' | 'offline')
 * - Unlimited MT5 CSV/JSON parser for both local IndexedDB and Admin shared D1 archive
 */
window.KinetixDatafeed = (function () {
  let activeWs = null;
  let pollTimer = null;
  let reconnectTimer = null;
  let reconnectAttempt = 0;
  let activeSub = null;
  let onTickHandlers = [];
  let onStatusHandler = null;
  let loadingOlderLock = new Set();

  const TF_SECONDS = {
    '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800,
    '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800
  };

  function getTfSeconds(tf) {
    return TF_SECONDS[tf] || 900;
  }

  function isBinanceSymbol(sym) {
    const s = String(sym || '').toUpperCase().trim();
    return s.endsWith('USDT') && /^[A-Z0-9]{5,14}$/.test(s);
  }

  function emitStatus(status) {
    if (typeof onStatusHandler === 'function') onStatusHandler(status);
  }

  function setStatusListener(fn) {
    onStatusHandler = fn;
  }

  function mergeCandleArrays(existing, incoming) {
    const map = new Map();
    for (const c of (existing || [])) {
      if (c && Number.isFinite(c.time)) map.set(c.time, c);
    }
    for (const c of (incoming || [])) {
      if (c && Number.isFinite(c.time)) map.set(c.time, c);
    }
    return Array.from(map.values()).sort((a, b) => a.time - b.time);
  }

  function generateFallbackSeed(symbol, tf, count = 400) {
    const basePriceMap = {
      XAUUSD: 2680, EURUSD: 1.0845, GBPUSD: 1.2680, USDJPY: 152.4,
      'NQ1!': 21150, NASDAQ: 21150, BTCUSDT: 94200, ETHUSDT: 3320, SOLUSDT: 218
    };
    const base = basePriceMap[symbol] || 100;
    const vol = base * (tf === '1m' ? 0.0005 : tf === '5m' ? 0.0009 : tf === '15m' ? 0.0014 : 0.003);
    const step = getTfSeconds(tf);
    const nowSec = Math.floor(Date.now() / 1000);
    const alignedEnd = nowSec - (nowSec % step);
    const out = [];
    let price = base;
    let seed = symbol.split('').reduce((a, c) => a + c.charCodeAt(0), 0) + step;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = count; i >= 0; i--) {
      const t = alignedEnd - i * step;
      const delta = (rand() - 0.495) * vol * 2.2;
      const open = price;
      const close = Math.max(base * 0.5, open + delta);
      const high = Math.max(open, close) + rand() * vol;
      const low = Math.min(open, close) - rand() * vol;
      out.push({
        time: t,
        open: Number(open.toFixed(base < 10 ? 5 : 2)),
        high: Number(high.toFixed(base < 10 ? 5 : 2)),
        low: Number(low.toFixed(base < 10 ? 5 : 2)),
        close: Number(close.toFixed(base < 10 ? 5 : 2)),
        volume: Math.round(150 + rand() * 1400)
      });
      price = close;
    }
    return out;
  }

  async function fetchBinanceKlines(sym, tf, limit = 1000, endTimeSec = null) {
    const endParam = endTimeSec ? `&endTime=${Math.floor(endTimeSec * 1000) - 1}` : '';
    const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(sym)}&interval=${tf}&limit=${Math.min(1000, limit)}${endParam}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows.map(r => ({
      time: Math.floor(r[0] / 1000),
      open: parseFloat(r[1]),
      high: parseFloat(r[2]),
      low: parseFloat(r[3]),
      close: parseFloat(r[4]),
      volume: parseFloat(r[5])
    }));
  }

  /**
   * Cache-First (<200ms) + Deep Initial Fetch (up to 3,000 bars for Binance / max Yahoo+OANDA+D1)
   */
  async function loadCandles(symbol, tf, onFreshCallback) {
    const sym = String(symbol || 'XAUUSD').toUpperCase();
    const cacheKey = `${sym}_${tf}`;
    const cached = await window.KinetixStorage.idbGet('candles', cacheKey);
    const hasLocal = Array.isArray(cached) && cached.length > 20;

    const refreshPromise = (async () => {
      try {
        let fresh = [];
        let source = 'worker';
        if (isBinanceSymbol(sym)) {
          // Pull 2 consecutive 1,000-bar pages immediately (2,000 bars out of the box!)
          const page1 = await fetchBinanceKlines(sym, tf, 1000, null);
          if (page1.length) {
            fresh = page1;
            if (page1.length >= 900) {
              const page2 = await fetchBinanceKlines(sym, tf, 1000, page1[0].time).catch(() => []);
              if (page2.length) fresh = mergeCandleArrays(page2, page1);
            }
            source = 'binance';
          }
        }
        if (!fresh.length && window.KinetixStorage.getApiBase()) {
          const r = await window.KinetixStorage.api(`/api/market/candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}&limit=3000`);
          if (r && Array.isArray(r.candles) && r.candles.length) {
            fresh = r.candles;
            source = r.source || 'worker';
          }
        }
        if (fresh.length) {
          const merged = mergeCandleArrays(cached, fresh);
          // Cap IDB at 25,000 candles per symbol/tf to stay fast and rich
          const trimmed = merged.length > 25000 ? merged.slice(-25000) : merged;
          await window.KinetixStorage.idbSet('candles', cacheKey, trimmed);
          if (typeof onFreshCallback === 'function') onFreshCallback(trimmed, source);
          return { candles: trimmed, source };
        }
      } catch (_) {}
      return null;
    })();

    if (hasLocal) {
      return { candles: cached, source: 'indexeddb_cache' };
    }

    const remote = await refreshPromise;
    if (remote && remote.candles.length) return remote;

    const seed = generateFallbackSeed(sym, tf, 420);
    await window.KinetixStorage.idbSet('candles', cacheKey, seed);
    return { candles: seed, source: 'offline_seed' };
  }

  /**
   * Infinite Backward Scroll Lazy-Loader (Pulls older chunks smoothly when panning left)
   */
  async function loadOlderCandles(symbol, tf, earliestTimeSec) {
    const sym = String(symbol || 'XAUUSD').toUpperCase();
    const lockKey = `${sym}_${tf}_${earliestTimeSec}`;
    if (loadingOlderLock.has(lockKey) || !Number.isFinite(earliestTimeSec)) return null;
    loadingOlderLock.add(lockKey);
    try {
      let older = [];
      if (isBinanceSymbol(sym)) {
        older = await fetchBinanceKlines(sym, tf, 1000, earliestTimeSec);
      } else if (window.KinetixStorage.getApiBase()) {
        const r = await window.KinetixStorage.api(`/api/market/candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}&limit=1500&endTime=${Math.floor(earliestTimeSec)}`);
        if (r && Array.isArray(r.candles)) older = r.candles.filter(c => c.time < earliestTimeSec);
      }
      if (!older.length) return null;
      const cacheKey = `${sym}_${tf}`;
      const existing = await window.KinetixStorage.idbGet('candles', cacheKey);
      const merged = mergeCandleArrays(older, existing);
      const trimmed = merged.length > 25000 ? merged.slice(-25000) : merged;
      await window.KinetixStorage.idbSet('candles', cacheKey, trimmed);
      return { added: older.length, candles: trimmed };
    } catch (_) {
      return null;
    } finally {
      setTimeout(() => loadingOlderLock.delete(lockKey), 3000);
    }
  }

  function openBinanceWs(sym, tf) {
    if (activeWs) {
      try { activeWs.onclose = null; activeWs.close(); } catch (_) {}
      activeWs = null;
    }
    try {
      activeWs = new WebSocket(`wss://stream.binance.com:9443/ws/${sym.toLowerCase()}@kline_${tf}`);
      activeWs.onopen = () => {
        reconnectAttempt = 0;
        emitStatus('live');
      };
      activeWs.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          const k = msg.k;
          if (!k) return;
          const bar = {
            time: Math.floor(k.t / 1000),
            open: parseFloat(k.o),
            high: parseFloat(k.h),
            low: parseFloat(k.l),
            close: parseFloat(k.c),
            volume: parseFloat(k.v),
            isFinal: Boolean(k.x)
          };
          onTickHandlers.forEach(fn => fn(bar));
        } catch (_) {}
      };
      activeWs.onerror = () => {
        emitStatus(navigator.onLine ? 'reconnecting' : 'offline');
      };
      activeWs.onclose = () => {
        if (!activeSub || activeSub.sym !== sym || activeSub.tf !== tf) return;
        emitStatus(navigator.onLine ? 'reconnecting' : 'offline');
        const delay = Math.min(15000, 1000 * Math.pow(2, reconnectAttempt));
        reconnectAttempt++;
        reconnectTimer = setTimeout(() => {
          if (activeSub && activeSub.sym === sym && activeSub.tf === tf) openBinanceWs(sym, tf);
        }, delay);
      };
    } catch (_) {
      emitStatus('offline');
    }
  }

  function subscribeLive(symbol, tf, callback) {
    unsubscribeLive();
    const sym = String(symbol || 'XAUUSD').toUpperCase();
    activeSub = { sym, tf };
    onTickHandlers = [callback];
    reconnectAttempt = 0;

    if (isBinanceSymbol(sym)) {
      emitStatus('reconnecting');
      openBinanceWs(sym, tf);
      return;
    }

    emitStatus(navigator.onLine ? 'live' : 'offline');
    pollTimer = setInterval(async () => {
      if (!navigator.onLine) { emitStatus('offline'); return; }
      if (!window.KinetixStorage.getApiBase()) return;
      try {
        const res = await window.KinetixStorage.api(`/api/market/candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}&limit=10`);
        if (res && Array.isArray(res.candles) && res.candles.length) {
          emitStatus('live');
          const last = res.candles[res.candles.length - 1];
          onTickHandlers.forEach(fn => fn({ ...last, isFinal: false }));
        }
      } catch (_) {
        emitStatus('reconnecting');
      }
    }, 6000);
  }

  function unsubscribeLive() {
    activeSub = null;
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (activeWs) {
      try { activeWs.onclose = null; activeWs.close(); } catch (_) {}
      activeWs = null;
    }
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    onTickHandlers = [];
  }

  window.addEventListener('online', () => {
    if (activeSub && isBinanceSymbol(activeSub.sym)) {
      reconnectAttempt = 0;
      openBinanceWs(activeSub.sym, activeSub.tf);
    } else if (activeSub) {
      emitStatus('live');
    }
  });
  window.addEventListener('offline', () => emitStatus('offline'));

  async function parseMt5FileRaw(file) {
    const text = await file.text();
    let parsed = [];
    if (file.name.toLowerCase().endsWith('.json')) {
      const j = JSON.parse(text);
      const arr = Array.isArray(j) ? j : (j.candles || []);
      parsed = arr.map(c => ({
        time: Number(c.time > 1e12 ? Math.floor(c.time / 1000) : c.time),
        open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close), volume: Number(c.volume || 0)
      })).filter(c => Number.isFinite(c.time) && Number.isFinite(c.close));
    } else {
      const lines = text.split(/\r?\n/).filter(Boolean);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || /^[<a-zA-Z]/.test(line)) continue;
        const parts = line.includes('\t') ? line.split('\t') : line.split(',');
        let ts = NaN, o, h, l, c, v = 0;
        if (parts.length >= 6 && /^\d{4}[.\-/]\d{2}[.\-/]\d{2}$/.test(parts[0].trim()) && /^\d{2}:\d{2}/.test(parts[1].trim())) {
          const iso = `${parts[0].trim().replace(/\./g, '-')}T${parts[1].trim()}Z`;
          ts = Math.floor(Date.parse(iso) / 1000);
          o = parseFloat(parts[2]); h = parseFloat(parts[3]); l = parseFloat(parts[4]); c = parseFloat(parts[5]); v = parseFloat(parts[6] || 0);
        } else if (parts.length >= 5) {
          const rawT = parts[0].trim();
          ts = /^\d+$/.test(rawT) ? (Number(rawT) > 1e12 ? Math.floor(Number(rawT) / 1000) : Number(rawT)) : Math.floor(Date.parse(rawT) / 1000);
          o = parseFloat(parts[1]); h = parseFloat(parts[2]); l = parseFloat(parts[3]); c = parseFloat(parts[4]); v = parseFloat(parts[5] || 0);
        }
        if (Number.isFinite(ts) && Number.isFinite(o) && Number.isFinite(c)) {
          parsed.push({ time: ts, open: o, high: h, low: l, close: c, volume: Number.isFinite(v) ? v : 0 });
        }
      }
    }
    if (!parsed.length) throw new Error('Không đọc được dòng nến hợp lệ nào trong tệp MT5.');
    return parsed.sort((a, b) => a.time - b.time);
  }

  async function importMt5File(file, symbol, tf) {
    const parsed = await parseMt5FileRaw(file);
    const sym = String(symbol || 'XAUUSD').toUpperCase();
    const cacheKey = `${sym}_${tf}`;
    const existing = await window.KinetixStorage.idbGet('candles', cacheKey);
    const merged = mergeCandleArrays(existing, parsed);
    await window.KinetixStorage.idbSet('candles', cacheKey, merged);
    return { count: parsed.length, total: merged.length, from: merged[0].time, to: merged[merged.length - 1].time, candles: parsed };
  }

  async function computeMacroEventStats(symbol, eventTimeMs) {
    const sym = String(symbol || 'XAUUSD').toUpperCase();
    const evtSec = Math.floor(Number(eventTimeMs) / 1000);
    const m1 = await window.KinetixStorage.idbGet('candles', `${sym}_1m`) || [];
    const m5 = await window.KinetixStorage.idbGet('candles', `${sym}_5m`) || [];
    const h1 = await window.KinetixStorage.idbGet('candles', `${sym}_1h`) || [];

    const fineSeries = m1.length ? m1 : m5;
    const pre4h = fineSeries.filter(c => c.time >= evtSec - 14400 && c.time < evtSec);
    const pre15m = fineSeries.filter(c => c.time >= evtSec - 900 && c.time < evtSec);
    const post30m = fineSeries.filter(c => c.time >= evtSec && c.time <= evtSec + 1800);
    const h1Window = h1.filter(c => c.time >= evtSec - 86400 && c.time <= evtSec + 43200);

    const hasM1M5 = pre15m.length >= 2 || post30m.length >= 2;
    const summarize = (arr) => {
      if (!arr.length) return null;
      const open = arr[0].open;
      const close = arr[arr.length - 1].close;
      const high = Math.max(...arr.map(x => x.high));
      const low = Math.min(...arr.map(x => x.low));
      return {
        bars: arr.length, open, close, high, low,
        range: Number((high - low).toFixed(4)),
        netMove: Number((close - open).toFixed(4)),
        direction: close >= open ? 'UP' : 'DOWN'
      };
    };

    const sPre4h = summarize(pre4h);
    const sPre15m = summarize(pre15m);
    const sPost30m = summarize(post30m);
    const whipsaw = Boolean(sPre15m && sPost30m && sPost30m.high > sPre15m.high && sPost30m.low < sPre15m.low);

    return {
      symbol: sym,
      event_time_iso: new Date(eventTimeMs).toISOString(),
      hasM1M5,
      m1_cached_count: m1.length,
      m5_cached_count: m5.length,
      pre_4h: sPre4h,
      pre_15m_final_minutes: sPre15m,
      post_30m_release: sPost30m,
      two_sided_whipsaw_detected: whipsaw,
      h1_context: summarize(h1Window)
    };
  }

  return {
    getTfSeconds,
    isBinanceSymbol,
    setStatusListener,
    loadCandles,
    loadOlderCandles,
    subscribeLive,
    unsubscribeLive,
    parseMt5FileRaw,
    importMt5File,
    computeMacroEventStats
  };
})();
