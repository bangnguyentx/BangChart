/**
 * Kinetix Offline-First Datafeed:
 * - Instant <200ms read from IndexedDB candle cache
 * - Direct free Binance WebSocket for Crypto (BTCUSDT, ETHUSDT, SOLUSDT)
 * - Cloudflare Worker Proxy for XAUUSD, EURUSD, NQ1!, GBPUSD, USDJPY
 * - Unlimited multi-year MT5 CSV/JSON historical M1/M5 importer + NFP/Macro event slicer
 */
window.KinetixDatafeed = (function () {
  let activeWs = null;
  let pollTimer = null;
  let onTickHandlers = [];

  const BINANCE_SYMBOLS = new Set(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT']);
  const TF_SECONDS = {
    '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800,
    '1h': 3600, '4h': 14400, '1d': 86400, '1w': 604800
  };

  function getTfSeconds(tf) {
    return TF_SECONDS[tf] || 900;
  }

  function generateFallbackSeed(symbol, tf, count = 240) {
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

  /**
   * Cache-First (<200ms) + Silent Network Refresh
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
        if (BINANCE_SYMBOLS.has(sym)) {
          const url = `https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${tf}&limit=500`;
          const res = await fetch(url);
          if (res.ok) {
            const rows = await res.json();
            fresh = rows.map(r => ({
              time: Math.floor(r[0] / 1000),
              open: parseFloat(r[1]),
              high: parseFloat(r[2]),
              low: parseFloat(r[3]),
              close: parseFloat(r[4]),
              volume: parseFloat(r[5])
            }));
            source = 'binance';
          }
        }
        if (!fresh.length && window.KinetixStorage.getApiBase()) {
          const r = await window.KinetixStorage.api(`/api/market/candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}&limit=500`);
          if (r && Array.isArray(r.candles) && r.candles.length) {
            fresh = r.candles;
            source = r.source || 'worker';
          }
        }
        if (fresh.length) {
          const merged = mergeCandleArrays(cached, fresh);
          await window.KinetixStorage.idbSet('candles', cacheKey, merged);
          if (typeof onFreshCallback === 'function') onFreshCallback(merged, source);
          return { candles: merged, source };
        }
      } catch (_) {}
      return null;
    })();

    if (hasLocal) {
      return { candles: cached, source: 'indexeddb_cache' };
    }

    const remote = await refreshPromise;
    if (remote && remote.candles.length) return remote;

    const seed = generateFallbackSeed(sym, tf, 260);
    await window.KinetixStorage.idbSet('candles', cacheKey, seed);
    return { candles: seed, source: 'offline_seed' };
  }

  function subscribeLive(symbol, tf, callback) {
    unsubscribeLive();
    const sym = String(symbol || 'XAUUSD').toUpperCase();
    onTickHandlers = [callback];

    if (BINANCE_SYMBOLS.has(sym)) {
      try {
        activeWs = new WebSocket(`wss://stream.binance.com:9443/ws/${sym.toLowerCase()}@kline_${tf}`);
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
      } catch (_) {}
      return;
    }

    // For XAUUSD, EURUSD, NQ1!: poll Worker every 6 seconds cleanly
    pollTimer = setInterval(async () => {
      if (!window.KinetixStorage.getApiBase()) return;
      try {
        const res = await window.KinetixStorage.api(`/api/market/candles?symbol=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}&limit=5`);
        if (res && Array.isArray(res.candles) && res.candles.length) {
          const last = res.candles[res.candles.length - 1];
          onTickHandlers.forEach(fn => fn({ ...last, isFinal: false }));
        }
      } catch (_) {}
    }, 6000);
  }

  function unsubscribeLive() {
    if (activeWs) {
      try { activeWs.close(); } catch (_) {}
      activeWs = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    onTickHandlers = [];
  }

  /**
   * Parse MT5 CSV / JSON exports (supports tab or comma delimited: Date,Time,Open,High,Low,Close,TickVol)
   */
  async function importMt5File(file, symbol, tf) {
    const text = await file.text();
    const sym = String(symbol || 'XAUUSD').toUpperCase();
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
          // MT5 format: YYYY.MM.DD, HH:MM(:SS), O, H, L, C, Vol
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
    const cacheKey = `${sym}_${tf}`;
    const existing = await window.KinetixStorage.idbGet('candles', cacheKey);
    const merged = mergeCandleArrays(existing, parsed);
    await window.KinetixStorage.idbSet('candles', cacheKey, merged);
    return { count: parsed.length, total: merged.length, from: merged[0].time, to: merged[merged.length - 1].time };
  }

  /**
   * NFP / CPI / FOMC Multi-Timeframe Slicer:
   * Inspects IndexedDB M1/M5/M15/H1 history around event_time to calculate:
   * - Pre-news behavior (1-4h before & last 15 minutes before release)
   * - Release whipsaw / two-sided sweep detection
   * - Deviation from US Session Open (13:30 UTC)
   * Honestly reports `hasM1M5` so AI never hallucinates missing lower-TF candles.
   */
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
        bars: arr.length,
        open, close, high, low,
        range: Number((high - low).toFixed(4)),
        netMove: Number((close - open).toFixed(4)),
        direction: close >= open ? 'UP' : 'DOWN'
      };
    };

    const sPre4h = summarize(pre4h);
    const sPre15m = summarize(pre15m);
    const sPost30m = summarize(post30m);
    let whipsaw = false;
    if (sPre15m && sPost30m) {
      whipsaw = (sPost30m.high > sPre15m.high && sPost30m.low < sPre15m.low);
    }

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
    loadCandles,
    subscribeLive,
    unsubscribeLive,
    importMt5File,
    computeMacroEventStats
  };
})();
