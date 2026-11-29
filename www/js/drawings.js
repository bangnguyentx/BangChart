/**
 * Kinetix Bang v0.0.6 — Native Series Primitive Drawing & Overlay Engine
 * - Attaches directly to Lightweight Charts Series via `attachPrimitive()` (60/120 FPS synchronized frame loop!)
 * - Uses `logicalToCoordinate` with binary-search time->logical mapping so OB/FVG/Trendline/Fib NEVER stutter or vanish off-screen
 * - Direct manipulation: tap to select, drag anchor handles or body, floating mini-bar (Color / Duplicate / Lock / Delete)
 * - Full Undo / Redo stack + OHLC Magnet + 9-Group Drawer + Draggable Favorites Pill
 */
window.KinetixDrawings = (function () {
  const TOOL_GROUPS = [
    { id: 'lines', name: 'Đường xu hướng', tools: [
      { id: 'trendline', label: 'Đường xu hướng', clicks: 2 },
      { id: 'ray', label: 'Tia ngang', clicks: 1 },
      { id: 'hline', label: 'Đường ngang', clicks: 1 },
      { id: 'channel', label: 'Kênh song song', clicks: 2 }
    ]},
    { id: 'fib', name: 'Gann & Fibonacci', tools: [
      { id: 'fib', label: 'Hồi quy Fib', clicks: 2 }
    ]},
    { id: 'shapes', name: 'Hình học & SMC', tools: [
      { id: 'box', label: 'Hình chữ nhật (OB/FVG)', clicks: 2 }
    ]},
    { id: 'measure', name: 'Dự báo & Đo lường', tools: [
      { id: 'long_rr', label: 'Vị thế Mua (Long RR)', clicks: 2 },
      { id: 'short_rr', label: 'Vị thế Bán (Short RR)', clicks: 2 },
      { id: 'pricerange', label: 'Khoảng giá', clicks: 2 }
    ]},
    { id: 'notes', name: 'Ghi chú', tools: [
      { id: 'text', label: 'Văn bản', clicks: 1 }
    ]},
    { id: 'patterns', name: 'Mô hình sóng', tools: [{ id: 'trendline', label: 'Sóng Elliott (1-5)', clicks: 2 }] },
    { id: 'cycles', name: 'Chu kỳ thời gian', tools: [{ id: 'pricerange', label: 'Biên độ phiên', clicks: 2 }] },
    { id: 'volume', name: 'Vùng thanh khoản', tools: [{ id: 'box', label: 'Liquidity Pool', clicks: 2 }] },
    { id: 'icons', name: 'Ký hiệu', tools: [{ id: 'text', label: 'Nhãn POI', clicks: 1 }] }
  ];

  const PALETTE = ['#2962FF', '#22D3EE', '#089981', '#F59E0B', '#F23645', '#F0F3FA'];

  let favorites = JSON.parse(localStorage.getItem('kinetix_fav_tools') || '["ray","pricerange","box"]');
  let drawings = [];
  let undoStack = [];
  let redoStack = [];
  let activeTool = null;
  let pendingPoint = null;
  let hoverPoint = null;
  let selectedId = null;
  let dragState = null; // { id, part: 'p1'|'p2'|'body', origP1, origP2, startPt }
  let magnetOn = true;
  let currentSym = 'XAUUSD';
  let currentTf = '15m';
  let canvas = null;
  let attachedPrimitive = null;
  let attachedSeriesRef = null;
  let attachedChartRef = null;

  // Binary search time -> exact or interpolated logical index so off-screen OB/drawings never return null!
  function timeToLogical(timeSec, candles) {
    if (!candles || !candles.length || !Number.isFinite(timeSec)) return null;
    const n = candles.length;
    if (timeSec <= candles[0].time) {
      const step = n > 1 ? Math.max(1, candles[1].time - candles[0].time) : window.KinetixDatafeed.getTfSeconds(currentTf);
      return (timeSec - candles[0].time) / step;
    }
    if (timeSec >= candles[n - 1].time) {
      const step = n > 1 ? Math.max(1, candles[n - 1].time - candles[n - 2].time) : window.KinetixDatafeed.getTfSeconds(currentTf);
      return (n - 1) + (timeSec - candles[n - 1].time) / step;
    }
    let lo = 0, hi = n - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (candles[mid].time === timeSec) return mid;
      if (candles[mid].time < timeSec) lo = mid + 1;
      else hi = mid - 1;
    }
    // Interpolate smoothly between hi and lo
    const t0 = candles[hi].time, t1 = candles[lo].time;
    return hi + (t1 > t0 ? (timeSec - t0) / (t1 - t0) : 0);
  }

  function pointToXY(pt, chart, series, candles) {
    if (!pt || !chart || !series) return null;
    const y = series.priceToCoordinate(pt.price);
    if (y == null) return null;
    const logical = timeToLogical(pt.time, candles);
    let x = logical != null ? chart.timeScale().logicalToCoordinate(logical) : chart.timeScale().timeToCoordinate(pt.time);
    if (x == null) return null;
    return { x, y };
  }

  // ============================================================================
  // NATIVE LIGHTWEIGHT CHARTS SERIES PRIMITIVE (RUNS SYNCHRONOUSLY AT 60/120 FPS!)
  // ============================================================================
  let usingFallbackCanvas = false;
  let rafScheduled = false;

  function createNativePrimitive() {
    let reqUpdate = null;
    const renderer = {
      draw(target) {
        try {
          target.useMediaCoordinateSpace((scope) => {
            const ctx = scope.context;
            const width = scope.mediaSize.width;
            const height = scope.mediaSize.height;
            if (!attachedChartRef || !attachedSeriesRef) return;
            const candles = window.KinetixChart.getVisibleCandles();
            if (!candles || !candles.length) return;
            drawAllOverlays(ctx, width, height, attachedChartRef, attachedSeriesRef, candles);
          });
        } catch (_) {}
      }
    };
    const paneView = {
      zOrder() { return 'top'; },
      renderer() { return renderer; }
    };
    return {
      attached(param) {
        attachedChartRef = param?.chart || attachedChartRef;
        attachedSeriesRef = param?.series || attachedSeriesRef;
        reqUpdate = param?.requestUpdate || null;
      },
      detached() {
        reqUpdate = null;
      },
      updateAllViews() {},
      paneViews() { return [paneView]; },
      requestRedraw() {
        if (typeof reqUpdate === 'function') {
          try { reqUpdate(); } catch (_) {}
        }
      }
    };
  }

  function renderFallbackCanvas() {
    if (!canvas || !attachedChartRef || !attachedSeriesRef) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(rect.width * dpr);
    const targetH = Math.floor(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const candles = window.KinetixChart.getVisibleCandles();
    if (!candles || !candles.length) return;
    drawAllOverlays(ctx, rect.width, rect.height, attachedChartRef, attachedSeriesRef, candles);
  }

  function attachToSeries(chart, series) {
    if (!chart || !series) return;
    if (attachedPrimitive && attachedSeriesRef && typeof attachedSeriesRef.detachPrimitive === 'function') {
      try { attachedSeriesRef.detachPrimitive(attachedPrimitive); } catch (_) {}
    }
    attachedChartRef = chart;
    attachedSeriesRef = series;
    attachedPrimitive = createNativePrimitive();
    usingFallbackCanvas = false;

    if (typeof series.attachPrimitive === 'function') {
      try {
        series.attachPrimitive(attachedPrimitive);
      } catch (_) {
        usingFallbackCanvas = true;
      }
    } else {
      usingFallbackCanvas = true;
    }

    if (usingFallbackCanvas) {
      try {
        chart.timeScale().subscribeVisibleLogicalRangeChange(() => requestRedraw());
      } catch (_) {}
    }
    requestRedraw();
  }

  function requestRedraw() {
    if (!usingFallbackCanvas && attachedPrimitive) {
      attachedPrimitive.requestRedraw();
      return;
    }
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      renderFallbackCanvas();
    });
  }

  function drawAllOverlays(ctx, width, height, chart, series, candles) {
    // 1. Render Indicator OB / FVG & AI Draw Bridge Boxes/Lines (Zero Jitter!)
    const overlayBoxes = window.KinetixChart.getOverlayBoxes() || [];
    for (const b of overlayBoxes) {
      const a = pointToXY({ time: b.time1, price: b.price1 }, chart, series, candles);
      const c = pointToXY({ time: b.time2, price: b.price2 }, chart, series, candles);
      if (!a || !c) continue;
      ctx.save();
      if (b.tool === 'hline') {
        ctx.strokeStyle = b.color || '#2962FF';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(0, a.y); ctx.lineTo(width, a.y); ctx.stroke();
        if (b.label) {
          ctx.fillStyle = b.color || '#2962FF';
          ctx.font = '600 11px -apple-system, sans-serif';
          ctx.fillText(b.label, 8, a.y - 5);
        }
      } else if (b.tool === 'trendline') {
        ctx.strokeStyle = b.color || '#2962FF';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      } else {
        const rawX0 = Math.min(a.x, c.x), rawX1 = Math.max(a.x, c.x);
        // Smooth clamp to viewport bounds so extending OB stays sharp even 500 bars off-screen
        const x0 = Math.max(-4, rawX0);
        const x1 = Math.min(width + 4, rawX1);
        if (x1 > -4 && x0 < width + 4) {
          const y0 = Math.min(a.y, c.y);
          const w = Math.max(12, x1 - x0);
          const h = Math.max(8, Math.abs(c.y - a.y));
          ctx.fillStyle = b.color || 'rgba(41, 98, 255, 0.18)';
          ctx.strokeStyle = b.borderColor || 'rgba(255, 255, 255, 0.28)';
          ctx.lineWidth = 1;
          ctx.fillRect(x0, y0, w, h);
          ctx.strokeRect(x0, y0, w, h);
          if (b.label && w > 28) {
            ctx.fillStyle = '#F2F5FA';
            ctx.font = '600 10.5px -apple-system, sans-serif';
            ctx.fillText(b.label, Math.max(6, x0 + 6), y0 + 13);
          }
        }
      }
      ctx.restore();
    }

    // 2. Render User Drawings + Live Preview
    const toDraw = [...drawings];
    if (activeTool && pendingPoint && hoverPoint) {
      toDraw.push({
        id: '__preview__',
        tool_type: activeTool,
        payload: { p1: pendingPoint, p2: hoverPoint, color: activeTool === 'short_rr' ? '#F23645' : '#22D3EE', preview: true }
      });
    }

    for (const d of toDraw) {
      const p = d.payload || {};
      const a = pointToXY(p.p1, chart, series, candles);
      const b = pointToXY(p.p2 || p.p1, chart, series, candles);
      if (!a) continue;
      const isSelected = d.id === selectedId;

      ctx.save();
      ctx.strokeStyle = p.color || '#2962FF';
      ctx.fillStyle = p.color || '#2962FF';
      ctx.lineWidth = isSelected ? 2.4 : 1.8;
      if (p.preview) ctx.setLineDash([4, 4]);

      if (d.tool_type === 'hline') {
        ctx.beginPath(); ctx.moveTo(0, a.y); ctx.lineTo(width, a.y); ctx.stroke();
      } else if (d.tool_type === 'ray') {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(width, a.y); ctx.stroke();
      } else if (d.tool_type === 'text') {
        ctx.font = '600 12.5px -apple-system, sans-serif';
        const txt = p.label || 'POI';
        const tw = ctx.measureText(txt).width;
        ctx.fillStyle = 'rgba(13, 16, 23, 0.82)';
        ctx.fillRect(a.x - 6, a.y - 18, tw + 12, 22);
        ctx.strokeRect(a.x - 6, a.y - 18, tw + 12, 22);
        ctx.fillStyle = '#F2F5FA';
        ctx.fillText(txt, a.x, a.y - 3);
      } else if (b) {
        if (d.tool_type === 'trendline') {
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        } else if (d.tool_type === 'channel') {
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(a.x, a.y + 40); ctx.lineTo(b.x, b.y + 40); ctx.stroke();
          ctx.fillStyle = 'rgba(41, 98, 255, 0.1)';
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x, b.y + 40); ctx.lineTo(a.x, a.y + 40); ctx.closePath(); ctx.fill();
        } else if (d.tool_type === 'box') {
          const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
          const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
          ctx.fillStyle = hexToRgba(p.color || '#2962FF', 0.18);
          ctx.fillRect(x0, y0, w, h);
          ctx.strokeRect(x0, y0, w, h);
        } else if (d.tool_type === 'fib') {
          const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
          const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
          for (const lv of levels) {
            const yy = a.y + (b.y - a.y) * lv;
            ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke();
            ctx.fillStyle = '#98A1B3';
            ctx.font = '10.5px ui-monospace, monospace';
            ctx.fillText(lv.toFixed(3), x1 + 5, yy + 3);
          }
        } else if (d.tool_type === 'pricerange') {
          const diff = p.p2.price - p.p1.price;
          const pct = p.p1.price ? (diff / p.p1.price) * 100 : 0;
          const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
          const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
          ctx.fillStyle = diff >= 0 ? 'rgba(8,153,129,0.2)' : 'rgba(242,54,69,0.2)';
          ctx.fillRect(x0, y0, w, h);
          ctx.strokeStyle = diff >= 0 ? '#089981' : '#F23645';
          ctx.strokeRect(x0, y0, w, h);
          ctx.fillStyle = '#F2F5FA';
          ctx.font = '600 11px ui-monospace, monospace';
          ctx.fillText(`${diff >= 0 ? '+' : ''}${diff.toFixed(2)} (${pct.toFixed(2)}%)`, x0 + 6, y0 - 6);
        } else if (d.tool_type === 'long_rr' || d.tool_type === 'short_rr') {
          const isLong = d.tool_type === 'long_rr';
          const riskPx = Math.max(16, Math.abs(b.y - a.y));
          const rewardPx = riskPx * 2;
          const x0 = Math.min(a.x, b.x), w = Math.max(72, Math.abs(b.x - a.x));
          ctx.fillStyle = 'rgba(8, 153, 129, 0.24)';
          ctx.fillRect(x0, isLong ? a.y - rewardPx : a.y, w, rewardPx);
          ctx.fillStyle = 'rgba(242, 54, 69, 0.24)';
          ctx.fillRect(x0, isLong ? a.y : a.y - riskPx, w, riskPx);
          ctx.fillStyle = '#F2F5FA';
          ctx.font = '600 11px ui-monospace, monospace';
          ctx.fillText(`${isLong ? 'LONG' : 'SHORT'} 1:2 RR`, x0 + 6, a.y - 4);
        }
      }

      // Draw crisp interactive anchor handles when selected
      if (isSelected && !p.preview) {
        ctx.setLineDash([]);
        const drawHandle = (ptXY) => {
          ctx.beginPath();
          ctx.arc(ptXY.x, ptXY.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#000000';
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();
        };
        drawHandle(a);
        if (b && (b.x !== a.x || b.y !== a.y)) drawHandle(b);
      }
      ctx.restore();
    }
  }

  function hexToRgba(hex, alpha) {
    const h = String(hex || '#2962FF').replace('#', '');
    if (h.length !== 6) return `rgba(41,98,255,${alpha})`;
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // ============================================================================
  // INTERACTION: CREATE, TAP-SELECT, DRAG HANDLES & UNDO/REDO
  // ============================================================================
  function init() {
    canvas = document.getElementById('drawing-canvas');
    if (!canvas) return;
    renderFavoritesPill();
    initDraggablePill();

    const stage = document.getElementById('chart-stage-wrap');
    if (stage) {
      stage.addEventListener('pointerdown', onStagePointerDown, true);
      stage.addEventListener('pointermove', onStagePointerMove);
      stage.addEventListener('pointerup', onStagePointerUp);
    }
  }

  function pushUndoSnapshot() {
    undoStack.push(JSON.stringify(drawings));
    if (undoStack.length > 30) undoStack.shift();
    redoStack = [];
    updateUndoRedoBtns();
  }

  function undo() {
    if (!undoStack.length) return window.KinetixApp?.toast('Không còn thao tác để hoàn tác.');
    redoStack.push(JSON.stringify(drawings));
    drawings = JSON.parse(undoStack.pop());
    selectedId = null;
    hideObjectMiniBar();
    saveAllLocal();
    requestRedraw();
    updateUndoRedoBtns();
    window.KinetixStorage.triggerHaptic('light');
  }

  function redo() {
    if (!redoStack.length) return window.KinetixApp?.toast('Không còn thao tác để làm lại.');
    undoStack.push(JSON.stringify(drawings));
    drawings = JSON.parse(redoStack.pop());
    selectedId = null;
    hideObjectMiniBar();
    saveAllLocal();
    requestRedraw();
    updateUndoRedoBtns();
    window.KinetixStorage.triggerHaptic('light');
  }

  function updateUndoRedoBtns() {
    const u = document.getElementById('btn-draw-undo');
    const r = document.getElementById('btn-draw-redo');
    if (u) u.style.opacity = undoStack.length ? '1' : '0.35';
    if (r) r.style.opacity = redoStack.length ? '1' : '0.35';
  }

  function hitTestDrawing(x, y) {
    const chart = attachedChartRef || window.KinetixChart.getChart();
    const series = attachedSeriesRef || window.KinetixChart.getMainSeries();
    const candles = window.KinetixChart.getVisibleCandles();
    if (!chart || !series || !candles.length) return null;

    const distPt = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
    const distSeg = (px, py, x1, y1, x2, y2) => {
      const l2 = Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2);
      if (l2 === 0) return distPt(px, py, x1, y1);
      let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
      t = Math.max(0, Math.min(1, t));
      return distPt(px, py, x1 + t * (x2 - x1), y1 + t * (y2 - y1));
    };

    for (let i = drawings.length - 1; i >= 0; i--) {
      const d = drawings[i];
      const p = d.payload || {};
      const a = pointToXY(p.p1, chart, series, candles);
      const b = pointToXY(p.p2 || p.p1, chart, series, candles);
      if (!a) continue;
      if (distPt(x, y, a.x, a.y) < 16) return { d, part: 'p1' };
      if (b && (b.x !== a.x || b.y !== a.y) && distPt(x, y, b.x, b.y) < 16) return { d, part: 'p2' };

      if (d.tool_type === 'hline' && Math.abs(y - a.y) < 12) return { d, part: 'body' };
      if (d.tool_type === 'ray' && x >= a.x - 10 && Math.abs(y - a.y) < 12) return { d, part: 'body' };
      if (d.tool_type === 'text' && Math.abs(x - a.x) < 42 && Math.abs(y - a.y) < 20) return { d, part: 'body' };
      if (b) {
        if ((d.tool_type === 'trendline' || d.tool_type === 'channel') && distSeg(x, y, a.x, a.y, b.x, b.y) < 13) return { d, part: 'body' };
        if (['box', 'fib', 'pricerange', 'long_rr', 'short_rr'].includes(d.tool_type)) {
          const x0 = Math.min(a.x, b.x) - 8, x1 = Math.max(a.x, b.x) + 8;
          const y0 = Math.min(a.y, b.y) - 8, y1 = Math.max(a.y, b.y) + 8;
          if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return { d, part: 'body' };
        }
      }
    }
    return null;
  }

  function clientToChartPoint(clientX, clientY) {
    const chart = attachedChartRef || window.KinetixChart.getChart();
    const series = attachedSeriesRef || window.KinetixChart.getMainSeries();
    const container = document.getElementById('chart-container');
    if (!chart || !series || !container) return null;
    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const candles = window.KinetixChart.getVisibleCandles();
    if (!candles.length) return null;

    let price = series.coordinateToPrice(y);
    if (price == null) price = candles[candles.length - 1].close;
    let time = chart.timeScale().coordinateToTime(x);
    if (time == null) {
      const logical = chart.timeScale().coordinateToLogical(x);
      if (logical != null) {
        const idx = Math.max(0, Math.min(candles.length - 1, Math.round(logical)));
        const step = window.KinetixDatafeed.getTfSeconds(currentTf);
        time = candles[idx].time + Math.round(logical - idx) * step;
      } else {
        time = candles[candles.length - 1].time;
      }
    }

    if (magnetOn) {
      let nearest = candles[0], minDt = Infinity;
      for (const c of candles) {
        const dt = Math.abs(c.time - time);
        if (dt < minDt) { minDt = dt; nearest = c; }
      }
      if (nearest) {
        let bestP = price, bestDist = Infinity;
        for (const cp of [nearest.open, nearest.high, nearest.low, nearest.close]) {
          const cy = series.priceToCoordinate(cp);
          if (cy != null && Math.abs(cy - y) < 22 && Math.abs(cy - y) < bestDist) {
            bestDist = Math.abs(cy - y);
            bestP = cp;
          }
        }
        price = bestP;
        time = nearest.time;
      }
    }
    return { time, price, x, y };
  }

  async function onStagePointerDown(e) {
    // Ignore clicks on floating controls/HUD buttons
    if (e.target.closest('button, input, select, textarea, a, #fav-draw-pill, #obj-mini-bar, .chart-hud-topleft, .chart-scale-btns, .countdown-badge, .sub-chart-badge')) return;
    const pt = clientToChartPoint(e.clientX, e.clientY);
    if (!pt) return;

    // Case 1: Active drawing creation tool
    if (activeTool) {
      e.stopPropagation();
      const singleClickTools = ['hline', 'ray', 'text'];
      if (singleClickTools.includes(activeTool)) {
        let label = '';
        if (activeTool === 'text') {
          const res = await window.KinetixApp.showDialog({
            title: 'Ghi chú trên biểu đồ',
            message: 'Nhập nội dung nhãn bạn muốn gắn lên vùng giá này:',
            inputDefault: 'Vùng POI',
            confirmText: 'Gắn nhãn'
          });
          if (!res || !res.confirmed || !res.value) return clearTool();
          label = res.value;
        }
        pushUndoSnapshot();
        const item = {
          id: 'drw_' + Date.now().toString(36),
          symbol: currentSym,
          timeframe: currentTf,
          tool_type: activeTool,
          payload: { p1: { time: pt.time, price: pt.price }, p2: { time: pt.time, price: pt.price }, label, color: '#2962FF', locked: false }
        };
        drawings.push(item);
        selectedId = item.id;
        await persistDrawing(item);
        clearTool();
        showObjectMiniBar();
        requestRedraw();
        return;
      }

      if (!pendingPoint) {
        pendingPoint = { time: pt.time, price: pt.price };
        hoverPoint = pendingPoint;
        window.KinetixApp.toast('Chạm điểm thứ 2 để hoàn tất nét vẽ.');
        requestRedraw();
      } else {
        pushUndoSnapshot();
        const item = {
          id: 'drw_' + Date.now().toString(36),
          symbol: currentSym,
          timeframe: currentTf,
          tool_type: activeTool,
          payload: { p1: pendingPoint, p2: { time: pt.time, price: pt.price }, color: activeTool === 'short_rr' ? '#F23645' : '#2962FF', locked: false }
        };
        drawings.push(item);
        selectedId = item.id;
        pendingPoint = null;
        hoverPoint = null;
        await persistDrawing(item);
        clearTool();
        showObjectMiniBar();
        requestRedraw();
      }
      return;
    }

    // Case 2: Tap-Select or Drag Handle of existing drawing
    const hit = hitTestDrawing(pt.x, pt.y);
    if (hit) {
      selectedId = hit.d.id;
      showObjectMiniBar();
      requestRedraw();
      if (!hit.d.payload?.locked) {
        e.stopPropagation();
        pushUndoSnapshot();
        dragState = {
          d: hit.d,
          part: hit.part,
          origP1: { ...hit.d.payload.p1 },
          origP2: { ...(hit.d.payload.p2 || hit.d.payload.p1) },
          startPt: { time: pt.time, price: pt.price }
        };
      }
    } else if (selectedId) {
      selectedId = null;
      hideObjectMiniBar();
      requestRedraw();
    }
  }

  function onStagePointerMove(e) {
    if (activeTool && pendingPoint) {
      const pt = clientToChartPoint(e.clientX, e.clientY);
      if (pt) {
        hoverPoint = { time: pt.time, price: pt.price };
        requestRedraw();
      }
      return;
    }
    if (!dragState) return;
    const pt = clientToChartPoint(e.clientX, e.clientY);
    if (!pt) return;
    const d = dragState.d;
    if (dragState.part === 'p1') {
      d.payload.p1 = { time: pt.time, price: pt.price };
      if (['hline', 'ray', 'text'].includes(d.tool_type)) d.payload.p2 = { ...d.payload.p1 };
    } else if (dragState.part === 'p2') {
      d.payload.p2 = { time: pt.time, price: pt.price };
    } else {
      const dt = pt.time - dragState.startPt.time;
      const dp = pt.price - dragState.startPt.price;
      d.payload.p1 = { time: dragState.origP1.time + dt, price: dragState.origP1.price + dp };
      d.payload.p2 = { time: dragState.origP2.time + dt, price: dragState.origP2.price + dp };
    }
    requestRedraw();
  }

  async function onStagePointerUp() {
    if (!dragState) return;
    const edited = dragState.d;
    dragState = null;
    await persistDrawing(edited);
  }

  // Floating Mini Action Bar when a drawing is selected
  function showObjectMiniBar() {
    const bar = document.getElementById('obj-mini-bar');
    const item = drawings.find(d => d.id === selectedId);
    if (!bar || !item) return hideObjectMiniBar();
    const locked = Boolean(item.payload?.locked);
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:4px;">
        ${PALETTE.map(c => `<button class="obj-color-dot ${item.payload?.color === c ? 'active' : ''}" style="background:${c};" onclick="window.KinetixDrawings.setSelectedColor('${c}')" title="Đổi màu"></button>`).join('')}
      </div>
      <span style="width:1px;height:18px;background:var(--border-subtle);"></span>
      <button class="fav-tool-btn" onclick="window.KinetixDrawings.duplicateSelected()" title="Nhân bản">⧉</button>
      <button class="fav-tool-btn ${locked ? 'active' : ''}" onclick="window.KinetixDrawings.toggleLockSelected()" title="${locked ? 'Mở khóa' : 'Khóa vị trí'}">${locked ? '🔒' : '🔓'}</button>
      <button class="fav-tool-btn" style="color:var(--bear);" onclick="window.KinetixDrawings.deleteSelected()" title="Xóa nét vẽ">✕</button>
    `;
    bar.classList.remove('hidden');
  }

  function hideObjectMiniBar() {
    document.getElementById('obj-mini-bar')?.classList.add('hidden');
  }

  async function setSelectedColor(color) {
    const item = drawings.find(d => d.id === selectedId);
    if (!item) return;
    pushUndoSnapshot();
    item.payload.color = color;
    await persistDrawing(item);
    showObjectMiniBar();
    requestRedraw();
  }

  async function duplicateSelected() {
    const item = drawings.find(d => d.id === selectedId);
    if (!item) return;
    pushUndoSnapshot();
    const copy = JSON.parse(JSON.stringify(item));
    copy.id = 'drw_' + Date.now().toString(36);
    const offsetP = Math.max(0.5, Math.abs((copy.payload.p1.price || 100) * 0.002));
    copy.payload.p1.price += offsetP;
    if (copy.payload.p2) copy.payload.p2.price += offsetP;
    copy.payload.locked = false;
    drawings.push(copy);
    selectedId = copy.id;
    await persistDrawing(copy);
    showObjectMiniBar();
    requestRedraw();
    window.KinetixApp.toast('Đã nhân bản đối tượng.');
  }

  async function toggleLockSelected() {
    const item = drawings.find(d => d.id === selectedId);
    if (!item) return;
    item.payload.locked = !item.payload.locked;
    await persistDrawing(item);
    showObjectMiniBar();
    window.KinetixApp.toast(item.payload.locked ? 'Đã khóa vị trí nét vẽ.' : 'Đã mở khóa nét vẽ.');
  }

  async function deleteSelected() {
    if (!selectedId) return;
    const id = selectedId;
    pushUndoSnapshot();
    selectedId = null;
    hideObjectMiniBar();
    await deleteDrawingById(id);
  }

  function initDraggablePill() {
    const pill = document.getElementById('fav-draw-pill');
    const handle = document.getElementById('fav-drag-handle');
    if (!pill || !handle) return;
    let dragging = false, startX = 0, startY = 0, origLeft = 12, origTop = 0;

    handle.addEventListener('pointerdown', (e) => {
      dragging = true;
      handle.setPointerCapture(e.pointerId);
      const rect = pill.getBoundingClientRect();
      const parentRect = pill.parentElement.getBoundingClientRect();
      origLeft = rect.left - parentRect.left;
      origTop = rect.top - parentRect.top;
      startX = e.clientX;
      startY = e.clientY;
      pill.style.bottom = 'auto';
      pill.style.left = `${origLeft}px`;
      pill.style.top = `${origTop}px`;
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const parentRect = pill.parentElement.getBoundingClientRect();
      const nx = Math.max(6, Math.min(parentRect.width - pill.offsetWidth - 6, origLeft + (e.clientX - startX)));
      const ny = Math.max(6, Math.min(parentRect.height - pill.offsetHeight - 6, origTop + (e.clientY - startY)));
      pill.style.left = `${nx}px`;
      pill.style.top = `${ny}px`;
    });

    handle.addEventListener('pointerup', () => { dragging = false; });
  }

  function toolShortIcon(id) {
    const icons = {
      trendline: '<path d="M4 20 20 4"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="4" r="2"/>',
      ray: '<path d="M5 12h16"/><circle cx="5" cy="12" r="2"/>',
      hline: '<path d="M3 12h18"/>',
      box: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
      channel: '<path d="M4 16 18 4M6 20 20 8"/>',
      fib: '<path d="M3 6h18M3 12h18M3 18h18"/>',
      pricerange: '<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>',
      long_rr: '<rect x="5" y="4" width="14" height="8"/><rect x="5" y="12" width="14" height="8"/>',
      short_rr: '<rect x="5" y="4" width="14" height="8"/><rect x="5" y="12" width="14" height="8"/>',
      text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>'
    };
    return `<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24">${icons[id] || icons.trendline}</svg>`;
  }

  function renderFavoritesPill() {
    const slot = document.getElementById('fav-tools-slot');
    if (!slot) return;
    slot.innerHTML = favorites.slice(0, 4).map(id => `
      <button class="fav-tool-btn ${activeTool === id ? 'active' : ''}" onclick="window.KinetixDrawings.selectTool('${id}')" title="${id}">
        ${toolShortIcon(id)}
      </button>
    `).join('');
    updateUndoRedoBtns();
  }

  function selectTool(id) {
    activeTool = activeTool === id ? null : id;
    pendingPoint = null;
    hoverPoint = null;
    selectedId = null;
    hideObjectMiniBar();
    renderFavoritesPill();
    if (activeTool && window.KinetixApp) {
      window.KinetixApp.toast(`Đang chọn công cụ vẽ: ${activeTool}. Chạm lên biểu đồ để vẽ.`);
    }
    requestRedraw();
  }

  function clearTool() {
    activeTool = null;
    pendingPoint = null;
    hoverPoint = null;
    renderFavoritesPill();
    requestRedraw();
  }

  function toggleMagnet() {
    magnetOn = !magnetOn;
    const btn = document.getElementById('btn-magnet-pill');
    if (btn) btn.classList.toggle('active', magnetOn);
    window.KinetixStorage.triggerHaptic('selection');
    if (window.KinetixApp) window.KinetixApp.toast(magnetOn ? 'Nam châm OHLC: Bật' : 'Nam châm OHLC: Tắt');
  }

  async function saveAllLocal() {
    await window.KinetixStorage.idbSet('drawings', `${currentSym}_${currentTf}`, drawings);
  }

  async function persistDrawing(item) {
    await saveAllLocal();
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      window.KinetixStorage.api('/api/sync/drawings', { method: 'POST', body: item }).catch(() => {});
    }
  }

  async function loadForSymbol(symbol, tf) {
    currentSym = symbol;
    currentTf = tf;
    selectedId = null;
    hideObjectMiniBar();
    const saved = await window.KinetixStorage.idbGet('drawings', `${symbol}_${tf}`);
    drawings = Array.isArray(saved) ? saved : [];
    requestRedraw();
  }

  async function mergeCloudDrawings(cloudList) {
    if (!Array.isArray(cloudList) || !cloudList.length) return;
    const grouped = {};
    for (const d of cloudList) {
      if (!d.symbol || d.is_deleted) continue;
      const key = `${d.symbol}_${d.timeframe || '15m'}`;
      grouped[key] = grouped[key] || [];
      grouped[key].push(d);
    }
    for (const [key, list] of Object.entries(grouped)) {
      const existing = (await window.KinetixStorage.idbGet('drawings', key)) || [];
      const map = new Map(existing.map(x => [x.id, x]));
      for (const item of list) map.set(item.id, item);
      await window.KinetixStorage.idbSet('drawings', key, Array.from(map.values()));
    }
    await loadForSymbol(currentSym, currentTf);
  }

  async function clearAllDrawings() {
    pushUndoSnapshot();
    drawings = [];
    selectedId = null;
    hideObjectMiniBar();
    await saveAllLocal();
    if (window.KinetixChart) window.KinetixChart.clearAiDrawings();
    requestRedraw();
    if (window.KinetixApp) window.KinetixApp.toast('Đã xóa toàn bộ nét vẽ trên biểu đồ này.');
  }

  async function deleteDrawingById(id) {
    drawings = drawings.filter(d => d.id !== id);
    await saveAllLocal();
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      window.KinetixStorage.api(`/api/sync/drawings/${id}`, { method: 'DELETE' }).catch(() => {});
    }
    requestRedraw();
  }

  function toggleStar(toolId, ev) {
    if (ev) ev.stopPropagation();
    if (favorites.includes(toolId)) favorites = favorites.filter(x => x !== toolId);
    else favorites.push(toolId);
    localStorage.setItem('kinetix_fav_tools', JSON.stringify(favorites));
    renderFavoritesPill();
    renderDrawerContent(document.getElementById('draw-search-input')?.value || '');
  }

  function highlightMatch(text, query) {
    const safe = window.KinetixStorage.escapeHtml(text);
    if (!query) return safe;
    const esc = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${esc})`, 'gi'), '<mark class="hl">$1</mark>');
  }

  function renderDrawerContent(query = '') {
    const host = document.getElementById('draw-groups-host');
    if (!host) return;
    const q = query.trim().toLowerCase();
    const html = TOOL_GROUPS.map(g => {
      const matched = g.tools.filter(t => !q || t.label.toLowerCase().includes(q) || g.name.toLowerCase().includes(q));
      if (!matched.length) return '';
      return `
        <div style="margin-bottom:14px;">
          <div style="font-size:12px;color:var(--text-secondary);font-weight:600;margin-bottom:8px;">${highlightMatch(g.name, query)}</div>
          <div class="draw-grid">
            ${matched.map(t => `
              <div class="draw-tile ${activeTool === t.id ? 'active' : ''}" onclick="window.KinetixDrawings.pickFromDrawer('${t.id}')">
                <button class="draw-star-btn ${favorites.includes(t.id) ? 'starred' : ''}" onclick="window.KinetixDrawings.toggleStar('${t.id}', event)" title="Ghim lên thanh Yêu thích">
                  <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24" style="fill:${favorites.includes(t.id) ? 'currentColor' : 'none'}"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                </button>
                ${toolShortIcon(t.id)}
                <div class="draw-tile-label">${highlightMatch(t.label, query)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');
    host.innerHTML = html || '<p style="color:var(--text-muted);">Không tìm thấy công cụ vẽ phù hợp.</p>';
  }

  function pickFromDrawer(id) {
    selectTool(id);
    window.KinetixApp.closeSheet();
  }

  function toggleFavBarVisibility(show) {
    localStorage.setItem('kinetix_show_fav_pill', show ? '1' : '0');
    document.getElementById('fav-draw-pill')?.classList.toggle('hidden', !show);
  }

  function openDrawer() {
    const showFav = localStorage.getItem('kinetix_show_fav_pill') !== '0';
    window.KinetixApp.openSheet('Bản vẽ', `
      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <input id="draw-search-input" class="input" placeholder="Tìm công cụ vẽ (Tia ngang, Fib, OB, Elliott...)" oninput="window.KinetixDrawings.filterDrawer(this.value)">
        <button class="btn btn-bear btn-sm" onclick="window.KinetixDrawings.clearAllDrawings()">Xóa hết</button>
      </div>
      <div id="draw-groups-host"></div>
      <div class="switch-row" style="margin-top:14px;border-top:1px solid var(--border-subtle);padding-top:12px;">
        <span>★ Hiển thị thanh Yêu thích nổi trên Biểu đồ</span>
        <input type="checkbox" class="ios-switch" ${showFav ? 'checked' : ''} onchange="window.KinetixDrawings.toggleFavBarVisibility(this.checked)">
      </div>
    `, true);
    const inp = document.getElementById('draw-search-input');
    if (inp) window.KinetixStorage.attachTelexGuard(inp);
    renderDrawerContent('');
  }

  return {
    init,
    attachToSeries,
    resize: requestRedraw,
    render: requestRedraw,
    selectTool,
    clearTool,
    toggleMagnet,
    undo,
    redo,
    setSelectedColor,
    duplicateSelected,
    toggleLockSelected,
    deleteSelected,
    loadForSymbol,
    mergeCloudDrawings,
    clearAllDrawings,
    deleteDrawingById,
    toggleFavBarVisibility,
    openDrawer,
    filterDrawer: (q) => renderDrawerContent(q),
    pickFromDrawer,
    toggleStar,
    getDrawings: () => drawings
  };
})();
