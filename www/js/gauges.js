/**
 * Kinetix Technical Rating Engine:
 * - Instant deterministic local rating (EMA/SMA/RSI/Stoch/MACD/Pivots)
 * - Multi-Model AI Ensemble Consensus (2..N models selected by Admin -> averages Buy/Neutral/Sell %)
 */
window.KinetixGauges = (function () {
  function calcEmaVal(closes, n) {
    if (closes.length < n) return null;
    const k = 2 / (n + 1);
    let val = closes[0];
    for (let i = 1; i < closes.length; i++) val = closes[i] * k + val * (1 - k);
    return val;
  }

  function calcSmaVal(closes, n) {
    if (closes.length < n) return null;
    let sum = 0;
    for (let i = closes.length - n; i < closes.length; i++) sum += closes[i];
    return sum / n;
  }

  function calcRsiVal(closes, n = 14) {
    if (closes.length <= n) return 50;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) {
      const d = closes[i] - closes[i - 1];
      if (d > 0) g += d; else l -= d;
    }
    g /= n; l /= n;
    for (let i = n + 1; i < closes.length; i++) {
      const d = closes[i] - closes[i - 1];
      g = (g * (n - 1) + (d > 0 ? d : 0)) / n;
      l = (l * (n - 1) + (d < 0 ? -d : 0)) / n;
    }
    return l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }

  function scoreToLabel(score) {
    if (score >= 0.42) return { text: 'Mua mạnh', color: 'var(--bull)' };
    if (score >= 0.12) return { text: 'Mua', color: 'var(--bull)' };
    if (score <= -0.42) return { text: 'Bán mạnh', color: 'var(--bear)' };
    if (score <= -0.12) return { text: 'Bán', color: 'var(--bear)' };
    return { text: 'Trung lập', color: 'var(--text-secondary)' };
  }

  function computeTechnicals(candles) {
    if (!candles || candles.length < 30) return null;
    const closes = candles.map(c => c.close);
    const last = candles[candles.length - 1];
    const price = last.close;

    const maRows = [];
    let maBuy = 0, maSell = 0, maNeu = 0;
    for (const p of [10, 20, 50, 100, 200]) {
      const ema = calcEmaVal(closes, p);
      const sma = calcSmaVal(closes, p);
      for (const [label, val] of [[`EMA (${p})`, ema], [`SMA (${p})`, sma]]) {
        if (val == null) continue;
        const sig = price > val * 1.0002 ? 'Mua' : price < val * 0.9998 ? 'Bán' : 'Trung lập';
        if (sig === 'Mua') maBuy++; else if (sig === 'Bán') maSell++; else maNeu++;
        maRows.push({ name: label, value: val, signal: sig });
      }
    }

    const rsi14 = calcRsiVal(closes, 14);
    const ema12 = calcEmaVal(closes, 12) || price;
    const ema26 = calcEmaVal(closes, 26) || price;
    const macd = ema12 - ema26;
    const mom10 = closes.length > 10 ? price - closes[closes.length - 11] : 0;
    const recent14 = candles.slice(-14);
    const hi14 = Math.max(...recent14.map(c => c.high));
    const lo14 = Math.min(...recent14.map(c => c.low));
    const stochK = hi14 === lo14 ? 50 : ((price - lo14) / (hi14 - lo14)) * 100;

    const oscDefs = [
      { name: 'RSI (14)', value: rsi14, sig: rsi14 < 35 ? 'Mua' : rsi14 > 65 ? 'Bán' : 'Trung lập' },
      { name: 'Stochastic %K', value: stochK, sig: stochK < 25 ? 'Mua' : stochK > 75 ? 'Bán' : 'Trung lập' },
      { name: 'MACD (12,26)', value: macd, sig: macd > 0 ? 'Mua' : macd < 0 ? 'Bán' : 'Trung lập' },
      { name: 'Momentum (10)', value: mom10, sig: mom10 > 0 ? 'Mua' : mom10 < 0 ? 'Bán' : 'Trung lập' }
    ];
    let oscBuy = 0, oscSell = 0, oscNeu = 0;
    for (const o of oscDefs) {
      if (o.sig === 'Mua') oscBuy++; else if (o.sig === 'Bán') oscSell++; else oscNeu++;
    }

    const toPct = (b, n, s) => {
      const tot = Math.max(1, b + n + s);
      return {
        buyPct: Number(((b / tot) * 100).toFixed(1)),
        neuPct: Number(((n / tot) * 100).toFixed(1)),
        sellPct: Number(((s / tot) * 100).toFixed(1)),
        score: (b - s) / tot
      };
    };

    const maP = toPct(maBuy, maNeu, maSell);
    const oscP = toPct(oscBuy, oscNeu, oscSell);
    const sumBuy = maBuy + oscBuy, sumSell = maSell + oscSell, sumNeu = maNeu + oscNeu;
    const sumP = toPct(sumBuy, sumNeu, sumSell);

    const prev = candles[candles.length - 2] || last;
    const P = (prev.high + prev.low + prev.close) / 3;
    const pivots = {
      P, R1: 2 * P - prev.low, R2: P + (prev.high - prev.low), R3: prev.high + 2 * (P - prev.low),
      S1: 2 * P - prev.high, S2: P - (prev.high - prev.low), S3: prev.low - 2 * (prev.high - P)
    };

    return {
      summary: { title: 'Tổng kết', buy: sumBuy, neutral: sumNeu, sell: sumSell, ...sumP, ...scoreToLabel(sumP.score) },
      oscillators: { title: 'Dao động', buy: oscBuy, neutral: oscNeu, sell: oscSell, ...oscP, ...scoreToLabel(oscP.score) },
      movingAverages: { title: 'Trung bình trượt', buy: maBuy, neutral: maNeu, sell: maSell, ...maP, ...scoreToLabel(maP.score) },
      rows: [...oscDefs.map(o => ({ name: o.name, value: o.value, signal: o.sig })), ...maRows.slice(0, 6)],
      pivots
    };
  }

  function renderGaugeSvg(score) {
    const clamped = Math.max(-1, Math.min(1, score || 0));
    const deg = clamped * 76;
    return `
      <svg viewBox="0 0 180 105" style="width:154px;height:88px;display:block;margin:0 auto;">
        <path d="M 22 90 A 68 68 0 0 1 60 29" fill="none" stroke="#F23645" stroke-width="8" stroke-linecap="round"/>
        <path d="M 66 26 A 68 68 0 0 1 114 26" fill="none" stroke="#666E80" stroke-width="8" stroke-linecap="round"/>
        <path d="M 120 29 A 68 68 0 0 1 158 90" fill="none" stroke="#089981" stroke-width="8" stroke-linecap="round"/>
        <g style="transform-origin:90px 90px;transform:rotate(${deg}deg);transition:transform 460ms cubic-bezier(0.22,1,0.36,1);">
          <line x1="90" y1="90" x2="90" y2="34" stroke="#F0F3FA" stroke-width="3" stroke-linecap="round"/>
          <circle cx="90" cy="90" r="6" fill="#F0F3FA"/>
        </g>
      </svg>`;
  }

  function renderGaugeCards(list, isAiMode) {
    return list.map(g => `
      <div class="gauge-card">
        <div class="gauge-title">${g.title} ${isAiMode ? '<span class="ai-ens-badge">AI</span>' : ''}</div>
        ${renderGaugeSvg(g.score)}
        <div class="gauge-verdict" style="color:${g.color};">${g.text}</div>
        <div class="gauge-counts tabular">
          <span style="color:var(--bear);">Bán ${g.sellPct}%</span>
          <span>Trung ${g.neuPct}%</span>
          <span style="color:var(--bull);">Mua ${g.buyPct}%</span>
        </div>
      </div>
    `).join('');
  }

  function renderInto(gaugesEl, pivotsEl, candles, contextMeta = {}) {
    const data = computeTechnicals(candles);
    if (!data) {
      gaugesEl.innerHTML = `<div class="card" style="grid-column:1/-1;color:var(--text-secondary);">Chưa đủ dữ liệu nến để phân tích.</div>`;
      return;
    }

    const sym = contextMeta.symbol || 'XAUUSD';
    const tf = contextMeta.timeframe || '1h';
    window._lastGaugePayload = { symbol: sym, timeframe: tf, candles, local: data, gaugesEl };

    gaugesEl.innerHTML = `
      <div class="ai-ensemble-banner" style="grid-column:1/-1;">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:600;color:var(--text-primary);">Hội đồng AI Phân tích Đồng hồ Kỹ thuật (2–N Model)</div>
          <div id="ai-ens-status" style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">Đang hiển thị chỉ số kỹ thuật tức thì · Bấm để chạy đồng thời các Model AI Admin chọn rồi chia trung bình %</div>
        </div>
        <button id="btn-run-ai-ensemble" class="btn btn-sm btn-primary" onclick="window.KinetixGauges.runAiEnsemble()">Phân tích AI</button>
      </div>
      ${renderGaugeCards([data.summary, data.oscillators, data.movingAverages], false)}
      <div id="ai-ens-votes-box" style="grid-column:1/-1;"></div>
    `;

    if (pivotsEl) {
      const dec = (candles[candles.length - 1]?.close || 100) < 10 ? 5 : 2;
      const p = data.pivots;
      pivotsEl.innerHTML = `
        <table class="data-table tabular">
          <thead><tr><th>Mức Pivot</th><th>Giá trị</th><th>Chỉ báo</th><th>Tín hiệu</th></tr></thead>
          <tbody>
            <tr><td>R3 / R2</td><td class="mono">${p.R3.toFixed(dec)} / ${p.R2.toFixed(dec)}</td><td>${data.rows[0]?.name || ''}</td><td style="color:${data.rows[0]?.signal==='Mua'?'var(--bull)':data.rows[0]?.signal==='Bán'?'var(--bear)':'var(--text-secondary)'}">${data.rows[0]?.signal || ''}</td></tr>
            <tr><td>R1 / Pivot</td><td class="mono">${p.R1.toFixed(dec)} / ${p.P.toFixed(dec)}</td><td>${data.rows[1]?.name || ''}</td><td style="color:${data.rows[1]?.signal==='Mua'?'var(--bull)':data.rows[1]?.signal==='Bán'?'var(--bear)':'var(--text-secondary)'}">${data.rows[1]?.signal || ''}</td></tr>
            <tr><td>S1 / S2</td><td class="mono">${p.S1.toFixed(dec)} / ${p.S2.toFixed(dec)}</td><td>${data.rows[4]?.name || ''}</td><td style="color:${data.rows[4]?.signal==='Mua'?'var(--bull)':data.rows[4]?.signal==='Bán'?'var(--bear)':'var(--text-secondary)'}">${data.rows[4]?.signal || ''}</td></tr>
            <tr><td>S3</td><td class="mono">${p.S3.toFixed(dec)}</td><td>${data.rows[6]?.name || ''}</td><td style="color:${data.rows[6]?.signal==='Mua'?'var(--bull)':data.rows[6]?.signal==='Bán'?'var(--bear)':'var(--text-secondary)'}">${data.rows[6]?.signal || ''}</td></tr>
          </tbody>
        </table>`;
    }
  }

  async function runAiEnsemble() {
    const ctx = window._lastGaugePayload;
    if (!ctx) return;
    if (!window.KinetixStorage.getToken()) {
      window.KinetixApp.toast('Vui lòng đăng nhập để chạy Hội đồng Phân tích AI.');
      return window.KinetixApp.openAuthModal('welcome');
    }

    const btn = document.getElementById('btn-run-ai-ensemble');
    const st = document.getElementById('ai-ens-status');
    if (btn) { btn.disabled = true; btn.textContent = 'Đang chạy 2-N AI...'; }
    if (st) st.textContent = 'Đang gửi biểu đồ cho các Model AI phân tích song song và tính trung bình %...';

    try {
      const res = await window.KinetixStorage.api('/api/ai/technical-ensemble', {
        method: 'POST',
        body: {
          symbol: ctx.symbol,
          timeframe: ctx.timeframe,
          local_technicals: {
            summary: ctx.local.summary,
            oscillators: ctx.local.oscillators,
            movingAverages: ctx.local.movingAverages,
            pivots: ctx.local.pivots
          },
          recent_candles: ctx.candles.slice(-20)
        }
      });

      const ag = res.aggregated;
      const cards = [
        { title: 'Tổng kết', buyPct: ag.summary.buy, neuPct: ag.summary.neutral, sellPct: ag.summary.sell, score: ag.summary.score, ...scoreToLabel(ag.summary.score) },
        { title: 'Dao động', buyPct: ag.oscillators.buy, neuPct: ag.oscillators.neutral, sellPct: ag.oscillators.sell, score: ag.oscillators.score, ...scoreToLabel(ag.oscillators.score) },
        { title: 'Trung bình trượt', buyPct: ag.moving_averages.buy, neuPct: ag.moving_averages.neutral, sellPct: ag.moving_averages.sell, score: ag.moving_averages.score, ...scoreToLabel(ag.moving_averages.score) }
      ];

      ctx.gaugesEl.innerHTML = `
        <div class="ai-ensemble-banner" style="grid-column:1/-1;border-color:rgba(34,211,238,0.35);">
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:700;color:var(--promo-cyan);">Hội đồng AI (${res.models_used} Model) · Tổng % chia trung bình</div>
            <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">Tổng hợp trực tiếp từ ${res.models_used} mô hình AI cho ${ctx.symbol} (${ctx.timeframe})</div>
          </div>
          <button id="btn-run-ai-ensemble" class="btn btn-sm" onclick="window.KinetixGauges.runAiEnsemble()">Quét lại</button>
        </div>
        ${renderGaugeCards(cards, true)}
        <div class="card" style="grid-column:1/-1;margin:0;padding:12px;">
          <div style="font-size:12.5px;font-weight:600;margin-bottom:8px;color:var(--text-secondary);">Chi tiết phiếu bầu từng Model AI (chia trung bình ${res.models_used}):</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${(res.votes || []).map(v => `
              <div style="padding:8px 10px;border-radius:8px;background:var(--bg-surface-2);border:1px solid var(--border-subtle);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:12.5px;">${window.KinetixStorage.escapeHtml(v.model_name)}</strong>
                  <span class="tabular" style="font-size:12px;">
                    <span style="color:var(--bull);">Mua ${v.overall.buy}%</span> ·
                    <span style="color:var(--text-secondary);">Trung ${v.overall.neutral}%</span> ·
                    <span style="color:var(--bear);">Bán ${v.overall.sell}%</span>
                  </span>
                </div>
                ${v.reason ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${window.KinetixStorage.escapeHtml(v.reason)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
      window.KinetixApp.toast(`Hội đồng ${res.models_used} Model AI đã hoàn tất phân tích ${ctx.symbol}!`);
    } catch (err) {
      if (btn) { btn.disabled = false; btn.textContent = 'Thử lại AI'; }
      if (st) st.textContent = err.message;
      window.KinetixApp.toast(err.message);
    }
  }

  return { computeTechnicals, renderInto, runAiEnsemble };
})();
