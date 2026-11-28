/**
 * Kinetix Terminal — Master Frontend Orchestrator
 * Handles Watchlist, Symbol Overview, 3D Wheel Picker + Haptics, 2-Snap Fluid Bottom Sheet,
 * Auth (Email + Google OAuth Web/APK Deep Link + ?reset_token=), Dynamic Plans & VietQR Checkout,
 * News, NFP/Macro MT5 CSV Analyzer, Pine Script Hub, Alerts, and Trade Journal.
 */
window.KinetixApp = (function () {
  const TIMEFRAMES = ['1m', '3m', '5m', '15m', '30m', '1h', '4h', '1d', '1w'];
  const DEFAULT_WATCHLIST = [
    { name: 'Tiền điện tử', open: true, items: [
      { symbol: 'BTCUSDT', desc: 'Bitcoin / TetherUS', price: 94250.45, chg: 1.42 },
      { symbol: 'ETHUSDT', desc: 'Ethereum / TetherUS', price: 3328.12, chg: 0.85 },
      { symbol: 'SOLUSDT', desc: 'Solana / TetherUS', price: 218.64, chg: -0.94 }
    ]},
    { name: 'Ngoại hối & Kim loại', open: true, items: [
      { symbol: 'XAUUSD', desc: 'Vàng giao ngay / USD', price: 2684.55, chg: 0.68 },
      { symbol: 'EURUSD', desc: 'Euro / Đô la Mỹ', price: 1.08452, chg: -0.21 },
      { symbol: 'GBPUSD', desc: 'Bảng Anh / Đô la Mỹ', price: 1.26841, chg: 0.14 },
      { symbol: 'USDJPY', desc: 'Đô la Mỹ / Yên Nhật', price: 152.425, chg: 0.35 }
    ]},
    { name: 'Hợp đồng Tương lai', open: true, items: [
      { symbol: 'NQ1!', desc: 'E-mini Nasdaq 100', price: 21158.25, chg: 0.92 },
      { symbol: 'US30', desc: 'Dow Jones Industrial', price: 43910.50, chg: 0.41 }
    ]}
  ];

  let watchlistGroups = JSON.parse(localStorage.getItem('kinetix_watchlist') || 'null') || DEFAULT_WATCHLIST;
  let publicConfig = null;
  let currentUser = null;
  let currentFeatures = {};
  let currentPlan = null;
  let localAlerts = JSON.parse(localStorage.getItem('kinetix_alerts') || '[]');
  let overviewSymbol = 'XAUUSD';
  let overviewTf = '15m';
  let miniChart = null;
  let wheelCallback = null;
  let wheelItems = [];
  let resetTokenFromUrl = '';
  let activeQrPollTimer = null;
  let wlTickerWs = null;

  async function bootstrap() {
    registerServiceWorker();
    initBottomSheetDrag();
    initOverviewStickyScroll();
    bindSearchInputs();
    handleDeepLinksAndUrlParams();

    renderWatchlist();
    connectCryptoWatchlistStream();
    window.KinetixDrawings.init();
    window.KinetixAI.init();

    await loadPublicConfig();
    if (window.KinetixStorage.getToken()) {
      await fetchCurrentUser();
    }
    refreshWatchlistQuotes(false);
    renderAccountView();
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function bindSearchInputs() {
    const wlInp = document.getElementById('wl-search-input');
    if (wlInp) {
      window.KinetixStorage.attachTelexGuard(wlInp);
      wlInp.addEventListener('input', () => renderWatchlist(wlInp.value.trim()));
    }
  }

  function handleDeepLinksAndUrlParams() {
    const processUrl = (rawUrl) => {
      try {
        const u = new URL(rawUrl);
        const authToken = u.searchParams.get('auth_token');
        const authErr = u.searchParams.get('auth_error');
        const resetTok = u.searchParams.get('reset_token');

        if (authToken) {
          window.KinetixStorage.setToken(authToken);
          history.replaceState({}, '', location.pathname);
          toast('Đăng nhập Google thành công!');
          fetchCurrentUser().then(() => renderAccountView());
        } else if (authErr) {
          history.replaceState({}, '', location.pathname);
          toast('Đăng nhập Google không thành công. Vui lòng thử lại.');
        }

        if (resetTok) {
          resetTokenFromUrl = resetTok;
          history.replaceState({}, '', location.pathname);
          document.getElementById('reset-password-modal')?.classList.add('open');
        }
      } catch (_) {}
    };

    processUrl(window.location.href);

    // Capacitor 6 Android APK Deep Link listener (kinetix://auth?auth_token=...)
    try {
      const capApp = window.Capacitor?.Plugins?.App;
      if (capApp && capApp.addListener) {
        capApp.addListener('appUrlOpen', (data) => {
          if (data && data.url) {
            processUrl(data.url.replace(/^kinetix:\/\//, 'https://kinetix.local/'));
            window.Capacitor?.Plugins?.Browser?.close?.().catch(() => {});
          }
        });
      }
    } catch (_) {}
  }

  async function loadPublicConfig() {
    if (!window.KinetixStorage.getApiBase()) return;
    try {
      const cfg = await window.KinetixStorage.api('/api/public/config');
      publicConfig = cfg;
      if (cfg.app_name) {
        document.title = cfg.app_name;
        const b = document.getElementById('app-brand-name');
        if (b) b.textContent = cfg.app_name;
      }
      if (cfg.announcement) {
        document.getElementById('announcement-text').textContent = cfg.announcement;
        document.getElementById('global-announcement').classList.remove('hidden');
      }
    } catch (_) {}
  }

  async function fetchCurrentUser() {
    if (!window.KinetixStorage.getToken() || !window.KinetixStorage.getApiBase()) return;
    try {
      const res = await window.KinetixStorage.api('/api/auth/me');
      currentUser = res.user;
      currentFeatures = res.features || {};
      currentPlan = res.plan || null;

      const authBtn = document.getElementById('btn-open-auth');
      if (authBtn) authBtn.textContent = currentUser.name?.slice(0, 12) || 'Tài khoản';
      const admBtn = document.getElementById('btn-open-admin');
      if (admBtn) admBtn.classList.toggle('hidden', !(currentUser.role === 'super_admin' || currentUser.role === 'admin'));

      window.KinetixAI.loadSentinelRules();
      syncAlertsFromCloud();
    } catch (err) {
      if (err.status === 401) {
        window.KinetixStorage.setToken('');
        currentUser = null;
      }
    }
  }

  function getFeature(key, fallback = true) {
    if (currentUser && (currentUser.role === 'super_admin' || currentUser.role === 'admin')) {
      return typeof fallback === 'number' ? 999 : true;
    }
    if (currentFeatures && currentFeatures[key] !== undefined) return currentFeatures[key];
    return fallback;
  }

  // --------------------------------------------------------------------------
  // WATCHLIST RENDER (PIPS SUPERSCRIPT + TICK FLASH + LIVE BINANCE STREAM)
  // --------------------------------------------------------------------------
  function formatPriceWithSuperscript(price, symbol) {
    if (price == null || !Number.isFinite(price)) return '--';
    const isFx = /^(EUR|GBP|AUD|NZD|USD)/.test(symbol) && !symbol.includes('JPY') && !symbol.includes('XAU');
    const dec = isFx ? 5 : (symbol.includes('JPY') ? 3 : 2);
    const fixed = Number(price).toFixed(dec);
    const main = fixed.slice(0, -1);
    const last = fixed.slice(-1);
    return `${main}<span class="pip-sup">${last}</span>`;
  }

  function renderWatchlist(filter = '') {
    const host = document.getElementById('watchlist-groups-container');
    if (!host) return;
    const q = filter.toLowerCase();
    host.innerHTML = watchlistGroups.map((grp, gIdx) => {
      const items = grp.items.filter(it => !q || it.symbol.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q));
      if (!items.length && q) return '';
      return `
        <div class="wl-group">
          <div class="wl-group-header" onclick="window.KinetixApp.toggleWatchlistGroup(${gIdx})">
            <span>${window.KinetixStorage.escapeHtml(grp.name)} (${items.length})</span>
            <span>${grp.open ? '▾' : '▸'}</span>
          </div>
          ${grp.open ? items.map(it => {
            const up = Number(it.chg || 0) >= 0;
            return `
              <div class="wl-row" id="wl-row-${it.symbol.replace(/[^A-Z0-9]/gi, '_')}" onclick="window.KinetixApp.openSymbolOverview('${it.symbol}')">
                <div style="min-width:0;">
                  <div class="wl-sym-name">${window.KinetixStorage.escapeHtml(it.symbol)}</div>
                  <div class="wl-sym-sub">${window.KinetixStorage.escapeHtml(it.desc)}</div>
                </div>
                <div class="wl-price-col mono" id="wl-px-${it.symbol.replace(/[^A-Z0-9]/gi, '_')}">${formatPriceWithSuperscript(it.price, it.symbol)}</div>
                <div class="wl-chg-col">
                  <span class="chg-pill ${up ? 'chg-up' : 'chg-down'}" id="wl-ch-${it.symbol.replace(/[^A-Z0-9]/gi, '_')}">${up ? '+' : ''}${Number(it.chg || 0).toFixed(2)}%</span>
                </div>
              </div>
            `;
          }).join('') : ''}
        </div>
      `;
    }).join('');
  }

  function toggleWatchlistGroup(idx) {
    watchlistGroups[idx].open = !watchlistGroups[idx].open;
    localStorage.setItem('kinetix_watchlist', JSON.stringify(watchlistGroups));
    renderWatchlist();
  }

  function updateWatchlistPriceDom(symbol, newPrice, chgPct) {
    const key = symbol.replace(/[^A-Z0-9]/gi, '_');
    const row = document.getElementById(`wl-row-${key}`);
    const pxEl = document.getElementById(`wl-px-${key}`);
    const chEl = document.getElementById(`wl-ch-${key}`);
    let prevPrice = null;
    for (const g of watchlistGroups) {
      const f = g.items.find(i => i.symbol === symbol);
      if (f) {
        prevPrice = f.price;
        f.price = newPrice;
        if (chgPct !== undefined) f.chg = chgPct;
      }
    }
    if (pxEl) pxEl.innerHTML = formatPriceWithSuperscript(newPrice, symbol);
    if (chEl && chgPct !== undefined) {
      const up = chgPct >= 0;
      chEl.className = `chg-pill ${up ? 'chg-up' : 'chg-down'}`;
      chEl.textContent = `${up ? '+' : ''}${chgPct.toFixed(2)}%`;
    }
    if (row && prevPrice !== null && newPrice !== prevPrice) {
      row.classList.remove('tick-flash-up', 'tick-flash-down');
      void row.offsetWidth;
      row.classList.add(newPrice > prevPrice ? 'tick-flash-up' : 'tick-flash-down');
    }
  }

  function connectCryptoWatchlistStream() {
    try {
      if (wlTickerWs) wlTickerWs.close();
      wlTickerWs = new WebSocket('wss://stream.binance.com:9443/stream?streams=btcusdt@miniTicker/ethusdt@miniTicker/solusdt@miniTicker');
      wlTickerWs.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          const d = msg.data;
          if (!d || !d.s) return;
          const close = parseFloat(d.c), open = parseFloat(d.o);
          const pct = open ? ((close - open) / open) * 100 : 0;
          updateWatchlistPriceDom(d.s, close, pct);
        } catch (_) {}
      };
    } catch (_) {}
  }

  async function refreshWatchlistQuotes(showToast = false) {
    if (!window.KinetixStorage.getApiBase()) return;
    try {
      const syms = watchlistGroups.flatMap(g => g.items.map(i => i.symbol)).slice(0, 10).join(',');
      const res = await window.KinetixStorage.api(`/api/market/quotes?symbols=${encodeURIComponent(syms)}`);
      for (const q of (res.quotes || [])) {
        if (q.price != null) updateWatchlistPriceDom(q.symbol, q.price, q.changePct);
      }
      if (showToast) toast('Đã cập nhật báo giá thị trường.');
    } catch (_) {}
  }

  function openAddSymbolSheet() {
    openSheet('Thêm mã vào Danh sách theo dõi', `
      <div class="field"><label>Mã giao dịch (VD: XAGUSD, BNBUSDT, USOIL, SPX500)</label><input id="add-sym-code" class="input mono" placeholder="VD: BNBUSDT"></div>
      <div class="field"><label>Mô tả</label><input id="add-sym-desc" class="input" placeholder="Binance Coin / Tether"></div>
      <div class="field"><label>Nhóm</label>
        <select id="add-sym-grp" class="select">${watchlistGroups.map((g, i) => `<option value="${i}">${window.KinetixStorage.escapeHtml(g.name)}</option>`).join('')}</select>
      </div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.confirmAddSymbol()">Thêm vào Danh sách</button>
    `);
  }

  function confirmAddSymbol() {
    const sym = document.getElementById('add-sym-code')?.value.trim().toUpperCase();
    const desc = document.getElementById('add-sym-desc')?.value.trim() || sym;
    const gIdx = Number(document.getElementById('add-sym-grp')?.value || 0);
    if (!sym) return;
    watchlistGroups[gIdx].items.push({ symbol: sym, desc, price: null, chg: 0 });
    localStorage.setItem('kinetix_watchlist', JSON.stringify(watchlistGroups));
    renderWatchlist();
    closeSheet();
    refreshWatchlistQuotes(true);
  }

  // --------------------------------------------------------------------------
  // SYMBOL OVERVIEW SCREEN (STICKY HEADER + MINI AREA CHART + 3 GAUGES)
  // --------------------------------------------------------------------------
  function initOverviewStickyScroll() {
    const scroller = document.getElementById('overview-scroll');
    const mini = document.getElementById('overview-sticky-mini');
    if (!scroller || !mini) return;
    scroller.addEventListener('scroll', () => {
      mini.classList.toggle('visible', scroller.scrollTop > 56);
    });
  }

  async function openSymbolOverview(symbol) {
    overviewSymbol = symbol;
    document.getElementById('symbol-overview-overlay')?.classList.add('open');
    document.getElementById('ov-hero-sym').textContent = `${symbol} · Kinetix Feed`;
    document.getElementById('ov-mini-sym').textContent = symbol;

    const tfChips = document.getElementById('ov-tf-chips');
    if (tfChips) {
      tfChips.innerHTML = ['5m', '15m', '1h', '4h', '1d'].map(tf => `
        <button class="chip-btn ${tf === overviewTf ? 'active' : ''}" onclick="window.KinetixApp.loadOverviewTechnicals('${tf}')">${tf}</button>
      `).join('');
    }
    await loadOverviewTechnicals(overviewTf);
  }

  async function loadOverviewTechnicals(tf) {
    overviewTf = tf;
    document.querySelectorAll('#ov-tf-chips .chip-btn').forEach(b => b.classList.toggle('active', b.textContent === tf));
    const { candles } = await window.KinetixDatafeed.loadCandles(overviewSymbol, tf);
    if (!candles.length) return;
    const last = candles[candles.length - 1];
    const first = candles[0];
    const chg = last.close - first.open;
    const pct = first.open ? (chg / first.open) * 100 : 0;
    const up = chg >= 0;
    const dec = last.close < 10 ? 5 : 2;

    document.getElementById('ov-hero-price').innerHTML = formatPriceWithSuperscript(last.close, overviewSymbol);
    document.getElementById('ov-hero-change').innerHTML = `<span style="color:${up ? 'var(--bull)' : 'var(--bear)'}">${up ? '+' : ''}${chg.toFixed(dec)} (${up ? '+' : ''}${pct.toFixed(2)}%)</span>`;
    document.getElementById('ov-mini-price').textContent = last.close.toFixed(dec);
    document.getElementById('ov-mini-price').style.color = up ? 'var(--bull)' : 'var(--bear)';

    // Render Mini Area Chart
    const box = document.getElementById('mini-area-chart');
    if (box && window.LightweightCharts) {
      box.innerHTML = '';
      miniChart = window.LightweightCharts.createChart(box, {
        width: box.clientWidth || 320, height: 170,
        layout: { background: { type: 'solid', color: '#0D0E12' }, textColor: '#666E80' },
        grid: { vertLines: { visible: false }, horzLines: { visible: false } },
        rightPriceScale: { visible: false }, timeScale: { visible: false },
        handleScroll: false, handleScale: false
      });
      const area = miniChart.addAreaSeries({
        lineColor: up ? '#089981' : '#F23645',
        topColor: up ? 'rgba(8,153,129,0.28)' : 'rgba(242,54,69,0.28)',
        bottomColor: 'rgba(0,0,0,0)',
        lineWidth: 2
      });
      area.setData(candles.slice(-80).map(c => ({ time: c.time, value: c.close })));
      miniChart.timeScale().fitContent();
    }

    window.KinetixGauges.renderInto(
      document.getElementById('ov-gauges-container'),
      document.getElementById('ov-pivots-table'),
      candles
    );
  }

  function closeSymbolOverview() {
    document.getElementById('symbol-overview-overlay')?.classList.remove('open');
  }

  function openChartFromOverview() {
    closeSymbolOverview();
    switchTab('chart');
    window.KinetixChart.loadSymbol(overviewSymbol, overviewTf);
  }

  async function switchOverviewTab(tab, btn) {
    btn.parentElement.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    ['tech', 'news', 'nfp'].forEach(t => document.getElementById(`ov-tab-${t}`)?.classList.toggle('hidden', t !== tab));
    if (tab === 'news') await renderNewsInto(document.getElementById('ov-tab-news'), overviewSymbol);
    if (tab === 'nfp') await renderMacroInto(document.getElementById('ov-tab-nfp'), overviewSymbol);
  }

  // --------------------------------------------------------------------------
  // NAVIGATION & 3D WHEEL PICKER (WITH HAPTICS)
  // --------------------------------------------------------------------------
  function switchTab(tab) {
    document.querySelectorAll('.view-pane').forEach(v => v.classList.remove('active'));
    document.getElementById(`view-${tab}`)?.classList.add('active');
    document.querySelectorAll('#bottom-nav .nav-item').forEach(n => n.classList.toggle('active', n.dataset.tab === tab));

    if (tab === 'chart') {
      window.KinetixChart.init();
      if (!window.KinetixChart.getAllCandles().length) {
        window.KinetixChart.loadSymbol(overviewSymbol || 'XAUUSD', '15m');
      }
      setTimeout(() => window.KinetixDrawings.resize(), 60);
    } else if (tab === 'discover') {
      loadDiscoverCurrentTab();
    } else if (tab === 'account') {
      renderAccountView();
    }
  }

  function openWheelPicker(items, currentVal, onSelect) {
    wheelItems = items;
    wheelCallback = onSelect;
    const scroller = document.getElementById('wheel-scroller');
    const overlay = document.getElementById('wheel-picker-overlay');
    if (!scroller || !overlay) return;

    scroller.innerHTML = items.map((val, idx) => `
      <div class="wheel-item ${val === currentVal ? 'selected' : ''}" data-idx="${idx}" onclick="window.KinetixApp.commitWheelIndex(${idx})">${window.KinetixStorage.escapeHtml(val)}</div>
    `).join('');

    overlay.classList.add('open');
    const startIdx = Math.max(0, items.indexOf(currentVal));
    scroller.scrollTop = startIdx * 44;

    let lastSnapped = startIdx;
    scroller.onscroll = () => {
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(scroller.scrollTop / 44)));
      if (idx !== lastSnapped) {
        lastSnapped = idx;
        window.KinetixStorage.triggerHaptic('selection');
        scroller.querySelectorAll('.wheel-item').forEach((el, i) => el.classList.toggle('selected', i === idx));
      }
    };
  }

  function commitWheelIndex(idx) {
    const val = wheelItems[idx];
    closeWheelPicker();
    if (val && typeof wheelCallback === 'function') wheelCallback(val);
  }

  function closeWheelPicker() {
    document.getElementById('wheel-picker-overlay')?.classList.remove('open');
  }

  function openSymbolWheel() {
    const syms = watchlistGroups.flatMap(g => g.items.map(i => i.symbol));
    openWheelPicker(syms, window.KinetixChart.getSymbol(), (sym) => {
      window.KinetixChart.loadSymbol(sym, window.KinetixChart.getTf());
    });
  }

  function openTimeframeWheel() {
    openWheelPicker(TIMEFRAMES, window.KinetixChart.getTf(), (tf) => {
      window.KinetixChart.loadSymbol(window.KinetixChart.getSymbol(), tf);
    });
  }

  // --------------------------------------------------------------------------
  // 2-SNAP FLUID BOTTOM SHEET (APPLE VELOCITY PROJECTION & RUBBER-BANDING)
  // --------------------------------------------------------------------------
  function openSheet(title, bodyHtml, startFull = false) {
    document.getElementById('sheet-title').textContent = title;
    document.getElementById('sheet-body').innerHTML = bodyHtml;
    document.getElementById('sheet-backdrop')?.classList.add('open');
    const sheet = document.getElementById('bottom-sheet');
    if (sheet) {
      sheet.style.transform = '';
      sheet.classList.add('open');
      sheet.classList.toggle('snap-full', Boolean(startFull));
    }
  }

  function closeSheet() {
    document.getElementById('sheet-backdrop')?.classList.remove('open');
    const sheet = document.getElementById('bottom-sheet');
    if (sheet) {
      sheet.style.transform = '';
      sheet.classList.remove('open', 'snap-full');
    }
  }

  function initBottomSheetDrag() {
    const handle = document.getElementById('sheet-handle-zone');
    const sheet = document.getElementById('bottom-sheet');
    if (!handle || !sheet) return;
    let dragging = false, startY = 0, baseOffset = 0, lastY = 0, lastT = 0, velocity = 0;

    handle.addEventListener('pointerdown', (e) => {
      dragging = true;
      handle.setPointerCapture(e.pointerId);
      startY = lastY = e.clientY;
      lastT = performance.now();
      velocity = 0;
      baseOffset = sheet.classList.contains('snap-full') ? 0 : window.innerHeight * 0.34;
      sheet.style.transition = 'none';
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      velocity = ((e.clientY - lastY) / dt) * 1000;
      lastY = e.clientY;
      lastT = now;
      let nextY = baseOffset + (e.clientY - startY);
      if (nextY < 0) nextY = (nextY * 180 * 0.55) / (180 + 0.55 * Math.abs(nextY)); // Rubber-banding
      sheet.style.transform = `translateY(${nextY}px)`;
    });

    handle.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      sheet.style.transition = '';
      const currentY = baseOffset + (lastY - startY);
      const projected = currentY + (velocity / 1000) * (0.99 / (1 - 0.99));
      sheet.style.transform = '';
      if (projected > window.innerHeight * 0.54) {
        closeSheet();
      } else if (projected < window.innerHeight * 0.16) {
        sheet.classList.add('snap-full');
      } else {
        sheet.classList.remove('snap-full');
      }
    });
  }

  // --------------------------------------------------------------------------
  // CHART SHEETS: INDICATORS, ALERTS, ANALYSIS HUB & MT5 CSV IMPORT
  // --------------------------------------------------------------------------
  function openIndicatorsSheet() {
    openSheet('Chỉ báo Web Worker & Pine Script', `
      <div class="card">
        <div class="card-title">Chỉ báo Tích hợp (0ms khi ẩn mắt)</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button class="btn" style="justify-content:space-between;" onclick="window.KinetixChart.addIndicator({builtinId:'ema',name:'EMA 20',schema:[{key:'length',label:'Chu kỳ',type:'int',default:20},{key:'color',label:'Màu',type:'color',default:'#2962FF'}]});window.KinetixApp.closeSheet();"><span>EMA (Đường trung bình hàm mũ)</span><strong>+ Thêm</strong></button>
          <button class="btn" style="justify-content:space-between;" onclick="window.KinetixChart.addIndicator({builtinId:'ema200',name:'EMA 200',schema:[{key:'length',label:'Chu kỳ',type:'int',default:200},{key:'color',label:'Màu',type:'color',default:'#F59E0B'}]});window.KinetixApp.closeSheet();"><span>EMA 200 (Xu hướng lớn)</span><strong>+ Thêm</strong></button>
          <button class="btn" style="justify-content:space-between;" onclick="window.KinetixChart.addIndicator({builtinId:'vwap',name:'VWAP Phiên',schema:[{key:'color',label:'Màu VWAP',type:'color',default:'#EAB308'}]});window.KinetixApp.closeSheet();"><span>VWAP (Giá trung bình khối lượng)</span><strong>+ Thêm</strong></button>
          <button class="btn" style="justify-content:space-between;" onclick="window.KinetixChart.addIndicator({builtinId:'bb',name:'Bollinger Bands',schema:[{key:'length',label:'Chu kỳ',type:'int',default:20},{key:'mult',label:'Độ lệch',type:'float',default:2},{key:'color',label:'Màu',type:'color',default:'#2962FF'}]});window.KinetixApp.closeSheet();"><span>Bollinger Bands (20, 2)</span><strong>+ Thêm</strong></button>
          <button class="btn" style="justify-content:space-between;" onclick="window.KinetixChart.addIndicator({builtinId:'smc_structure',name:'SMC BOS & OB',schema:[{key:'left',label:'Pivot Trái',type:'int',default:4},{key:'right',label:'Pivot Phải',type:'int',default:4}]});window.KinetixApp.closeSheet();"><span>SMC Structure (BOS + Bull/Bear OB)</span><strong>+ Thêm</strong></button>
        </div>
      </div>
      <div class="card">
        <div class="card-title">Trình biên tập JS Indicator / Pine Script</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px;">Gắn không giới hạn chỉ báo tự code chạy trong Web Worker cô lập, hoặc yêu cầu Quant AI viết Indicator tự động.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixApp.closeSheet();window.KinetixApp.switchTab('discover');window.KinetixApp.switchDiscoverTab('pine');">Mở Kho Pine Script</button>
          <button class="btn" onclick="window.KinetixApp.closeSheet();window.KinetixApp.switchTab('ai');window.KinetixAI.applyQuickPrompt('indicator_gen');">Nhờ AI viết Chỉ báo</button>
        </div>
      </div>
    `);
  }

  function openAnalysisHubSheet() {
    openSheet('Trung tâm Phân tích & Dữ liệu', `
      <div class="card">
        <div class="card-title">Loại biểu đồ</div>
        <div class="grid-2">
          <button class="btn" onclick="window.KinetixChart.setChartType('candlestick');window.KinetixApp.closeSheet();">Nến Nhật (Candles)</button>
          <button class="btn" onclick="window.KinetixChart.setChartType('heikin_ashi');window.KinetixApp.closeSheet();">Heikin Ashi</button>
          <button class="btn" onclick="window.KinetixChart.setChartType('area');window.KinetixApp.closeSheet();">Vùng (Area)</button>
          <button class="btn" onclick="window.KinetixChart.setChartType('line');window.KinetixApp.closeSheet();">Đường (Line)</button>
        </div>
      </div>
      <div class="card">
        <div class="card-title">Nhập dữ liệu Nến lịch sử MT5 (CSV/JSON)</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px;">Vượt giới hạn 2 tuần M1/M5 của bản miễn phí: nhập tệp CSV xuất từ MetaTrader 5 để lưu trực tiếp vào IndexedDB máy bạn & cấp dữ liệu cho bộ phân tích NFP.</p>
        <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.triggerMt5Import()">Chọn file CSV/JSON MT5 cho ${window.KinetixChart.getSymbol()} (${window.KinetixChart.getTf()})</button>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn" style="flex:1;" onclick="window.KinetixApp.closeSheet();window.KinetixAI.openSentinelModal()">AI Sentinel Live</button>
        <button class="btn" style="flex:1;" onclick="window.KinetixApp.closeSheet();window.KinetixReplay.snapshotToJournal()">Chụp lưu Nhật ký</button>
      </div>
    `);
  }

  function triggerMt5Import() {
    const inp = document.getElementById('hidden-csv-input');
    if (!inp) return;
    inp.value = '';
    inp.onchange = async () => {
      const file = inp.files?.[0];
      if (!file) return;
      try {
        const sym = window.KinetixChart.getSymbol();
        const tf = window.KinetixChart.getTf();
        const res = await window.KinetixDatafeed.importMt5File(file, sym, tf);
        toast(`Đã nhập ${res.count.toLocaleString()} nến MT5 (${sym} ${tf}). Tổng lưu máy: ${res.total.toLocaleString()} nến!`);
        closeSheet();
        window.KinetixChart.loadSymbol(sym, tf);
      } catch (err) {
        toast(err.message);
      }
    };
    inp.click();
  }

  // ALERTS
  async function syncAlertsFromCloud() {
    try {
      const res = await window.KinetixStorage.api('/api/alerts');
      localAlerts = res.alerts || [];
      localStorage.setItem('kinetix_alerts', JSON.stringify(localAlerts));
    } catch (_) {}
  }

  function openAlertsSheet() {
    const sym = window.KinetixChart.getSymbol();
    const lastPx = window.KinetixChart.getVisibleCandles().slice(-1)[0]?.close || '';
    openSheet(`Cảnh báo Giá & Telegram (${sym})`, `
      <div class="card">
        <div class="grid-2">
          <div class="field"><label>Điều kiện</label>
            <select id="alt-cond" class="select">
              <option value="cross_above">Giá vượt lên trên</option>
              <option value="cross_below">Giá giảm xuống dưới</option>
            </select>
          </div>
          <div class="field"><label>Mức giá mục tiêu</label><input id="alt-price" type="number" step="0.01" class="input mono" value="${lastPx}"></div>
        </div>
        <div class="field"><label>Nội dung thông báo</label><input id="alt-msg" class="input" placeholder="VD: Vàng chạm vùng OB H1 chờ tín hiệu"></div>
        <div class="switch-row"><span>Bắn sang Telegram Bot cá nhân</span><input id="alt-tg" type="checkbox" checked></div>
        <div class="switch-row"><span>Gửi Email cảnh báo</span><input id="alt-em" type="checkbox"></div>
        <button class="btn btn-primary" style="width:100%;margin-top:10px;" onclick="window.KinetixApp.createAlert()">Tạo Cảnh báo</button>
      </div>
      ${localAlerts.map(a => `
        <div class="switch-row">
          <div><strong>${a.symbol}</strong> ${a.condition_type === 'cross_above' ? '≥' : '≤'} <span class="mono">${a.target_value}</span><div style="font-size:11px;color:var(--text-secondary);">${window.KinetixStorage.escapeHtml(a.message)}</div></div>
          <button class="btn btn-sm btn-ghost" onclick="window.KinetixApp.deleteAlert('${a.id}')">Xóa</button>
        </div>
      `).join('') || '<p style="color:var(--text-secondary);">Chưa có cảnh báo nào đang bật.</p>'}
    `);
  }

  async function createAlert() {
    const payload = {
      symbol: window.KinetixChart.getSymbol(),
      timeframe: window.KinetixChart.getTf(),
      condition_type: document.getElementById('alt-cond').value,
      target_value: parseFloat(document.getElementById('alt-price').value),
      message: document.getElementById('alt-msg').value.trim() || 'Chạm mốc giá cảnh báo',
      notify_telegram: document.getElementById('alt-tg').checked,
      notify_email: document.getElementById('alt-em').checked
    };
    if (!Number.isFinite(payload.target_value)) return toast('Vui lòng nhập mức giá hợp lệ.');
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      try {
        await window.KinetixStorage.api('/api/alerts', { method: 'POST', body: payload });
        await syncAlertsFromCloud();
      } catch (err) {
        return toast(err.message);
      }
    } else {
      localAlerts.unshift({ id: 'la_' + Date.now(), ...payload, is_active: 1 });
      localStorage.setItem('kinetix_alerts', JSON.stringify(localAlerts));
    }
    toast('Đã tạo cảnh báo thành công.');
    openAlertsSheet();
  }

  async function deleteAlert(id) {
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      await window.KinetixStorage.api(`/api/alerts/${id}`, { method: 'DELETE' }).catch(() => {});
      await syncAlertsFromCloud();
    } else {
      localAlerts = localAlerts.filter(a => a.id !== id);
      localStorage.setItem('kinetix_alerts', JSON.stringify(localAlerts));
    }
    openAlertsSheet();
  }

  function checkLocalAlerts(symbol, price) {
    for (const a of localAlerts) {
      if (!a.is_active || a.symbol !== symbol) continue;
      const hit = (a.condition_type === 'cross_above' && price >= a.target_value)
        || (a.condition_type === 'cross_below' && price <= a.target_value);
      if (hit) {
        a.is_active = 0;
        localStorage.setItem('kinetix_alerts', JSON.stringify(localAlerts));
        toast(`CẢNH BÁO ${symbol}: ${a.message} (@ ${price})`);
        window.KinetixStorage.triggerHaptic('medium');
        if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
          window.KinetixStorage.api('/api/alerts/trigger', {
            method: 'POST',
            body: { alert_id: a.id, symbol, timeframe: a.timeframe, price, message: a.message, notify_telegram: a.notify_telegram, notify_email: a.notify_email }
          }).catch(() => {});
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // DISCOVER TAB: NEWS, NFP/MACRO ANALYZER, PINE SCRIPT HUB, TRADE JOURNAL
  // --------------------------------------------------------------------------
  let activeDiscoverTab = 'news';

  function switchDiscoverTab(tab, btn) {
    activeDiscoverTab = tab;
    const bar = document.getElementById('discover-subtabs');
    if (bar) {
      bar.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
    }
    ['news', 'macro', 'pine', 'journal'].forEach(t => {
      document.getElementById(`discover-tab-${t}`)?.classList.toggle('hidden', t !== tab);
    });
    loadDiscoverCurrentTab();
  }

  async function loadDiscoverCurrentTab() {
    if (activeDiscoverTab === 'news') await renderNewsInto(document.getElementById('discover-tab-news'));
    if (activeDiscoverTab === 'macro') await renderMacroInto(document.getElementById('discover-tab-macro'));
    if (activeDiscoverTab === 'pine') await renderPineHub();
    if (activeDiscoverTab === 'journal') await renderJournalHub();
  }

  async function renderNewsInto(host, symFilter = '') {
    if (!host) return;
    host.innerHTML = '<div class="card">Đang tải tin tức từ các nguồn uy tín (FXStreet, ForexLive, Yahoo Finance, CoinDesk)...</div>';
    if (!window.KinetixStorage.getApiBase()) {
      host.innerHTML = '<div class="card">Cần cấu hình Backend Worker URL trong tab Hồ sơ để kéo tin tức thời gian thực.</div>';
      return;
    }
    try {
      const res = await window.KinetixStorage.api(`/api/news?symbol=${encodeURIComponent(symFilter)}`);
      const items = res.items || [];
      host.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong style="font-size:14px;">Tin thị trường uy tín (${items.length})</strong>
          <button class="btn btn-sm" onclick="window.KinetixApp.refreshNews()">Làm mới</button>
        </div>
        ${items.map(n => `
          <div class="card" style="padding:12px;">
            <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <span class="chip-btn">${window.KinetixStorage.escapeHtml(n.source)}</span>
              <span class="chg-pill ${n.impact === 'high' ? 'chg-down' : 'chg-up'}">${n.impact.toUpperCase()}</span>
            </div>
            <a href="${window.KinetixStorage.escapeHtml(n.url)}" target="_blank" rel="noopener" style="color:var(--text-primary);font-weight:600;text-decoration:none;display:block;margin:4px 0;">${window.KinetixStorage.escapeHtml(n.title)}</a>
            <div style="font-size:12px;color:var(--text-secondary);">${window.KinetixStorage.escapeHtml(n.summary)}</div>
          </div>
        `).join('') || '<div class="card">Chưa có bản tin mới.</div>'}
      `;
    } catch (err) {
      host.innerHTML = `<div class="card">${window.KinetixStorage.escapeHtml(err.message)}</div>`;
    }
  }

  async function refreshNews() {
    await window.KinetixStorage.api('/api/news?refresh=1').catch(() => {});
    renderNewsInto(document.getElementById('discover-tab-news'));
  }

  async function renderMacroInto(host, symDefault = '') {
    if (!host) return;
    const sym = symDefault || window.KinetixChart.getSymbol() || 'XAUUSD';
    let events = [];
    if (window.KinetixStorage.getApiBase()) {
      try {
        const res = await window.KinetixStorage.api('/api/macro/events');
        events = res.events || [];
      } catch (_) {}
    }
    host.innerHTML = `
      <div class="card">
        <div class="card-title">Bộ Phân tích Tin Mạnh (NFP, CPI, FOMC, PPI) — Đa khung & MT5 CSV</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px;">
          Tự cắt dữ liệu nến trước tin (1-4h & 15 phút cuối), đo xác suất quét 2 đầu (whipsaw) và gửi AI phân tích hướng đi. Nhập thêm file CSV M1/M5 từ MT5 để phân tích chính xác tới từng phút.
        </p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" onclick="window.KinetixApp.triggerMt5Import()">+ Nhập lịch sử M1/M5 MT5 (CSV)</button>
        </div>
      </div>
      ${events.map(e => `
        <div class="card">
          <div class="card-title">
            <span><strong style="color:var(--warn);">${e.event_code}</strong> · ${window.KinetixStorage.escapeHtml(e.title)}</span>
            <button class="btn btn-sm btn-primary" onclick="window.KinetixApp.analyzeMacroEvent('${e.id}', '${e.event_code}', '${window.KinetixStorage.escapeHtml(e.title)}', ${e.event_time}, '${sym}')">AI Phân tích ${sym}</button>
          </div>
          <div class="mono" style="font-size:12px;color:var(--text-secondary);">Thời gian: ${new Date(e.event_time).toLocaleString('vi-VN')} · Dự báo: ${e.forecast || '--'} · Kỳ trước: ${e.previous || '--'} · Thực tế: ${e.actual || '--'}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">${window.KinetixStorage.escapeHtml(e.historical_notes || '')}</div>
          <div id="macro-res-${e.id}" style="margin-top:8px;"></div>
        </div>
      `).join('') || '<div class="card">Chưa có sự kiện vĩ mô.</div>'}
    `;
  }

  async function analyzeMacroEvent(id, code, title, eventTime, symbol) {
    const out = document.getElementById(`macro-res-${id}`);
    if (!window.KinetixStorage.getToken()) return openAuthModal();
    if (out) out.innerHTML = '<div style="font-size:12px;color:var(--text-secondary);">Đang cắt nến đa khung & gửi Quant AI phân tích...</div>';
    try {
      const stats = await window.KinetixDatafeed.computeMacroEventStats(symbol, eventTime);
      const res = await window.KinetixStorage.api('/api/macro/analyze', {
        method: 'POST',
        body: {
          event_code: code,
          event_title: title,
          symbol,
          has_m1_m5_data: stats.hasM1M5,
          timeframes_stats: stats,
          include_news: true
        }
      });
      if (out) {
        out.innerHTML = `
          <div style="padding:10px;border-radius:8px;background:var(--bg-surface-2);font-size:12.5px;white-space:pre-wrap;">
            <div class="mono" style="font-size:11px;color:var(--warn);margin-bottom:6px;">
              Dữ liệu M1/M5 MT5: ${stats.hasM1M5 ? 'Đã khớp nến lịch sử thật' : 'Chưa có nến M1/M5 cho ngày tin này (AI đã được cảnh báo không bịa số)'}
            </div>
            ${window.KinetixStorage.escapeHtml(res.content)}
          </div>
        `;
      }
    } catch (err) {
      if (out) out.innerHTML = `<div style="color:var(--bear);font-size:12px;">${window.KinetixStorage.escapeHtml(err.message)}</div>`;
    }
  }

  // PINE SCRIPT HUB
  async function renderPineHub() {
    const host = document.getElementById('discover-tab-pine');
    if (!host) return;
    let scripts = [];
    let pineMode = 'require_approval';
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      try {
        const res = await window.KinetixStorage.api('/api/pine');
        scripts = res.scripts || [];
        pineMode = res.pine_mode || pineMode;
      } catch (_) {}
    }
    window._kinetixPineCache = scripts;
    host.innerHTML = `
      <div class="card">
        <div class="card-title">Thêm / Upload Pine Script (v5/v6 -> Kinetix Web Worker JS)</div>
        <div class="grid-2">
          <div class="field"><label>Tên chỉ báo</label><input id="pine-title" class="input" placeholder="VD: MSNR Pure 3 Apex"></div>
          <div class="field"><label>Hoặc nạp tệp .pine / .txt</label><input type="file" accept=".pine,.txt" class="input" onchange="window.KinetixApp.loadPineFile(this)"></div>
        </div>
        <div class="field"><label>Mã nguồn Pine Script</label><textarea id="pine-code" class="textarea mono" style="min-height:130px;" placeholder="//@version=5\nindicator('My Indicator', overlay=true)\nlen = input.int(20, title='EMA Length')\nplot(ta.ema(close, len))"></textarea></div>
        <div class="switch-row">
          <span>Chia sẻ lên Kho Cộng đồng (Chế độ hiện tại: <strong>${pineMode}</strong>)</span>
          <input id="pine-pub" type="checkbox">
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixApp.saveAndRunPine(true)">Lưu & Gắn ngay lên Chart</button>
          <button class="btn" onclick="window.KinetixApp.saveAndRunPine(false)">Chỉ lưu vào Kho</button>
        </div>
      </div>

      <div style="font-size:13px;font-weight:600;margin:12px 0 8px;">Thư viện Pine Script của bạn & Cộng đồng (${scripts.length})</div>
      ${scripts.map(s => `
        <div class="card">
          <div class="card-title">
            <span>${window.KinetixStorage.escapeHtml(s.title)} <small class="chip-btn">${s.visibility}</small></span>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-primary" onclick="window.KinetixApp.attachPineFromHub('${s.id}')">Gắn lên Chart</button>
              <button class="btn btn-sm btn-ghost" onclick="window.KinetixApp.deletePine('${s.id}')">Xóa</button>
            </div>
          </div>
          <div style="font-size:11px;color:var(--text-secondary);">Tác giả: ${window.KinetixStorage.escapeHtml(s.author_name)}</div>
        </div>
      `).join('') || '<div class="card" style="color:var(--text-secondary);">Chưa có Pine Script nào được lưu.</div>'}
    `;
    window.KinetixStorage.attachTelexGuard(document.getElementById('pine-title'));
    window.KinetixStorage.attachTelexGuard(document.getElementById('pine-code'));
  }

  async function loadPineFile(inputEl) {
    const f = inputEl.files?.[0];
    if (!f) return;
    document.getElementById('pine-code').value = await f.text();
    if (!document.getElementById('pine-title').value) {
      document.getElementById('pine-title').value = f.name.replace(/\.(pine|txt)$/i, '');
    }
  }

  async function saveAndRunPine(attachImmediately) {
    const title = document.getElementById('pine-title')?.value.trim() || 'Pine Indicator';
    const pine_code = document.getElementById('pine-code')?.value.trim();
    const publish_community = Boolean(document.getElementById('pine-pub')?.checked);
    if (!pine_code) return toast('Vui lòng dán mã Pine Script.');
    if (!window.KinetixStorage.getToken()) return openAuthModal();

    try {
      const res = await window.KinetixStorage.api('/api/pine', {
        method: 'POST',
        body: { title, pine_code, publish_community }
      });
      toast(res.visibility === 'pending' ? 'Đã gửi Pine Script vào hàng chờ Admin duyệt!' : 'Đã biên dịch & lưu Pine Script thành công.');
      if (attachImmediately && res.js_code) {
        window.KinetixChart.addIndicator({ name: title, js_code: res.js_code, schema: res.inputs_schema || [] });
        switchTab('chart');
      } else {
        renderPineHub();
      }
    } catch (err) {
      toast(err.message);
    }
  }

  function attachPineFromHub(id) {
    const item = (window._kinetixPineCache || []).find(s => s.id === id);
    if (!item || !item.js_code) return;
    window.KinetixChart.addIndicator({ name: item.title, js_code: item.js_code, schema: item.inputs_schema || [] });
    switchTab('chart');
    toast(`Đã gắn "${item.title}" lên biểu đồ.`);
  }

  async function deletePine(id) {
    await window.KinetixStorage.api(`/api/pine/${id}`, { method: 'DELETE' }).catch(() => {});
    renderPineHub();
  }

  // TRADE JOURNAL
  async function renderJournalHub() {
    const host = document.getElementById('discover-tab-journal');
    if (!host) return;
    let entries = [];
    if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      try {
        const res = await window.KinetixStorage.api('/api/journal');
        entries = res.entries || [];
      } catch (_) {}
    } else {
      entries = (await window.KinetixStorage.idbGet('kv', 'local_journal')) || [];
    }
    host.innerHTML = entries.map(j => {
      const imgUrl = j.snapshot_media_id ? `${window.KinetixStorage.getApiBase()}/api/media/${j.snapshot_media_id}` : j.snapshot_local;
      return `
        <div class="card">
          <div class="card-title">
            <span>${j.symbol} (${j.timeframe}) · ${j.direction || 'NOTE'}</span>
            <small class="mono" style="color:var(--text-muted);">${new Date(j.created_at).toLocaleString('vi-VN')}</small>
          </div>
          ${imgUrl ? `<img src="${imgUrl}" alt="Chart Snapshot" style="width:100%;border-radius:8px;margin-bottom:8px;border:1px solid var(--border-subtle);">` : ''}
          <div style="font-size:13px;white-space:pre-wrap;">${window.KinetixStorage.escapeHtml(j.notes)}</div>
        </div>
      `;
    }).join('') || '<div class="card" style="color:var(--text-secondary);">Chưa có nhật ký nào. Bấm "Lưu Nhật ký" trên thanh Paper Trading hoặc Trung tâm phân tích để chụp chart lưu lại.</div>';
  }

  // --------------------------------------------------------------------------
  // ACCOUNT VIEW, DYNAMIC PLANS, VIETQR CHECKOUT, GOOGLE OAUTH & AUTH MODAL
  // --------------------------------------------------------------------------
  function renderAccountView() {
    const host = document.getElementById('account-view-content');
    if (!host) return;
    const apiBase = window.KinetixStorage.getApiBase();
    const plans = (publicConfig?.plans || []).filter(p => !p.is_default);

    host.innerHTML = `
      <div class="card">
        <div class="card-title">
          <span>${currentUser ? window.KinetixStorage.escapeHtml(currentUser.name || currentUser.email) : 'Chế độ Khách (Chưa đăng nhập)'}</span>
          ${currentUser
            ? `<button class="btn btn-sm btn-bear" onclick="window.KinetixApp.logout()">Đăng xuất</button>`
            : `<button class="btn btn-sm btn-primary" onclick="window.KinetixApp.openAuthModal()">Đăng nhập / Đăng ký</button>`}
        </div>
        ${currentUser ? `
          <div class="mono" style="font-size:12px;color:var(--text-secondary);line-height:1.8;">
            Email: <strong>${window.KinetixStorage.escapeHtml(currentUser.email)}</strong> (${currentUser.role})<br>
            Gói hiện tại: <strong style="color:var(--accent);">${window.KinetixStorage.escapeHtml(currentPlan?.name || currentUser.plan_id)}</strong>
            ${currentUser.plan_expires_at ? ` · Hết hạn: ${new Date(currentUser.plan_expires_at).toLocaleDateString('vi-VN')}` : ''}<br>
            Số dư Ví: <strong style="color:var(--bull);">${Number(currentUser.wallet_balance || 0).toLocaleString()}đ</strong> · AI Tokens: <strong>${Number(currentUser.token_balance || 0).toLocaleString()}</strong>
          </div>
          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-primary" onclick="window.KinetixApp.openWalletTopupSheet()">Nạp Ví VietQR</button>
            <button class="btn btn-sm" onclick="window.KinetixApp.openRedeemVoucherSheet()">Nhập mã Quà tặng</button>
            <button class="btn btn-sm" onclick="window.KinetixApp.openSecurityAccountSheet()">Mật khẩu & Google</button>
            <button class="btn btn-sm" onclick="window.KinetixApp.openTelegramConfigSheet()">Telegram Cá nhân</button>
            ${(currentUser.role === 'super_admin' || currentUser.role === 'admin') ? `<button class="btn btn-sm btn-primary" onclick="window.KinetixAdmin.open()">Mở Quản trị Admin</button>` : ''}
          </div>
        ` : `<p style="font-size:12.5px;color:var(--text-secondary);margin:0;">Đăng nhập để đồng bộ nét vẽ, sử dụng Quant AI, AI Sentinel, Kho Pine Script và quản trị hệ thống.</p>`}
      </div>

      ${plans.length ? `
        <div style="font-size:14px;font-weight:600;margin:16px 0 8px;">Các Gói Nâng cấp (Cấu hình động từ Quản trị)</div>
        <div class="grid-2">
          ${plans.map(p => {
            const bg = p.bg_media_id ? `${apiBase}/api/media/${p.bg_media_id}` : (p.bg_image_url || '');
            return `
              <div class="plan-card" style="${bg ? `background-image:url('${bg}')` : ''}">
                ${bg ? '<div class="plan-card-scrim"></div>' : ''}
                <div class="plan-card-inner">
                  <div class="card-title">
                    <span>${window.KinetixStorage.escapeHtml(p.name)}</span>
                    ${p.badge_text ? `<span class="chip-btn active">${window.KinetixStorage.escapeHtml(p.badge_text)}</span>` : ''}
                  </div>
                  <div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px;">${window.KinetixStorage.escapeHtml(p.description)}</div>
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    ${(p.prices || []).map((pr, idx) => `
                      <button class="btn btn-primary btn-sm" style="justify-content:space-between;" onclick="window.KinetixApp.checkoutPlan('${p.id}', ${idx})">
                        <span>${window.KinetixStorage.escapeHtml(pr.label)} (${pr.days} ngày)</span>
                        <strong class="mono">${Number(pr.price_vnd).toLocaleString()}đ</strong>
                      </button>
                    `).join('')}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <div class="card" style="margin-top:14px;">
        <div class="card-title">Kết nối Máy chủ Backend (Cloudflare Worker URL)</div>
        <div style="display:flex;gap:8px;">
          <input id="cfg-api-url" class="input mono" value="${window.KinetixStorage.escapeHtml(apiBase)}" placeholder="https://kinetix-terminal-api.xxx.workers.dev">
          <button class="btn btn-primary" onclick="window.KinetixApp.saveBackendUrl()">Lưu URL</button>
        </div>
      </div>
    `;
  }

  async function saveBackendUrl() {
    const val = document.getElementById('cfg-api-url')?.value.trim();
    window.KinetixStorage.setApiBase(val);
    toast('Đã lưu Backend Worker URL. Đang kết nối...');
    await loadPublicConfig();
    if (window.KinetixStorage.getToken()) await fetchCurrentUser();
    renderAccountView();
  }

  // AUTH MODAL (LOGIN / REGISTER / FORGOT PASSWORD / GOOGLE OAUTH 1-TAP)
  function openAuthModal(mode = 'login') {
    const modal = document.getElementById('auth-modal');
    const body = document.getElementById('auth-modal-body');
    if (!modal || !body) return;
    modal.classList.add('open');

    if (mode === 'forgot') {
      body.innerHTML = `
        <div class="card-title">Quên mật khẩu (Link & OTP 6 số)</div>
        <div class="field"><label>Email tài khoản</label><input id="fp-email" type="email" class="input" placeholder="you@gmail.com"></div>
        <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.submitForgotPassword()">Gửi mã OTP & Liên kết qua Email</button>
        <hr style="border:none;border-top:1px solid var(--border-subtle);margin:16px 0;">
        <div class="field"><label>Hoặc nhập mã OTP 6 số đã nhận</label><input id="fp-otp" class="input mono" placeholder="123456"></div>
        <div class="field"><label>Mật khẩu mới</label><input id="fp-new-pwd" type="password" class="input" placeholder="Tối thiểu 6 ký tự"></div>
        <button class="btn" style="width:100%;" onclick="window.KinetixApp.submitOtpResetPassword()">Đặt lại bằng OTP</button>
        <button class="btn btn-ghost" style="width:100%;margin-top:8px;" onclick="window.KinetixApp.openAuthModal('login')">Quay lại đăng nhập</button>
      `;
      return;
    }

    const isReg = mode === 'register';
    body.innerHTML = `
      <div class="card-title">${isReg ? 'Đăng ký tài khoản mới' : 'Đăng nhập Kinetix Terminal'}</div>
      ${isReg ? '<div class="field"><label>Tên hiển thị</label><input id="auth-name" class="input" placeholder="VD: Nguyễn Lương Bằng"></div>' : ''}
      <div class="field"><label>Email</label><input id="auth-email" type="email" class="input" placeholder="ngbangw18@gmail.com"></div>
      <div class="field"><label>Mật khẩu</label><input id="auth-pass" type="password" class="input" placeholder="Nhập mật khẩu"></div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.submitAuth('${mode}')">${isReg ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
      <button class="btn" style="width:100%;margin-top:10px;" onclick="window.KinetixApp.startGoogleOAuth()">Tiếp tục với Google (1 chạm)</button>
      <div style="display:flex;justify-content:space-between;margin-top:12px;">
        <button class="btn btn-sm btn-ghost" onclick="window.KinetixApp.openAuthModal('${isReg ? 'login' : 'register'}')">${isReg ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}</button>
        <button class="btn btn-sm btn-ghost" onclick="window.KinetixApp.openAuthModal('forgot')">Quên mật khẩu?</button>
      </div>
    `;
  }

  function closeAuthModal() {
    document.getElementById('auth-modal')?.classList.remove('open');
  }

  async function submitAuth(mode) {
    const email = document.getElementById('auth-email')?.value.trim();
    const password = document.getElementById('auth-pass')?.value || '';
    const name = document.getElementById('auth-name')?.value.trim() || '';
    if (!window.KinetixStorage.getApiBase()) {
      return toast('Vui lòng nhập Backend Worker URL ở tab Hồ sơ trước khi đăng nhập.');
    }
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const res = await window.KinetixStorage.api(endpoint, {
        method: 'POST',
        body: { email, password, name, device_id: window.KinetixStorage.getDeviceId() }
      });
      window.KinetixStorage.setToken(res.token);
      closeAuthModal();
      await fetchCurrentUser();
      renderAccountView();
      toast('Đăng nhập thành công!');
    } catch (err) {
      toast(err.message);
    }
  }

  async function startGoogleOAuth() {
    const base = window.KinetixStorage.getApiBase();
    if (!base) return toast('Vui lòng nhập Backend Worker URL ở tab Hồ sơ trước.');
    const isApk = window.__KINETIX_CONFIG__?.PLATFORM === 'apk' || Boolean(window.Capacitor?.isNativePlatform?.());
    const url = `${base}/auth/google/start?platform=${isApk ? 'apk' : 'web'}&device_id=${encodeURIComponent(window.KinetixStorage.getDeviceId())}`;
    if (isApk && window.Capacitor?.Plugins?.Browser) {
      await window.Capacitor.Plugins.Browser.open({ url });
    } else {
      window.location.href = url;
    }
  }

  async function submitForgotPassword() {
    const email = document.getElementById('fp-email')?.value.trim();
    if (!email) return toast('Vui lòng nhập email.');
    try {
      const res = await window.KinetixStorage.api('/api/auth/forgot-password', { method: 'POST', body: { email } });
      toast(res.message);
    } catch (err) {
      toast(err.message);
    }
  }

  async function submitOtpResetPassword() {
    const email = document.getElementById('fp-email')?.value.trim();
    const otp = document.getElementById('fp-otp')?.value.trim();
    const new_password = document.getElementById('fp-new-pwd')?.value || '';
    try {
      const res = await window.KinetixStorage.api('/api/auth/reset-password', { method: 'POST', body: { email, otp, new_password } });
      toast(res.message);
      openAuthModal('login');
    } catch (err) {
      toast(err.message);
    }
  }

  async function submitTokenResetPassword() {
    const p1 = document.getElementById('reset-new-pwd')?.value || '';
    const p2 = document.getElementById('reset-confirm-pwd')?.value || '';
    if (p1.length < 6 || p1 !== p2) return toast('Mật khẩu mới tối thiểu 6 ký tự và phải khớp nhau.');
    try {
      const res = await window.KinetixStorage.api('/api/auth/reset-password', {
        method: 'POST',
        body: { reset_token: resetTokenFromUrl, new_password: p1 }
      });
      toast(res.message);
      closeResetModal();
      openAuthModal('login');
    } catch (err) {
      toast(err.message);
    }
  }

  function closeResetModal() {
    document.getElementById('reset-password-modal')?.classList.remove('open');
  }

  function logout() {
    window.KinetixStorage.setToken('');
    currentUser = null;
    currentFeatures = {};
    document.getElementById('btn-open-auth').textContent = 'Đăng nhập';
    document.getElementById('btn-open-admin')?.classList.add('hidden');
    renderAccountView();
    toast('Đã đăng xuất.');
  }

  // Account Security (Hides "Current Password" for Google-only accounts & locks Unlink Google until password set)
  function openSecurityAccountSheet() {
    if (!currentUser) return openAuthModal();
    const hasPwd = Boolean(currentUser.has_password);
    openSheet('Bảo mật Tài khoản & Google', `
      <div class="card">
        <div class="card-title">${hasPwd ? 'Đổi mật khẩu đăng nhập' : 'Thiết lập mật khẩu lần đầu (Tài khoản Google)'}</div>
        ${hasPwd ? '<div class="field"><label>Mật khẩu hiện tại</label><input id="sec-cur-pwd" type="password" class="input"></div>' : ''}
        <div class="field"><label>Mật khẩu mới (tối thiểu 6 ký tự)</label><input id="sec-new-pwd" type="password" class="input"></div>
        <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.submitSetPassword()">Lưu mật khẩu</button>
      </div>
      ${currentUser.google_linked ? `
        <div class="card">
          <div class="card-title">Liên kết Google</div>
          <p style="font-size:12px;color:var(--text-secondary);">${hasPwd ? 'Bạn có thể gỡ liên kết Google và đăng nhập bằng mật khẩu.' : 'Cần thiết lập mật khẩu ở trên trước khi có thể gỡ liên kết Google.'}</p>
          <button class="btn btn-bear" ${hasPwd ? '' : 'disabled style="opacity:0.45;cursor:not-allowed;"'} onclick="window.KinetixApp.unlinkGoogle()">Gỡ liên kết Google</button>
        </div>
      ` : ''}
    `);
  }

  async function submitSetPassword() {
    try {
      const res = await window.KinetixStorage.api('/api/auth/set-password', {
        method: 'POST',
        body: {
          current_password: document.getElementById('sec-cur-pwd')?.value || '',
          new_password: document.getElementById('sec-new-pwd')?.value || ''
        }
      });
      if (res.token) window.KinetixStorage.setToken(res.token);
      await fetchCurrentUser();
      closeSheet();
      toast(res.message);
    } catch (err) {
      toast(err.message);
    }
  }

  async function unlinkGoogle() {
    try {
      const res = await window.KinetixStorage.api('/api/auth/unlink-google', { method: 'POST', body: {} });
      await fetchCurrentUser();
      closeSheet();
      toast(res.message);
    } catch (err) {
      toast(err.message);
    }
  }

  function openTelegramConfigSheet() {
    if (!currentUser) return openAuthModal();
    openSheet('Cấu hình Telegram Bot Cá nhân', `
      <div class="field"><label>Telegram Bot Token (từ @BotFather)</label><input id="u-tg-tok" type="password" class="input mono" placeholder="123456:ABC-DEF..."></div>
      <div class="field"><label>Telegram Chat ID (từ @userinfobot)</label><input id="u-tg-cid" class="input mono" value="${window.KinetixStorage.escapeHtml(currentUser.telegram_chat_id || '')}"></div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.saveTelegramConfig()">Lưu Telegram cá nhân</button>
    `);
  }

  async function saveTelegramConfig() {
    try {
      await window.KinetixStorage.api('/api/auth/profile', {
        method: 'PUT',
        body: {
          telegram_bot_token: document.getElementById('u-tg-tok').value.trim(),
          telegram_chat_id: document.getElementById('u-tg-cid').value.trim()
        }
      });
      await fetchCurrentUser();
      closeSheet();
      toast('Đã lưu Telegram Bot cá nhân.');
    } catch (err) {
      toast(err.message);
    }
  }

  // VIETQR CHECKOUT, WALLET TOPUP & VOUCHER REDEEM
  function openWalletTopupSheet() {
    if (!currentUser) return openAuthModal();
    openSheet('Nạp Ví qua VietQR Tự động (3-5 giây)', `
      <div class="field"><label>Số tiền muốn nạp (VND, tối thiểu 10,000đ)</label><input id="topup-amt" type="number" class="input mono" value="50000" min="10000" step="10000"></div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.createVietQrOrder('wallet')">Tạo mã QR Chuyển khoản</button>
    `);
  }

  function openRedeemVoucherSheet() {
    if (!currentUser) return openAuthModal();
    openSheet('Nhập mã Quà tặng / Key', `
      <div class="field"><label>Mã quà tặng</label><input id="redeem-code" class="input mono" placeholder="VD: KTXVIP2026"></div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.submitRedeemVoucher()">Kích hoạt mã</button>
    `);
  }

  async function submitRedeemVoucher() {
    try {
      const res = await window.KinetixStorage.api('/api/billing/redeem-voucher', {
        method: 'POST',
        body: { code: document.getElementById('redeem-code').value.trim().toUpperCase() }
      });
      await fetchCurrentUser();
      renderAccountView();
      closeSheet();
      toast(res.message);
    } catch (err) {
      toast(err.message);
    }
  }

  async function checkoutPlan(planId, cycleIndex) {
    if (!currentUser) return openAuthModal();
    openSheet('Thanh toán Gói Dịch vụ', `
      <div class="field"><label>Mã giảm giá (nếu có)</label><input id="chk-voucher" class="input mono" placeholder="Nhập mã giảm giá"></div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn btn-primary" onclick="window.KinetixApp.createVietQrOrder('plan', '${planId}', ${cycleIndex})">Thanh toán bằng VietQR (Tự duyệt 3-5s)</button>
        <button class="btn" onclick="window.KinetixApp.payPlanWithWallet('${planId}', ${cycleIndex})">Thanh toán bằng Số dư Ví (${Number(currentUser.wallet_balance || 0).toLocaleString()}đ)</button>
      </div>
    `);
  }

  async function payPlanWithWallet(planId, cycleIndex) {
    try {
      await window.KinetixStorage.api('/api/billing/pay-with-wallet', {
        method: 'POST',
        body: { plan_id: planId, cycle_index: cycleIndex }
      });
      await fetchCurrentUser();
      renderAccountView();
      closeSheet();
      toast('Thanh toán bằng Ví thành công! Gói đã được áp dụng.');
    } catch (err) {
      toast(err.message);
    }
  }

  async function createVietQrOrder(orderType, planId = null, cycleIndex = 0) {
    try {
      const body = orderType === 'wallet'
        ? { order_type: 'wallet', amount: Number(document.getElementById('topup-amt')?.value || 50000) }
        : { order_type: 'plan', plan_id: planId, cycle_index: cycleIndex, voucher_code: document.getElementById('chk-voucher')?.value.trim() || undefined };
      const res = await window.KinetixStorage.api('/api/billing/create-order', { method: 'POST', body });
      const o = res.order;
      const isAdm = currentUser && (currentUser.role === 'super_admin' || currentUser.role === 'admin');
      openSheet(`Quét mã VietQR · ${o.order_code}`, `
        <div style="text-align:center;">
          <img src="${o.qr_url}" alt="VietQR" style="max-width:250px;width:100%;border-radius:12px;background:#fff;padding:8px;">
          <div class="mono" style="font-size:18px;font-weight:700;color:var(--bull);margin-top:10px;">${Number(o.locked_price).toLocaleString()} VND</div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">Nội dung CK bắt buộc: <strong class="mono" style="color:var(--text-primary);">${o.order_code}</strong></div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">${o.bank_code} · ${o.account_no} · ${o.account_name}</div>
          <div id="qr-poll-status" style="margin-top:12px;font-size:13px;color:var(--accent);">Đang chờ xác nhận chuyển khoản tự động (khóa giá 15 phút)...</div>
          ${isAdm ? `<button class="btn btn-sm" style="margin-top:10px;" onclick="window.KinetixApp.adminSimulatePaid('${o.order_code}')">Admin Sandbox: Giả lập đã chuyển khoản</button>` : ''}
        </div>
      `, true);

      if (activeQrPollTimer) clearInterval(activeQrPollTimer);
      activeQrPollTimer = setInterval(async () => {
        try {
          const chk = await window.KinetixStorage.api(`/api/billing/orders/${o.order_code}`);
          if (chk.order?.status === 'paid') {
            clearInterval(activeQrPollTimer);
            activeQrPollTimer = null;
            const st = document.getElementById('qr-poll-status');
            if (st) st.innerHTML = '<strong style="color:var(--bull);">Thanh toán thành công! Đã kích hoạt quyền lợi.</strong>';
            await fetchCurrentUser();
            renderAccountView();
            toast('Thanh toán VietQR thành công!');
          }
        } catch (_) {}
      }, 3500);
    } catch (err) {
      toast(err.message);
    }
  }

  async function adminSimulatePaid(orderCode) {
    try {
      await window.KinetixStorage.api('/api/admin/settings/sandbox-order', { method: 'POST', body: { order_code: orderCode } });
      toast('Sandbox đã duyệt đơn thành công!');
    } catch (err) {
      toast(err.message);
    }
  }

  function dismissAnnouncement() {
    document.getElementById('global-announcement')?.classList.add('hidden');
  }

  function toast(msg) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = String(msg || '');
    stack.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  window.addEventListener('DOMContentLoaded', bootstrap);

  return {
    switchTab,
    toggleWatchlistGroup,
    openAddSymbolSheet,
    confirmAddSymbol,
    refreshWatchlistQuotes,
    openSymbolOverview,
    closeSymbolOverview,
    loadOverviewTechnicals,
    openChartFromOverview,
    switchOverviewTab,
    openSymbolWheel,
    openTimeframeWheel,
    commitWheelIndex,
    closeWheelPicker,
    openSheet,
    closeSheet,
    openIndicatorsSheet,
    openAnalysisHubSheet,
    triggerMt5Import,
    openAlertsSheet,
    createAlert,
    deleteAlert,
    checkLocalAlerts,
    switchDiscoverTab,
    refreshNews,
    analyzeMacroEvent,
    loadPineFile,
    saveAndRunPine,
    attachPineFromHub,
    deletePine,
    openAuthModal,
    closeAuthModal,
    submitAuth,
    startGoogleOAuth,
    submitForgotPassword,
    submitOtpResetPassword,
    submitTokenResetPassword,
    closeResetModal,
    logout,
    openSecurityAccountSheet,
    submitSetPassword,
    unlinkGoogle,
    openTelegramConfigSheet,
    saveTelegramConfig,
    openWalletTopupSheet,
    openRedeemVoucherSheet,
    submitRedeemVoucher,
    checkoutPlan,
    payPlanWithWallet,
    createVietQrOrder,
    adminSimulatePaid,
    saveBackendUrl,
    dismissAnnouncement,
    toast,
    getFeature,
    getPublicConfig: () => publicConfig,
    getCurrentUser: () => currentUser
  };
})();
