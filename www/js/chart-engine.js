/**
 * Kinetix Bang v0.0.6 — Pro Chart Engine
 * - Native Series Primitive hook for 60/120 FPS OB/FVG/Drawing overlays
 * - Monotonic loadSeq guard (0 race conditions during rapid Wheel Picker swipes)
 * - Infinite Backward Scroll Lazy-Loading (10x–30x deeper history)
 * - Real Multi-Chart Split Layout (1 / 2 Dọc / 2 Ngang / 4 Lưới) with synced crosshair
 * - Fast tick update for ALL chart types + Accurate OHLC snap-back + Custom Colors
 */
window.KinetixChart = (function () {
  let chart = null;
  let mainSeries = null;
  let volumeSeries = null;
  let compareSeries = null;
  let indicatorSeriesMap = new Map();
  let currentSymbol = 'XAUUSD';
  let currentTf = '15m';
  let chartType = 'candlestick';
  let allCandles = [];
  let visibleCandles = [];
  let loadSeq = 0;
  let isLoadingOlder = false;
  let legendExpanded = false;

  let activeIndicators = [
    { id: 'ind_ema20', builtinId: 'ema', name: 'EMA 20', hidden: false, inputs: { length: 20, color: '#2962FF' }, schema: [{ key: 'length', label: 'Độ dài', type: 'int', default: 20 }, { key: 'color', label: 'Màu đường', type: 'color', default: '#2962FF' }] },
    { id: 'ind_vwap', builtinId: 'vwap', name: 'VWAP', hidden: false, inputs: { color: '#EAB308' }, schema: [{ key: 'color', label: 'Màu VWAP', type: 'color', default: '#EAB308' }] },
    { id: 'ind_smc', builtinId: 'smc_structure', name: 'SMC BOS & OB/FVG', hidden: false, inputs: { left: 4, right: 4 }, schema: [{ key: 'left', label: 'Pivot Trái', type: 'int', default: 4 }, { key: 'right', label: 'Pivot Phải', type: 'int', default: 4 }] }
  ];
  let indicatorBoxes = [];
  let aiDrawBoxes = [];
  let worker = null;
  let jobCounter = 0;
  let countdownTimer = null;

  // Multi-Chart Split State ('1' | '2v' | '2h' | '4')
  let layoutMode = '1';
  let subCharts = []; // [{ id, chart, series, ro, symbol, tf }]

  function getStylePrefs() {
    return {
      upColor: localStorage.getItem('kinetix_chart_up') || '#089981',
      downColor: localStorage.getItem('kinetix_chart_down') || '#F23645',
      showGrid: localStorage.getItem('kinetix_chart_grid') !== '0',
      useLog: localStorage.getItem('kinetix_pref_log_scale') === '1',
      isCharcoal: localStorage.getItem('kinetix_pref_theme') === 'charcoal'
    };
  }

  function syncContainerSize() {
    const container = document.getElementById('chart-container');
    if (!chart || !container) return;
    const rect = container.getBoundingClientRect();
    const w = rect.width > 20 ? Math.floor(rect.width) : Math.max(300, window.innerWidth);
    const h = rect.height > 20 ? Math.floor(rect.height) : Math.max(320, window.innerHeight - 250);
    try {
      chart.applyOptions({ width: w, height: h });
    } catch (_) {}
    if (window.KinetixDrawings) window.KinetixDrawings.resize();
  }

  function init() {
    const container = document.getElementById('chart-container');
    if (!container) return;
    startCountdownClock();

    if (chart) {
      syncContainerSize();
      return;
    }

    if (!window.LightweightCharts) {
      container.innerHTML = '<div style="padding:24px;color:var(--text-secondary);">Không tải được thư viện biểu đồ. Vui lòng kiểm tra kết nối mạng và tải lại trang.</div>';
      return;
    }

    const rect = container.getBoundingClientRect();
    const initW = rect.width > 20 ? Math.floor(rect.width) : Math.max(300, window.innerWidth);
    const initH = rect.height > 20 ? Math.floor(rect.height) : Math.max(320, window.innerHeight - 250);

    const sp = getStylePrefs();
    chart = window.LightweightCharts.createChart(container, {
      width: initW,
      height: initH,
      layout: {
        background: { type: 'solid', color: sp.isCharcoal ? '#0E1117' : '#000000' },
        textColor: '#98A1B3',
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Roboto, sans-serif',
        fontSize: 11
      },
      grid: {
        vertLines: { visible: sp.showGrid, color: 'rgba(255,255,255,0.04)' },
        horzLines: { visible: sp.showGrid, color: 'rgba(255,255,255,0.04)' }
      },
      crosshair: {
        mode: window.LightweightCharts.CrosshairMode.Normal,
        vertLine: { color: 'rgba(255,255,255,0.28)', labelBackgroundColor: '#1C202B' },
        horzLine: { color: 'rgba(255,255,255,0.28)', labelBackgroundColor: '#1C202B' }
      },
      rightPriceScale: { mode: sp.useLog ? 1 : 0, borderColor: 'rgba(255,255,255,0.08)' },
      timeScale: { borderColor: 'rgba(255,255,255,0.08)', timeVisible: true, secondsVisible: false },
      handleScroll: { vertTouchDrag: true },
      handleScale: { axisPressedMouseMove: true, pinch: true }
    });

    createMainSeries();

    try {
      volumeSeries = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'vol',
        color: 'rgba(41, 98, 255, 0.28)'
      });
      chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    } catch (_) {}

    // Accurate OHLC Crosshair Readout + Immediate Snap-Back to Latest Live Candle!
    chart.subscribeCrosshairMove((param) => {
      if (param && param.time && param.seriesData && mainSeries) {
        const d = param.seriesData.get(mainSeries);
        if (d) {
          updateOhlcReadout(d);
          syncSubChartCrosshairs(param.time);
          return;
        }
      }
      if (visibleCandles.length) updateOhlcReadout(visibleCandles[visibleCandles.length - 1]);
    });

    // Infinite Backward History Lazy-Loader when panning near left edge
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (!range || isLoadingOlder || (window.KinetixReplay && window.KinetixReplay.isActive())) return;
      if (range.from < 20 && allCandles.length >= 80 && allCandles.length < 25000) {
        triggerLoadOlderHistory();
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => syncContainerSize());
      ro.observe(container);
    }
    window.addEventListener('resize', syncContainerSize);

    if (window.KinetixDatafeed && typeof window.KinetixDatafeed.setStatusListener === 'function') {
      window.KinetixDatafeed.setStatusListener((status) => {
        const dot = document.getElementById('chart-conn-dot');
        if (!dot) return;
        dot.className = `conn-dot conn-${status}`;
        dot.title = status === 'live' ? 'Kết nối trực tuyến' : status === 'reconnecting' ? 'Đang kết nối lại...' : 'Mất kết nối mạng';
      });
    }

    spawnWorker();
    requestAnimationFrame(syncContainerSize);
    setTimeout(syncContainerSize, 140);
  }

  function createMainSeries() {
    if (!chart) return;
    if (mainSeries) {
      try { chart.removeSeries(mainSeries); } catch (_) {}
      mainSeries = null;
    }
    const sp = getStylePrefs();
    if (chartType === 'area') {
      mainSeries = chart.addAreaSeries({
        lineColor: '#2962FF', topColor: 'rgba(41,98,255,0.32)', bottomColor: 'rgba(41,98,255,0.02)', lineWidth: 2
      });
    } else if (chartType === 'line') {
      mainSeries = chart.addLineSeries({ color: '#2962FF', lineWidth: 2 });
    } else if (chartType === 'baseline') {
      mainSeries = chart.addBaselineSeries({
        topLineColor: sp.upColor, topFillColor1: 'rgba(8,153,129,0.28)', topFillColor2: 'rgba(8,153,129,0.02)',
        bottomLineColor: sp.downColor, bottomFillColor1: 'rgba(242,54,69,0.02)', bottomFillColor2: 'rgba(242,54,69,0.28)'
      });
    } else if (chartType === 'bar') {
      mainSeries = chart.addBarSeries({ upColor: sp.upColor, downColor: sp.downColor });
    } else if (chartType === 'hollow') {
      mainSeries = chart.addCandlestickSeries({
        upColor: sp.isCharcoal ? '#0E1117' : '#000000', downColor: sp.downColor,
        borderUpColor: sp.upColor, borderDownColor: sp.downColor,
        wickUpColor: sp.upColor, wickDownColor: sp.downColor
      });
    } else {
      mainSeries = chart.addCandlestickSeries({
        upColor: sp.upColor, downColor: sp.downColor,
        borderUpColor: sp.upColor, borderDownColor: sp.downColor,
        wickUpColor: sp.upColor, wickDownColor: sp.downColor
      });
    }

    // Attach Native Series Primitive for 60/120 FPS OB/FVG & User Drawings!
    if (window.KinetixDrawings && typeof window.KinetixDrawings.attachToSeries === 'function') {
      try { window.KinetixDrawings.attachToSeries(chart, mainSeries); } catch (_) {}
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
    if (worker) { try { worker.terminate(); } catch (_) {} }
    try { worker = new Worker('./js/indicator-worker.js'); } catch (_) { worker = null; }
  }

  function renderMainData(candles, preserveRange = false) {
    visibleCandles = candles || [];
    if (!mainSeries || !visibleCandles.length) return;
    const prevRange = preserveRange && chart ? chart.timeScale().getVisibleLogicalRange() : null;
    const prevLen = allCandles.length;

    const data = chartType === 'heikin_ashi' ? toHeikinAshi(visibleCandles) : visibleCandles;
    if (chartType === 'area' || chartType === 'line' || chartType === 'baseline') {
      mainSeries.setData(data.map(c => ({ time: c.time, value: c.close })));
    } else {
      mainSeries.setData(data.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    }
    if (volumeSeries) {
      const sp = getStylePrefs();
      volumeSeries.setData(visibleCandles.map(c => ({
        time: c.time,
        value: c.volume || 0,
        color: c.close >= c.open ? 'rgba(8, 153, 129, 0.24)' : 'rgba(242, 54, 69, 0.24)'
      })));
    }
    if (prevRange && chart) {
      const shift = visibleCandles.length - prevLen;
      try { chart.timeScale().setVisibleLogicalRange({ from: prevRange.from + shift, to: prevRange.to + shift }); } catch (_) {}
    }
    updateOhlcReadout(visibleCandles[visibleCandles.length - 1]);
    recomputeIndicators();
    if (window.KinetixDrawings) window.KinetixDrawings.render();
  }

  async function triggerLoadOlderHistory() {
    if (isLoadingOlder || !allCandles.length) return;
    isLoadingOlder = true;
    const seq = loadSeq;
    const earliest = allCandles[0].time;
    const prevCount = allCandles.length;
    const prevRange = chart ? chart.timeScale().getVisibleLogicalRange() : null;

    const res = await window.KinetixDatafeed.loadOlderCandles(currentSymbol, currentTf, earliest);
    isLoadingOlder = false;
    if (seq !== loadSeq || !res || !res.candles || res.candles.length <= prevCount) return;

    const addedCount = res.candles.length - prevCount;
    allCandles = res.candles;
    visibleCandles = allCandles;
    const data = chartType === 'heikin_ashi' ? toHeikinAshi(visibleCandles) : visibleCandles;
    if (chartType === 'area' || chartType === 'line' || chartType === 'baseline') {
      mainSeries.setData(data.map(c => ({ time: c.time, value: c.close })));
    } else {
      mainSeries.setData(data.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    }
    if (prevRange && chart) {
      try { chart.timeScale().setVisibleLogicalRange({ from: prevRange.from + addedCount, to: prevRange.to + addedCount }); } catch (_) {}
    }
    recomputeIndicators();
  }

  async function loadSymbol(symbol, tf) {
    init();
    const mySeq = ++loadSeq;
    currentSymbol = String(symbol || currentSymbol).toUpperCase();
    currentTf = String(tf || currentTf);
    localStorage.setItem('kinetix_last_sym', currentSymbol);
    localStorage.setItem('kinetix_last_tf', currentTf);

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
      if (mySeq !== loadSeq) return; // Race condition protection!
      if (window.KinetixReplay && window.KinetixReplay.isActive()) return;
      allCandles = fresh;
      renderMainData(allCandles);
    });
    if (mySeq !== loadSeq) return;

    allCandles = loaded.candles || [];
    renderMainData(allCandles);
    if (chart && allCandles.length) {
      const barsToShow = Math.min(allCandles.length, 110);
      chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, allCandles.length - barsToShow), to: allCandles.length + 6 });
    }

    window.KinetixDatafeed.subscribeLive(currentSymbol, currentTf, (bar) => {
      if (mySeq !== loadSeq) return;
      if (window.KinetixReplay && window.KinetixReplay.isActive()) return;
      if (!allCandles.length) return;
      const last = allCandles[allCandles.length - 1];
      if (bar.time === last.time) allCandles[allCandles.length - 1] = bar;
      else if (bar.time > last.time) allCandles.push(bar);
      visibleCandles = allCandles;

      // Fast incremental tick update for ALL chart types (never stutters!)
      if (mainSeries) {
        if (chartType === 'area' || chartType === 'line' || chartType === 'baseline') {
          mainSeries.update({ time: bar.time, value: bar.close });
        } else if (chartType === 'heikin_ashi') {
          const ha = toHeikinAshi(allCandles.slice(-4));
          const latestHa = ha[ha.length - 1];
          if (latestHa) mainSeries.update(latestHa);
        } else {
          mainSeries.update({ time: bar.time, open: bar.open, high: bar.high, low: bar.low, close: bar.close });
        }
      }
      if (volumeSeries) {
        volumeSeries.update({ time: bar.time, value: bar.volume || 0, color: bar.close >= bar.open ? 'rgba(8,153,129,0.24)' : 'rgba(242,54,69,0.24)' });
      }
      updateOhlcReadout(bar);
      if (window.KinetixReplay) window.KinetixReplay.onLivePrice(bar.close);
      if (window.KinetixAI) window.KinetixAI.onLiveBar(currentSymbol, currentTf, bar, allCandles);
      if (window.KinetixApp) window.KinetixApp.checkLocalAlerts(currentSymbol, bar.close);
    });

    if (window.KinetixDrawings) await window.KinetixDrawings.loadForSymbol(currentSymbol, currentTf);
    if (layoutMode !== '1') refreshSubChartsForSymbol(currentSymbol);
  }

  // ============================================================================
  // REAL MULTI-CHART SPLIT LAYOUT ENGINE (1 / 2v / 2h / 4 Lưới)
  // ============================================================================
  function destroySubCharts() {
    for (const sc of subCharts) {
      try { sc.ro?.disconnect(); } catch (_) {}
      try { sc.chart?.remove(); } catch (_) {}
    }
    subCharts = [];
    document.querySelectorAll('.sub-chart-cell').forEach(el => el.remove());
  }

  async function setLayoutMode(mode) {
    layoutMode = ['1', '2v', '2h', '4'].includes(mode) ? mode : '1';
    const grid = document.getElementById('chart-multi-grid');
    if (!grid) return;
    destroySubCharts();
    grid.className = `chart-multi-grid layout-${layoutMode}`;

    const countExtra = layoutMode === '4' ? 3 : (layoutMode === '1' ? 0 : 1);
    const presetTfs = layoutMode === '4' ? ['5m', '1h', '4h'] : [currentTf === '15m' ? '1h' : '15m'];

    for (let i = 0; i < countExtra; i++) {
      const subTf = presetTfs[i] || '1h';
      const cell = document.createElement('div');
      cell.className = 'sub-chart-cell';
      cell.innerHTML = `
        <div class="sub-chart-badge">
          <span>${currentSymbol} · <strong>${subTf}</strong></span>
          <button class="btn-ghost" style="padding:0 4px;font-size:11px;" onclick="window.KinetixChart.cycleSubChartTf(${i})">Đổi khung</button>
        </div>
        <div class="sub-chart-canvas" id="sub-chart-${i}"></div>`;
      grid.appendChild(cell);

      const canvasHost = cell.querySelector('.sub-chart-canvas');
      const sp = getStylePrefs();
      const sc = window.LightweightCharts.createChart(canvasHost, {
        layout: { background: { type: 'solid', color: sp.isCharcoal ? '#0E1117' : '#000000' }, textColor: '#98A1B3', fontSize: 10 },
        grid: { vertLines: { visible: sp.showGrid, color: 'rgba(255,255,255,0.03)' }, horzLines: { visible: sp.showGrid, color: 'rgba(255,255,255,0.03)' } },
        rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)' },
        timeScale: { borderColor: 'rgba(255,255,255,0.08)', timeVisible: true }
      });
      const ser = sc.addCandlestickSeries({
        upColor: sp.upColor, downColor: sp.downColor,
        borderUpColor: sp.upColor, borderDownColor: sp.downColor,
        wickUpColor: sp.upColor, wickDownColor: sp.downColor
      });
      const ro = new ResizeObserver(() => {
        const r = canvasHost.getBoundingClientRect();
        if (r.width > 10 && r.height > 10) sc.applyOptions({ width: r.width, height: r.height });
      });
      ro.observe(canvasHost);
      const entry = { idx: i, chart: sc, series: ser, ro, symbol: currentSymbol, tf: subTf, cell };
      subCharts.push(entry);
      loadSubChartData(entry);
    }

    setTimeout(() => {
      const ctn = document.getElementById('chart-container');
      if (chart && ctn) {
        const r = ctn.getBoundingClientRect();
        if (r.width > 10 && r.height > 10) chart.applyOptions({ width: r.width, height: r.height });
      }
    }, 60);
  }

  async function loadSubChartData(entry) {
    const res = await window.KinetixDatafeed.loadCandles(entry.symbol, entry.tf);
    if (res?.candles?.length && entry.series) {
      entry.series.setData(res.candles.map(c => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
      entry.chart.timeScale().fitContent();
    }
  }

  function refreshSubChartsForSymbol(sym) {
    for (const sc of subCharts) {
      sc.symbol = sym;
      const sp = sc.cell.querySelector('.sub-chart-badge span');
      if (sp) sp.innerHTML = `${sym} · <strong>${sc.tf}</strong>`;
      loadSubChartData(sc);
    }
  }

  function cycleSubChartTf(idx) {
    const sc = subCharts[idx];
    if (!sc) return;
    const tfs = ['1m', '5m', '15m', '1h', '4h', '1d'];
    sc.tf = tfs[(tfs.indexOf(sc.tf) + 1) % tfs.length];
    const sp = sc.cell.querySelector('.sub-chart-badge span');
    if (sp) sp.innerHTML = `${sc.symbol} · <strong>${sc.tf}</strong>`;
    loadSubChartData(sc);
  }

  function syncSubChartCrosshairs(time) {
    for (const sc of subCharts) {
      try { sc.chart.setCrosshairPosition(NaN, time, sc.series); } catch (_) {}
    }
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
    for (const sList of indicatorSeriesMap.values()) {
      for (const s of sList) { try { chart.removeSeries(s); } catch (_) {} }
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
    const watchdog = setTimeout(() => {
      if (myJob === jobCounter) {
        spawnWorker();
        if (window.KinetixApp) window.KinetixApp.toast('Đã ngắt chỉ báo vượt quá 1.5 giây để bảo vệ tốc độ.');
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

    worker.postMessage({ jobId: myJob, candles: visibleCandles, indicators: activeIndicators });
  }

  function renderLegend() {
    const cnt = document.getElementById('ind-collapse-count');
    if (cnt) cnt.textContent = String(activeIndicators.length);
    const stack = document.getElementById('ind-legend-stack');
    if (!stack) return;
    stack.innerHTML = activeIndicators.map((ind) => `
      <div class="ind-pill ${ind.hidden ? 'is-hidden' : ''}">
        <span style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${window.KinetixStorage.escapeHtml(ind.name)}</span>
        <button onclick="window.KinetixChart.toggleIndicatorEye('${ind.id}')" title="${ind.hidden ? 'Hiện' : 'Ẩn (0% CPU)'}">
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
      if (window.KinetixApp) window.KinetixApp.toast(`Gói hiện tại giới hạn tối đa ${maxAllowed} chỉ báo.`);
      return false;
    }
    const id = def.id || ('ind_' + Date.now().toString(36));
    const inputs = {};
    for (const s of (def.schema || [])) inputs[s.key] = s.default;
    activeIndicators.push({
      id, builtinId: def.builtinId || null, name: def.name || 'Custom Indicator',
      js_code: def.js_code || null, hidden: false, schema: def.schema || [],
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
      if (s.type === 'bool') return `<div class="switch-row"><span>${window.KinetixStorage.escapeHtml(s.label)}</span><input type="checkbox" class="ios-switch" data-ind-key="${s.key}" ${val ? 'checked' : ''}></div>`;
      if (s.type === 'color') return `<div class="field"><label>${window.KinetixStorage.escapeHtml(s.label)}</label><input type="color" class="input" style="height:40px;padding:4px;" data-ind-key="${s.key}" value="${val || '#2962FF'}"></div>`;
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
    document.querySelectorAll('#ind-settings-form [data-ind-key]').forEach(el => {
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
        tool: cmd.tool || 'box', time1: cmd.time1 || firstT, time2: cmd.time2 || lastT,
        price1: Number(cmd.price1 || 0), price2: Number(cmd.price2 || cmd.price1 || 0),
        color: cmd.color || 'rgba(41, 98, 255, 0.22)', borderColor: 'rgba(34, 211, 238, 0.7)',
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
      const hrs = Math.floor(rem / 3600), mins = Math.floor((rem % 3600) / 60), secs = rem % 60;
      el.textContent = hrs > 0
        ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }, 1000);
  }

  function applyChartPreferences() {
    if (!chart) init();
    if (!chart) return;
    const sp = getStylePrefs();
    chart.applyOptions({
      layout: { background: { type: 'solid', color: sp.isCharcoal ? '#0E1117' : '#000000' } },
      grid: { vertLines: { visible: sp.showGrid, color: 'rgba(255,255,255,0.04)' }, horzLines: { visible: sp.showGrid, color: 'rgba(255,255,255,0.04)' } },
      rightPriceScale: { mode: sp.useLog ? 1 : 0, borderColor: 'rgba(255,255,255,0.08)' }
    });
    if (mainSeries && (chartType === 'candlestick' || chartType === 'hollow' || chartType === 'bar')) {
      mainSeries.applyOptions({
        upColor: chartType === 'hollow' ? (sp.isCharcoal ? '#0E1117' : '#000000') : sp.upColor,
        downColor: sp.downColor,
        borderUpColor: sp.upColor, borderDownColor: sp.downColor,
        wickUpColor: sp.upColor, wickDownColor: sp.downColor
      });
    }
    document.getElementById('btn-scale-log')?.classList.toggle('active', sp.useLog);
  }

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
    applyChartPreferences();
    if (window.KinetixApp) window.KinetixApp.toast(next ? 'Đã bật Thang Logarit (L).' : 'Đã tắt Thang Logarit.');
  }

  async function addCompareSymbol(sym) {
    if (!chart) return;
    if (compareSeries) { try { chart.removeSeries(compareSeries); } catch (_) {} compareSeries = null; }
    const loaded = await window.KinetixDatafeed.loadCandles(sym, currentTf);
    if (!loaded.candles?.length) return;
    compareSeries = chart.addLineSeries({ color: '#F59E0B', lineWidth: 1.8, priceScaleId: 'compare', title: `So sánh: ${sym}` });
    compareSeries.setData(loaded.candles.map(c => ({ time: c.time, value: c.close })));
    if (window.KinetixApp) window.KinetixApp.toast(`Đang so sánh chồng lớp mã ${sym} lên biểu đồ.`);
  }

  function removeCompareSymbol() {
    if (chart && compareSeries) { try { chart.removeSeries(compareSeries); } catch (_) {} compareSeries = null; }
  }

  function getChartContextForAI() {
    const tail = visibleCandles.slice(-30);
    const last = tail[tail.length - 1] || null;
    const tech = window.KinetixGauges ? window.KinetixGauges.computeTechnicals(visibleCandles) : null;
    return {
      symbol: currentSymbol, timeframe: currentTf, total_loaded_bars: visibleCandles.length,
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
      return baseCanvas.toDataURL('image/webp', 0.8);
    } catch (_) { return null; }
  }

  return {
    init,
    syncContainerSize,
    applyChartPreferences,
    setLayoutMode,
    cycleSubChartTf,
    getLayoutMode: () => layoutMode,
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
