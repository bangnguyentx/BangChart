/**
 * Kinetix Chart Engine (Lightweight Charts + Isolated Web Worker + Lazy-Compute + Countdown + AI Draw Bridge)
 */
window.KinetixChart = (function () {
  let chart = null;
  let mainSeries = null;
  let volumeSeries = null;
  let indicatorSeriesMap = new Map();
  let currentSymbol = 'XAUUSD';
  let currentTf = '15m';
  let chartType = 'candlestick'; // candlestick | heikin_ashi | area | line
  let allCandles = [];
  let visibleCandles = [];
  let activeIndicators = [
    { id: 'ind_ema20', builtinId: 'ema', name: 'EMA 20', hidden: false, inputs: { length: 20, color: '#2962FF' }, schema: [{ key: 'length', label: 'Độ dài', type: 'int', default: 20 }, { key: 'color', label: 'Màu đường', type: 'color', default: '#2962FF' }] },
    { id: 'ind_vwap', builtinId: 'vwap', name: 'VWAP', hidden: false, inputs: { color: '#EAB308' }, schema: [{ key: 'color', label: 'Màu VWAP', type: 'color', default: '#EAB308' }] },
    { id: 'ind_smc', builtinId: 'smc_structure', name: 'SMC BOS & OB', hidden: true, inputs: { left: 4, right: 4 }, schema: [{ key: 'left', label: 'Pivot Trái', type: 'int', default: 4 }, { key: 'right', label: 'Pivot Phải', type: 'int', default: 4 }] }
  ];
  let indicatorBoxes = [];
  let aiDrawBoxes = [];
  let worker = null;
  let jobCounter = 0;
  let countdownTimer = null;

  function init() {
    const container = document.getElementById('chart-container');
    if (!container || chart) return;

    if (!window.LightweightCharts) {
      container.innerHTML = '<div style="padding:24px;color:var(--text-secondary);">Không tải được thư viện Lightweight Charts. Kiểm tra kết nối mạng.</div>';
      return;
    }

    chart = window.LightweightCharts.createChart(container, {
      layout: {
        background: { type: 'solid', color: '#000000' },
        textColor: '#9CA3B5',
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, sans-serif',
        fontSize: 11
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' }
      },
      crosshair: {
        mode: window.LightweightCharts.CrosshairMode.Normal,
        vertLine: { color: 'rgba(255,255,255,0.28)', labelBackgroundColor: '#1C202B' },
        horzLine: { color: 'rgba(255,255,255,0.28)', labelBackgroundColor: '#1C202B' }
      },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)' },
      timeScale: {
        borderColor: 'rgba(255,255,255,0.08)',
        timeVisible: true,
        secondsVisible: false
      },
      handleScroll: { vertTouchDrag: true },
      handleScale: { axisPressedMouseMove: true, pinch: true }
    });

    createMainSeries();

    volumeSeries = chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
      color: 'rgba(41, 98, 255, 0.28)'
    });
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

    chart.subscribeCrosshairMove((param) => {
      if (param && param.seriesData && mainSeries) {
        const d = param.seriesData.get(mainSeries);
        if (d) updateOhlcReadout(d);
      }
      if (window.KinetixDrawings) window.KinetixDrawings.render();
    });

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      if (window.KinetixDrawings) window.KinetixDrawings.render();
    });

    const ro = new ResizeObserver(() => {
      if (!chart || !container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        chart.applyOptions({ width: rect.width, height: rect.height });
        if (window.KinetixDrawings) window.KinetixDrawings.resize();
      }
    });
    ro.observe(container);

    startCountdownClock();
    spawnWorker();
  }

  function createMainSeries() {
    if (!chart) return;
    if (mainSeries) {
      try { chart.removeSeries(mainSeries); } catch (_) {}
      mainSeries = null;
    }
    if (chartType === 'area') {
      mainSeries = chart.addAreaSeries({
        lineColor: '#2962FF', topColor: 'rgba(41,98,255,0.32)', bottomColor: 'rgba(41,98,255,0.02)', lineWidth: 2
      });
    } else if (chartType === 'line') {
      mainSeries = chart.addLineSeries({ color: '#2962FF', lineWidth: 2 });
    } else if (chartType === 'baseline') {
      mainSeries = chart.addBaselineSeries({
        topLineColor: '#089981', topFillColor1: 'rgba(8,153,129,0.28)', topFillColor2: 'rgba(8,153,129,0.02)',
        bottomLineColor: '#F23645', bottomFillColor1: 'rgba(242,54,69,0.02)', bottomFillColor2: 'rgba(242,54,69,0.28)'
      });
    } else if (chartType === 'bar') {
      mainSeries = chart.addBarSeries({ upColor: '#089981', downColor: '#F23645' });
    } else if (chartType === 'hollow') {
      mainSeries = chart.addCandlestickSeries({
        upColor: '#000000', downColor: '#F23645',
        borderUpColor: '#089981', borderDownColor: '#F23645',
        wickUpColor: '#089981', wickDownColor: '#F23645'
      });
    } else {
      mainSeries = chart.addCandlestickSeries({
        upColor: '#089981', downColor: '#F23645',
        borderUpColor: '#089981', borderDownColor: '#F23645',
        wickUpColor: '#089981', wickDownColor: '#F23645'
      });
    }
  }

  function toHeikinAshi(candles) {
    const ha = [];
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const haClose = (c.open + c.high + c.low + c.close) / 4;
      const haOpen = i === 0 ? (c.open + c.close) / 2 : (ha[i - 1].open + ha[i - 1].close) / 2;
      const haHigh = Math.max(c.high, haOpen, haClose);
      const haLow = Math.min(c.low, haOpen, haClose);
      ha.push({ time: c.time, open: haOpen, high: haHigh, low: haLow, close: haClose, volume: c.volume });
    }
    return ha;
  }

  function spawnWorker() {
    if (worker) {
      try { worker.terminate(); } catch (_) {}
    }
    try {
      worker = new Worker('./js/indicator-worker.js');
    } catch (_) {
      worker = null;
    }
  }

  function renderMainData(candles) {
    visibleCandles = candles || [];
    if (!mainSeries || !visibleCandles.length) return;
    const data = chartType === 'heikin_ashi' ? toHeikinAshi(visibleCandles) : visibleCandles;
    if (chartType === 'area' || chartType === 'line' || chartType === 'baseline') {
      mainSeries.setData(data.map(c => ({ time: c.time, value: c.close })));
    } else {
      mainSeries.setData(data.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    }
    if (volumeSeries) {
      volumeSeries.setData(visibleCandles.map(c => ({
        time: c.time,
        value: c.volume || 0,
        color: c.close >= c.open ? 'rgba(8, 153, 129, 0.25)' : 'rgba(242, 54, 69, 0.25)'
      })));
    }
    updateOhlcReadout(visibleCandles[visibleCandles.length - 1]);
    recomputeIndicators();
    if (window.KinetixDrawings) window.KinetixDrawings.render();
  }

  async function loadSymbol(symbol, tf) {
    init();
    currentSymbol = String(symbol || currentSymbol).toUpperCase();
    currentTf = String(tf || currentTf);
    const symEl = document.getElementById('ohlc-sym');
    if (symEl) symEl.textContent = `${currentSymbol} · ${currentTf}`;
    const headLogo = document.getElementById('chart-head-logo');
    if (headLogo && window.KinetixUI) headLogo.innerHTML = window.KinetixUI.getAssetLogoHtml(currentSymbol, 24);
    applyChartPreferences();
    document.getElementById('chart-sym-btn-label').textContent = currentSymbol;
    document.getElementById('chart-tf-btn-label').textContent = currentTf;
    const vqSym = document.getElementById('vq-ctx-sym');
    if (vqSym) vqSym.textContent = `${currentSymbol} · ${currentTf}`;
    const vqLogo = document.getElementById('vq-ctx-logo');
    if (vqLogo && window.KinetixUI) vqLogo.innerHTML = window.KinetixUI.getAssetLogoHtml(currentSymbol, 18);

    const loaded = await window.KinetixDatafeed.loadCandles(currentSymbol, currentTf, (fresh) => {
      if (window.KinetixReplay && window.KinetixReplay.isActive()) return;
      allCandles = fresh;
      renderMainData(allCandles);
    });
    allCandles = loaded.candles || [];
    renderMainData(allCandles);
    if (chart) chart.timeScale().fitContent();

    window.KinetixDatafeed.subscribeLive(currentSymbol, currentTf, (bar) => {
      if (window.KinetixReplay && window.KinetixReplay.isActive()) return;
      if (!allCandles.length) return;
      const last = allCandles[allCandles.length - 1];
      if (bar.time === last.time) {
        allCandles[allCandles.length - 1] = bar;
      } else if (bar.time > last.time) {
        allCandles.push(bar);
      }
      visibleCandles = allCandles;
      if (mainSeries) {
        if (chartType === 'area' || chartType === 'line') mainSeries.update({ time: bar.time, value: bar.close });
        else if (chartType === 'candlestick') mainSeries.update({ time: bar.time, open: bar.open, high: bar.high, low: bar.low, close: bar.close });
        else renderMainData(allCandles);
      }
      updateOhlcReadout(bar);
      if (window.KinetixReplay) window.KinetixReplay.onLivePrice(bar.close);
      if (window.KinetixAI) window.KinetixAI.onLiveBar(currentSymbol, currentTf, bar, allCandles);
      if (window.KinetixApp) window.KinetixApp.checkLocalAlerts(currentSymbol, bar.close);
    });

    if (window.KinetixDrawings) await window.KinetixDrawings.loadForSymbol(currentSymbol, currentTf);
  }

  function setChartType(type) {
    chartType = type;
    createMainSeries();
    renderMainData(visibleCandles);
  }

  function updateOhlcReadout(bar) {
    if (!bar) return;
    const el = document.getElementById('ohlc-vals');
    if (!el) return;
    const dec = (bar.close ?? bar.value ?? 100) < 10 ? 5 : 2;
    if (bar.open !== undefined) {
      const col = bar.close >= bar.open ? 'var(--bull)' : 'var(--bear)';
      el.innerHTML = `O <span style="color:${col}">${bar.open.toFixed(dec)}</span> H <span style="color:${col}">${bar.high.toFixed(dec)}</span> L <span style="color:${col}">${bar.low.toFixed(dec)}</span> C <span style="color:${col}">${bar.close.toFixed(dec)}</span>`;
    } else if (bar.value !== undefined) {
      el.textContent = `C ${bar.value.toFixed(dec)}`;
    }
  }

  function recomputeIndicators() {
    renderLegend();
    if (!visibleCandles.length || !chart) return;
    // Clear existing indicator series
    for (const sList of indicatorSeriesMap.values()) {
      for (const s of sList) {
        try { chart.removeSeries(s); } catch (_) {}
      }
    }
    indicatorSeriesMap.clear();
    indicatorBoxes = [];
    if (mainSeries) mainSeries.setMarkers([]);

    const runnable = activeIndicators.filter(i => !i.hidden);
    if (!runnable.length) {
      if (window.KinetixDrawings) window.KinetixDrawings.render();
      return;
    }

    if (!worker) spawnWorker();
    if (!worker) return;

    const myJob = ++jobCounter;
    // 1.5s Watchdog against infinite loops in user/AI scripts
    const watchdog = setTimeout(() => {
      if (myJob === jobCounter) {
        spawnWorker();
        if (window.KinetixApp) window.KinetixApp.toast('Đã ngắt chỉ báo vượt quá 1.5 giây để bảo vệ tốc độ chart.');
      }
    }, 1500);

    worker.onmessage = (e) => {
      if (e.data.jobId !== myJob) return;
      clearTimeout(watchdog);
      const allMarkers = [];
      for (const res of (e.data.results || [])) {
        if (res.skipped) continue;
        if (res.error) {
          if (window.KinetixApp) window.KinetixApp.toast(`Lỗi chỉ báo: ${res.error}`);
          continue;
        }
        const created = [];
        for (const sDef of (res.series || [])) {
          if (!Array.isArray(sDef.data) || !sDef.data.length) continue;
          const line = chart.addLineSeries({
            color: sDef.color || '#2962FF',
            lineWidth: sDef.lineWidth || 2,
            priceLineVisible: false,
            lastValueVisible: false
          });
          line.setData(sDef.data);
          created.push(line);
        }
        indicatorSeriesMap.set(res.id, created);
        if (Array.isArray(res.markers)) allMarkers.push(...res.markers);
        if (Array.isArray(res.boxes)) indicatorBoxes.push(...res.boxes);
      }
      if (mainSeries && allMarkers.length) {
        allMarkers.sort((a, b) => a.time - b.time);
        mainSeries.setMarkers(allMarkers);
      }
      if (window.KinetixDrawings) window.KinetixDrawings.render();
    };

    worker.postMessage({
      jobId: myJob,
      candles: visibleCandles,
      indicators: activeIndicators
    });
  }

  function renderLegend() {
    const cnt = document.getElementById('ind-collapse-count');
    if (cnt) cnt.textContent = String(activeIndicators.length);
    const stack = document.getElementById('ind-legend-stack');
    if (!stack) return;
    stack.innerHTML = activeIndicators.map((ind) => `
      <div class="ind-pill ${ind.hidden ? 'is-hidden' : ''}">
        <span style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${window.KinetixStorage.escapeHtml(ind.name)}</span>
        <button onclick="window.KinetixChart.toggleIndicatorEye('${ind.id}')" title="${ind.hidden ? 'Hiện (tính lại)' : 'Ẩn (Lazy-Compute 0% CPU)'}">
          <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24">${ind.hidden
            ? '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>'
            : '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'}</svg>
        </button>
        <button onclick="window.KinetixChart.openIndicatorSettings('${ind.id}')" title="Cài đặt Inputs/Style">
          <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
        </button>
        <button onclick="window.KinetixChart.removeIndicator('${ind.id}')" title="Xóa chỉ báo">
          <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
    `).join('');
  }

  function addIndicator(def) {
    const maxAllowed = window.KinetixApp ? window.KinetixApp.getFeature('max_indicators', 10) : 10;
    if (activeIndicators.length >= maxAllowed) {
      if (window.KinetixApp) window.KinetixApp.toast(`Gói hiện tại giới hạn tối đa ${maxAllowed} chỉ báo trên biểu đồ.`);
      return false;
    }
    const id = def.id || ('ind_' + Date.now().toString(36));
    const inputs = {};
    for (const s of (def.schema || [])) inputs[s.key] = s.default;
    activeIndicators.push({
      id,
      builtinId: def.builtinId || null,
      name: def.name || 'Custom Indicator',
      js_code: def.js_code || null,
      hidden: false,
      schema: def.schema || [],
      inputs: { ...inputs, ...(def.inputs || {}) }
    });
    recomputeIndicators();
    return true;
  }

  function toggleIndicatorEye(id) {
    const item = activeIndicators.find(i => i.id === id);
    if (!item) return;
    item.hidden = !item.hidden;
    recomputeIndicators();
  }

  function removeIndicator(id) {
    activeIndicators = activeIndicators.filter(i => i.id !== id);
    recomputeIndicators();
  }

  function openIndicatorSettings(id) {
    const ind = activeIndicators.find(i => i.id === id);
    if (!ind || !window.KinetixApp) return;
    const schema = ind.schema && ind.schema.length ? ind.schema : Object.keys(ind.inputs || {}).map(k => ({
      key: k, label: k, type: typeof ind.inputs[k] === 'boolean' ? 'bool' : (String(ind.inputs[k]).startsWith('#') ? 'color' : 'float'), default: ind.inputs[k]
    }));

    const fieldsHtml = schema.map(s => {
      const val = ind.inputs[s.key] ?? s.default;
      if (s.type === 'bool') {
        return `<div class="switch-row"><span>${window.KinetixStorage.escapeHtml(s.label)}</span><input type="checkbox" data-ind-key="${s.key}" ${val ? 'checked' : ''}></div>`;
      }
      if (s.type === 'color') {
        return `<div class="field"><label>${window.KinetixStorage.escapeHtml(s.label)}</label><input type="color" class="input" style="height:40px;padding:4px;" data-ind-key="${s.key}" value="${val || '#2962FF'}"></div>`;
      }
      return `<div class="field"><label>${window.KinetixStorage.escapeHtml(s.label)}</label><input type="number" step="${s.type === 'int' ? '1' : '0.1'}" class="input" data-ind-key="${s.key}" value="${val}"></div>`;
    }).join('');

    window.KinetixApp.openSheet(`Cài đặt: ${ind.name}`, `
      <div id="ind-settings-form">${fieldsHtml || '<p style="color:var(--text-secondary);">Chỉ báo này không có tham số tùy chỉnh.</p>'}</div>
      <button class="btn btn-primary" style="width:100%;margin-top:12px;" onclick="window.KinetixChart.saveIndicatorSettings('${ind.id}')">Áp dụng lên biểu đồ</button>
    `);
  }

  function saveIndicatorSettings(id) {
    const ind = activeIndicators.find(i => i.id === id);
    if (!ind) return;
    const inputs = document.querySelectorAll('#ind-settings-form [data-ind-key]');
    inputs.forEach(el => {
      const key = el.dataset.indKey;
      if (el.type === 'checkbox') ind.inputs[key] = el.checked;
      else if (el.type === 'number') ind.inputs[key] = parseFloat(el.value);
      else ind.inputs[key] = el.value;
    });
    recomputeIndicators();
    window.KinetixApp.closeSheet();
    window.KinetixApp.toast(`Đã cập nhật ${ind.name}`);
  }

  function applyAiDrawCommands(commands) {
    if (!Array.isArray(commands) || !commands.length) return;
    const lastT = visibleCandles.length ? visibleCandles[visibleCandles.length - 1].time : Math.floor(Date.now() / 1000);
    const firstT = visibleCandles.length > 20 ? visibleCandles[visibleCandles.length - 20].time : lastT - 3600;
    for (const cmd of commands) {
      aiDrawBoxes.push({
        tool: cmd.tool || 'box',
        time1: cmd.time1 || firstT,
        time2: cmd.time2 || lastT,
        price1: Number(cmd.price1 || 0),
        price2: Number(cmd.price2 || cmd.price1 || 0),
        color: cmd.color || 'rgba(41, 98, 255, 0.25)',
        label: cmd.label || 'AI Zone'
      });
    }
    if (window.KinetixDrawings) window.KinetixDrawings.render();
  }

  function clearAiDrawings() {
    aiDrawBoxes = [];
    if (window.KinetixDrawings) window.KinetixDrawings.render();
  }

  function startCountdownClock() {
    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = setInterval(() => {
      const el = document.getElementById('candle-countdown');
      if (!el) return;
      const step = window.KinetixDatafeed.getTfSeconds(currentTf);
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = step - (nowSec % step);
      const hrs = Math.floor(rem / 3600);
      const mins = Math.floor((rem % 3600) / 60);
      const secs = rem % 60;
      el.textContent = hrs > 0
        ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }, 1000);
  }

  function getChartContextForAI() {
    const tail = visibleCandles.slice(-30);
    const last = tail[tail.length - 1] || null;
    const tech = window.KinetixGauges ? window.KinetixGauges.computeTechnicals(visibleCandles) : null;
    return {
      symbol: currentSymbol,
      timeframe: currentTf,
      last_candle: last,
      recent_high: tail.length ? Math.max(...tail.map(c => c.high)) : null,
      recent_low: tail.length ? Math.min(...tail.map(c => c.low)) : null,
      active_indicators: activeIndicators.map(i => ({ name: i.name, hidden: i.hidden })),
      technical_summary: tech ? tech.summary : null,
      pivots: tech ? tech.pivots : null,
      last_15_bars: tail.slice(-15)
    };
  }

  function takeSnapshotDataUrl() {
    if (!chart) return null;
    try {
      const baseCanvas = chart.takeScreenshot();
      const overlay = document.getElementById('drawing-canvas');
      const out = document.createElement('canvas');
      out.width = baseCanvas.width;
      out.height = baseCanvas.height;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(baseCanvas, 0, 0);
      if (overlay) ctx.drawImage(overlay, 0, 0, out.width, out.height);
      return out.toDataURL('image/webp', 0.78);
    } catch (_) {
      return null;
    }
  }

  function applyChartPreferences() {
    if (!chart) return;
    const useLog = localStorage.getItem('kinetix_pref_log_scale') === '1';
    const isCharcoal = localStorage.getItem('kinetix_pref_theme') === 'charcoal';
    chart.applyOptions({
      layout: { background: { type: 'solid', color: isCharcoal ? '#0E1117' : '#000000' } },
      rightPriceScale: { mode: useLog ? 1 : 0, borderColor: 'rgba(255,255,255,0.08)' }
    });
  }

  let compareSeries = null;
  let legendExpanded = false;

  function toggleLegendCollapse() {
    legendExpanded = !legendExpanded;
    document.getElementById('ind-legend-stack')?.classList.toggle('hidden', !legendExpanded);
    const caret = document.getElementById('ind-collapse-caret');
    if (caret) caret.textContent = legendExpanded ? '▴' : '▾';
  }

  function toggleAutoScale() {
    if (!chart) return;
    chart.timeScale().fitContent();
    document.getElementById('btn-scale-auto')?.classList.add('active');
    if (window.KinetixApp) window.KinetixApp.toast('Đã căn tự động khung biểu đồ (Auto).');
  }

  function toggleLogScale() {
    const next = localStorage.getItem('kinetix_pref_log_scale') !== '1';
    localStorage.setItem('kinetix_pref_log_scale', next ? '1' : '0');
    document.getElementById('btn-scale-log')?.classList.toggle('active', next);
    applyChartPreferences();
    if (window.KinetixApp) window.KinetixApp.toast(next ? 'Đã bật Thang Logarit (L).' : 'Đã tắt Thang Logarit.');
  }

  async function addCompareSymbol(sym) {
    if (!chart) return;
    if (compareSeries) {
      try { chart.removeSeries(compareSeries); } catch (_) {}
      compareSeries = null;
    }
    const loaded = await window.KinetixDatafeed.loadCandles(sym, currentTf);
    if (!loaded.candles?.length) return;
    compareSeries = chart.addLineSeries({
      color: '#F59E0B', lineWidth: 1.8, priceScaleId: 'compare',
      title: `So sánh: ${sym}`
    });
    compareSeries.setData(loaded.candles.map(c => ({ time: c.time, value: c.close })));
    if (window.KinetixApp) window.KinetixApp.toast(`Đang so sánh chồng lớp mã ${sym} lên biểu đồ.`);
  }

  function removeCompareSymbol() {
    if (chart && compareSeries) {
      try { chart.removeSeries(compareSeries); } catch (_) {}
      compareSeries = null;
    }
  }

  return {
    init,
    applyChartPreferences,
    toggleLegendCollapse,
    toggleAutoScale,
    toggleLogScale,
    addCompareSymbol,
    removeCompareSymbol,
    loadSymbol,
    setChartType,
    renderMainData,
    addIndicator,
    toggleIndicatorEye,
    removeIndicator,
    openIndicatorSettings,
    saveIndicatorSettings,
    applyAiDrawCommands,
    clearAiDrawings,
    getChartContextForAI,
    takeSnapshotDataUrl,
    getChart: () => chart,
    getMainSeries: () => mainSeries,
    getAllCandles: () => allCandles,
    getVisibleCandles: () => visibleCandles,
    getSymbol: () => currentSymbol,
    getTf: () => currentTf,
    getOverlayBoxes: () => [...indicatorBoxes, ...aiDrawBoxes],
    getActiveIndicators: () => activeIndicators
  };
})();
