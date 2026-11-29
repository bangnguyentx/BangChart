/**
 * Kinetix Bang v3 — Master Multi-Device Orchestrator (Mobile / iPad / Desktop / APK)
 * - OLED Entrance Splash Screen
 * - Adaptive 5-Tab Mobile Bar + Left Rail (iPad/Desktop) + Docked Desktop Watchlist
 * - TradingView Vector Asset Logos + Zero-Overflow Responsive Watchlist + Smart Symbol Search
 * - In-App News Article Reader (zero external redirect) + 1-click Quant AI Analysis
 * - CentriX-Style OLED Sign-In Screen (White Google Pill + Terms Checkbox + Full Legal Pages)
 * - TradingView-Style Menu, Inbox, Full Settings Sub-Screens, Help Center & About
 * - Dynamic Cyber Monday / Event Promo + Animated Pricing & Feature Comparison Modal
 * - Backend Server URL strictly hidden from regular users (Admin-only)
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
  let currentReaderArticle = null;
  let pricingSelectedPlanIdx = 0;
  let pricingSelectedCycleIdx = 0;
  let pricingExpandedAll = false;
  let pricingCountdownTimer = null;
  let deferredPwaPrompt = null;
  let otpCountdownTimer = null;
  let catalogSearchTimer = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPwaPrompt = e;
  });

  async function bootstrap() {
    applySavedPreferences();
    dismissSplashSmoothly();
    registerServiceWorker();
    initBottomSheetDrag();
    initOverviewStickyScroll();
    initWheelHoldAndSlide();
    bindSearchInputs();
    handleDeepLinksAndUrlParams();

    renderWatchlist();
    connectCryptoWatchlistStream();
    window.KinetixDrawings.init();
    window.KinetixAI.init();

    await loadPublicConfig();
    if (window.KinetixStorage.getToken()) {
      await fetchCurrentUser();
    } else {
      document.getElementById('btn-open-auth')?.classList.add('guest-mode');
    }
    refreshWatchlistQuotes(false);
    renderAccountView();
  }

  function dismissSplashSmoothly() {
    setTimeout(() => {
      document.getElementById('splash-screen')?.classList.add('done');
    }, 680);
  }

  function applySavedPreferences() {
    const theme = localStorage.getItem('kinetix_pref_theme') || 'oled';
    document.documentElement.setAttribute('data-theme', theme === 'charcoal' ? 'charcoal' : 'oled');
    document.body.classList.toggle('hide-asset-logos', localStorage.getItem('kinetix_pref_hide_logos') === '1');
    document.body.classList.toggle('no-wheel-zoom', localStorage.getItem('kinetix_pref_wheel_zoom') === '0');
    document.body.classList.toggle('lite-glass', localStorage.getItem('kinetix_pref_liquid_glass') === '0');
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
        const sb = document.getElementById('splash-brand-name');
        if (sb) sb.textContent = cfg.app_name;
      }
      renderGlobalAnnouncement(cfg.announcement_cfg || { text: cfg.announcement || '', mode: 'banner', level: 'info' });
      renderWatchlistPromoBanner();
    } catch (_) {}
  }

  async function refreshPublicAndAccount() {
    await loadPublicConfig();
    if (window.KinetixStorage.getToken()) await fetchCurrentUser();
    renderAccountView();
  }

  async function fetchCurrentUser() {
    if (!window.KinetixStorage.getToken() || !window.KinetixStorage.getApiBase()) return;
    try {
      const res = await window.KinetixStorage.api('/api/auth/me');
      currentUser = res.user;
      currentFeatures = res.features || {};
      currentPlan = res.plan || null;

      const authChip = document.getElementById('btn-open-auth');
      const labelEl = document.getElementById('top-user-label');
      const initEl = document.getElementById('top-user-initial');
      const shortName = (currentUser.name || currentUser.email.split('@')[0]).trim();
      if (authChip) authChip.classList.remove('guest-mode');
      if (labelEl) labelEl.textContent = shortName;
      if (initEl) initEl.textContent = shortName.charAt(0).toUpperCase();

      const admBtn = document.getElementById('btn-open-admin');
      if (admBtn) admBtn.classList.toggle('hidden', !(currentUser.role === 'super_admin' || currentUser.role === 'admin'));

      window.KinetixAI.loadSentinelRules();
      window.KinetixAI.refreshHeroGreeting();
      syncAlertsFromCloud();
      pullCloudSync();
    } catch (err) {
      if (err.status === 401) {
        window.KinetixStorage.setToken('');
        currentUser = null;
      }
    }
  }

  async function pullCloudSync() {
    if (!window.KinetixStorage.getToken() || !window.KinetixStorage.getApiBase()) return;
    try {
      const res = await window.KinetixStorage.api('/api/sync/pull?since=0');
      if (Array.isArray(res.watchlists) && res.watchlists.length && Array.isArray(res.watchlists[0].groups) && res.watchlists[0].groups.length) {
        watchlistGroups = res.watchlists[0].groups;
        localStorage.setItem('kinetix_watchlist', JSON.stringify(watchlistGroups));
        renderWatchlist();
      }
      if (Array.isArray(res.drawings) && res.drawings.length && window.KinetixDrawings) {
        await window.KinetixDrawings.mergeCloudDrawings(res.drawings);
      }
    } catch (_) {}
  }

  function pushWatchlistToCloud() {
    if (!window.KinetixStorage.getToken() || !window.KinetixStorage.getApiBase()) return;
    window.KinetixStorage.api('/api/sync/watchlists', {
      method: 'POST',
      body: { id: 'wl_primary', name: 'Danh sách chính', groups: watchlistGroups }
    }).catch(() => {});
  }

  function onTopUserButtonClick() {
    if (currentUser) switchTab('account');
    else openAuthModal('welcome');
  }

  function getFeature(key, fallback = true) {
    if (currentUser && (currentUser.role === 'super_admin' || currentUser.role === 'admin')) {
      return typeof fallback === 'number' ? 999 : true;
    }
    if (currentFeatures && currentFeatures[key] !== undefined) return currentFeatures[key];
    return fallback;
  }

  // --------------------------------------------------------------------------
  // WATCHLIST (ZERO OVERFLOW + TRADINGVIEW VECTOR LOGOS + DESKTOP DOCK SYNC)
  // --------------------------------------------------------------------------
  function formatPriceWithSuperscript(price, symbol) {
    if (price == null || !Number.isFinite(price)) return '--';
    const isFx = /^(EUR|GBP|AUD|NZD|USD)/.test(symbol) && !symbol.includes('JPY') && !symbol.includes('XAU');
    const isGold = symbol.startsWith('XAU') || symbol === 'GOLD';
    const dec = isFx ? 5 : ((symbol.includes('JPY') || isGold) ? 3 : 2);
    const num = Number(price);
    const parts = num.toFixed(dec).split('.');
    const intPart = Number(parts[0]).toLocaleString('en-US');
    const fracPart = parts[1] || '';
    if (dec >= 3 && fracPart.length >= 2) {
      return `${intPart}.${fracPart.slice(0, -1)}<span class="pip-sup">${fracPart.slice(-1)}</span>`;
    }
    return `${intPart}.${fracPart}`;
  }

  function formatDeltaText(price, chgPct, symbol) {
    const p = Number(price || 0);
    const pct = Number(chgPct || 0);
    const delta = p ? (p * pct) / (100 + pct) : 0;
    const isFx = /^(EUR|GBP|AUD|NZD|USD)/.test(symbol) && !symbol.includes('JPY') && !symbol.includes('XAU');
    const isGold = symbol.startsWith('XAU') || symbol === 'GOLD';
    const dec = isFx ? 5 : ((symbol.includes('JPY') || isGold) ? 3 : 2);
    const sign = pct >= 0 ? '+' : '';
    return `${sign}${delta.toFixed(dec)}  ${sign}${pct.toFixed(2)}%`;
  }

  function renderWatchlistPromoBanner() {
    const slot = document.getElementById('wl-cyber-banner-slot');
    if (!slot) return;
    if (sessionStorage.getItem('kinetix_wl_promo_dismissed') === '1') {
      slot.innerHTML = '';
      return;
    }
    const promo = publicConfig?.promo || {
      enabled: true, title: 'Cyber Monday', subtitle: 'Giảm giá lên tới 80%.',
      cta_text: 'Khám phá các ưu đãi', badge_text: '-80%',
      theme_accent: '#22D3EE', theme_secondary: '#10B981'
    };
    if (promo.enabled === false) {
      slot.innerHTML = '';
      return;
    }
    const apiBase = window.KinetixStorage.getApiBase();
    const bg = promo.banner_bg_media_id ? `${apiBase}/api/media/${promo.banner_bg_media_id}` : (promo.banner_bg_url || '');
    const bigPct = /%/.test(promo.badge_text || '') ? promo.badge_text.replace(/^[^-0-9]*/, '') : '-80%';
    slot.innerHTML = `
      <div class="tv-cyber-banner" onclick="window.KinetixApp.openPricingModal()" style="${bg ? `background-image:linear-gradient(90deg,rgba(4,12,18,0.82),rgba(4,12,18,0.45)),url('${bg}')` : `background:radial-gradient(circle at 80% 35%, ${promo.theme_secondary || '#10B981'}55, transparent 55%), radial-gradient(circle at 25% 85%, ${promo.theme_accent || '#22D3EE'}44, transparent 58%), linear-gradient(135deg, #061319 0%, #071E24 52%, #08121A 100%)`}">
        <button class="tv-cyber-close" onclick="event.stopPropagation();window.KinetixApp.dismissWlPromoBanner()" title="Ẩn">✕</button>
        <div class="tv-cyber-left">
          <div class="tv-cyber-title">${window.KinetixStorage.escapeHtml(promo.title || 'Cyber Monday')}</div>
          <div class="tv-cyber-sub">${window.KinetixStorage.escapeHtml(promo.subtitle || 'Giảm giá lên tới 80%.')}</div>
          <button class="tv-cyber-btn">${window.KinetixStorage.escapeHtml(promo.cta_text || 'Khám phá các ưu đãi')}</button>
        </div>
        <div class="tv-cyber-bigpct">${window.KinetixStorage.escapeHtml(bigPct)}</div>
      </div>`;
  }

  function dismissWlPromoBanner() {
    sessionStorage.setItem('kinetix_wl_promo_dismissed', '1');
    renderWatchlistPromoBanner();
  }

  function toggleWatchlistSearch() {
    const el = document.getElementById('wl-search-drawer');
    if (!el) return;
    el.classList.toggle('hidden');
    if (!el.classList.contains('hidden')) document.getElementById('wl-search-input')?.focus();
  }

  function renderWatchlist(filter = '') {
    renderWatchlistPromoBanner();
    const host = document.getElementById('watchlist-groups-container');
    const desktopDock = document.getElementById('desktop-watchlist-list');
    const q = filter.toLowerCase();

    const buildRow = (it, directChart = false) => {
      const up = Number(it.chg || 0) >= 0;
      const safeKey = it.symbol.replace(/[^A-Z0-9]/gi, '_');
      const logo = window.KinetixUI ? window.KinetixUI.getAssetLogoHtml(it.symbol, directChart ? 30 : 38) : '';
      const clickFn = directChart
        ? `window.KinetixChart.loadSymbol('${it.symbol}', window.KinetixChart.getTf())`
        : `window.KinetixApp.onWatchlistItemClick('${it.symbol}')`;
      const isClosedDash = !it.symbol.endsWith('USDT');
      return `
        <div class="tv-wl-row" data-wl-sym="${safeKey}" onclick="${clickFn}">
          <div class="tv-wl-left">
            ${logo}
            <div style="min-width:0;flex:1;">
              <div class="tv-wl-sym">
                <span>${window.KinetixStorage.escapeHtml(it.symbol)}</span>
                ${isClosedDash ? '<span class="tv-wl-status-dash"></span>' : ''}
              </div>
              <div class="tv-wl-desc">${window.KinetixStorage.escapeHtml(it.desc)}</div>
            </div>
          </div>
          <div class="tv-wl-right">
            <div class="tv-wl-price" data-wl-px="${safeKey}">${formatPriceWithSuperscript(it.price, it.symbol)}</div>
            <div class="tv-wl-delta ${up ? 'up' : 'down'}" data-wl-ch="${safeKey}">${formatDeltaText(it.price, it.chg, it.symbol)}</div>
          </div>
        </div>
      `;
    };

    const groupsHtml = (directChart) => watchlistGroups.map((grp, gIdx) => {
      const items = grp.items.filter(it => !q || it.symbol.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q));
      if (!items.length && q) return '';
      return `
        <div class="wl-group">
          <div class="tv-wl-group-head" onclick="window.KinetixApp.toggleWatchlistGroup(${gIdx})">
            <span style="color:var(--text-secondary);font-size:12px;">${grp.open ? '⌄' : '›'}</span>
            <span>${window.KinetixStorage.escapeHtml(grp.name)}</span>
          </div>
          ${grp.open ? items.map(it => buildRow(it, directChart)).join('') : ''}
        </div>
      `;
    }).join('');

    if (host) host.innerHTML = groupsHtml(false);
    if (desktopDock) desktopDock.innerHTML = groupsHtml(true);
  }

  function onWatchlistItemClick(symbol) {
    const showOverview = localStorage.getItem('kinetix_pref_show_overview') !== '0';
    if (showOverview) openSymbolOverview(symbol);
    else {
      overviewSymbol = symbol;
      switchTab('chart');
      window.KinetixChart.loadSymbol(symbol, overviewTf);
    }
  }

  function toggleWatchlistGroup(idx) {
    watchlistGroups[idx].open = !watchlistGroups[idx].open;
    localStorage.setItem('kinetix_watchlist', JSON.stringify(watchlistGroups));
    renderWatchlist();
  }

  function updateWatchlistPriceDom(symbol, newPrice, chgPct) {
    const key = symbol.replace(/[^A-Z0-9]/gi, '_');
    let prevPrice = null;
    for (const g of watchlistGroups) {
      const f = g.items.find(i => i.symbol === symbol);
      if (f) {
        prevPrice = f.price;
        f.price = newPrice;
        if (chgPct !== undefined) f.chg = chgPct;
      }
    }
    document.querySelectorAll(`[data-wl-px="${key}"]`).forEach(el => {
      el.innerHTML = formatPriceWithSuperscript(newPrice, symbol);
    });
    if (chgPct !== undefined) {
      const up = chgPct >= 0;
      document.querySelectorAll(`[data-wl-ch="${key}"]`).forEach(el => {
        el.className = `tv-wl-delta ${up ? 'up' : 'down'}`;
        el.textContent = formatDeltaText(newPrice, chgPct, symbol);
      });
    }
    if (prevPrice !== null && newPrice !== prevPrice) {
      document.querySelectorAll(`[data-wl-sym="${key}"]`).forEach(row => {
        row.classList.remove('tick-flash-up', 'tick-flash-down');
        void row.offsetWidth;
        row.classList.add(newPrice > prevPrice ? 'tick-flash-up' : 'tick-flash-down');
      });
    }
  }

  function connectCryptoWatchlistStream() {
    try {
      if (wlTickerWs) wlTickerWs.close();
      wlTickerWs = new WebSocket('wss://stream.binance.com:9443/stream?streams=btcusdt@miniTicker/ethusdt@miniTicker/solusdt@miniTicker/bnbusdt@miniTicker/xrpusdt@miniTicker');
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
      const syms = watchlistGroups.flatMap(g => g.items.map(i => i.symbol)).slice(0, 12).join(',');
      const res = await window.KinetixStorage.api(`/api/market/quotes?symbols=${encodeURIComponent(syms)}`);
      for (const q of (res.quotes || [])) {
        if (q.price != null) updateWatchlistPriceDom(q.symbol, q.price, q.changePct);
      }
      if (showToast) toast('Đã cập nhật báo giá thị trường.');
    } catch (_) {}
  }

  // Smart Symbol Search with instant TradingView Asset Logos
  function openAddSymbolSheet() {
    openSheet('Tìm & Thêm Mã (Nhận diện Logo tự động)', `
      <div class="field">
        <input id="catalog-search-inp" class="input" placeholder="Gõ: vàng, gold, btc, eth, eur, nasdaq, dầu, dxy..." oninput="window.KinetixApp.renderCatalogSearch(this.value)">
      </div>
      <div id="catalog-results-host"></div>
      <div class="card" style="margin-top:12px;">
        <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">Hoặc nhập thủ công mã bất kỳ:</div>
        <div style="display:flex;gap:8px;">
          <input id="add-sym-code" class="input mono" placeholder="VD: XAGUSD">
          <button class="btn btn-primary" onclick="window.KinetixApp.confirmAddSymbol()">Thêm</button>
        </div>
      </div>
    `, true);
    const inp = document.getElementById('catalog-search-inp');
    if (inp) window.KinetixStorage.attachTelexGuard(inp);
    renderCatalogSearch('');
  }

  function buildCatalogRowHtml(m) {
    const sym = window.KinetixStorage.escapeHtml(m.symbol);
    const desc = window.KinetixStorage.escapeHtml(m.desc || m.symbol);
    const grp = window.KinetixStorage.escapeHtml(m.group || 'Cổ phiếu & ETF');
    return `
      <div class="tv-wl-row" style="padding:10px 6px;" onclick="window.KinetixApp.quickAddCatalogSymbol('${sym}', '${desc.replace(/'/g, '')}', '${grp.replace(/'/g, '')}')">
        <div class="tv-wl-left">
          ${window.KinetixUI.getAssetLogoHtml(m.symbol, 34)}
          <div style="min-width:0;flex:1;">
            <div class="tv-wl-sym">${sym} ${m.exchange ? `<small style="font-size:10.5px;color:var(--text-muted);font-weight:500;">${window.KinetixStorage.escapeHtml(m.exchange)}</small>` : ''}</div>
            <div class="tv-wl-desc">${desc}</div>
          </div>
        </div>
        <span class="chip-btn">+ Thêm</span>
      </div>`;
  }

  function renderCatalogSearch(q) {
    const host = document.getElementById('catalog-results-host');
    if (!host || !window.KinetixUI) return;
    const trimmed = String(q || '').trim();
    const localMatches = window.KinetixUI.searchCatalog(trimmed);
    const seen = new Set(localMatches.map(m => m.symbol.toUpperCase()));

    host.innerHTML = (localMatches.map(buildCatalogRowHtml).join('') || '')
      + (trimmed.length >= 1 && window.KinetixStorage.getApiBase() ? '<div id="catalog-live-slot" style="padding:8px 4px;font-size:12px;color:var(--text-muted);">Đang tìm thêm mã toàn cầu...</div>' : '');

    if (catalogSearchTimer) clearTimeout(catalogSearchTimer);
    if (!trimmed || !window.KinetixStorage.getApiBase()) return;

    catalogSearchTimer = setTimeout(async () => {
      try {
        const res = await window.KinetixStorage.api(`/api/market/search?q=${encodeURIComponent(trimmed)}`);
        const slot = document.getElementById('catalog-live-slot');
        if (!slot) return;
        const extras = (res.results || []).filter(r => !seen.has(String(r.symbol || '').toUpperCase()));
        if (extras.length) {
          slot.innerHTML = `<div style="font-size:11px;font-weight:700;color:var(--promo-cyan);margin:8px 0 4px;letter-spacing:0.04em;">KẾT QUẢ TOÀN CẦU TRỰC TUYẾN</div>`
            + extras.map(buildCatalogRowHtml).join('');
        } else if (!localMatches.length) {
          slot.textContent = 'Không tìm thấy mã phù hợp — bạn vẫn có thể thêm mã thủ công ở ô dưới.';
        } else {
          slot.innerHTML = '';
        }
      } catch (_) {
        const slot = document.getElementById('catalog-live-slot');
        if (slot) slot.innerHTML = '';
      }
    }, 260);
  }

  function quickAddCatalogSymbol(symbol, desc, groupName) {
    let grp = watchlistGroups.find(g => g.name === groupName) || watchlistGroups[0];
    if (grp.items.some(i => i.symbol === symbol)) {
      toast(`${symbol} đã có trong danh sách theo dõi.`);
      return;
    }
    grp.items.push({ symbol, desc, price: null, chg: 0 });
    localStorage.setItem('kinetix_watchlist', JSON.stringify(watchlistGroups));
    pushWatchlistToCloud();
    renderWatchlist();
    closeSheet();
    refreshWatchlistQuotes(false);
    toast(`Đã thêm ${symbol} kèm logo vào danh sách!`);
  }

  function confirmAddSymbol() {
    const sym = document.getElementById('add-sym-code')?.value.trim().toUpperCase();
    if (!sym) return;
    quickAddCatalogSymbol(sym, sym, watchlistGroups[0].name);
  }

  // --------------------------------------------------------------------------
  // SYMBOL OVERVIEW SCREEN
  // --------------------------------------------------------------------------
  function initOverviewStickyScroll() {
    const scroller = document.getElementById('overview-scroll');
    const mini = document.getElementById('overview-sticky-mini');
    if (!scroller || !mini) return;
    scroller.addEventListener('scroll', () => mini.classList.toggle('visible', scroller.scrollTop > 56));
  }

  async function openSymbolOverview(symbol) {
    overviewSymbol = symbol;
    document.getElementById('symbol-overview-overlay')?.classList.add('open');
    document.getElementById('ov-hero-sym').textContent = `${symbol} · Kinetix Bang Feed`;
    document.getElementById('ov-mini-sym').textContent = symbol;
    const logoHost = document.getElementById('ov-hero-logo');
    if (logoHost && window.KinetixUI) logoHost.innerHTML = window.KinetixUI.getAssetLogoHtml(symbol, 32);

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

    const box = document.getElementById('mini-area-chart');
    if (box && window.LightweightCharts) {
      if (miniChart) { try { miniChart.remove(); } catch (_) {} miniChart = null; }
      box.innerHTML = '';
      miniChart = window.LightweightCharts.createChart(box, {
        width: box.clientWidth || 320, height: 175,
        layout: { background: { type: 'solid', color: '#0B0D11' }, textColor: '#646D80' },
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
      candles,
      { symbol: overviewSymbol, timeframe: tf }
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
  // NAVIGATION (SYNCED MOBILE BOTTOM BAR + IPAD/DESKTOP LEFT RAIL)
  // --------------------------------------------------------------------------
  function switchTab(tab) {
    document.getElementById('app-shell')?.setAttribute('data-active-tab', tab);
    document.querySelectorAll('.view-pane').forEach(v => v.classList.remove('active'));
    document.getElementById(`view-${tab}`)?.classList.add('active');
    document.querySelectorAll('#bottom-nav .nav-item, #side-rail .rail-item').forEach(n => {
      n.classList.toggle('active', n.dataset.tab === tab);
    });

    if (tab === 'chart') {
      requestAnimationFrame(() => {
        window.KinetixChart.init();
        window.KinetixChart.syncContainerSize();
        if (!window.KinetixChart.getAllCandles().length) {
          const lastSym = localStorage.getItem('kinetix_last_sym') || overviewSymbol || 'XAUUSD';
          const lastTf = localStorage.getItem('kinetix_last_tf') || '15m';
          window.KinetixChart.loadSymbol(lastSym, lastTf);
        }
        setTimeout(() => {
          window.KinetixChart.syncContainerSize();
          window.KinetixDrawings.resize();
        }, 120);
      });
    } else if (tab === 'discover') {
      loadDiscoverCurrentTab();
    } else if (tab === 'account') {
      renderAccountView();
    }
  }

  // 3D WHEEL PICKER: AUTO-COMMIT ON RELEASE (280ms) + DIRECT HOLD-AND-SLIDE GESTURE
  let wheelAutoCommitTimer = null;
  let wheelCurrentIdx = 0;
  let wheelIsTouching = false;
  let wheelHasScrolled = false;

  function openWheelPicker(items, currentVal, onSelect, showLogos = false) {
    wheelItems = items;
    wheelCallback = onSelect;
    wheelHasScrolled = false;
    wheelIsTouching = false;
    if (wheelAutoCommitTimer) { clearTimeout(wheelAutoCommitTimer); wheelAutoCommitTimer = null; }

    const scroller = document.getElementById('wheel-scroller');
    const overlay = document.getElementById('wheel-picker-overlay');
    if (!scroller || !overlay) return;

    scroller.innerHTML = items.map((val, idx) => `
      <div class="wheel-item ${val === currentVal ? 'selected' : ''}" data-idx="${idx}" onclick="window.KinetixApp.commitWheelIndex(${idx})">
        ${showLogos && window.KinetixUI ? window.KinetixUI.getAssetLogoHtml(val, 22) : ''}
        <span>${window.KinetixStorage.escapeHtml(val)}</span>
      </div>
    `).join('');

    overlay.classList.add('open');
    const startIdx = Math.max(0, items.indexOf(currentVal));
    wheelCurrentIdx = startIdx;
    scroller.scrollTop = startIdx * 44;

    const hapticOn = localStorage.getItem('kinetix_pref_picker_haptic') !== '0';
    let lastSnapped = startIdx;

    const scheduleAutoCommit = () => {
      if (wheelAutoCommitTimer) clearTimeout(wheelAutoCommitTimer);
      if (!wheelHasScrolled || wheelIsTouching) return;
      wheelAutoCommitTimer = setTimeout(() => {
        if (!wheelIsTouching && overlay.classList.contains('open')) {
          commitWheelIndex(wheelCurrentIdx);
        }
      }, 280);
    };

    scroller.onpointerdown = () => {
      wheelIsTouching = true;
      if (wheelAutoCommitTimer) clearTimeout(wheelAutoCommitTimer);
    };
    scroller.ontouchstart = () => {
      wheelIsTouching = true;
      if (wheelAutoCommitTimer) clearTimeout(wheelAutoCommitTimer);
    };
    const onRelease = () => {
      wheelIsTouching = false;
      scheduleAutoCommit();
    };
    scroller.onpointerup = onRelease;
    scroller.onpointercancel = onRelease;
    scroller.ontouchend = onRelease;

    scroller.onscroll = () => {
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(scroller.scrollTop / 44)));
      if (idx !== lastSnapped) {
        wheelHasScrolled = true;
        lastSnapped = idx;
        wheelCurrentIdx = idx;
        if (hapticOn) window.KinetixStorage.triggerHaptic('selection');
        scroller.querySelectorAll('.wheel-item').forEach((el, i) => el.classList.toggle('selected', i === idx));
      }
      if (wheelHasScrolled && !wheelIsTouching) scheduleAutoCommit();
    };
  }

  function commitWheelIndex(idx) {
    if (wheelAutoCommitTimer) { clearTimeout(wheelAutoCommitTimer); wheelAutoCommitTimer = null; }
    const val = wheelItems[idx];
    closeWheelPicker(false);
    if (val && typeof wheelCallback === 'function') wheelCallback(val);
  }

  function closeWheelPicker(commitIfScrolled = true) {
    if (wheelAutoCommitTimer) { clearTimeout(wheelAutoCommitTimer); wheelAutoCommitTimer = null; }
    const overlay = document.getElementById('wheel-picker-overlay');
    const wasOpen = overlay?.classList.contains('open');
    overlay?.classList.remove('open');
    if (commitIfScrolled && wasOpen && wheelHasScrolled && wheelItems[wheelCurrentIdx] && typeof wheelCallback === 'function') {
      const val = wheelItems[wheelCurrentIdx];
      wheelHasScrolled = false;
      wheelCallback(val);
    }
  }

  // Direct Hold-and-Slide on bottom Symbol / Timeframe triggers (1 fluid motion!)
  function initWheelHoldAndSlide() {
    const bindHold = (btnId, getList, getCurrent, onPick, showLogos) => {
      const btn = document.getElementById(btnId);
      if (!btn || btn.dataset.holdBound) return;
      btn.dataset.holdBound = '1';
      let holdTimer = null, sliding = false, startY = 0, baseIdx = 0;

      btn.addEventListener('pointerdown', (e) => {
        startY = e.clientY;
        sliding = false;
        holdTimer = setTimeout(() => {
          sliding = true;
          const list = getList();
          const cur = getCurrent();
          baseIdx = Math.max(0, list.indexOf(cur));
          openWheelPicker(list, cur, onPick, showLogos);
          wheelIsTouching = true;
          wheelHasScrolled = true;
          try { btn.setPointerCapture(e.pointerId); } catch (_) {}
          window.KinetixStorage.triggerHaptic('light');
        }, 190);
      });

      btn.addEventListener('pointermove', (e) => {
        if (!sliding) return;
        const deltaSteps = Math.round((startY - e.clientY) / 28);
        const list = wheelItems;
        const nextIdx = Math.max(0, Math.min(list.length - 1, baseIdx + deltaSteps));
        if (nextIdx !== wheelCurrentIdx) {
          wheelCurrentIdx = nextIdx;
          const scroller = document.getElementById('wheel-scroller');
          if (scroller) {
            scroller.scrollTop = nextIdx * 44;
            scroller.querySelectorAll('.wheel-item').forEach((el, i) => el.classList.toggle('selected', i === nextIdx));
          }
          window.KinetixStorage.triggerHaptic('selection');
        }
      });

      const endHold = () => {
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
        if (sliding) {
          sliding = false;
          wheelIsTouching = false;
          commitWheelIndex(wheelCurrentIdx);
        }
      };
      btn.addEventListener('pointerup', endHold);
      btn.addEventListener('pointercancel', endHold);
    };

    bindHold(
      'btn-wheel-tf',
      () => TIMEFRAMES,
      () => window.KinetixChart.getTf(),
      (tf) => window.KinetixChart.loadSymbol(window.KinetixChart.getSymbol(), tf),
      false
    );
    bindHold(
      'btn-wheel-symbol',
      () => watchlistGroups.flatMap(g => g.items.map(i => i.symbol)),
      () => window.KinetixChart.getSymbol(),
      (sym) => window.KinetixChart.loadSymbol(sym, window.KinetixChart.getTf()),
      true
    );
  }

  function openSymbolWheel() {
    const syms = watchlistGroups.flatMap(g => g.items.map(i => i.symbol));
    openWheelPicker(syms, window.KinetixChart.getSymbol(), (sym) => {
      window.KinetixChart.loadSymbol(sym, window.KinetixChart.getTf());
    }, true);
  }

  function openTimeframeWheel() {
    openWheelPicker(TIMEFRAMES, window.KinetixChart.getTf(), (tf) => {
      window.KinetixChart.loadSymbol(window.KinetixChart.getSymbol(), tf);
    }, false);
  }

  // 2-SNAP FLUID BOTTOM SHEET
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
    if (activeQrPollTimer) { clearInterval(activeQrPollTimer); activeQrPollTimer = null; }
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
      baseOffset = 0;
      sheet.style.transition = 'none';
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastT);
      velocity = ((e.clientY - lastY) / dt) * 1000;
      lastY = e.clientY;
      lastT = now;
      let delta = e.clientY - startY;
      if (delta < 0) delta = (delta * 160 * 0.45) / (160 + 0.45 * Math.abs(delta));
      sheet.style.transform = `translateY(${delta}px)`;
    });

    handle.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      sheet.style.transition = '';
      const delta = lastY - startY;
      const projected = delta + (velocity / 1000) * 65;
      sheet.style.transform = '';
      if (projected > 110) closeSheet();
      else if (projected < -55) sheet.classList.add('snap-full');
      else if (sheet.classList.contains('snap-full') && projected > 45) sheet.classList.remove('snap-full');
    });
  }

  // --------------------------------------------------------------------------
  // CHART SHEETS, ALERTS & MT5 IMPORT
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
        <div class="card-title">Pine Script & Chỉ báo sinh bằng AI</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixApp.closeSheet();window.KinetixApp.switchTab('discover');window.KinetixApp.switchDiscoverTab('pine');">Mở Kho Pine Script</button>
          <button class="btn" onclick="window.KinetixApp.closeSheet();window.KinetixApp.switchTab('ai');window.KinetixAI.applyQuickPrompt('indicator_gen');">Nhờ AI viết Chỉ báo</button>
        </div>
      </div>
    `);
  }

  function openAnalysisHubSheet() {
    const sym = window.KinetixChart.getSymbol();
    const tf = window.KinetixChart.getTf();
    openSheet('Trung tâm phân tích', `
      <!-- Top 3x2 Layout & Settings Tiles (Exact video_1.mp4 00:48) -->
      <div class="hub-grid-3">
        <button class="hub-tile" onclick="window.KinetixApp.openLayoutGridSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>
          <span>Thiết lập bố cục</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.openLayoutManagerSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          <span>Quản lý bố cục</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.openChartSettingsModal()">
          <svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          <span>Cài đặt biểu đồ</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.triggerMt5Import()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          <span>Nhập CSV MT5</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.saveCurrentLayout()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
          <span>Lưu bố cục</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.openSavedLayoutsSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          <span>Mở bố cục</span>
        </button>
      </div>

      <!-- Broker / Paper Trading Pink-Accent CTA -->
      <button class="hub-broker-cta" onclick="window.KinetixApp.openBrokerSheet()">
        <svg class="svg-icon" viewBox="0 0 24 24"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>
        <span>Giao dịch với nhà môi giới của bạn (Paper Trading)</span>
      </button>

      <div class="hub-sec-lbl">CÔNG CỤ</div>
      <div class="hub-grid-2">
        <button class="hub-tile" onclick="window.KinetixApp.openIndicatorsSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
          <span>Chỉ báo</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.openCompareSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>
          <span>So sánh mã</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.openAlertsSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
          <span>Cảnh báo</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.closeSheet();window.KinetixReplay.toggleReplayDock()">
          <svg class="svg-icon" viewBox="0 0 24 24"><polygon points="11 19 2 12 11 5 11 19"/><polygon points="22 19 13 12 22 5 22 19"/></svg>
          <span>Chế độ phát lại thanh</span>
        </button>
      </div>
      <div class="hub-grid-3">
        <button class="hub-tile" onclick="window.KinetixApp.openIndicatorTemplatesSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
          <span>Mẫu chỉ báo</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.openChartTypesSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M9 5v4"/><rect width="4" height="6" x="7" y="9" rx="1"/><path d="M9 15v2"/><path d="M17 3v2"/><rect width="4" height="8" x="15" y="5" rx="1"/><path d="M17 13v3"/></svg>
          <span>Loại biểu đồ</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.openObjectTreeSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
          <span>Cây Đối tượng</span>
        </button>
      </div>

      <div class="hub-sec-lbl">THÔNG TIN</div>
      <div class="hub-grid-2">
        <button class="hub-tile" onclick="window.KinetixApp.openSymbolDetailsSheet()">
          <svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
          <span>Thông tin chi tiết ${sym}</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.closeSheet();window.KinetixApp.openSymbolOverview('${sym}')">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 12 16 8"/></svg>
          <span>Kỹ thuật (Hội đồng AI)</span>
        </button>
      </div>

      <div class="hub-sec-lbl">XEM THÊM</div>
      <div class="hub-grid-2">
        <button class="hub-tile" onclick="window.KinetixApp.closeSheet();window.KinetixReplay.snapshotToJournal()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>
          <span>Đăng tải ý tưởng (Nhật ký)</span>
        </button>
        <button class="hub-tile" onclick="window.KinetixApp.closeSheet();window.KinetixApp.openPineEditorModal()">
          <svg class="svg-icon" viewBox="0 0 24 24"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
          <span>Trình chỉnh sửa Pine Editor</span>
        </button>
      </div>
    `, true);
  }

  function openMarketStatusSheet() {
    const sym = window.KinetixChart.getSymbol();
    const isCrypto = sym.endsWith('USDT');
    const day = new Date().getUTCDay();
    const isWeekendClosed = !isCrypto && (day === 0 || day === 6);
    openSheet(sym, `
      <div class="card">
        <div style="font-size:15px;font-weight:700;margin-bottom:6px;color:${isWeekendClosed ? 'var(--text-secondary)' : 'var(--bull)'};">
          ${isWeekendClosed ? '— Thị trường đóng cửa cuối tuần' : '● Thị trường đang mở cửa giao dịch'}
        </div>
        <p style="font-size:13px;color:var(--text-secondary);margin:0 0 10px;">
          ${isCrypto ? 'Thị trường Tiền điện tử khớp lệnh 24/7 theo luồng thời gian thực Binance.' : 'Thị trường Ngoại hối / Kim loại / Hợp đồng Tương lai mở cửa từ Thứ 2 đến Thứ 6 theo múi giờ New York (UTC-5).'}
        </p>
        <div class="mono" style="font-size:12px;color:var(--text-muted);">Giờ hệ thống (UTC+7): ${new Date().toLocaleString('vi-VN')}</div>
      </div>
    `);
  }

  function openBrokerSheet() {
    openSheet('Nhà môi giới & Tài khoản giao dịch', `
      <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div>
          <div style="font-size:16px;font-weight:700;">Paper Trading</div>
          <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">Trình mô phỏng sàn môi giới không rủi ro ($10,000 vốn ảo, tính Lot theo % Risk & lưu Nhật ký)</div>
        </div>
      </div>
      <button class="btn" style="width:100%;height:44px;background:var(--white-solid);color:#080A0F;border:none;font-weight:700;border-radius:10px;" onclick="window.KinetixApp.closeSheet();window.KinetixReplay.togglePaperDock()">Kết nối Paper Trading</button>
      <p style="font-size:12px;color:var(--text-muted);margin-top:12px;line-height:1.5;">
        Giao dịch giấy là công cụ mô phỏng không rủi ro để bạn rèn luyện kỹ năng thực chiến, quản lý lệnh Bán/Mua/Làm phẳng trực tiếp trên biểu đồ và đánh giá hiệu suất Lãi/Lỗ.
      </p>
    `);
  }

  function openLayoutGridSheet() {
    const cur = window.KinetixChart.getLayoutMode ? window.KinetixChart.getLayoutMode() : '1';
    const opts = [
      ['1', '1 Biểu đồ', 'Toàn màn hình'],
      ['2v', '2 Dọc', 'Chia trên / dưới'],
      ['2h', '2 Ngang', 'Chia trái / phải'],
      ['4', '4 Lưới', 'Đa khung 4 góc']
    ];
    openSheet('Thiết lập Bố cục Đa Biểu đồ (Chạy thật)', `
      <p style="font-size:12.5px;color:var(--text-secondary);margin:0 0 12px;">Đồng bộ hóa con trỏ Crosshair trực tiếp giữa các khung thời gian.</p>
      <div class="hub-grid-2">
        ${opts.map(([id, title, sub]) => `
          <button class="hub-tile" style="${cur === id ? 'border-color:var(--promo-cyan);background:rgba(34,211,238,0.12);' : ''}" onclick="window.KinetixChart.setLayoutMode('${id}');window.KinetixApp.closeSheet();window.KinetixApp.toast('Đã chuyển sang bố cục ${title}');">
            <strong style="font-size:15px;">${title}</strong>
            <span style="font-size:11.5px;color:var(--text-secondary);">${sub}</span>
          </button>
        `).join('')}
      </div>
    `);
  }

  function openLayoutManagerSheet() {
    openSheet('Quản lý Bố cục biểu đồ', `
      <div class="card" style="padding:4px 14px;">
        <div class="switch-row"><span>Tự động lưu trạng thái biểu đồ</span><input type="checkbox" class="ios-switch" checked></div>
        <div class="menu-list-row" onclick="window.KinetixApp.saveCurrentLayout()"><span>Lưu bản sao mới</span><span>›</span></div>
        <div class="menu-list-row" onclick="window.KinetixApp.openSavedLayoutsSheet()"><span>Mở danh sách bố cục đã lưu</span><span>›</span></div>
      </div>
    `);
  }

  async function saveCurrentLayout() {
    const dlg = await showDialog({
      title: 'Lưu Bố cục Biểu đồ',
      message: 'Đặt tên cho không gian biểu đồ hiện tại:',
      inputDefault: `${window.KinetixChart.getSymbol()} ${window.KinetixChart.getTf()}`,
      confirmText: 'Lưu bố cục'
    });
    if (!dlg || !dlg.confirmed || !dlg.value) return;
    const name = dlg.value;
    const saved = JSON.parse(localStorage.getItem('kinetix_saved_layouts') || '[]');
    saved.unshift({ id: 'lay_' + Date.now(), name, symbol: window.KinetixChart.getSymbol(), tf: window.KinetixChart.getTf(), savedAt: Date.now() });
    localStorage.setItem('kinetix_saved_layouts', JSON.stringify(saved.slice(0, 20)));
    toast(`Đã lưu bố cục "${name}".`);
    closeSheet();
  }

  function openSavedLayoutsSheet() {
    const saved = JSON.parse(localStorage.getItem('kinetix_saved_layouts') || '[]');
    openSheet('Bố cục đã lưu', `
      ${saved.length ? saved.map(l => `
        <div class="card" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer;" onclick="window.KinetixChart.loadSymbol('${l.symbol}','${l.tf}');window.KinetixApp.closeSheet();">
          <div><strong>${window.KinetixStorage.escapeHtml(l.name)}</strong><div style="font-size:11.5px;color:var(--text-muted);">${l.symbol} · ${l.tf} · ${new Date(l.savedAt).toLocaleString('vi-VN')}</div></div>
          <span>›</span>
        </div>
      `).join('') : '<p style="color:var(--text-secondary);">Chưa có bố cục nào được lưu. Bấm "Lưu bố cục" trong Trung tâm phân tích.</p>'}
    `);
  }

  function openChartSettingsModal() {
    const useLog = localStorage.getItem('kinetix_pref_log_scale') === '1';
    const isCharcoal = localStorage.getItem('kinetix_pref_theme') === 'charcoal';
    const pickerHaptic = localStorage.getItem('kinetix_pref_picker_haptic') !== '0';
    const showGrid = localStorage.getItem('kinetix_chart_grid') !== '0';
    const upCol = localStorage.getItem('kinetix_chart_up') || '#089981';
    const downCol = localStorage.getItem('kinetix_chart_down') || '#F23645';
    openSheet('Cài đặt Biểu đồ Chuyên sâu', `
      <div class="card">
        <div class="card-title">1. Màu Nến tùy chỉnh</div>
        <div class="grid-2">
          <div class="field"><label>Màu Nến Tăng</label><input type="color" class="input" style="height:40px;padding:4px;" value="${upCol}" onchange="window.KinetixApp.setChartColor('up', this.value)"></div>
          <div class="field"><label>Màu Nến Giảm</label><input type="color" class="input" style="height:40px;padding:4px;" value="${downCol}" onchange="window.KinetixApp.setChartColor('down', this.value)"></div>
        </div>
        <button class="btn btn-sm" onclick="window.KinetixApp.setChartColor('reset')">Khôi phục màu chuẩn TradingView</button>
      </div>
      <div class="card">
        <div class="card-title">2. Thang giá & Đường lưới</div>
        <div class="switch-row"><span>Hiển thị lưới biểu đồ (Grid)</span><input type="checkbox" class="ios-switch" ${showGrid ? 'checked' : ''} onchange="localStorage.setItem('kinetix_chart_grid', this.checked ? '1' : '0');window.KinetixChart.applyChartPreferences();"></div>
        <div class="switch-row"><span>Thang Logarit (L)</span><input type="checkbox" class="ios-switch" ${useLog ? 'checked' : ''} onchange="window.KinetixChart.toggleLogScale()"></div>
        <div class="switch-row"><span>Đếm ngược đóng nến</span><input type="checkbox" class="ios-switch" checked onchange="document.getElementById('candle-countdown')?.classList.toggle('hidden', !this.checked)"></div>
      </div>
      <div class="card">
        <div class="card-title">3. Nền & Trình chọn</div>
        <div class="switch-row"><span>Nền Xám Than (Tắt = Đen Thuần OLED)</span><input type="checkbox" class="ios-switch" ${isCharcoal ? 'checked' : ''} onchange="window.KinetixApp.toggleThemeMode()"></div>
        <div class="switch-row"><span>Picker rung (Haptic)</span><input type="checkbox" class="ios-switch" ${pickerHaptic ? 'checked' : ''} onchange="window.KinetixApp.setPref('picker_haptic', this.checked)"></div>
      </div>
    `, true);
  }

  function setChartColor(kind, val) {
    if (kind === 'reset') {
      localStorage.setItem('kinetix_chart_up', '#089981');
      localStorage.setItem('kinetix_chart_down', '#F23645');
    } else if (kind === 'up') {
      localStorage.setItem('kinetix_chart_up', val);
    } else if (kind === 'down') {
      localStorage.setItem('kinetix_chart_down', val);
    }
    window.KinetixChart.applyChartPreferences();
    if (kind === 'reset') openChartSettingsModal();
  }

  function openCompareSheet() {
    const compareList = [
      { sym: 'SPX500', name: 'S&P 500 Index' },
      { sym: 'NQ1!', name: 'US 100 Nasdaq Futures' },
      { sym: 'US30', name: 'Dow Jones Industrial' },
      { sym: 'DXY', name: 'US Dollar Index' },
      { sym: 'BTCUSDT', name: 'Bitcoin / TetherUS' },
      { sym: 'XAUUSD', name: 'Vàng / Đô la Mỹ' }
    ];
    openSheet('So sánh các mã giao dịch', `
      <button class="btn btn-sm btn-bear" style="margin-bottom:10px;" onclick="window.KinetixChart.removeCompareSymbol();window.KinetixApp.closeSheet();window.KinetixApp.toast('Đã tắt lớp so sánh.');">Xóa mã đang so sánh</button>
      ${compareList.map(c => `
        <div class="tv-wl-row" style="padding:10px 6px;" onclick="window.KinetixChart.addCompareSymbol('${c.sym}');window.KinetixApp.closeSheet();">
          <div class="tv-wl-left">
            ${window.KinetixUI ? window.KinetixUI.getAssetLogoHtml(c.sym, 32) : ''}
            <div><div class="tv-wl-sym">${c.sym}</div><div class="tv-wl-desc">${c.name}</div></div>
          </div>
          <span class="chip-btn">+ So sánh</span>
        </div>
      `).join('')}
    `);
  }

  function openChartTypesSheet() {
    const types = [
      ['bar', 'Thanh (Bars)'],
      ['candlestick', 'Nến (Candles)'],
      ['hollow', 'Nến rỗng'],
      ['line', 'Đường (Line)'],
      ['area', 'Vùng (Area)'],
      ['baseline', 'Đường cơ sở'],
      ['heikin_ashi', 'Heikin Ashi']
    ];
    openSheet('Loại biểu đồ', `
      <div class="hub-grid-3">
        ${types.map(([id, label]) => `
          <button class="hub-tile" onclick="window.KinetixChart.setChartType('${id}');window.KinetixApp.closeSheet();window.KinetixApp.toast('Đã chuyển sang ${label}');">
            <span>${label}</span>
          </button>
        `).join('')}
      </div>
    `);
  }

  function openObjectTreeSheet() {
    const inds = window.KinetixChart.getActiveIndicators() || [];
    const drws = window.KinetixDrawings.getDrawings() || [];
    openSheet('Danh sách Đối tượng (Object Tree)', `
      <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">${window.KinetixChart.getSymbol()} · ${window.KinetixChart.getTf()}</div>
      <div class="card">
        <div class="card-title">Chỉ báo đang gắn (${inds.length})</div>
        ${inds.map(i => `
          <div class="switch-row">
            <span>${window.KinetixStorage.escapeHtml(i.name)} ${i.hidden ? '<small style="color:var(--text-muted);">(Đang ẩn · 0% CPU)</small>' : ''}</span>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm" onclick="window.KinetixChart.toggleIndicatorEye('${i.id}');window.KinetixApp.openObjectTreeSheet();">${i.hidden ? 'Hiện' : 'Ẩn'}</button>
              <button class="btn btn-sm btn-bear" onclick="window.KinetixChart.removeIndicator('${i.id}');window.KinetixApp.openObjectTreeSheet();">Xóa</button>
            </div>
          </div>
        `).join('') || '<p style="color:var(--text-secondary);">Chưa gắn chỉ báo nào.</p>'}
      </div>
      <div class="card">
        <div class="card-title">Nét vẽ trên biểu đồ (${drws.length})</div>
        ${drws.map(d => `
          <div class="switch-row">
            <span>${window.KinetixStorage.escapeHtml(d.tool_type)} ${d.payload?.label ? '· ' + window.KinetixStorage.escapeHtml(d.payload.label) : ''}</span>
            <button class="btn btn-sm btn-bear" onclick="window.KinetixDrawings.deleteDrawingById('${d.id}').then(()=>window.KinetixApp.openObjectTreeSheet())">Xóa</button>
          </div>
        `).join('') || '<p style="color:var(--text-secondary);">Chưa có nét vẽ nào.</p>'}
      </div>
    `, true);
  }

  function openIndicatorTemplatesSheet() {
    const presets = [
      { name: 'SMC Thực chiến (EMA 20 + VWAP + BOS/OB)', inds: [
        { builtinId: 'ema', name: 'EMA 20', inputs: { length: 20, color: '#2962FF' } },
        { builtinId: 'vwap', name: 'VWAP', inputs: { color: '#EAB308' } },
        { builtinId: 'smc_structure', name: 'SMC BOS & OB', inputs: { left: 4, right: 4 } }
      ]},
      { name: 'Swing Trading (EMA 20 + EMA 200 + BB)', inds: [
        { builtinId: 'ema', name: 'EMA 20', inputs: { length: 20, color: '#2962FF' } },
        { builtinId: 'ema200', name: 'EMA 200', inputs: { length: 200, color: '#F59E0B' } },
        { builtinId: 'bb', name: 'Bollinger Bands', inputs: { length: 20, mult: 2, color: '#10B981' } }
      ]}
    ];
    window._kinetixIndTemplates = presets;
    openSheet('Mẫu chỉ báo (Indicator Templates)', `
      ${presets.map((p, idx) => `
        <div class="card" style="cursor:pointer;" onclick="window.KinetixApp.applyIndicatorTemplate(${idx})">
          <div style="font-weight:600;margin-bottom:4px;">${p.name}</div>
          <div style="font-size:12px;color:var(--text-secondary);">Áp dụng nhanh tổ hợp ${p.inds.length} chỉ báo chạy trên Web Worker</div>
        </div>
      `).join('')}
    `);
  }

  function applyIndicatorTemplate(idx) {
    const tpl = window._kinetixIndTemplates?.[idx];
    if (!tpl) return;
    for (const def of tpl.inds) window.KinetixChart.addIndicator(def);
    closeSheet();
    toast(`Đã áp dụng mẫu "${tpl.name}".`);
  }

  function openSymbolDetailsSheet() {
    const sym = window.KinetixChart.getSymbol();
    const candles = window.KinetixChart.getVisibleCandles() || [];
    const last = candles[candles.length - 1] || { close: 0, high: 0, low: 0, volume: 0 };
    const hiAll = candles.length ? Math.max(...candles.map(c => c.high)) : last.high;
    const loAll = candles.length ? Math.min(...candles.map(c => c.low)) : last.low;
    const dec = last.close < 10 ? 5 : 2;
    openSheet(`Thông tin chi tiết ${sym}`, `
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
        ${window.KinetixUI ? window.KinetixUI.getAssetLogoHtml(sym, 36) : ''}
        <div>
          <div style="font-size:18px;font-weight:700;">${sym}</div>
          <div style="font-size:12px;color:var(--text-secondary);">Kinetix Live Feed · Khung ${window.KinetixChart.getTf()}</div>
        </div>
      </div>
      <div class="card">
        <div class="grid-2">
          <div><div style="font-size:11.5px;color:var(--text-muted);">Giá gần nhất</div><div class="tabular" style="font-size:20px;font-weight:700;">${formatPriceWithSuperscript(last.close, sym)}</div></div>
          <div><div style="font-size:11.5px;color:var(--text-muted);">Khối lượng nến gần nhất</div><div class="tabular" style="font-size:18px;font-weight:600;">${Number(last.volume || 0).toLocaleString()}</div></div>
          <div><div style="font-size:11.5px;color:var(--text-muted);">Đỉnh biên độ tải</div><div class="tabular" style="font-size:15px;font-weight:600;color:var(--bull);">${Number(hiAll).toFixed(dec)}</div></div>
          <div><div style="font-size:11.5px;color:var(--text-muted);">Đáy biên độ tải</div><div class="tabular" style="font-size:15px;font-weight:600;color:var(--bear);">${Number(loAll).toFixed(dec)}</div></div>
        </div>
      </div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.closeSheet();window.KinetixApp.openSymbolOverview('${sym}')">Mở Đồng hồ Kỹ thuật & Hội đồng AI</button>
    `, true);
  }

  function openPineEditorModal() {
    document.getElementById('pine-editor-modal')?.classList.add('open');
    window.KinetixStorage.attachTelexGuard(document.getElementById('pine-ed-title'));
    window.KinetixStorage.attachTelexGuard(document.getElementById('pine-ed-code'));
  }

  function closePineEditorModal() {
    document.getElementById('pine-editor-modal')?.classList.remove('open');
  }

  async function runPineFromEditor() {
    const title = document.getElementById('pine-ed-title')?.value.trim() || 'Pine Indicator';
    const pine_code = document.getElementById('pine-ed-code')?.value.trim();
    if (!pine_code) return toast('Vui lòng nhập mã Pine Script.');
    try {
      let jsCode = null, schema = [];
      if (window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
        const res = await window.KinetixStorage.api('/api/pine', { method: 'POST', body: { title, pine_code, publish_community: false } });
        jsCode = res.js_code;
        schema = res.inputs_schema || [];
      } else {
        jsCode = `function calculate(candles, inputs, helpers) { return { series: [{ name: '${title.replace(/'/g, '')}', type: 'line', color: '#2962FF', lineWidth: 2, data: helpers.ema(candles, Number(inputs.len || 20)) }], markers: [], boxes: [] }; }`;
        schema = [{ key: 'len', label: 'Độ dài', type: 'int', default: 20 }];
      }
      window.KinetixChart.addIndicator({ name: title, js_code: jsCode, schema });
      closePineEditorModal();
      switchTab('chart');
      toast(`Đã chạy tập lệnh "${title}" trực tiếp lên biểu đồ!`);
    } catch (err) {
      toast(err.message);
    }
  }

  function toggleChartFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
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
        toast(`Đã nhập ${res.count.toLocaleString()} nến MT5 (${sym} ${tf}).`);
        closeSheet();
        window.KinetixChart.loadSymbol(sym, tf);
      } catch (err) { toast(err.message); }
    };
    inp.click();
  }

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
        <div class="switch-row"><span>Bắn sang Telegram Bot cá nhân</span><input id="alt-tg" type="checkbox" class="ios-switch" checked></div>
        <div class="switch-row"><span>Gửi Email cảnh báo</span><input id="alt-em" type="checkbox" class="ios-switch"></div>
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
      } catch (err) { return toast(err.message); }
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
  // DISCOVER: IN-APP NEWS READER (NEVER LEAVES APP!), MACRO, PINE HUB, JOURNAL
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
    host.innerHTML = '<div class="card"><div class="skeleton-line" style="width:35%"></div><div class="skeleton-line" style="width:92%"></div><div class="skeleton-line" style="width:75%"></div></div><div class="card"><div class="skeleton-line" style="width:28%"></div><div class="skeleton-line" style="width:88%"></div><div class="skeleton-line" style="width:64%"></div></div>';
    try {
      const res = await window.KinetixStorage.api(`/api/news?symbol=${encodeURIComponent(symFilter)}`);
      const items = res.items || [];
      window._kinetixNewsItems = items;
      host.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <strong style="font-size:14px;">Tin thị trường uy tín (${items.length})</strong>
          <button class="btn btn-sm" onclick="window.KinetixApp.refreshNews()">Làm mới</button>
        </div>
        ${items.map((n, idx) => `
          <div class="card" style="padding:14px;cursor:pointer;" onclick="window.KinetixApp.openNewsReader(${idx})">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <span class="chip-btn">${window.KinetixStorage.escapeHtml(n.source)}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <span class="mono" style="font-size:11px;color:var(--text-muted);">${new Date(n.published_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                <span class="chg-pill ${n.impact === 'high' ? 'chg-down' : 'chg-up'}" style="min-width:auto;padding:2px 7px;font-size:10.5px;">${n.impact.toUpperCase()}</span>
              </div>
            </div>
            <div style="color:var(--text-primary);font-weight:600;font-size:14.5px;line-height:1.4;margin-bottom:6px;">${window.KinetixStorage.escapeHtml(n.title)}</div>
            <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.5;">${window.KinetixStorage.escapeHtml(n.summary)}</div>
          </div>
        `).join('') || '<div class="card">Chưa có bản tin mới.</div>'}
      `;
    } catch (err) {
      host.innerHTML = `<div class="card">${window.KinetixStorage.escapeHtml(err.message)}</div>`;
    }
  }

  async function openNewsReader(idx) {
    const item = window._kinetixNewsItems?.[idx];
    if (!item) return;
    currentReaderArticle = { title: item.title, source: item.source, url: item.url, summary: item.summary, paragraphs: [item.summary] };

    const overlay = document.getElementById('news-reader-overlay');
    const srcEl = document.getElementById('news-reader-source');
    const body = document.getElementById('news-reader-body');
    if (srcEl) srcEl.textContent = item.source || 'Tin thị trường';
    if (overlay) overlay.classList.add('open');
    if (body) {
      body.innerHTML = `
        <div class="reader-article-wrap">
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">${window.KinetixStorage.escapeHtml(item.source)} · ${new Date(item.published_at).toLocaleString('vi-VN')}</div>
          <h2 style="font-size:21px;line-height:1.3;margin:0 0 14px;">${window.KinetixStorage.escapeHtml(item.title)}</h2>
          <div class="card" style="color:var(--text-secondary);">Đang trích xuất nội dung chi tiết ngay trong ứng dụng...</div>
        </div>`;
    }

    try {
      const res = await window.KinetixStorage.api(`/api/news/article?url=${encodeURIComponent(item.url)}`);
      const art = res.article || currentReaderArticle;
      currentReaderArticle = art;
      if (body) {
        body.innerHTML = `
          <div class="reader-article-wrap selectable">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
              <span class="chip-btn active">${window.KinetixStorage.escapeHtml(art.source || item.source)}</span>
              <span class="mono" style="font-size:11.5px;color:var(--text-muted);">${new Date(art.published_at || item.published_at).toLocaleString('vi-VN')}</span>
            </div>
            <h2 style="font-size:22px;line-height:1.3;margin:0 0 14px;letter-spacing:-0.015em;">${window.KinetixStorage.escapeHtml(art.title || item.title)}</h2>
            ${art.image ? `<img src="${window.KinetixStorage.escapeHtml(art.image)}" alt="" style="width:100%;max-height:300px;object-fit:cover;border-radius:12px;margin-bottom:16px;border:1px solid var(--border-subtle);" onerror="this.style.display='none'">` : ''}
            <div style="display:flex;flex-direction:column;gap:12px;color:var(--text-primary);font-size:14.8px;line-height:1.74;">
              ${(art.paragraphs || [item.summary]).map(p => `<p style="margin:0;">${window.KinetixStorage.escapeHtml(p)}</p>`).join('')}
            </div>
            <div class="card" style="margin-top:22px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="font-size:12.5px;color:var(--text-secondary);">Muốn phân tích tác động tin này lên ${window.KinetixChart.getSymbol()}?</div>
              <button class="btn btn-sm btn-primary" onclick="window.KinetixApp.askAiAboutCurrentArticle()">Phân tích ngay bằng Quant AI</button>
            </div>
          </div>`;
      }
    } catch (_) {
      if (body) {
        body.innerHTML = `
          <div class="reader-article-wrap selectable">
            <h2 style="font-size:21px;margin:0 0 12px;">${window.KinetixStorage.escapeHtml(item.title)}</h2>
            <p style="color:var(--text-secondary);">${window.KinetixStorage.escapeHtml(item.summary || 'Không có tóm tắt chi tiết.')}</p>
            <button class="btn btn-primary" style="margin-top:14px;" onclick="window.KinetixApp.askAiAboutCurrentArticle()">Nhờ Quant AI phân tích tin này</button>
          </div>`;
      }
    }
  }

  function closeNewsReader() {
    document.getElementById('news-reader-overlay')?.classList.remove('open');
  }

  function askAiAboutCurrentArticle() {
    if (!currentReaderArticle) return;
    closeNewsReader();
    switchTab('ai');
    const excerpt = (currentReaderArticle.paragraphs || []).slice(0, 3).join(' ').slice(0, 500);
    const promptText = `Phân tích bài tin từ ${currentReaderArticle.source}: "${currentReaderArticle.title}".\nTóm tắt: ${excerpt}\nĐánh giá tác động tăng/giảm cụ thể lên cặp ${window.KinetixChart.getSymbol()} khung ${window.KinetixChart.getTf()}.`;
    window.KinetixAI.sendMessage(promptText, 'chat', 'sol');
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
        <p style="font-size:12.5px;color:var(--text-secondary);margin:0 0 10px;">
          Tự cắt nến trước tin (1-4h & 15 phút cuối), đo xác suất quét 2 đầu (whipsaw) và gửi AI đánh giá hướng đi.
        </p>
        <button class="btn btn-sm btn-primary" onclick="window.KinetixApp.triggerMt5Import()">+ Nhập lịch sử M1/M5 MT5 (CSV)</button>
      </div>
      ${events.map(e => `
        <div class="card">
          <div class="card-title">
            <span><strong style="color:var(--warn);">${e.event_code}</strong> · ${window.KinetixStorage.escapeHtml(e.title)}</span>
            <button class="btn btn-sm btn-primary" onclick="window.KinetixApp.analyzeMacroEvent('${e.id}', '${e.event_code}', '${window.KinetixStorage.escapeHtml(e.title)}', ${e.event_time}, '${sym}')">AI Phân tích ${sym}</button>
          </div>
          <div class="mono" style="font-size:12px;color:var(--text-secondary);">Thời gian: ${new Date(e.event_time).toLocaleString('vi-VN')} · Dự báo: ${e.forecast || '--'} · Kỳ trước: ${e.previous || '--'}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">${window.KinetixStorage.escapeHtml(e.historical_notes || '')}</div>
          <div id="macro-res-${e.id}" style="margin-top:8px;"></div>
        </div>
      `).join('') || '<div class="card">Chưa có sự kiện vĩ mô.</div>'}
    `;
  }

  async function analyzeMacroEvent(id, code, title, eventTime, symbol) {
    const out = document.getElementById(`macro-res-${id}`);
    if (!window.KinetixStorage.getToken()) return openAuthModal('welcome');
    if (out) out.innerHTML = '<div style="font-size:12px;color:var(--text-secondary);">Đang cắt nến đa khung & gửi Quant AI phân tích...</div>';
    try {
      const stats = await window.KinetixDatafeed.computeMacroEventStats(symbol, eventTime);
      const res = await window.KinetixStorage.api('/api/macro/analyze', {
        method: 'POST',
        body: { event_code: code, event_title: title, symbol, analysis_preset: 'astra', has_m1_m5_data: stats.hasM1M5, timeframes_stats: stats, include_news: true }
      });
      if (out) {
        out.innerHTML = `
          <div style="padding:12px;border-radius:10px;background:var(--bg-surface-2);font-size:13px;">
            <div class="mono" style="font-size:11px;color:var(--warn);margin-bottom:8px;">
              Dữ liệu M1/M5 MT5: ${stats.hasM1M5 ? 'Đã khớp nến lịch sử thật' : 'Chưa có nến M1/M5 cho ngày tin này (AI chỉ dùng dữ liệu hiện có)'}
            </div>
            ${window.KinetixUI ? window.KinetixUI.renderMarkdown(res.content) : window.KinetixStorage.escapeHtml(res.content)}
          </div>`;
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
        <div class="card-title">Thêm / Upload Pine Script (v5/v6 → Kinetix Web Worker JS)</div>
        <div class="grid-2">
          <div class="field"><label>Tên chỉ báo</label><input id="pine-title" class="input" placeholder="VD: MSNR Pure 3 Apex"></div>
          <div class="field"><label>Hoặc nạp tệp .pine / .txt</label><input type="file" accept=".pine,.txt" class="input" onchange="window.KinetixApp.loadPineFile(this)"></div>
        </div>
        <div class="field"><label>Mã nguồn Pine Script</label><textarea id="pine-code" class="textarea mono" style="min-height:130px;" placeholder="//@version=5\nindicator('My Indicator', overlay=true)\nlen = input.int(20, title='EMA Length')\nplot(ta.ema(close, len))"></textarea></div>
        <div class="switch-row">
          <span>Chia sẻ lên Kho Cộng đồng (Chế độ: <strong>${pineMode}</strong>)</span>
          <input id="pine-pub" type="checkbox" class="ios-switch">
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixApp.saveAndRunPine(true)">Lưu & Gắn ngay lên Chart</button>
          <button class="btn" onclick="window.KinetixApp.saveAndRunPine(false)">Chỉ lưu vào Kho</button>
        </div>
      </div>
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
    if (!window.KinetixStorage.getToken()) return openAuthModal('welcome');
    try {
      const res = await window.KinetixStorage.api('/api/pine', { method: 'POST', body: { title, pine_code, publish_community } });
      toast(res.visibility === 'pending' ? 'Đã gửi Pine Script vào hàng chờ Admin duyệt!' : 'Đã biên dịch & lưu Pine Script thành công.');
      if (attachImmediately && res.js_code) {
        window.KinetixChart.addIndicator({ name: title, js_code: res.js_code, schema: res.inputs_schema || [] });
        switchTab('chart');
      } else renderPineHub();
    } catch (err) { toast(err.message); }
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
        </div>`;
    }).join('') || '<div class="card" style="color:var(--text-secondary);">Chưa có nhật ký nào. Bấm "Lưu Nhật ký" trên biểu đồ để chụp lại setup của bạn.</div>';
  }

  // --------------------------------------------------------------------------
  // MENU / PROFILE SCREEN (Matches video_1.mp4 00:14-00:26 + Admin-Only Backend)
  // --------------------------------------------------------------------------
  function renderAccountView() {
    const host = document.getElementById('account-view-content');
    if (!host) return;
    const isAdmin = currentUser && (currentUser.role === 'super_admin' || currentUser.role === 'admin');
    const promo = publicConfig?.promo || {
      enabled: true, title: 'Cyber Monday', cta_text: 'Khám phá các ưu đãi',
      theme_accent: '#00E5FF', theme_secondary: '#10B981'
    };
    const apiBase = window.KinetixStorage.getApiBase();
    const promoBg = promo.banner_bg_media_id ? `${apiBase}/api/media/${promo.banner_bg_media_id}` : (promo.banner_bg_url || '');
    const displayName = currentUser ? (currentUser.name || currentUser.email.split('@')[0]) : 'Khách Kinetix Bang';
    const initial = displayName.charAt(0).toUpperCase();
    const tierBadge = isAdmin ? 'SUPER ADMIN' : (currentPlan?.badge_text || currentPlan?.name || 'BASIC').toUpperCase();

    host.innerHTML = `
      <!-- Top Icons Row: Inbox Bell (Left) & Settings Gear (Right) -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <button class="icon-btn btn-ghost" onclick="window.KinetixApp.openInboxScreen()" title="Hộp thư đến & Ưu đãi">
          <svg class="svg-icon" viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
        </button>
        <button class="icon-btn btn-ghost" onclick="window.KinetixApp.openSettingsScreen('main')" title="Cài đặt">
          <svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
        </button>
      </div>

      <!-- Profile Summary Card -->
      <div class="menu-profile-card">
        <div class="menu-profile-head" onclick="${currentUser ? "window.KinetixApp.openEditProfileSheet()" : "window.KinetixApp.openAuthModal('welcome')"}">
          <div style="display:flex;align-items:center;gap:12px;min-width:0;">
            <span class="avatar-circle-lg">${initial}</span>
            <div style="min-width:0;">
              <div style="font-size:17px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${window.KinetixStorage.escapeHtml(displayName)}</div>
              <span class="tier-badge-outline">${window.KinetixStorage.escapeHtml(tierBadge)}</span>
            </div>
          </div>
          <svg class="svg-icon" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
        </div>
        ${currentUser ? `
          <div class="profile-stats-row">
            <div><div class="profile-stat-val mono">${Number(currentUser.wallet_balance || 0).toLocaleString()}đ</div><div class="profile-stat-lbl">Số dư Ví</div></div>
            <div><div class="profile-stat-val mono">${Number(currentUser.token_balance || 0).toLocaleString()}</div><div class="profile-stat-lbl">AI Tokens</div></div>
            <div><div class="profile-stat-val mono">${currentUser.daily_ai_used || 0}</div><div class="profile-stat-lbl">AI hôm nay</div></div>
          </div>
        ` : `<div style="margin-top:12px;"><button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.openAuthModal('welcome')">Đăng nhập / Tạo tài khoản</button></div>`}
      </div>

      <!-- 2 Action Tiles: Đăng ký (Upgrade) & Nạp Ví / Quà tặng -->
      <div class="grid-2" style="margin-bottom:12px;">
        <div class="menu-action-tile" onclick="window.KinetixApp.openPricingModal()">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <svg class="svg-icon" viewBox="0 0 24 24"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>
            <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </div>
          <div style="font-size:15px;font-weight:600;margin-top:6px;">Đăng ký</div>
          <div style="font-size:12px;color:var(--text-secondary);">Tận hưởng toàn bộ sức mạnh của Kinetix</div>
        </div>
        <div class="menu-action-tile" onclick="${currentUser ? 'window.KinetixApp.openWalletTopupSheet()' : "window.KinetixApp.openAuthModal('welcome')"}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <svg class="svg-icon" viewBox="0 0 24 24"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>
            <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </div>
          <div style="font-size:15px;font-weight:600;margin-top:6px;">Nạp Ví & Mã Quà</div>
          <div style="font-size:12px;color:var(--text-secondary);">Thanh toán tự động 24/24 & Đổi Voucher</div>
        </div>
      </div>

      <!-- App Download Card (Android APK & PWA 1-Tap) -->
      <div class="app-download-card" onclick="window.KinetixApp.openAppDownloadSheet()">
        <div style="display:flex;align-items:center;gap:12px;min-width:0;">
          <div style="width:42px;height:42px;border-radius:14px;background:rgba(41,98,255,0.22);border:1px solid rgba(96,165,250,0.4);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            <svg class="svg-icon" style="color:var(--promo-cyan);" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
          </div>
          <div style="min-width:0;">
            <div style="font-size:15px;font-weight:700;">Tải Ứng dụng (Android & iOS)</div>
            <div style="font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Cài bản App mượt 60FPS · Phiên bản ${window.KinetixStorage.escapeHtml(publicConfig?.apk?.version || '0.0.7')}</div>
          </div>
        </div>
        <span class="btn btn-sm btn-primary">Tải App</span>
      </div>

      <!-- Dynamic Cyber Monday / Event Promo Banner (100% Editable by Admin) -->
      ${promo.enabled !== false ? `
        <div class="promo-event-card" onclick="window.KinetixApp.openPricingModal()" style="${promoBg ? `background-image:linear-gradient(90deg,rgba(0,0,0,0.68),rgba(0,0,0,0.35)),url('${promoBg}')` : `background:radial-gradient(circle at 20% 20%, ${promo.theme_secondary || '#10B981'}55, transparent 58%), radial-gradient(circle at 85% 80%, ${promo.theme_accent || '#00E5FF'}44, transparent 58%), #071216`}">
          <div style="min-width:0;">
            <div class="promo-event-title" style="background:linear-gradient(90deg, ${promo.theme_accent || '#22D3EE'}, #FFFFFF);-webkit-background-clip:text;background-clip:text;color:transparent;">${window.KinetixStorage.escapeHtml(promo.title || 'Cyber Monday')}</div>
            ${promo.badge_text ? `<div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">${window.KinetixStorage.escapeHtml(promo.badge_text)}</div>` : ''}
          </div>
          <button class="promo-cta-pill" style="background:linear-gradient(90deg, ${promo.theme_accent || '#18D8F8'}, ${promo.theme_secondary || '#10B981'});">${window.KinetixStorage.escapeHtml(promo.cta_text || 'Khám phá các ưu đãi')}</button>
        </div>
      ` : ''}

      <!-- Clean TradingView-Style Menu Rows -->
      <div class="card" style="padding:4px 16px;">
        ${isAdmin ? `
          <div class="menu-list-row" onclick="window.KinetixAdmin.open()">
            <div class="menu-list-left"><svg class="svg-icon" style="color:var(--promo-cyan);" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><strong style="color:var(--promo-cyan);">Quản trị Admin (Toàn quyền)</strong></div>
            <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </div>
        ` : ''}
        ${currentUser ? `
          <div class="menu-list-row" onclick="window.KinetixApp.openBillingHistorySheet()">
            <div class="menu-list-left"><svg class="svg-icon" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg><span>Lịch sử Thanh toán &amp; Gói chờ</span></div>
            <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </div>
          <div class="menu-list-row" onclick="window.KinetixApp.openRedeemVoucherSheet()">
            <div class="menu-list-left"><svg class="svg-icon" viewBox="0 0 24 24"><path d="M20 12v10H4V12"/><path d="M2 7h20v5H2z"/><path d="M12 22V7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg><span>Nhập mã Quà tặng / Key</span></div>
            <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </div>
          <div class="menu-list-row" onclick="window.KinetixApp.openSecurityAccountSheet()">
            <div class="menu-list-left"><svg class="svg-icon" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>Mật khẩu & Liên kết Google</span></div>
            <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </div>
          <div class="menu-list-row" onclick="window.KinetixApp.openTelegramConfigSheet()">
            <div class="menu-list-left"><svg class="svg-icon" viewBox="0 0 24 24"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg><span>Cảnh báo Telegram Cá nhân</span></div>
            <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
          </div>
        ` : ''}
        <div class="menu-list-row" onclick="window.KinetixApp.openHelpCenter()">
          <div class="menu-list-left"><svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" x2="12.01" y1="17" y2="17"/></svg><span>Trung tâm Trợ giúp</span></div>
          <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
        </div>
        <div class="menu-list-row" onclick="window.KinetixApp.openSettingsScreen('about')">
          <div class="menu-list-left"><svg class="svg-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="16" y2="12"/><line x1="12" x2="12.01" y1="8" y2="8"/></svg><span>Giới thiệu & Điều khoản</span></div>
          <svg class="svg-icon svg-icon-sm" style="color:var(--text-muted);" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>
        </div>
        ${currentUser ? `
          <div class="menu-list-row" style="color:var(--bear);" onclick="window.KinetixApp.logout()">
            <div class="menu-list-left"><svg class="svg-icon" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg><span>Đăng xuất</span></div>
          </div>
        ` : ''}
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // DYNAMIC CYBER MONDAY / UPGRADE PRICING & COMPARISON MODAL (video_1.mp4 00:28-00:50)
  // --------------------------------------------------------------------------
  function openPricingModal() {
    const modal = document.getElementById('pricing-modal');
    if (!modal) return;
    const allPlans = publicConfig?.plans || [];
    const paidPlans = allPlans.filter(p => !p.is_default);
    if (pricingSelectedPlanIdx >= paidPlans.length) pricingSelectedPlanIdx = Math.max(0, paidPlans.length - 1);
    pricingSelectedCycleIdx = 0;
    pricingExpandedAll = false;
    modal.classList.add('open');
    renderPricingModal();
    startPricingCountdown();
  }

  function closePricingModal() {
    document.getElementById('pricing-modal')?.classList.remove('open');
    if (pricingCountdownTimer) clearInterval(pricingCountdownTimer);
  }

  function selectPricingPlan(idx) {
    pricingSelectedPlanIdx = idx;
    pricingSelectedCycleIdx = 0;
    window.KinetixStorage.triggerHaptic('selection');
    renderPricingModal();
  }

  function selectPricingCycle(idx) {
    pricingSelectedCycleIdx = idx;
    window.KinetixStorage.triggerHaptic('selection');
    renderPricingModal();
  }

  function togglePricingExpandAll() {
    pricingExpandedAll = !pricingExpandedAll;
    renderPricingModal();
  }

  function renderPricingModal() {
    const host = document.getElementById('pricing-modal-content');
    if (!host) return;
    const apiBase = window.KinetixStorage.getApiBase();
    const allPlans = publicConfig?.plans || [];
    const freePlan = allPlans.find(p => p.is_default) || { name: 'Free', features: {} };
    const paidPlans = allPlans.filter(p => !p.is_default);
    const promo = publicConfig?.promo || {
      enabled: true, title: 'Cyber Monday', badge_text: 'Lên tới 70%',
      theme_accent: '#00E5FF', theme_secondary: '#10B981'
    };

    if (!paidPlans.length) {
      host.innerHTML = `
        <div class="overview-sticky-bar">
          <button class="icon-btn btn-ghost" onclick="window.KinetixApp.closePricingModal()"><svg class="svg-icon" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg></button>
          <strong>Nâng cấp Gói</strong>
          <span style="width:36px;"></span>
        </div>
        <div class="section-pad" style="max-width:520px;margin:40px auto;text-align:center;">
          <div class="card">
            <h3>Chưa có gói trả phí nào được mở bán</h3>
            <p style="color:var(--text-secondary);">Quản trị viên chưa tạo gói dịch vụ trong Bảng Quản trị. Toàn bộ gói và bảng so sánh được tạo động hoàn toàn trong <strong>Admin → Gói & So sánh</strong>.</p>
            ${(currentUser?.role === 'super_admin' || currentUser?.role === 'admin') ? `<button class="btn btn-primary" onclick="window.KinetixApp.closePricingModal();window.KinetixAdmin.open();window.KinetixAdmin.switchTab('plans');">Mở Admin để tạo Gói ngay</button>` : ''}
          </div>
        </div>`;
      return;
    }

    const activePlan = paidPlans[pricingSelectedPlanIdx] || paidPlans[0];
    const fFree = freePlan.features || {};
    const fTarget = activePlan.features || {};
    const prices = activePlan.prices || [];
    const selectedCycle = prices[pricingSelectedCycleIdx] || prices[0];

    const planBg = activePlan.bg_media_id
      ? `${apiBase}/api/media/${activePlan.bg_media_id}`
      : (activePlan.bg_image_url || (promo.banner_bg_media_id ? `${apiBase}/api/media/${promo.banner_bg_media_id}` : (promo.banner_bg_url || '')));
    const accent = activePlan.accent_color || promo.theme_accent || '#18D8F8';
    const secColor = promo.theme_secondary || '#10B981';
    const discountBadge = activePlan.badge_text || promo.badge_text || '';
    const rowsToShow = pricingExpandedAll
      ? window.KinetixUI.COMPARISON_ROWS
      : window.KinetixUI.COMPARISON_ROWS.filter(r => r.section === 'primary');

    const fmtCell = (row, featObj) => {
      const val = featObj[row.key];
      if (row.type === 'bool') {
        return val ? '<span class="comp-check-yes">✓</span>' : '<span class="comp-check-no">✕</span>';
      }
      return window.KinetixStorage.escapeHtml(val ?? row.defaultFree ?? '0');
    };

    host.innerHTML = `
      <div class="pricing-hero-backdrop" style="${planBg ? `background-image:url('${planBg}')` : `background:radial-gradient(ellipse at 25% 15%, ${secColor}55, transparent 55%), radial-gradient(ellipse at 80% 35%, ${accent}52, transparent 55%), #04080A`}">
        <div class="pricing-hero-scrim"></div>
        <div class="pricing-hero-inner">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
            <button class="icon-btn btn-ghost" onclick="window.KinetixApp.closePricingModal()" style="color:#FFF;">
              <svg class="svg-icon" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <img src="./logo.png" alt="Kinetix" style="width:24px;height:24px;border-radius:6px;">
            <span style="font-size:12.5px;color:var(--text-secondary);max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${window.KinetixStorage.escapeHtml(currentUser?.name || currentUser?.email?.split('@')[0] || '')}</span>
          </div>

          ${promo.enabled !== false ? `<div class="pricing-event-label" style="background:linear-gradient(90deg, ${accent}, #FFFFFF, ${secColor});-webkit-background-clip:text;background-clip:text;color:transparent;">${window.KinetixStorage.escapeHtml(promo.title || 'Cyber Monday')}</div>` : ''}
          <div class="pricing-plan-headline" key="${activePlan.id}">${window.KinetixStorage.escapeHtml(activePlan.name)}</div>

          <div class="pricing-badges-row">
            ${discountBadge ? `<span class="pricing-discount-pill">${window.KinetixStorage.escapeHtml(discountBadge)}</span>` : ''}
            ${promo.enabled !== false ? `<span class="pricing-countdown-pill mono" id="pricing-countdown-clock">--:--:--:--</span>` : ''}
          </div>

          <!-- Horizontal Plan Switcher Tabs -->
          <div class="pricing-tabs-strip">
            ${paidPlans.map((pl, idx) => `
              <button class="pricing-tab-btn ${idx === pricingSelectedPlanIdx ? 'active' : ''}" onclick="window.KinetixApp.selectPricingPlan(${idx})">${window.KinetixStorage.escapeHtml(pl.name)}</button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Scrollable Feature Comparison Matrix -->
      <div class="pricing-scroll-body">
        <div class="comparison-card">
          <div class="comp-head-row">
            <span>TÍNH NĂNG</span>
            <span style="text-align:center;">Hiện tại</span>
            <span style="text-align:center;color:var(--white-solid);">${window.KinetixStorage.escapeHtml(activePlan.name)}</span>
            <span></span>
          </div>
          ${rowsToShow.map(r => `
            <div class="comp-row" onclick="window.KinetixApp.toast('${window.KinetixStorage.escapeHtml(r.label)}: ${window.KinetixStorage.escapeHtml(r.tip)}')">
              <span>${window.KinetixStorage.escapeHtml(r.label)}</span>
              <span class="comp-val-free mono">${fmtCell(r, fFree)}</span>
              <span class="comp-val-target mono">${fmtCell(r, fTarget)}</span>
              <span style="color:var(--text-muted);font-size:12px;">›</span>
            </div>
          `).join('')}
          <div style="padding:12px 14px;text-align:center;border-top:1px solid var(--border-subtle);">
            <button class="btn" style="width:100%;" onclick="window.KinetixApp.togglePricingExpandAll()">
              ${pricingExpandedAll ? 'Thu gọn bảng tính năng' : `Hiển thị tất cả ${window.KinetixUI.COMPARISON_ROWS.length} tính năng`}
            </button>
          </div>
        </div>

        <div style="text-align:center;font-size:12px;color:var(--text-muted);margin-bottom:16px;display:flex;justify-content:center;gap:16px;">
          <a class="auth-link" style="color:var(--text-secondary);" onclick="window.KinetixApp.openLegalModal('terms')">Điều khoản sử dụng</a>
          <a class="auth-link" style="color:var(--text-secondary);" onclick="window.KinetixApp.openLegalModal('privacy')">Chính sách về Quyền riêng tư</a>
        </div>
      </div>

      <!-- Sticky Billing Cycles & Upgrade CTA -->
      <div class="pricing-sticky-dock">
        <div class="pricing-dock-inner">
          ${prices.map((pr, idx) => {
            const isAnnual = pr.days >= 300;
            const perMonth = isAnnual ? Math.round(pr.price_vnd / 12) : pr.price_vnd;
            const savings = pr.original_price_vnd && pr.original_price_vnd > pr.price_vnd ? (pr.original_price_vnd - pr.price_vnd) : 0;
            return `
              <div class="cycle-option-card ${idx === pricingSelectedCycleIdx ? 'selected' : ''}" onclick="window.KinetixApp.selectPricingCycle(${idx})">
                ${savings > 0 ? `<span class="cycle-save-badge" style="background:linear-gradient(90deg, ${accent}, ${secColor});">Tiết kiệm ${savings.toLocaleString()} đ</span>` : ''}
                <div>
                  <div style="font-size:14.5px;font-weight:600;">${window.KinetixStorage.escapeHtml(pr.label)}</div>
                  <div class="mono" style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">
                    ${pr.original_price_vnd ? `<span style="text-decoration:line-through;opacity:0.65;margin-right:6px;">${Number(pr.original_price_vnd).toLocaleString()}đ</span>` : ''}
                    ${Number(pr.price_vnd).toLocaleString()}đ / ${pr.days} ngày
                  </div>
                </div>
                <div class="mono" style="text-align:right;">
                  <strong style="font-size:16px;">${Number(perMonth).toLocaleString()} đ</strong><span style="font-size:12px;color:var(--text-secondary);">/tháng</span>
                </div>
              </div>`;
          }).join('')}
          ${selectedCycle ? `
            <button class="btn-upgrade-cta" style="background:linear-gradient(90deg, ${accent}, ${secColor});" onclick="window.KinetixApp.closePricingModal();window.KinetixApp.checkoutPlan('${activePlan.id}', ${pricingSelectedCycleIdx})">Nâng cấp ${window.KinetixStorage.escapeHtml(activePlan.name)}</button>
          ` : ''}
        </div>
      </div>
    `;
    updatePricingCountdownTick();
  }

  function startPricingCountdown() {
    if (pricingCountdownTimer) clearInterval(pricingCountdownTimer);
    pricingCountdownTimer = setInterval(updatePricingCountdownTick, 1000);
  }

  function updatePricingCountdownTick() {
    const el = document.getElementById('pricing-countdown-clock');
    if (!el) return;
    const endIso = publicConfig?.promo?.end_iso;
    let targetMs = endIso ? Date.parse(endIso) : (Date.now() + 4 * 86400000 + 18 * 3600000);
    if (!Number.isFinite(targetMs) || targetMs <= Date.now()) {
      targetMs = Date.now() + 2 * 86400000 + 12 * 3600000;
    }
    const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    el.textContent = `${d}:${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // --------------------------------------------------------------------------
  // SETTINGS SUB-SCREENS, INBOX, HELP CENTER & ABOUT (Matches video_1.mp4)
  // --------------------------------------------------------------------------
  function openSettingsScreen(sub = 'main') {
    const overlay = document.getElementById('settings-overlay');
    const titleEl = document.getElementById('settings-overlay-title');
    const body = document.getElementById('settings-overlay-body');
    if (!overlay || !body) return;
    overlay.classList.add('open');

    const theme = localStorage.getItem('kinetix_pref_theme') || 'oled';
    const hideLogos = localStorage.getItem('kinetix_pref_hide_logos') === '1';
    const showOverview = localStorage.getItem('kinetix_pref_show_overview') !== '0';
    const logScale = localStorage.getItem('kinetix_pref_log_scale') === '1';
    const pickerHaptic = localStorage.getItem('kinetix_pref_picker_haptic') !== '0';
    const wheelZoom = localStorage.getItem('kinetix_pref_wheel_zoom') !== '0';

    if (sub === 'watchlist') {
      titleEl.textContent = 'Danh sách theo dõi';
      body.innerHTML = `<div class="section-pad" style="max-width:640px;">
        <div class="card">
          <div class="switch-row"><span>Ẩn logo mã giao dịch</span><input type="checkbox" class="ios-switch" ${hideLogos ? 'checked' : ''} onchange="window.KinetixApp.setPref('hide_logos', this.checked)"></div>
          <div class="switch-row"><span>Hiển thị màn hình Tổng quan mã trước khi vào Chart</span><input type="checkbox" class="ios-switch" ${showOverview ? 'checked' : ''} onchange="window.KinetixApp.setPref('show_overview', this.checked)"></div>
          <div class="switch-row"><span>Thang Logarit (Logarithmic Scale)</span><input type="checkbox" class="ios-switch" ${logScale ? 'checked' : ''} onchange="window.KinetixApp.setPref('log_scale', this.checked)"></div>
        </div>
        <button class="btn btn-ghost" onclick="window.KinetixApp.openSettingsScreen('main')">← Quay lại Cài đặt</button>
      </div>`;
      return;
    }

    if (sub === 'chart') {
      titleEl.textContent = 'Biểu đồ';
      body.innerHTML = `<div class="section-pad" style="max-width:640px;">
        <div class="card">
          <div class="switch-row"><span>Picker rung (Haptic khi xoay trình chọn)</span><input type="checkbox" class="ios-switch" ${pickerHaptic ? 'checked' : ''} onchange="window.KinetixApp.setPref('picker_haptic', this.checked)"></div>
          <div class="switch-row"><span>Hiệu ứng phóng đại khi cuộn trong trình chọn</span><input type="checkbox" class="ios-switch" ${wheelZoom ? 'checked' : ''} onchange="window.KinetixApp.setPref('wheel_zoom', this.checked)"></div>
        </div>
        <button class="btn btn-ghost" onclick="window.KinetixApp.openSettingsScreen('main')">← Quay lại Cài đặt</button>
      </div>`;
      return;
    }

    if (sub === 'about') {
      titleEl.textContent = 'Giới thiệu';
      const ver = window.__KINETIX_CONFIG__?.VERSION_NAME || '0.0.7';
      body.innerHTML = `<div class="section-pad" style="max-width:640px;">
        <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px;">Phiên bản ${ver} · Nền tảng OLED Zero-Cost PWA & Android APK</div>
        <div class="card" style="padding:4px 16px;">
          <div class="menu-list-row" onclick="window.KinetixApp.openLegalModal('privacy')"><span>Chính sách về Quyền riêng tư</span><span>›</span></div>
          <div class="menu-list-row" onclick="window.KinetixApp.openLegalModal('terms')"><span>Điều khoản sử dụng</span><span>›</span></div>
          <div class="menu-list-row" onclick="window.KinetixApp.openLegalModal('cookie')"><span>Chính sách về Cookie</span><span>›</span></div>
          <div class="menu-list-row" onclick="window.KinetixApp.openLegalModal('rules')"><span>Quy Tắc Chung</span><span>›</span></div>
        </div>
      </div>`;
      return;
    }

    titleEl.textContent = 'Cài đặt';
    body.innerHTML = `<div class="section-pad" style="max-width:640px;">
      <div class="card" style="padding:4px 16px;">
        <div class="menu-list-row" onclick="window.KinetixApp.toggleThemeMode()">
          <div class="menu-list-left"><span>Chủ đề nền</span></div>
          <span style="color:var(--text-secondary);">${theme === 'charcoal' ? 'Xám Than ›' : 'Tối OLED ›'}</span>
        </div>
        <div class="switch-row" style="padding:12px 4px;">
          <div>
            <div style="font-size:14px;">Hiệu ứng Liquid Glass (Kính mờ ánh sáng)</div>
            <div style="font-size:11.5px;color:var(--text-muted);">Tắt nếu muốn tối ưu pin trên máy đời cũ</div>
          </div>
          <input type="checkbox" class="ios-switch" ${localStorage.getItem('kinetix_pref_liquid_glass') !== '0' ? 'checked' : ''} onchange="window.KinetixApp.setPref('liquid_glass', this.checked)">
        </div>
        <div class="menu-list-row" onclick="window.KinetixApp.openSettingsScreen('watchlist')">
          <div class="menu-list-left"><span>Danh sách theo dõi (Logo, Thang Log)</span></div><span>›</span>
        </div>
        <div class="menu-list-row" onclick="window.KinetixApp.openSettingsScreen('chart')">
          <div class="menu-list-left"><span>Biểu đồ (Picker rung, Hiệu ứng cuộn)</span></div><span>›</span>
        </div>
        <div class="menu-list-row" onclick="window.KinetixApp.openSettingsScreen('about')">
          <div class="menu-list-left"><span>Giới thiệu & Điều khoản pháp lý</span></div><span>›</span>
        </div>
        ${currentUser && currentUser.role !== 'super_admin' ? `
          <div class="menu-list-row" style="color:var(--bear);" onclick="window.KinetixApp.confirmDeleteAccount()">
            <div class="menu-list-left"><span>Xóa tài khoản vĩnh viễn</span></div>
          </div>
        ` : ''}
      </div>
    </div>`;
  }

  function closeSettingsOverlay() {
    document.getElementById('settings-overlay')?.classList.remove('open');
  }

  function toggleThemeMode() {
    const next = (localStorage.getItem('kinetix_pref_theme') || 'oled') === 'oled' ? 'charcoal' : 'oled';
    localStorage.setItem('kinetix_pref_theme', next);
    applySavedPreferences();
    if (window.KinetixChart) window.KinetixChart.applyChartPreferences();
    openSettingsScreen('main');
    toast(next === 'charcoal' ? 'Đã chuyển sang nền Xám Than.' : 'Đã chuyển sang nền Đen Thuần OLED.');
  }

  function setPref(key, checked) {
    localStorage.setItem(`kinetix_pref_${key}`, checked ? '1' : '0');
    applySavedPreferences();
    if (key === 'log_scale' && window.KinetixChart) window.KinetixChart.applyChartPreferences();
  }

  async function confirmDeleteAccount() {
    const dlg = await showDialog({
      title: 'Xóa vĩnh viễn Tài khoản',
      message: 'Toàn bộ nét vẽ, nhật ký, cảnh báo và lịch sử trò chuyện của bạn sẽ bị xóa vĩnh viễn và không thể khôi phục.',
      confirmText: 'Xóa vĩnh viễn',
      danger: true
    });
    if (!dlg || !dlg.confirmed) return;
    try {
      await window.KinetixStorage.api('/api/auth/delete-account', { method: 'DELETE' });
      closeSettingsOverlay();
      logout();
      toast('Đã xóa tài khoản vĩnh viễn.');
    } catch (err) { toast(err.message); }
  }

  function openInboxScreen() {
    const msgs = publicConfig?.promo?.inbox_messages || [];
    openSheet('Hộp thư đến & Ưu đãi', `
      ${msgs.length ? msgs.map(m => `
        <div class="card" style="cursor:pointer;" onclick="window.KinetixApp.closeSheet();window.KinetixApp.openPricingModal();">
          <div style="font-weight:700;font-size:14.5px;margin-bottom:4px;">${window.KinetixStorage.escapeHtml(m.title)}</div>
          <div style="font-size:13px;color:var(--text-secondary);line-height:1.5;">${window.KinetixStorage.escapeHtml(m.body)}</div>
        </div>
      `).join('') : '<p style="color:var(--text-secondary);">Hộp thư đến hiện chưa có thông báo ưu đãi mới.</p>'}
    `);
  }

  function openHelpCenter() {
    openSheet('Trung tâm Trợ giúp', `
      <div style="text-align:center;margin:8px 0 16px;">
        <h3 style="margin:0 0 6px;">Cần trợ giúp? Chúng tôi luôn sẵn sàng</h3>
        <div style="font-size:12.5px;color:var(--text-secondary);">Tìm câu trả lời nhanh hoặc hỏi trực tiếp Quant AI</div>
      </div>
      <div class="card">
        <div style="font-weight:600;margin-bottom:4px;">1. Cách nhập lịch sử nến M1/M5 nhiều năm từ MT5?</div>
        <div style="font-size:12.5px;color:var(--text-secondary);">Vào Biểu đồ → bấm nút <code>...</code> (Trung tâm Phân tích) → Chọn file CSV xuất từ MetaTrader 5. Dữ liệu lưu trực tiếp vào IndexedDB máy bạn.</div>
      </div>
      <div class="card">
        <div style="font-weight:600;margin-bottom:4px;">2. Cách bật AI Sentinel theo dõi chart liên tục?</div>
        <div style="font-size:12.5px;color:var(--text-secondary);">Bấm nút Sentinel trên góc phải → Chọn phương pháp có sẵn hoặc Hồ sơ Huấn luyện riêng của bạn (VD: Elliott hiện đại nâng cao) → Bật theo dõi.</div>
      </div>
      <div class="card">
        <div style="font-weight:600;margin-bottom:4px;">3. Thanh toán tự động 24/24 bao lâu được cộng?</div>
        <div style="font-size:12.5px;color:var(--text-secondary);">Chuyển đúng số tiền và đúng mã nội dung đơn hàng, hệ thống tự động đối soát và kích hoạt 24/24 trong 3–5 giây.</div>
      </div>
    `, true);
  }

  function openAppDownloadSheet() {
    const apk = publicConfig?.apk || {};
    const hasApk = Boolean(apk.download_url);
    const ver = apk.version || window.__KINETIX_CONFIG__?.VERSION_NAME || '0.0.7';
    const note = apk.changelog || 'Giao diện Liquid Glass, biểu đồ mượt 60FPS, rung Haptics thật & Quant AI.';
    openSheet('Tải Ứng dụng Kinetix', `
      <div class="card" style="text-align:center;padding:18px 16px;">
        <img src="./logo.png" alt="Kinetix" style="width:56px;height:56px;border-radius:16px;margin-bottom:10px;border:1px solid var(--border-strong);">
        <div style="font-size:17px;font-weight:700;">Kinetix Bang v${window.KinetixStorage.escapeHtml(ver)}</div>
        <p style="font-size:12.5px;color:var(--text-secondary);margin:6px 0 14px;">${window.KinetixStorage.escapeHtml(note)}</p>
        ${hasApk
          ? `<a class="btn btn-primary" style="width:100%;text-decoration:none;margin-bottom:10px;" href="${window.KinetixStorage.escapeHtml(apk.download_url)}" target="_blank" rel="noopener">Tải file Android APK (Native)</a>`
          : `<div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Bản cài đặt Android APK sẽ sẵn sàng tải ngay khi Quản trị viên gắn link phát hành.</div>`}
        <button class="btn" style="width:100%;" onclick="window.KinetixApp.triggerPwaInstall()">Cài đặt Web App (PWA) lên Màn hình chính</button>
      </div>
      <div class="card" style="font-size:12.5px;color:var(--text-secondary);line-height:1.6;">
        <strong>Hướng dẫn cài nhanh không cần kho ứng dụng:</strong><br>
        • <strong>Android (Chrome/Brave):</strong> Bấm nút <em>Cài đặt Web App</em> ở trên hoặc menu <strong>⋮ → Cài đặt ứng dụng</strong>.<br>
        • <strong>iPhone / iPad (Safari):</strong> Bấm biểu tượng <strong>Chia sẻ (↑)</strong> ở thanh đáy → chọn <strong>Thêm vào Màn hình chính</strong>.
      </div>
    `);
  }

  async function triggerPwaInstall() {
    if (deferredPwaPrompt) {
      deferredPwaPrompt.prompt();
      const choice = await deferredPwaPrompt.userChoice;
      deferredPwaPrompt = null;
      if (choice?.outcome === 'accepted') toast('Đang cài đặt ứng dụng lên màn hình chính...');
    } else {
      toast('Bấm nút Chia sẻ (iOS) hoặc menu ⋮ → "Cài đặt ứng dụng" trên trình duyệt để cài ngay!');
    }
  }

  function openEditProfileSheet() {
    if (!currentUser) return;
    openSheet('Tùy chỉnh Hồ sơ', `
      <div class="field"><label>Tên hiển thị</label><input id="ep-name" class="input" value="${window.KinetixStorage.escapeHtml(currentUser.name || '')}"></div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.saveDisplayName()">Lưu thay đổi</button>
    `);
  }

  async function saveDisplayName() {
    const name = document.getElementById('ep-name')?.value.trim();
    if (!name) return;
    await window.KinetixStorage.api('/api/auth/profile', { method: 'PUT', body: { name } });
    await fetchCurrentUser();
    renderAccountView();
    closeSheet();
    toast('Đã cập nhật tên hiển thị.');
  }

  // --------------------------------------------------------------------------
  // CENTRIX-STYLE AUTH MODAL + FULL LEGAL DOCUMENTS MODAL
  // --------------------------------------------------------------------------
  function openLegalModal(type = 'terms') {
    const titles = {
      terms: 'Điều khoản Sử dụng Dịch vụ',
      privacy: 'Chính sách về Quyền riêng tư',
      cookie: 'Chính sách về Cookie',
      rules: 'Quy Tắc Chung'
    };
    document.getElementById('legal-modal-title').textContent = titles[type] || titles.terms;
    document.getElementById('legal-modal-body').innerHTML = window.KinetixUI ? window.KinetixUI.getLegalDocHtml(type) : '';
    document.getElementById('legal-modal')?.classList.add('open');
  }

  function closeLegalModal() {
    document.getElementById('legal-modal')?.classList.remove('open');
  }

  function openAuthModal(mode = 'welcome') {
    const modal = document.getElementById('auth-modal');
    const body = document.getElementById('auth-modal-body');
    if (!modal || !body) return;
    modal.classList.add('open');

    const appName = publicConfig?.app_name || 'Kinetix Bang';
    const googleSvg = `<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

    if (mode === 'welcome') {
      body.innerHTML = `
        <div class="auth-centrix-card">
          <div class="auth-squircle-logo"><img src="./logo.png" alt="${window.KinetixStorage.escapeHtml(appName)}"></div>
          <h1 class="auth-centrix-title">Đăng nhập ${window.KinetixStorage.escapeHtml(appName)}</h1>
          <p class="auth-centrix-sub">Biểu đồ đa khung, chỉ báo Web Worker và trợ lý Quant AI trong cùng một nền tảng.</p>

          <button class="btn-google-pill" onclick="window.KinetixApp.startGoogleOAuth()">
            ${googleSvg}
            <span>Tiếp tục với Google</span>
          </button>

          <div class="auth-or-divider">hoặc</div>

          <button class="btn-email-pill" onclick="window.KinetixApp.openAuthModal('login')">
            <span>Đăng nhập bằng Email</span>
          </button>

          <label class="auth-consent-row">
            <input id="auth-terms-check" type="checkbox" checked>
            <span>Bằng cách tiếp tục, bạn đồng ý với <a class="auth-link" onclick="event.preventDefault();window.KinetixApp.openLegalModal('terms')">Điều khoản sử dụng</a> &amp; <a class="auth-link" onclick="event.preventDefault();window.KinetixApp.openLegalModal('privacy')">Chính sách bảo mật</a>.</span>
          </label>
        </div>

        <div class="auth-centrix-footer">
          <span>${window.KinetixStorage.escapeHtml(appName)}</span>
          <div style="display:flex;gap:12px;">
            <a class="auth-link" style="color:var(--text-muted);" onclick="window.KinetixApp.openLegalModal('terms')">Điều khoản dịch vụ</a>
            <span>·</span>
            <a class="auth-link" style="color:var(--text-muted);" onclick="window.KinetixApp.openLegalModal('privacy')">Chính sách bảo mật</a>
          </div>
        </div>
      `;
      return;
    }

    if (mode === 'forgot') {
      body.innerHTML = `
        <div class="auth-centrix-card" style="text-align:left;align-items:stretch;">
          <h2 style="margin:0 0 6px;font-size:22px;">Khôi phục mật khẩu</h2>
          <p style="margin:0 0 18px;font-size:13px;color:var(--text-secondary);">Hệ thống sẽ gửi đồng thời liên kết xác thực và mã OTP 6 số (hiệu lực 15 phút).</p>
          <div class="field"><label>Email tài khoản</label><input id="fp-email" type="email" class="input" placeholder="you@gmail.com"></div>
          <button class="btn btn-primary" style="width:100%;height:46px;border-radius:999px;" onclick="window.KinetixApp.submitForgotPassword()">Gửi mã OTP &amp; Liên kết</button>
          <div class="auth-or-divider">Đã có mã OTP</div>
          <div class="field"><label>Mã OTP 6 số</label><input id="fp-otp" class="input mono" placeholder="123456"></div>
          <div class="field"><label>Mật khẩu mới</label><input id="fp-new-pwd" type="password" class="input" placeholder="Tối thiểu 6 ký tự"></div>
          <button class="btn" style="width:100%;height:44px;border-radius:999px;" onclick="window.KinetixApp.submitOtpResetPassword()">Đặt lại bằng OTP</button>
          <button class="btn btn-ghost" style="margin-top:10px;" onclick="window.KinetixApp.openAuthModal('login')">← Quay lại đăng nhập</button>
        </div>`;
      return;
    }

    const isReg = mode === 'register';
    const requireOtp = publicConfig?.require_email_verification !== false;
    const eyeBtn = (targetId) => `
      <button type="button" class="pwd-eye-btn" onclick="window.KinetixApp.togglePwdVisibility('${targetId}', this)" title="Hiện/Ẩn mật khẩu">
        <svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
      </button>`;

    body.innerHTML = `
      <div class="auth-centrix-card" style="text-align:left;align-items:stretch;">
        <div style="text-align:center;margin-bottom:16px;">
          <div class="auth-squircle-logo" style="width:52px;height:52px;margin:0 auto 10px;"><img src="./logo.png" alt=""></div>
          <h2 style="margin:0;font-size:22px;">${isReg ? 'Tạo tài khoản mới' : 'Đăng nhập bằng Email'}</h2>
        </div>
        ${isReg ? '<div class="field"><label>Tên hiển thị</label><input id="auth-name" class="input" placeholder="VD: Nguyễn Bằng" oninput="window.KinetixApp.onRegisterPwdInput()"></div>' : ''}
        <div class="field"><label>Email</label><input id="auth-email" type="email" class="input" placeholder="you@gmail.com" oninput="${isReg ? 'window.KinetixApp.onRegisterPwdInput()' : ''}"></div>
        <div class="field">
          <label>Mật khẩu ${isReg ? '(tối thiểu 6 ký tự, tránh 123456 / Tên1234)' : ''}</label>
          <div class="pwd-field-wrap">
            <input id="auth-pass" type="password" class="input" placeholder="Nhập mật khẩu" oninput="${isReg ? 'window.KinetixApp.onRegisterPwdInput()' : ''}">
            ${eyeBtn('auth-pass')}
          </div>
          ${isReg ? `
            <div class="pwd-strength-wrap">
              <div class="pwd-strength-bars" id="reg-pwd-bars"><span></span><span></span><span></span><span></span></div>
              <div class="pwd-strength-hint" id="reg-pwd-hint">Nhập tối thiểu 6 ký tự (tránh 123456, 000000, Tên1234...)</div>
            </div>` : ''}
        </div>
        ${isReg ? `
          <div class="field">
            <label>Xác nhận mật khẩu lần 2</label>
            <div class="pwd-field-wrap">
              <input id="auth-pass2" type="password" class="input" placeholder="Nhập lại mật khẩu để xác nhận" oninput="window.KinetixApp.onRegisterPwdInput()">
              ${eyeBtn('auth-pass2')}
            </div>
            <div class="pwd-strength-hint" id="reg-pwd2-hint"></div>
          </div>
          ${requireOtp ? `
            <div class="field">
              <label>Mã xác thực Email (6 số · mỗi 5 phút gửi mã mới)</label>
              <div style="display:flex;gap:8px;align-items:center;">
                <input id="auth-reg-otp" class="input mono" maxlength="6" placeholder="Nhập 6 số OTP" style="flex:1;">
                <button type="button" id="btn-send-reg-otp" class="btn btn-sm" style="height:42px;padding:0 14px;" onclick="window.KinetixApp.sendRegisterOtp()">Gửi mã</button>
              </div>
            </div>` : ''}
        ` : ''}
        <button class="btn btn-primary" style="width:100%;height:48px;font-size:15px;margin-top:4px;" onclick="window.KinetixApp.submitAuth('${mode}')">${isReg ? 'Đăng ký ngay' : 'Đăng nhập'}</button>
        <div style="display:flex;justify-content:space-between;margin-top:14px;">
          <button class="btn btn-sm btn-ghost" onclick="window.KinetixApp.openAuthModal('${isReg ? 'login' : 'register'}')">${isReg ? 'Đã có tài khoản?' : 'Tạo tài khoản mới'}</button>
          <button class="btn btn-sm btn-ghost" onclick="window.KinetixApp.openAuthModal('forgot')">Quên mật khẩu?</button>
        </div>
        <button class="btn btn-ghost" style="margin-top:6px;" onclick="window.KinetixApp.openAuthModal('welcome')">← Quay lại chọn Google</button>
      </div>`;

    if (isReg) {
      window.KinetixStorage.attachTelexGuard(document.getElementById('auth-name'));
      syncOtpCooldownButton();
    }
  }

  function togglePwdVisibility(inputId, btnEl) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const willShow = inp.type === 'password';
    inp.type = willShow ? 'text' : 'password';
    if (btnEl) {
      btnEl.innerHTML = willShow
        ? '<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>'
        : '<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
    }
  }

  function onRegisterPwdInput() {
    const name = document.getElementById('auth-name')?.value || '';
    const email = document.getElementById('auth-email')?.value || '';
    const p1 = document.getElementById('auth-pass')?.value || '';
    const p2 = document.getElementById('auth-pass2')?.value || '';
    const bars = document.querySelectorAll('#reg-pwd-bars span');
    const hint = document.getElementById('reg-pwd-hint');
    const hint2 = document.getElementById('reg-pwd2-hint');

    if (hint && window.KinetixUI) {
      if (!p1) {
        bars.forEach(b => { b.style.background = 'rgba(255,255,255,0.12)'; });
        hint.textContent = 'Nhập tối thiểu 6 ký tự (tránh 123456, 000000, Tên1234...)';
        hint.style.color = 'var(--text-secondary)';
      } else {
        const res = window.KinetixUI.validateStrongPassword(p1, name, email);
        const col = !res.ok ? 'var(--bear)' : (res.score >= 4 ? 'var(--bull)' : res.score === 3 ? '#22D3EE' : 'var(--warn)');
        bars.forEach((b, idx) => { b.style.background = idx < res.score ? col : 'rgba(255,255,255,0.12)'; });
        hint.textContent = res.ok ? `Độ mạnh mật khẩu: ${res.label}` : res.error;
        hint.style.color = col;
      }
    }
    if (hint2) {
      if (!p2) { hint2.textContent = ''; }
      else if (p1 !== p2) { hint2.textContent = 'Mật khẩu xác nhận chưa khớp.'; hint2.style.color = 'var(--bear)'; }
      else { hint2.textContent = 'Mật khẩu xác nhận đã khớp.'; hint2.style.color = 'var(--bull)'; }
    }
  }

  function syncOtpCooldownButton() {
    if (otpCountdownTimer) clearInterval(otpCountdownTimer);
    const update = () => {
      const btn = document.getElementById('btn-send-reg-otp');
      if (!btn) return;
      const until = Number(localStorage.getItem('kinetix_reg_otp_until') || 0);
      const rem = Math.ceil((until - Date.now()) / 1000);
      if (rem > 0) {
        btn.disabled = true;
        const mm = String(Math.floor(rem / 60)).padStart(2, '0');
        const ss = String(rem % 60).padStart(2, '0');
        btn.textContent = `Gửi lại (${mm}:${ss})`;
      } else {
        btn.disabled = false;
        btn.textContent = 'Gửi mã';
        clearInterval(otpCountdownTimer);
        otpCountdownTimer = null;
      }
    };
    update();
    otpCountdownTimer = setInterval(update, 1000);
  }

  async function sendRegisterOtp() {
    const email = document.getElementById('auth-email')?.value.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return toast('Vui lòng nhập đúng định dạng Email trước khi gửi mã.');
    }
    const btn = document.getElementById('btn-send-reg-otp');
    if (btn) { btn.disabled = true; btn.textContent = 'Đang gửi...'; }
    try {
      const res = await window.KinetixStorage.api('/api/auth/send-register-otp', {
        method: 'POST',
        body: { email }
      });
      const cooldownSec = Number(res.cooldown_sec || 300);
      localStorage.setItem('kinetix_reg_otp_until', String(Date.now() + cooldownSec * 1000));
      syncOtpCooldownButton();
      toast(res.message || 'Đã gửi mã xác thực 6 số về Email!');
    } catch (err) {
      if (err.data?.retry_after_sec) {
        localStorage.setItem('kinetix_reg_otp_until', String(Date.now() + Number(err.data.retry_after_sec) * 1000));
        syncOtpCooldownButton();
      } else if (btn) {
        btn.disabled = false;
        btn.textContent = 'Gửi mã';
      }
      toast(err.message);
    }
  }

  function closeAuthModal() {
    document.getElementById('auth-modal')?.classList.remove('open');
  }

  async function submitAuth(mode) {
    const email = document.getElementById('auth-email')?.value.trim();
    const password = document.getElementById('auth-pass')?.value || '';
    const name = document.getElementById('auth-name')?.value.trim() || '';
    if (!email || !password) return toast('Vui lòng nhập đầy đủ Email và Mật khẩu.');
    let otp_code = '';
    if (mode === 'register') {
      const password2 = document.getElementById('auth-pass2')?.value || '';
      if (password !== password2) return toast('Mật khẩu xác nhận lần 2 không khớp.');
      if (window.KinetixUI) {
        const chk = window.KinetixUI.validateStrongPassword(password, name, email);
        if (!chk.ok) return toast(chk.error);
      }
      if (publicConfig?.require_email_verification !== false) {
        otp_code = document.getElementById('auth-reg-otp')?.value.trim() || '';
        if (!/^\d{6}$/.test(otp_code)) return toast('Vui lòng bấm "Gửi mã" và nhập đủ 6 số xác thực từ Email.');
      }
    }
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const res = await window.KinetixStorage.api(endpoint, {
        method: 'POST',
        body: { email, password, name, otp_code, device_id: window.KinetixStorage.getDeviceId() }
      });
      window.KinetixStorage.setToken(res.token);
      closeAuthModal();
      await fetchCurrentUser();
      renderAccountView();
      toast('Đăng nhập thành công!');
    } catch (err) { toast(err.message); }
  }

  async function startGoogleOAuth() {
    const chk = document.getElementById('auth-terms-check');
    if (chk && !chk.checked) return toast('Vui lòng đồng ý với Điều khoản sử dụng & Chính sách bảo mật.');
    const base = window.KinetixStorage.getApiBase();
    if (!base) return toast('Hệ thống chưa kết nối được máy chủ xác thực.');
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
    } catch (err) { toast(err.message); }
  }

  async function submitOtpResetPassword() {
    const email = document.getElementById('fp-email')?.value.trim();
    const otp = document.getElementById('fp-otp')?.value.trim();
    const new_password = document.getElementById('fp-new-pwd')?.value || '';
    try {
      const res = await window.KinetixStorage.api('/api/auth/reset-password', { method: 'POST', body: { email, otp, new_password } });
      toast(res.message);
      openAuthModal('login');
    } catch (err) { toast(err.message); }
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
    } catch (err) { toast(err.message); }
  }

  function closeResetModal() {
    document.getElementById('reset-password-modal')?.classList.remove('open');
  }

  function logout() {
    window.KinetixStorage.setToken('');
    currentUser = null;
    currentFeatures = {};
    const lbl = document.getElementById('top-user-label');
    const ini = document.getElementById('top-user-initial');
    document.getElementById('btn-open-auth')?.classList.add('guest-mode');
    if (lbl) lbl.textContent = 'Đăng nhập';
    if (ini) ini.textContent = 'K';
    document.getElementById('btn-open-admin')?.classList.add('hidden');
    renderAccountView();
    toast('Đã đăng xuất.');
  }

  function openSecurityAccountSheet() {
    if (!currentUser) return openAuthModal('welcome');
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
          <p style="font-size:12px;color:var(--text-secondary);">${hasPwd ? 'Bạn có thể gỡ liên kết Google và đăng nhập bằng mật khẩu.' : 'Cần thiết lập mật khẩu ở trên trước khi gỡ liên kết Google.'}</p>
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
    } catch (err) { toast(err.message); }
  }

  async function unlinkGoogle() {
    try {
      const res = await window.KinetixStorage.api('/api/auth/unlink-google', { method: 'POST', body: {} });
      await fetchCurrentUser();
      closeSheet();
      toast(res.message);
    } catch (err) { toast(err.message); }
  }

  function openTelegramConfigSheet() {
    if (!currentUser) return openAuthModal('welcome');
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
    } catch (err) { toast(err.message); }
  }

  // VIETQR CHECKOUT, WALLET TOPUP & VOUCHERS
  function openWalletTopupSheet() {
    if (!currentUser) return openAuthModal('welcome');
    openSheet('Nạp Ví · Thanh toán tự động 24/24', `
      <div class="field"><label>Số tiền muốn nạp (VND, tối thiểu 10,000đ)</label><input id="topup-amt" type="number" class="input mono" value="50000" min="10000" step="10000"></div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.createVietQrOrder('wallet')">Tạo mã Thanh toán tự động 24/24</button>
    `);
  }

  function openRedeemVoucherSheet() {
    if (!currentUser) return openAuthModal('welcome');
    openSheet('Nhập mã Quà tặng / Key', `
      <div class="field"><label>Mã quà tặng</label><input id="redeem-code" class="input mono" placeholder="VD: CYBER2026"></div>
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
    } catch (err) { toast(err.message); }
  }

  async function checkoutPlan(planId, cycleIndex) {
    if (!currentUser) return openAuthModal('welcome');
    openSheet('Thanh toán Gói Dịch vụ', `
      <div class="field"><label>Mã giảm giá (nếu có)</label><input id="chk-voucher" class="input mono" placeholder="Nhập mã giảm giá"></div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn btn-primary" onclick="window.KinetixApp.createVietQrOrder('plan', '${planId}', ${cycleIndex})">Thanh toán tự động 24/24 (Duyệt 3–5 giây)</button>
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
      toast('Thanh toán bằng Ví thành công!');
    } catch (err) { toast(err.message); }
  }

  async function createVietQrOrder(orderType, planId = null, cycleIndex = 0) {
    try {
      const body = orderType === 'wallet'
        ? { order_type: 'wallet', amount: Number(document.getElementById('topup-amt')?.value || 50000) }
        : { order_type: 'plan', plan_id: planId, cycle_index: cycleIndex, voucher_code: document.getElementById('chk-voucher')?.value.trim() || undefined };
      const res = await window.KinetixStorage.api('/api/billing/create-order', { method: 'POST', body });
      const o = res.order;
      const isAdm = currentUser && (currentUser.role === 'super_admin' || currentUser.role === 'admin');
      openSheet(`Thanh toán tự động 24/24 · ${o.order_code}`, `
        <div style="text-align:center;">
          <img src="${o.qr_url}" alt="Mã QR Thanh toán tự động 24/24" style="max-width:250px;width:100%;border-radius:12px;background:#fff;padding:8px;">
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
            toast('Thanh toán tự động 24/24 thành công!');
          }
        } catch (_) {}
      }, 3500);
    } catch (err) { toast(err.message); }
  }

  async function adminSimulatePaid(orderCode) {
    try {
      await window.KinetixStorage.api('/api/admin/settings/sandbox-order', { method: 'POST', body: { order_code: orderCode } });
      toast('Sandbox đã duyệt đơn thành công!');
    } catch (err) { toast(err.message); }
  }

  function renderGlobalAnnouncement(cfg) {
    const bar = document.getElementById('global-announcement');
    const txtEl = document.getElementById('announcement-text');
    const icoEl = document.getElementById('announcement-icon');
    const ctaBtn = document.getElementById('announcement-cta-btn');
    if (!bar || !txtEl) return;
    const text = String(cfg?.text || '').trim();
    if (!text) {
      bar.classList.add('hidden');
      return;
    }
    const level = ['info', 'warning', 'danger', 'promo'].includes(cfg.level) ? cfg.level : 'info';
    const mode = ['banner', 'marquee', 'modal'].includes(cfg.mode) ? cfg.mode : 'banner';
    const icons = { info: 'i', warning: '!', danger: '⚠', promo: '✦' };

    bar.classList.remove('hidden', 'ann-info', 'ann-warning', 'ann-danger', 'ann-promo');
    bar.classList.add(`ann-${level}`);
    if (icoEl) icoEl.textContent = icons[level] || 'i';

    if (mode === 'marquee') {
      txtEl.innerHTML = `<span class="ann-marquee-track">${window.KinetixStorage.escapeHtml(text)}</span>`;
    } else {
      txtEl.textContent = text;
    }

    if (ctaBtn) {
      if (cfg.cta_text && cfg.cta_action && cfg.cta_action !== 'none') {
        ctaBtn.textContent = cfg.cta_text;
        ctaBtn.classList.remove('hidden');
      } else {
        ctaBtn.classList.add('hidden');
      }
    }

    if (mode === 'modal') {
      const seenKey = 'kinetix_ann_seen_' + text.slice(0, 32);
      if (!sessionStorage.getItem(seenKey)) {
        sessionStorage.setItem(seenKey, '1');
        const modal = document.getElementById('announcement-modal');
        const card = document.getElementById('announcement-modal-card');
        if (modal && card) {
          const titleMap = { info: 'Thông báo Hệ thống', warning: 'Lưu ý Quan trọng', danger: 'Thông báo Khẩn cấp', promo: 'Ưu đãi Đặc biệt' };
          const colMap = { info: 'var(--accent)', warning: 'var(--warn)', danger: 'var(--bear)', promo: 'var(--promo-cyan)' };
          card.innerHTML = `
            <div style="width:46px;height:46px;border-radius:50%;margin:0 auto 12px;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;background:${colMap[level]};color:#FFF;">${icons[level]}</div>
            <h3 style="margin:0 0 8px;font-size:18px;">${titleMap[level]}</h3>
            <p style="margin:0 0 18px;font-size:14px;color:var(--text-secondary);line-height:1.55;">${window.KinetixStorage.escapeHtml(text)}</p>
            <div style="display:flex;gap:8px;justify-content:center;">
              ${cfg.cta_text && cfg.cta_action !== 'none' ? `<button class="btn btn-primary" style="flex:1;" onclick="window.KinetixApp.closeAnnouncementModal();window.KinetixApp.onAnnouncementCtaClick();">${window.KinetixStorage.escapeHtml(cfg.cta_text)}</button>` : ''}
              <button class="btn" style="flex:1;" onclick="window.KinetixApp.closeAnnouncementModal()">Đã hiểu</button>
            </div>`;
          modal.classList.add('open');
        }
      }
    }
  }

  function closeAnnouncementModal() {
    document.getElementById('announcement-modal')?.classList.remove('open');
  }

  function onAnnouncementCtaClick() {
    const cfg = publicConfig?.announcement_cfg || {};
    if (cfg.cta_action === 'pricing') openPricingModal();
    else if (cfg.cta_action === 'download') openAppDownloadSheet();
    else if (cfg.cta_action === 'url' && cfg.cta_url) window.open(cfg.cta_url, '_blank', 'noopener');
  }

  function dismissAnnouncement() {
    document.getElementById('global-announcement')?.classList.add('hidden');
  }

  async function openBillingHistorySheet() {
    if (!currentUser) return openAuthModal('welcome');
    openSheet('Lịch sử Thanh toán & Gói chờ', '<div class="card"><div class="skeleton-line" style="width:60%"></div><div class="skeleton-line" style="width:90%"></div></div>', true);
    try {
      const [ordRes, meRes] = await Promise.all([
        window.KinetixStorage.api('/api/billing/orders'),
        window.KinetixStorage.api('/api/auth/me')
      ]);
      const orders = ordRes.orders || [];
      const queued = meRes.queuedPlans || [];
      document.getElementById('sheet-body').innerHTML = `
        ${queued.length ? `
          <div class="card">
            <div class="card-title">Hàng chờ kích hoạt (Bảo vệ chống hạ cấp ngược)</div>
            ${queued.map(q => `<div class="switch-row"><span><strong>${window.KinetixStorage.escapeHtml(q.plan_name || q.plan_id)}</strong> · ${q.cycle_days} ngày</span><span class="chip-btn">Đang chờ</span></div>`).join('')}
          </div>` : ''}
        <div class="card">
          <div class="card-title">Đơn hàng Thanh toán tự động 24/24 (${orders.length})</div>
          ${orders.length ? orders.map(o => `
            <div class="switch-row">
              <div>
                <strong class="mono">${window.KinetixStorage.escapeHtml(o.order_code)}</strong>
                <div style="font-size:11.5px;color:var(--text-secondary);">${o.order_type === 'wallet' ? 'Nạp số dư Ví' : `Mua gói ${o.plan_id} (${o.cycle_days}d)`} · ${new Date(o.created_at).toLocaleString('vi-VN')}</div>
              </div>
              <div style="text-align:right;">
                <div class="mono" style="font-weight:700;">${Number(o.locked_price).toLocaleString()}đ</div>
                <span style="font-size:11px;color:${o.status === 'paid' ? 'var(--bull)' : 'var(--warn)'};">${o.status === 'paid' ? 'Đã thanh toán' : 'Chờ xử lý'}</span>
              </div>
            </div>
          `).join('') : '<p style="color:var(--text-secondary);">Bạn chưa có giao dịch nào.</p>'}
        </div>`;
    } catch (err) {
      document.getElementById('sheet-body').innerHTML = `<div class="card" style="color:var(--bear);">${window.KinetixStorage.escapeHtml(err.message)}</div>`;
    }
  }

  // Unified Liquid Glass Dialog (Replaces ALL ugly native prompt/confirm dialogs!)
  function showDialog({ title = 'Xác nhận', message = '', inputDefault = undefined, inputType = 'text', confirmText = 'Xác nhận', cancelText = 'Hủy', danger = false } = {}) {
    return new Promise((resolve) => {
      const modal = document.getElementById('ktx-dialog-modal');
      const card = document.getElementById('ktx-dialog-card');
      if (!modal || !card) return resolve({ confirmed: false, value: '' });
      const hasInput = inputDefault !== undefined;
      card.innerHTML = `
        <h3 style="margin:0 0 8px;font-size:17px;">${window.KinetixStorage.escapeHtml(title)}</h3>
        ${message ? `<p style="margin:0 0 14px;font-size:13.5px;color:var(--text-secondary);line-height:1.5;">${window.KinetixStorage.escapeHtml(message)}</p>` : ''}
        ${hasInput ? `<div class="field"><input id="ktx-dlg-input" type="${inputType}" class="input" value="${window.KinetixStorage.escapeHtml(inputDefault)}"></div>` : ''}
        <div style="display:flex;gap:8px;margin-top:14px;">
          <button id="ktx-dlg-cancel" class="btn" style="flex:1;">${window.KinetixStorage.escapeHtml(cancelText)}</button>
          <button id="ktx-dlg-ok" class="btn ${danger ? 'btn-bear' : 'btn-primary'}" style="flex:1;">${window.KinetixStorage.escapeHtml(confirmText)}</button>
        </div>`;
      modal.classList.add('open');
      const inp = document.getElementById('ktx-dlg-input');
      if (inp) {
        window.KinetixStorage.attachTelexGuard(inp, () => finish(true));
        setTimeout(() => { inp.focus(); if (inputType !== 'password') inp.select?.(); }, 50);
      }
      const finish = (confirmed) => {
        const val = inp ? inp.value.trim() : '';
        modal.classList.remove('open');
        resolve({ confirmed, value: val });
      };
      document.getElementById('ktx-dlg-cancel').onclick = () => finish(false);
      document.getElementById('ktx-dlg-ok').onclick = () => finish(true);
      modal.onclick = (e) => { if (e.target === modal) finish(false); };
    });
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
    onTopUserButtonClick,
    refreshPublicAndAccount,
    onWatchlistItemClick,
    toggleWatchlistGroup,
    openAddSymbolSheet,
    renderCatalogSearch,
    quickAddCatalogSymbol,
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
    dismissWlPromoBanner,
    toggleWatchlistSearch,
    openAnalysisHubSheet,
    openMarketStatusSheet,
    openBrokerSheet,
    openLayoutGridSheet,
    openLayoutManagerSheet,
    saveCurrentLayout,
    openSavedLayoutsSheet,
    openChartSettingsModal,
    setChartColor,
    openBillingHistorySheet,
    showDialog,
    openCompareSheet,
    openChartTypesSheet,
    openObjectTreeSheet,
    openIndicatorTemplatesSheet,
    applyIndicatorTemplate,
    openSymbolDetailsSheet,
    openPineEditorModal,
    closePineEditorModal,
    runPineFromEditor,
    toggleChartFullscreen,
    triggerMt5Import,
    openAlertsSheet,
    createAlert,
    deleteAlert,
    checkLocalAlerts,
    switchDiscoverTab,
    openNewsReader,
    closeNewsReader,
    askAiAboutCurrentArticle,
    refreshNews,
    analyzeMacroEvent,
    loadPineFile,
    saveAndRunPine,
    attachPineFromHub,
    deletePine,
    openPricingModal,
    closePricingModal,
    selectPricingPlan,
    selectPricingCycle,
    togglePricingExpandAll,
    openSettingsScreen,
    closeSettingsOverlay,
    toggleThemeMode,
    setPref,
    confirmDeleteAccount,
    openInboxScreen,
    openHelpCenter,
    openAppDownloadSheet,
    triggerPwaInstall,
    closeAnnouncementModal,
    onAnnouncementCtaClick,
    togglePwdVisibility,
    onRegisterPwdInput,
    sendRegisterOtp,
    openEditProfileSheet,
    saveDisplayName,
    openLegalModal,
    closeLegalModal,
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
    dismissAnnouncement,
    toast,
    getFeature,
    getPublicConfig: () => publicConfig,
    getCurrentUser: () => currentUser
  };
})();
