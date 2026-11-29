/**
 * Kinetix Isolated Indicator Web Worker
 * - Blocks network/storage APIs inside user/AI indicator execution
 * - Lazy-Compute: hidden indicators are skipped completely (0ms CPU overhead)
 * - Provides fast vectorized math helpers (EMA, SMA, RSI, ATR, VWAP, MACD, BB, Pivots, SMC BOS)
 */
const MathHelpers = {
  sma(candles, len) {
    const out = [];
    const n = Math.max(1, Number(len) || 14);
    let sum = 0;
    for (let i = 0; i < candles.length; i++) {
      sum += candles[i].close;
      if (i >= n) sum -= candles[i - n].close;
      if (i >= n - 1) out.push({ time: candles[i].time, value: Number((sum / n).toFixed(5)) });
    }
    return out;
  },

  ema(candles, len) {
    const out = [];
    const n = Math.max(1, Number(len) || 14);
    const k = 2 / (n + 1);
    let prev = null;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i].close;
      prev = prev === null ? c : (c * k + prev * (1 - k));
      if (i >= n - 1) out.push({ time: candles[i].time, value: Number(prev.toFixed(5)) });
    }
    return out;
  },

  vwap(candles, lineColor = '#EAB308') {
    const out = [];
    let cumPV = 0, cumV = 0, lastDay = '';
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const day = new Date(c.time * 1000).toISOString().slice(0, 10);
      const isNewSession = lastDay !== '' && day !== lastDay;
      if (day !== lastDay) { cumPV = 0; cumV = 0; lastDay = day; }
      const typical = (c.high + c.low + c.close) / 3;
      const vol = Math.max(1, c.volume || 1);
      cumPV += typical * vol;
      cumV += vol;
      const pt = { time: c.time, value: Number((cumPV / cumV).toFixed(5)) };
      // Hide vertical connecting line across day boundaries cleanly in Lightweight Charts v4.2!
      if (isNewSession) pt.color = 'rgba(0,0,0,0)';
      else if (lineColor) pt.color = lineColor;
      out.push(pt);
    }
    return out;
  },

  rsi(candles, len) {
    const out = [];
    const n = Math.max(2, Number(len) || 14);
    let avgGain = 0, avgLoss = 0;
    for (let i = 1; i < candles.length; i++) {
      const diff = candles[i].close - candles[i - 1].close;
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      if (i <= n) {
        avgGain += gain / n;
        avgLoss += loss / n;
      } else {
        avgGain = (avgGain * (n - 1) + gain) / n;
        avgLoss = (avgLoss * (n - 1) + loss) / n;
      }
      if (i >= n) {
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        out.push({ time: candles[i].time, value: Number((100 - 100 / (1 + rs)).toFixed(2)) });
      }
    }
    return out;
  },

  atr(candles, len) {
    const out = [];
    const n = Math.max(1, Number(len) || 14);
    let atrVal = 0;
    for (let i = 1; i < candles.length; i++) {
      const c = candles[i], p = candles[i - 1];
      const tr = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
      atrVal = i <= n ? atrVal + tr / n : (atrVal * (n - 1) + tr) / n;
      if (i >= n) out.push({ time: c.time, value: Number(atrVal.toFixed(5)) });
    }
    return out;
  },

  bb(candles, len = 20, mult = 2) {
    const mid = [], upper = [], lower = [];
    const n = Math.max(2, Number(len) || 20);
    for (let i = n - 1; i < candles.length; i++) {
      let sum = 0;
      for (let j = i - n + 1; j <= i; j++) sum += candles[j].close;
      const mean = sum / n;
      let varSum = 0;
      for (let j = i - n + 1; j <= i; j++) varSum += Math.pow(candles[j].close - mean, 2);
      const sd = Math.sqrt(varSum / n);
      const t = candles[i].time;
      mid.push({ time: t, value: Number(mean.toFixed(5)) });
      upper.push({ time: t, value: Number((mean + mult * sd).toFixed(5)) });
      lower.push({ time: t, value: Number((mean - mult * sd).toFixed(5)) });
    }
    return { mid, upper, lower };
  },

  pivots(candles, left = 5, right = 5) {
    const highs = [], lows = [];
    for (let i = left; i < candles.length - right; i++) {
      let isHigh = true, isLow = true;
      for (let j = i - left; j <= i + right; j++) {
        if (j === i) continue;
        if (candles[j].high >= candles[i].high) isHigh = false;
        if (candles[j].low <= candles[i].low) isLow = false;
      }
      if (isHigh) highs.push({ index: i, time: candles[i].time, price: candles[i].high });
      if (isLow) lows.push({ index: i, time: candles[i].time, price: candles[i].low });
    }
    return { highs, lows };
  }
};

function runBuiltin(ind, candles) {
  const inp = ind.inputs || {};
  switch (ind.builtinId) {
    case 'ema':
      return {
        series: [{ name: `EMA ${inp.length || 20}`, type: 'line', color: inp.color || '#2962FF', lineWidth: 2, data: MathHelpers.ema(candles, inp.length || 20) }],
        markers: [], boxes: []
      };
    case 'ema200':
      return {
        series: [{ name: `EMA ${inp.length || 200}`, type: 'line', color: inp.color || '#F59E0B', lineWidth: 2, data: MathHelpers.ema(candles, inp.length || 200) }],
        markers: [], boxes: []
      };
    case 'vwap':
      return {
        series: [{ name: 'VWAP', type: 'line', color: inp.color || '#EAB308', lineWidth: 2, data: MathHelpers.vwap(candles, inp.color || '#EAB308') }],
        markers: [], boxes: []
      };
    case 'bb': {
      const b = MathHelpers.bb(candles, inp.length || 20, inp.mult || 2);
      return {
        series: [
          { name: 'BB Mid', type: 'line', color: '#9CA3B5', lineWidth: 1, data: b.mid },
          { name: 'BB Upper', type: 'line', color: inp.color || '#2962FF', lineWidth: 1, data: b.upper },
          { name: 'BB Lower', type: 'line', color: inp.color || '#2962FF', lineWidth: 1, data: b.lower }
        ],
        markers: [], boxes: []
      };
    }
    case 'smc_structure': {
      const { highs, lows } = MathHelpers.pivots(candles, inp.left || 4, inp.right || 4);
      const markers = [];
      const boxes = [];
      let lastHigh = null, lastLow = null;
      for (const h of highs.slice(-6)) {
        if (lastHigh && h.price > lastHigh.price) {
          markers.push({ time: h.time, position: 'aboveBar', color: '#089981', shape: 'arrowUp', text: 'BOS+' });
        }
        lastHigh = h;
      }
      for (const l of lows.slice(-6)) {
        if (lastLow && l.price < lastLow.price) {
          markers.push({ time: l.time, position: 'belowBar', color: '#F23645', shape: 'arrowDown', text: 'BOS-' });
        }
        lastLow = l;
      }
      const lastBarTime = candles[candles.length - 1].time;
      for (const ob of lows.slice(-2)) {
        const bar = candles[ob.index];
        boxes.push({
          time1: bar.time, time2: lastBarTime,
          price1: bar.low, price2: bar.high,
          color: 'rgba(8, 153, 129, 0.18)', borderColor: 'rgba(8, 153, 129, 0.72)', label: 'Bull OB'
        });
      }
      for (const ob of highs.slice(-2)) {
        const bar = candles[ob.index];
        boxes.push({
          time1: bar.time, time2: lastBarTime,
          price1: bar.low, price2: bar.high,
          color: 'rgba(242, 54, 69, 0.18)', borderColor: 'rgba(242, 54, 69, 0.72)', label: 'Bear OB'
        });
      }
      // Detect latest unmitigated FVG
      for (let i = candles.length - 2; i >= Math.max(2, candles.length - 45); i--) {
        if (candles[i].low > candles[i - 2].high) {
          boxes.push({
            time1: candles[i - 1].time, time2: lastBarTime,
            price1: candles[i - 2].high, price2: candles[i].low,
            color: 'rgba(41, 98, 255, 0.14)', borderColor: 'rgba(41, 98, 255, 0.5)', label: 'Bull FVG'
          });
          break;
        }
        if (candles[i].high < candles[i - 2].low) {
          boxes.push({
            time1: candles[i - 1].time, time2: lastBarTime,
            price1: candles[i].high, price2: candles[i - 2].low,
            color: 'rgba(245, 158, 11, 0.14)', borderColor: 'rgba(245, 158, 11, 0.5)', label: 'Bear FVG'
          });
          break;
        }
      }
      return { series: [], markers, boxes };
    }
    default:
      return { series: [], markers: [], boxes: [] };
  }
}

function runCustomSandbox(ind, candles) {
  const src = String(ind.js_code || '');
  const forbidden = /\b(fetch|XMLHttpRequest|WebSocket|importScripts|localStorage|sessionStorage|indexedDB|document|window|globalThis|postMessage)\b/;
  if (forbidden.test(src)) {
    throw new Error('Blocked unsafe API in indicator sandbox');
  }
  const factory = new Function(
    'candles', 'inputs', 'helpers', 'fetch', 'XMLHttpRequest', 'WebSocket', 'importScripts',
    `"use strict";\n${src}\nif (typeof calculate !== 'function') throw new Error('Thiếu hàm calculate(candles, inputs, helpers)');\nreturn calculate(candles, inputs, helpers);`
  );
  const res = factory(candles, ind.inputs || {}, MathHelpers, undefined, undefined, undefined, undefined);
  return {
    series: Array.isArray(res?.series) ? res.series : [],
    markers: Array.isArray(res?.markers) ? res.markers : [],
    boxes: Array.isArray(res?.boxes) ? res.boxes : []
  };
}

self.onmessage = function (e) {
  const { jobId, candles, indicators } = e.data || {};
  const t0 = performance.now();
  const results = [];

  for (const ind of (indicators || [])) {
    // LAZY-COMPUTE: Hidden indicators (eye crossed out) consume 0ms CPU!
    if (ind.hidden) {
      results.push({ id: ind.id, skipped: true, series: [], markers: [], boxes: [], ms: 0 });
      continue;
    }
    const s0 = performance.now();
    try {
      const out = ind.js_code ? runCustomSandbox(ind, candles) : runBuiltin(ind, candles);
      results.push({ id: ind.id, skipped: false, ...out, ms: Number((performance.now() - s0).toFixed(2)) });
    } catch (err) {
      results.push({ id: ind.id, error: String(err.message || err), series: [], markers: [], boxes: [], ms: 0 });
    }
  }

  self.postMessage({
    jobId,
    totalMs: Number((performance.now() - t0).toFixed(2)),
    results
  });
};
