/**
 * Kinetix Drawing Layer:
 * - 10 functional tools (Trendline, Horizontal Ray, Horizontal Line, Box OB/FVG, Channel, Fib, Price Range, Long RR, Short RR, Text)
 * - OHLC Magnet Snapping
 * - 9-Group TradingView Mobile Drawer with realtime character highlight search & star sync to draggable Favorites Pill
 * - Auto-persist to IndexedDB & Delta Sync to Cloudflare D1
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

  let favorites = JSON.parse(localStorage.getItem('kinetix_fav_tools') || '["ray","pricerange","box"]');
  let drawings = [];
  let activeTool = null;
  let pendingPoint = null;
  let magnetOn = true;
  let currentSym = 'XAUUSD';
  let currentTf = '15m';
  let canvas = null;
  let ctx = null;

  function init() {
    canvas = document.getElementById('drawing-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
    renderFavoritesPill();
    initDraggablePill();

    canvas.addEventListener('pointerdown', onCanvasPointerDown);
    window.addEventListener('resize', resize);
  }

  function resize() {
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = parent.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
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
    slot.innerHTML = favorites.slice(0, 5).map(id => `
      <button class="fav-tool-btn ${activeTool === id ? 'active' : ''}" onclick="window.KinetixDrawings.selectTool('${id}')" title="${id}">
        ${toolShortIcon(id)}
      </button>
    `).join('');
  }

  function selectTool(id) {
    activeTool = activeTool === id ? null : id;
    pendingPoint = null;
    if (canvas) canvas.classList.toggle('drawing-active', Boolean(activeTool));
    renderFavoritesPill();
    if (activeTool && window.KinetixApp) {
      window.KinetixApp.toast(`Đang chọn công cụ vẽ: ${activeTool}. Chạm lên chart để vẽ.`);
    }
  }

  function clearTool() {
    activeTool = null;
    pendingPoint = null;
    if (canvas) canvas.classList.remove('drawing-active');
    renderFavoritesPill();
  }

  function toggleMagnet() {
    magnetOn = !magnetOn;
    const btn = document.getElementById('btn-magnet-toggle');
    if (btn) btn.style.color = magnetOn ? 'var(--accent)' : 'var(--text-secondary)';
    if (window.KinetixApp) window.KinetixApp.toast(magnetOn ? 'Nam châm OHLC: Bật' : 'Nam châm OHLC: Tắt');
  }

  function snapToChartPoint(clientX, clientY) {
    const chart = window.KinetixChart.getChart();
    const series = window.KinetixChart.getMainSeries();
    if (!chart || !series || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let time = chart.timeScale().coordinateToTime(x);
    let price = series.coordinateToPrice(y);
    const candles = window.KinetixChart.getVisibleCandles();
    if (time == null && candles.length) time = candles[candles.length - 1].time;
    if (price == null && candles.length) price = candles[candles.length - 1].close;

    // OHLC Magnet snapping
    if (magnetOn && candles.length) {
      let nearest = candles[0], minDt = Infinity;
      for (const c of candles) {
        const dt = Math.abs(c.time - time);
        if (dt < minDt) { minDt = dt; nearest = c; }
      }
      if (nearest) {
        const candidates = [nearest.open, nearest.high, nearest.low, nearest.close];
        let bestP = price, bestDist = Infinity;
        for (const cp of candidates) {
          const cy = series.priceToCoordinate(cp);
          if (cy != null && Math.abs(cy - y) < 20 && Math.abs(cy - y) < bestDist) {
            bestDist = Math.abs(cy - y);
            bestP = cp;
          }
        }
        price = bestP;
        time = nearest.time;
      }
    }
    return { time, price };
  }

  async function onCanvasPointerDown(e) {
    if (!activeTool) return;
    const pt = snapToChartPoint(e.clientX, e.clientY);
    if (!pt) return;

    const singleClickTools = ['hline', 'ray', 'text'];
    if (singleClickTools.includes(activeTool)) {
      let label = '';
      if (activeTool === 'text') {
        label = prompt('Nhập ghi chú trên biểu đồ:', 'Vùng POI') || '';
        if (!label) return clearTool();
      }
      const item = {
        id: 'drw_' + Date.now().toString(36),
        symbol: currentSym,
        timeframe: currentTf,
        tool_type: activeTool,
        payload: { p1: pt, p2: pt, label, color: '#2962FF' }
      };
      drawings.push(item);
      await persistDrawing(item);
      clearTool();
      render();
      return;
    }

    if (!pendingPoint) {
      pendingPoint = pt;
      if (window.KinetixApp) window.KinetixApp.toast('Chạm điểm thứ 2 để hoàn tất nét vẽ.');
      render();
    } else {
      const item = {
        id: 'drw_' + Date.now().toString(36),
        symbol: currentSym,
        timeframe: currentTf,
        tool_type: activeTool,
        payload: { p1: pendingPoint, p2: pt, color: activeTool === 'short_rr' ? '#F23645' : '#2962FF' }
      };
      drawings.push(item);
      pendingPoint = null;
      await persistDrawing(item);
      clearTool();
      render();
    }
  }

  async function persistDrawing(item) {
    await window.KinetixStorage.idbSet('drawings', `${currentSym}_${currentTf}`, drawings);
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      window.KinetixStorage.api('/api/sync/drawings', { method: 'POST', body: item }).catch(() => {});
    }
  }

  async function loadForSymbol(symbol, tf) {
    currentSym = symbol;
    currentTf = tf;
    const saved = await window.KinetixStorage.idbGet('drawings', `${symbol}_${tf}`);
    drawings = Array.isArray(saved) ? saved : [];
    render();
  }

  async function clearAllDrawings() {
    drawings = [];
    await window.KinetixStorage.idbSet('drawings', `${currentSym}_${currentTf}`, []);
    if (window.KinetixChart) window.KinetixChart.clearAiDrawings();
    render();
    if (window.KinetixApp) window.KinetixApp.toast('Đã xóa toàn bộ nét vẽ trên biểu đồ này.');
  }

  function render() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    const chart = window.KinetixChart.getChart();
    const series = window.KinetixChart.getMainSeries();
    if (!chart || !series) return;

    const toXY = (pt) => {
      const x = chart.timeScale().timeToCoordinate(pt.time);
      const y = series.priceToCoordinate(pt.price);
      if (x == null || y == null) return null;
      return { x, y };
    };

    // 1. Render Indicator & AI Draw Bridge Boxes/Lines
    const overlayBoxes = window.KinetixChart.getOverlayBoxes() || [];
    for (const b of overlayBoxes) {
      const a = toXY({ time: b.time1, price: b.price1 });
      const c = toXY({ time: b.time2, price: b.price2 });
      if (!a || !c) continue;
      ctx.save();
      if (b.tool === 'hline') {
        ctx.strokeStyle = b.color || '#2962FF';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(0, a.y); ctx.lineTo(rect.width, a.y); ctx.stroke();
      } else if (b.tool === 'trendline') {
        ctx.strokeStyle = b.color || '#2962FF';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      } else {
        ctx.fillStyle = b.color || 'rgba(41, 98, 255, 0.2)';
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        const x0 = Math.min(a.x, c.x), y0 = Math.min(a.y, c.y);
        const w = Math.max(24, Math.abs(c.x - a.x)), h = Math.max(10, Math.abs(c.y - a.y));
        ctx.fillRect(x0, y0, w, h);
        ctx.strokeRect(x0, y0, w, h);
        if (b.label) {
          ctx.fillStyle = '#F0F3FA';
          ctx.font = '11px -apple-system, sans-serif';
          ctx.fillText(b.label, x0 + 6, y0 + 13);
        }
      }
      ctx.restore();
    }

    // 2. Render User Drawings
    for (const d of drawings) {
      const p = d.payload || {};
      const a = toXY(p.p1);
      const b = toXY(p.p2 || p.p1);
      if (!a) continue;
      ctx.save();
      ctx.strokeStyle = p.color || '#2962FF';
      ctx.fillStyle = p.color || '#2962FF';
      ctx.lineWidth = 1.8;

      if (d.tool_type === 'hline') {
        ctx.beginPath(); ctx.moveTo(0, a.y); ctx.lineTo(rect.width, a.y); ctx.stroke();
      } else if (d.tool_type === 'ray') {
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(rect.width, a.y); ctx.stroke();
      } else if (d.tool_type === 'text') {
        ctx.font = '600 12px -apple-system, sans-serif';
        ctx.fillStyle = '#F0F3FA';
        ctx.fillText(p.label || 'POI', a.x, a.y - 4);
      } else if (b) {
        if (d.tool_type === 'trendline') {
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        } else if (d.tool_type === 'channel') {
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(a.x, a.y + 36); ctx.lineTo(b.x, b.y + 36); ctx.stroke();
        } else if (d.tool_type === 'box') {
          ctx.fillStyle = 'rgba(41, 98, 255, 0.18)';
          ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
          ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        } else if (d.tool_type === 'fib') {
          const levels = [0, 0.382, 0.5, 0.618, 0.786, 1];
          const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
          for (const lv of levels) {
            const yy = a.y + (b.y - a.y) * lv;
            ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.stroke();
            ctx.fillStyle = '#9CA3B5';
            ctx.font = '10px monospace';
            ctx.fillText(`${lv.toFixed(3)}`, x1 + 4, yy + 3);
          }
        } else if (d.tool_type === 'pricerange') {
          const diff = p.p2.price - p.p1.price;
          const pct = p.p1.price ? (diff / p.p1.price) * 100 : 0;
          ctx.fillStyle = diff >= 0 ? 'rgba(8,153,129,0.2)' : 'rgba(242,54,69,0.2)';
          ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
          ctx.fillStyle = '#F0F3FA';
          ctx.font = '11px monospace';
          ctx.fillText(`${diff >= 0 ? '+' : ''}${diff.toFixed(2)} (${pct.toFixed(2)}%)`, Math.min(a.x, b.x) + 6, Math.min(a.y, b.y) - 6);
        } else if (d.tool_type === 'long_rr' || d.tool_type === 'short_rr') {
          const isLong = d.tool_type === 'long_rr';
          const riskPx = Math.max(16, Math.abs(b.y - a.y));
          const rewardPx = riskPx * 2;
          const x0 = Math.min(a.x, b.x), w = Math.max(70, Math.abs(b.x - a.x));
          // Reward box (2R)
          ctx.fillStyle = 'rgba(8, 153, 129, 0.24)';
          ctx.fillRect(x0, isLong ? a.y - rewardPx : a.y, w, rewardPx);
          // Risk box (1R)
          ctx.fillStyle = 'rgba(242, 54, 69, 0.24)';
          ctx.fillRect(x0, isLong ? a.y : a.y - riskPx, w, riskPx);
          ctx.fillStyle = '#F0F3FA';
          ctx.font = '600 11px monospace';
          ctx.fillText(`${isLong ? 'LONG' : 'SHORT'} 1:2 RR`, x0 + 6, a.y - 4);
        }
      }
      ctx.restore();
    }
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
        <input id="draw-search-input" class="input" placeholder="Tìm kiếm công cụ vẽ (Tia ngang, Fib, OB, Elliott...)" oninput="window.KinetixDrawings.filterDrawer(this.value)">
        <button class="btn btn-bear btn-sm" onclick="window.KinetixDrawings.clearAllDrawings()">Xóa hết</button>
      </div>
      <div id="draw-groups-host"></div>
      <div class="switch-row" style="margin-top:14px;border-top:1px solid var(--border-subtle);padding-top:12px;">
        <span>★ Hiển thị mục yêu thích trên Biểu đồ</span>
        <input type="checkbox" class="ios-switch" ${showFav ? 'checked' : ''} onchange="window.KinetixDrawings.toggleFavBarVisibility(this.checked)">
      </div>
    `, true);
    const inp = document.getElementById('draw-search-input');
    if (inp) window.KinetixStorage.attachTelexGuard(inp);
    renderDrawerContent('');
  }

  async function deleteDrawingById(id) {
    drawings = drawings.filter(d => d.id !== id);
    await window.KinetixStorage.idbSet('drawings', `${currentSym}_${currentTf}`, drawings);
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      window.KinetixStorage.api(`/api/sync/drawings/${id}`, { method: 'DELETE' }).catch(() => {});
    }
    render();
  }

  return {
    init,
    toggleFavBarVisibility,
    deleteDrawingById,
    getDrawings: () => drawings,
    resize,
    render,
    selectTool,
    clearTool,
    toggleMagnet,
    loadForSymbol,
    clearAllDrawings,
    openDrawer,
    filterDrawer: (q) => renderDrawerContent(q),
    pickFromDrawer,
    toggleStar
  };
})();
