/**
 * Kinetix UI Kit:
 * 1. TradingView-grade Vector Asset Logos (Crypto, Gold/Metals, Oil, Dual-Flag Forex, Indices, Stocks)
 * 2. Smart Symbol Search Directory
 * 3. Full Dynamic Plan Feature Comparison Matrix (Matches TradingView Pricing & Admin Editor 1:1)
 * 4. Comprehensive Legal Pages (Terms of Service, Privacy Policy, Cookie Policy, Community Rules)
 * 5. Safe Rich Markdown Renderer for Quant AI
 */
window.KinetixUI = (function () {
  // --------------------------------------------------------------------------
  // 1. VECTOR CURRENCY FLAGS & ASSET LOGOS (TRADINGVIEW STYLE)
  // --------------------------------------------------------------------------
  const FLAGS = {
    US: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#B22234"/><path d="M0 3h24M0 7h24M0 11h24M0 15h24M0 19h24M0 23h24" stroke="#FFF" stroke-width="1.8"/><rect width="12" height="12" fill="#3C3B6E"/><circle cx="3" cy="3" r="0.8" fill="#FFF"/><circle cx="6" cy="3" r="0.8" fill="#FFF"/><circle cx="9" cy="3" r="0.8" fill="#FFF"/><circle cx="4.5" cy="6" r="0.8" fill="#FFF"/><circle cx="7.5" cy="6" r="0.8" fill="#FFF"/><circle cx="3" cy="9" r="0.8" fill="#FFF"/><circle cx="6" cy="9" r="0.8" fill="#FFF"/><circle cx="9" cy="9" r="0.8" fill="#FFF"/></svg>`,
    EU: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#003399"/><circle cx="12" cy="5.5" r="1" fill="#FFCC00"/><circle cx="12" cy="18.5" r="1" fill="#FFCC00"/><circle cx="5.5" cy="12" r="1" fill="#FFCC00"/><circle cx="18.5" cy="12" r="1" fill="#FFCC00"/><circle cx="7.4" cy="7.4" r="1" fill="#FFCC00"/><circle cx="16.6" cy="7.4" r="1" fill="#FFCC00"/><circle cx="7.4" cy="16.6" r="1" fill="#FFCC00"/><circle cx="16.6" cy="16.6" r="1" fill="#FFCC00"/></svg>`,
    GB: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#012169"/><path d="M0 0l24 24M24 0L0 24" stroke="#FFF" stroke-width="4"/><path d="M0 0l24 24M24 0L0 24" stroke="#C8102E" stroke-width="2"/><path d="M12 0v24M0 12h24" stroke="#FFF" stroke-width="6"/><path d="M12 0v24M0 12h24" stroke="#C8102E" stroke-width="3.5"/></svg>`,
    JP: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#FFFFFF"/><circle cx="12" cy="12" r="6" fill="#BC002D"/></svg>`,
    AU: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#00008B"/><rect width="12" height="10" fill="#012169"/><path d="M6 0v10M0 5h12" stroke="#FFF" stroke-width="2.5"/><path d="M6 0v10M0 5h12" stroke="#C8102E" stroke-width="1.3"/><circle cx="17" cy="7" r="1.4" fill="#FFF"/><circle cx="19" cy="14" r="1.1" fill="#FFF"/><circle cx="15" cy="17" r="1.3" fill="#FFF"/><circle cx="6" cy="17" r="1.8" fill="#FFF"/></svg>`,
    CA: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#FFFFFF"/><rect width="6" height="24" fill="#FF0000"/><rect x="18" width="6" height="24" fill="#FF0000"/><path d="M12 6l1.5 4h2.5l-2 2.2 1 3.3-3-1.8-3 1.8 1-3.3-2-2.2h2.5z" fill="#FF0000"/></svg>`,
    CH: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#D52B1E"/><path d="M12 5v14M5 12h14" stroke="#FFFFFF" stroke-width="4.2"/></svg>`,
    NZ: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#00247D"/><rect width="11" height="10" fill="#012169"/><path d="M5.5 0v10M0 5h11" stroke="#FFF" stroke-width="2"/><path d="M5.5 0v10M0 5h11" stroke="#CC142B" stroke-width="1"/><circle cx="17" cy="7" r="1.3" fill="#CC142B" stroke="#FFF" stroke-width="0.6"/><circle cx="19" cy="13" r="1.2" fill="#CC142B" stroke="#FFF" stroke-width="0.6"/><circle cx="16" cy="18" r="1.3" fill="#CC142B" stroke="#FFF" stroke-width="0.6"/></svg>`,
    VN: `<svg viewBox="0 0 24 24"><rect width="24" height="24" fill="#DA251D"/><polygon points="12,5 13.8,10.2 19.3,10.2 14.8,13.4 16.5,18.7 12,15.5 7.5,18.7 9.2,13.4 4.7,10.2 10.2,10.2" fill="#FFFF00"/></svg>`
  };

  const CURRENCY_TO_FLAG = {
    USD: 'US', EUR: 'EU', GBP: 'GB', JPY: 'JP', AUD: 'AU', CAD: 'CA', CHF: 'CH', NZD: 'NZ', VND: 'VN'
  };

  const SINGLE_LOGOS = {
    BTC: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#F7931A"/><path d="M23.5 16c.3-2-1.2-3.1-3.3-3.8l.7-2.7-1.7-.4-.7 2.6c-.4-.1-.9-.2-1.3-.3l.7-2.6-1.7-.4-.7 2.7c-.4-.1-.7-.2-1.1-.3l-2.3-.6-.4 1.8s1.2.3 1.2.3c.7.2.8.6.8 1l-.8 3.1c0 .1.1.1.2.1l-.2-.1-1.1 4.4c-.1.2-.3.5-.8.4 0 0-1.2-.3-1.2-.3l-.8 1.9 2.2.5c.4.1.8.2 1.2.3l-.7 2.8 1.7.4.7-2.7c.5.1.9.2 1.3.3l-.7 2.7 1.7.4.7-2.8c2.9.5 5 .3 5.9-2.3.7-2.1 0-3.3-1.5-4.1 1.1-.3 1.9-1 2.1-2.6zm-3.8 5.3c-.5 2.1-4 1-5.1.7l.9-3.7c1.1.3 4.8.8 4.2 3zm.5-5.3c-.5 1.9-3.4.9-4.3.7l.8-3.3c1 .2 4 .7 3.5 2.6z" fill="#FFF"/></svg>`,
    ETH: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#627EEA"/><polygon points="18,6 18,14.9 25.5,18.2" fill="rgba(255,255,255,0.65)"/><polygon points="18,6 10.5,18.2 18,14.9" fill="#FFF"/><polygon points="18,23.9 18,30 25.5,19.7" fill="rgba(255,255,255,0.65)"/><polygon points="18,30 18,23.9 10.5,19.7" fill="#FFF"/><polygon points="18,22.5 25.5,18.2 18,14.9" fill="rgba(255,255,255,0.35)"/><polygon points="10.5,18.2 18,22.5 18,14.9" fill="rgba(255,255,255,0.8)"/></svg>`,
    SOL: `<svg viewBox="0 0 36 36"><defs><linearGradient id="ktxSol" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#00FFA3"/><stop offset="100%" stop-color="#03E1FF"/></linearGradient></defs><circle cx="18" cy="18" r="18" fill="#0B0F17"/><path d="M11 23.2c.2-.2.5-.3.8-.3h13.7c.5 0 .8.6.4 1l-2.3 2.3c-.2.2-.5.3-.8.3H9.1c-.5 0-.8-.6-.4-1l2.3-2.3zM11 10.2c.2-.2.5-.3.8-.3h13.7c.5 0 .8.6.4 1l-2.3 2.3c-.2.2-.5.3-.8.3H9.1c-.5 0-.8-.6-.4-1l2.3-2.3zM24.9 16.6c-.2-.2-.5-.3-.8-.3H10.4c-.5 0-.8.6-.4 1l2.3 2.3c.2.2.5.3.8.3h13.7c.5 0 .8-.6.4-1l-2.3-2.3z" fill="url(#ktxSol)"/></svg>`,
    BNB: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#F3BA2F"/><path d="M18 9l3.3 3.3-1.9 1.9L18 12.8l-1.4 1.4-1.9-1.9L18 9zm-6.7 6.7l1.9-1.9 1.9 1.9-1.9 1.9-1.9-1.9zm6.7 11.3l-3.3-3.3 1.9-1.9 1.4 1.4 1.4-1.4 1.9 1.9L18 27zm6.7-11.3l-1.9 1.9-1.9-1.9 1.9-1.9 1.9 1.9zM18 15.8l2.2 2.2-2.2 2.2-2.2-2.2 2.2-2.2z" fill="#FFF"/></svg>`,
    XRP: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#1A1D24"/><path d="M10.5 11h2.9l4.6 4.7 4.6-4.7h2.9l-6 6.2c-.8.8-2.2.8-3 0L10.5 11zm15 14h-2.9L18 20.3 13.4 25h-2.9l6-6.2c.8-.8 2.2-.8 3 0l6 6.2z" fill="#FFF"/></svg>`,
    DOGE: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#C2A633"/><text x="18" y="24" text-anchor="middle" fill="#FFF" font-size="18" font-weight="700" font-family="sans-serif">Ð</text></svg>`,
    XAU: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#E5A900"/><path d="M14.3 12.2h7.4l1.4 4.4H12.9l1.4-4.4zM9.2 18.4h7.4l1.4 4.4H7.8l1.4-4.4zM19.4 18.4h7.4l1.4 4.4H18l1.4-4.4z" fill="#FFFFFF"/></svg>`,
    XAG: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#1C2026"/><path d="M9 23.5l2.5-8.5h13l2.5 8.5H9z" fill="#CBD5E1"/><text x="18" y="21.5" text-anchor="middle" fill="#0F172A" font-size="7" font-weight="800" font-family="sans-serif">AG</text></svg>`,
    OIL: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#161922"/><path d="M18 8c-4 5.5-7 9.2-7 13a7 7 0 0 0 14 0c0-3.8-3-7.5-7-13z" fill="#38BDF8"/><path d="M15.5 21a2.5 2.5 0 0 0 2.5 2.5" stroke="#FFF" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>`,
    NDX: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#0097C7"/><text x="18" y="22" text-anchor="middle" fill="#FFF" font-size="11.5" font-weight="800" font-family="sans-serif">100</text></svg>`,
    SPX: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#E11D48"/><text x="18" y="22" text-anchor="middle" fill="#FFF" font-size="11.5" font-weight="800" font-family="sans-serif">500</text></svg>`,
    DJI: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#2563EB"/><text x="18" y="22" text-anchor="middle" fill="#FFF" font-size="12" font-weight="800" font-family="sans-serif">30</text></svg>`,
    DXY: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#0F766E"/><text x="18" y="22" text-anchor="middle" fill="#FFF" font-size="11" font-weight="800" font-family="sans-serif">DXY</text></svg>`,
    TON: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#0098EA"/><path d="M11 13.5c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2 0 .4-.1.8-.3 1.1L18.9 25c-.4.7-1.4.7-1.8 0l-5.8-10.4c-.2-.3-.3-.7-.3-1.1zm7 .5v8.2l4.4-7.8c.1-.2 0-.4-.2-.4H18zm-1.6 0h-3.6c-.2 0-.3.2-.2.4l3.8 6.8V14z" fill="#FFF"/></svg>`,
    TRX: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#EF0027"/><path d="M9.5 11.2l16.8 2.9-8.8 13.6-8-16.5zm2.9 2.2l5 10.2 5.4-8.4-10.4-1.8z" fill="#FFF"/></svg>`,
    ADA: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#0033AD"/><circle cx="18" cy="18" r="3" fill="#FFF"/><circle cx="18" cy="11" r="1.5" fill="#FFF"/><circle cx="18" cy="25" r="1.5" fill="#FFF"/><circle cx="11.8" cy="14.5" r="1.5" fill="#FFF"/><circle cx="24.2" cy="14.5" r="1.5" fill="#FFF"/><circle cx="11.8" cy="21.5" r="1.5" fill="#FFF"/><circle cx="24.2" cy="21.5" r="1.5" fill="#FFF"/></svg>`,
    AVAX: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#E84142"/><path d="M18 9.5L9.8 24h4.5l3.7-6.5 3.7 6.5h4.5L18 9.5zm-1.6 10.6h3.2l-1.6-2.9-1.6 2.9z" fill="#FFF"/></svg>`,
    LINK: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#2A5ADA"/><polygon points="18,8.5 26,13.2 26,22.8 18,27.5 10,22.8 10,13.2" fill="none" stroke="#FFF" stroke-width="3"/></svg>`,
    SUI: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#4DA2FF"/><path d="M18 9c-3.8 5-6.5 8.5-6.5 12a6.5 6.5 0 0 0 13 0c0-3.5-2.7-7-6.5-12z" fill="#FFF"/></svg>`,
    TSLA: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#CC0000"/><path d="M10 12.5c2.6-1.2 5.4-1.6 8-1.6s5.4.4 8 1.6l-1 1.8c-1.8-.7-3.6-1-5.2-1L18 15.5l-1.8-2.2c-1.6 0-3.4.3-5.2 1l-1-1.8zm6.4 3.4h3.2L18 26.5l-1.6-10.6z" fill="#FFF"/></svg>`,
    NVDA: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#76B900"/><text x="18" y="21.5" text-anchor="middle" fill="#FFF" font-size="10.5" font-weight="800" font-family="sans-serif">NVDA</text></svg>`,
    AAPL: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#1D1F24"/><text x="18" y="21.5" text-anchor="middle" fill="#FFF" font-size="10.5" font-weight="800" font-family="sans-serif">AAPL</text></svg>`,
    MSFT: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="#0F172A"/><rect x="10.5" y="10.5" width="6.8" height="6.8" fill="#F25022"/><rect x="18.7" y="10.5" width="6.8" height="6.8" fill="#7FBA00"/><rect x="10.5" y="18.7" width="6.8" height="6.8" fill="#00A4EF"/><rect x="18.7" y="18.7" width="6.8" height="6.8" fill="#FFB900"/></svg>`
  };

  function getAssetLogoHtml(symbolRaw, size = 34) {
    const sym = String(symbolRaw || '').toUpperCase().replace(/[^A-Z0-9!]/g, '');
    // Gold / Silver / Oil
    if (sym.startsWith('XAU') || sym === 'GOLD' || sym === 'GC1!') {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS.XAU}</span>`;
    }
    if (sym.startsWith('XAG') || sym === 'SILVER') {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS.XAG}</span>`;
    }
    if (sym.includes('OIL') || sym === 'WTI' || sym === 'BRENT' || sym === 'CL1!') {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS.OIL}</span>`;
    }
    // Indices & Futures
    if (sym === 'NQ1!' || sym.includes('NAS') || sym === 'US100' || sym === 'USTEC' || sym === 'NDX') {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS.NDX}</span>`;
    }
    if (sym.includes('SPX') || sym === 'US500' || sym === 'ES1!') {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS.SPX}</span>`;
    }
    if (sym === 'US30' || sym === 'DJI' || sym === 'YM1!') {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS.DJI}</span>`;
    }
    if (sym === 'DXY') {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS.DXY}</span>`;
    }
    // Crypto single symbols
    if (SINGLE_LOGOS[sym]) {
      return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS[sym]}</span>`;
    }
    for (const coin of ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'TON', 'TRX', 'ADA', 'AVAX', 'LINK', 'SUI']) {
      if (sym.startsWith(coin)) {
        return `<span class="asset-logo" style="width:${size}px;height:${size}px;">${SINGLE_LOGOS[coin]}</span>`;
      }
    }
    // Forex dual overlapping circular flag badges (EURUSD, GBPUSD, USDJPY, etc.)
    if (sym.length >= 6) {
      const base = sym.slice(0, 3);
      const quote = sym.slice(3, 6);
      const f1 = CURRENCY_TO_FLAG[base];
      const f2 = CURRENCY_TO_FLAG[quote];
      if (f1 && f2) {
        const sub = Math.round(size * 0.66);
        return `
          <span class="asset-logo asset-logo-dual" style="width:${size}px;height:${size}px;">
            <span class="flag-circle flag-back" style="width:${sub}px;height:${sub}px;">${FLAGS[f2]}</span>
            <span class="flag-circle flag-front" style="width:${sub}px;height:${sub}px;">${FLAGS[f1]}</span>
          </span>`;
      }
    }
    // Clean deterministic monogram fallback
    const label = sym.slice(0, 3) || '?';
    const colors = ['#1E3A8A', '#065F46', '#7C2D12', '#334155', '#0E7490'];
    const bg = colors[sym.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length];
    return `<span class="asset-logo" style="width:${size}px;height:${size}px;"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="18" fill="${bg}"/><text x="18" y="22" text-anchor="middle" fill="#F0F3FA" font-size="11" font-weight="700" font-family="sans-serif">${label}</text></svg></span>`;
  }

  // --------------------------------------------------------------------------
  // 2. SYMBOL SEARCH CATALOG (For instant recognition when adding symbols)
  // --------------------------------------------------------------------------
  const SYMBOL_CATALOG = [
    // Metals & Commodities
    { symbol: 'XAUUSD', desc: 'Vàng giao ngay / Đô la Mỹ (Gold)', group: 'Ngoại hối & Kim loại', tags: 'gold vang xau kim loai' },
    { symbol: 'XAGUSD', desc: 'Bạc giao ngay / Đô la Mỹ (Silver)', group: 'Ngoại hối & Kim loại', tags: 'silver bac xag' },
    { symbol: 'XPTUSD', desc: 'Bạch kim / Đô la Mỹ (Platinum)', group: 'Ngoại hối & Kim loại', tags: 'platinum bach kim xpt' },
    { symbol: 'USOIL', desc: 'Dầu thô WTI Crude Oil', group: 'Ngoại hối & Kim loại', tags: 'dau oil wti crude' },
    { symbol: 'UKOIL', desc: 'Dầu thô Brent Crude Oil', group: 'Ngoại hối & Kim loại', tags: 'dau oil brent' },
    { symbol: 'NGAS', desc: 'Khí đốt tự nhiên (Natural Gas)', group: 'Ngoại hối & Kim loại', tags: 'gas khi dot natural' },

    // Crypto (Wide A-Z coverage including TON, TRX, TAO, TIA, TURBO, TWT...)
    { symbol: 'BTCUSDT', desc: 'Bitcoin / TetherUS', group: 'Tiền điện tử', tags: 'bitcoin btc crypto coin' },
    { symbol: 'ETHUSDT', desc: 'Ethereum / TetherUS', group: 'Tiền điện tử', tags: 'ethereum eth crypto coin' },
    { symbol: 'SOLUSDT', desc: 'Solana / TetherUS', group: 'Tiền điện tử', tags: 'solana sol crypto coin' },
    { symbol: 'BNBUSDT', desc: 'BNB / TetherUS', group: 'Tiền điện tử', tags: 'bnb binance coin' },
    { symbol: 'XRPUSDT', desc: 'Ripple XRP / TetherUS', group: 'Tiền điện tử', tags: 'xrp ripple coin' },
    { symbol: 'TONUSDT', desc: 'Toncoin / TetherUS', group: 'Tiền điện tử', tags: 'ton toncoin telegram crypto' },
    { symbol: 'TRXUSDT', desc: 'TRON / TetherUS', group: 'Tiền điện tử', tags: 'tron trx crypto' },
    { symbol: 'TAOUSDT', desc: 'Bittensor TAO / TetherUS', group: 'Tiền điện tử', tags: 'tao bittensor ai crypto' },
    { symbol: 'TIAUSDT', desc: 'Celestia TIA / TetherUS', group: 'Tiền điện tử', tags: 'tia celestia crypto' },
    { symbol: 'THETAUSDT', desc: 'Theta Network / TetherUS', group: 'Tiền điện tử', tags: 'theta crypto' },
    { symbol: 'TURBOUSDT', desc: 'Turbo / TetherUS', group: 'Tiền điện tử', tags: 'turbo meme crypto' },
    { symbol: 'TWTUSDT', desc: 'Trust Wallet Token / TetherUS', group: 'Tiền điện tử', tags: 'twt trust wallet crypto' },
    { symbol: 'DOGEUSDT', desc: 'Dogecoin / TetherUS', group: 'Tiền điện tử', tags: 'doge dogecoin meme' },
    { symbol: 'ADAUSDT', desc: 'Cardano ADA / TetherUS', group: 'Tiền điện tử', tags: 'cardano ada crypto' },
    { symbol: 'AVAXUSDT', desc: 'Avalanche AVAX / TetherUS', group: 'Tiền điện tử', tags: 'avalanche avax crypto' },
    { symbol: 'LINKUSDT', desc: 'Chainlink LINK / TetherUS', group: 'Tiền điện tử', tags: 'chainlink link crypto' },
    { symbol: 'SUIUSDT', desc: 'Sui Network / TetherUS', group: 'Tiền điện tử', tags: 'sui crypto' },
    { symbol: 'NEARUSDT', desc: 'NEAR Protocol / TetherUS', group: 'Tiền điện tử', tags: 'near ai crypto' },
    { symbol: 'APTUSDT', desc: 'Aptos / TetherUS', group: 'Tiền điện tử', tags: 'aptos apt crypto' },
    { symbol: 'ARBUSDT', desc: 'Arbitrum / TetherUS', group: 'Tiền điện tử', tags: 'arbitrum arb crypto' },
    { symbol: 'OPUSDT', desc: 'Optimism / TetherUS', group: 'Tiền điện tử', tags: 'optimism op crypto' },
    { symbol: 'DOTUSDT', desc: 'Polkadot / TetherUS', group: 'Tiền điện tử', tags: 'polkadot dot crypto' },
    { symbol: 'LTCUSDT', desc: 'Litecoin / TetherUS', group: 'Tiền điện tử', tags: 'litecoin ltc crypto' },
    { symbol: 'PEPEUSDT', desc: 'Pepe / TetherUS', group: 'Tiền điện tử', tags: 'pepe meme crypto' },
    { symbol: 'SHIBUSDT', desc: 'Shiba Inu / TetherUS', group: 'Tiền điện tử', tags: 'shib shiba meme' },
    { symbol: 'UNIUSDT', desc: 'Uniswap / TetherUS', group: 'Tiền điện tử', tags: 'uniswap uni defi' },
    { symbol: 'AAVEUSDT', desc: 'Aave / TetherUS', group: 'Tiền điện tử', tags: 'aave defi crypto' },
    { symbol: 'INJUSDT', desc: 'Injective / TetherUS', group: 'Tiền điện tử', tags: 'injective inj crypto' },
    { symbol: 'FETUSDT', desc: 'Artificial Superintelligence / TetherUS', group: 'Tiền điện tử', tags: 'fet ai crypto' },
    { symbol: 'RENDERUSDT', desc: 'Render / TetherUS', group: 'Tiền điện tử', tags: 'render rndr ai crypto' },
    { symbol: 'WLDUSDT', desc: 'Worldcoin / TetherUS', group: 'Tiền điện tử', tags: 'worldcoin wld ai crypto' },
    { symbol: 'FILUSDT', desc: 'Filecoin / TetherUS', group: 'Tiền điện tử', tags: 'filecoin fil crypto' },
    { symbol: 'ATOMUSDT', desc: 'Cosmos / TetherUS', group: 'Tiền điện tử', tags: 'cosmos atom crypto' },

    // Forex Majors & Crosses
    { symbol: 'EURUSD', desc: 'Euro / Đô la Mỹ', group: 'Ngoại hối & Kim loại', tags: 'euro eur usd eu forex' },
    { symbol: 'GBPUSD', desc: 'Bảng Anh / Đô la Mỹ', group: 'Ngoại hối & Kim loại', tags: 'bang anh gbp usd gu forex' },
    { symbol: 'USDJPY', desc: 'Đô la Mỹ / Yên Nhật', group: 'Ngoại hối & Kim loại', tags: 'yen nhat jpy uj usd forex' },
    { symbol: 'AUDUSD', desc: 'Đô la Úc / Đô la Mỹ', group: 'Ngoại hối & Kim loại', tags: 'aud uc usd au forex' },
    { symbol: 'USDCAD', desc: 'Đô la Mỹ / Đô la Canada', group: 'Ngoại hối & Kim loại', tags: 'cad canada usd ucad forex' },
    { symbol: 'USDCHF', desc: 'Đô la Mỹ / Franc Thụy Sĩ', group: 'Ngoại hối & Kim loại', tags: 'chf thuy si usd uchf forex' },
    { symbol: 'NZDUSD', desc: 'Đô la New Zealand / Đô la Mỹ', group: 'Ngoại hối & Kim loại', tags: 'nzd nu usd forex' },
    { symbol: 'EURJPY', desc: 'Euro / Yên Nhật', group: 'Ngoại hối & Kim loại', tags: 'ej eur jpy forex' },
    { symbol: 'GBPJPY', desc: 'Bảng Anh / Yên Nhật', group: 'Ngoại hối & Kim loại', tags: 'gj gbp jpy forex' },
    { symbol: 'EURGBP', desc: 'Euro / Bảng Anh', group: 'Ngoại hối & Kim loại', tags: 'eg eur gbp forex' },
    { symbol: 'AUDJPY', desc: 'Đô la Úc / Yên Nhật', group: 'Ngoại hối & Kim loại', tags: 'aj aud jpy forex' },
    { symbol: 'CADJPY', desc: 'Đô la Canada / Yên Nhật', group: 'Ngoại hối & Kim loại', tags: 'cj cad jpy forex' },
    { symbol: 'CHFJPY', desc: 'Franc Thụy Sĩ / Yên Nhật', group: 'Ngoại hối & Kim loại', tags: 'chf jpy forex' },
    { symbol: 'EURAUD', desc: 'Euro / Đô la Úc', group: 'Ngoại hối & Kim loại', tags: 'ea eur aud forex' },
    { symbol: 'GBPAUD', desc: 'Bảng Anh / Đô la Úc', group: 'Ngoại hối & Kim loại', tags: 'ga gbp aud forex' },
    { symbol: 'USDTRY', desc: 'Đô la Mỹ / Lira Thổ Nhĩ Kỳ', group: 'Ngoại hối & Kim loại', tags: 'try tho nhi ky lira usd forex' },
    { symbol: 'USDVND', desc: 'Đô la Mỹ / Việt Nam Đồng', group: 'Ngoại hối & Kim loại', tags: 'vnd viet nam dong usd forex' },

    // Global Indices & Futures
    { symbol: 'NQ1!', desc: 'E-mini Nasdaq 100 Futures', group: 'Hợp đồng Tương lai', tags: 'nasdaq us100 ustec ndx nq1' },
    { symbol: 'SPX500', desc: 'S&P 500 Index', group: 'Hợp đồng Tương lai', tags: 'sp500 spx es1 us500' },
    { symbol: 'US30', desc: 'Dow Jones Industrial 30', group: 'Hợp đồng Tương lai', tags: 'dow jones us30 dji ym1' },
    { symbol: 'DXY', desc: 'US Dollar Currency Index', group: 'Hợp đồng Tương lai', tags: 'dxy dollar index usd' },
    { symbol: 'DE40', desc: 'DAX 40 Đức (Germany 40)', group: 'Hợp đồng Tương lai', tags: 'dax de40 ger40 duc' },
    { symbol: 'UK100', desc: 'FTSE 100 Anh', group: 'Hợp đồng Tương lai', tags: 'ftse uk100 anh' },
    { symbol: 'JP225', desc: 'Nikkei 225 Nhật Bản', group: 'Hợp đồng Tương lai', tags: 'nikkei jp225 nhat' },
    { symbol: 'VIX', desc: 'CBOE Volatility Index', group: 'Hợp đồng Tương lai', tags: 'vix bien dong' },

    // Top US Stocks & ETFs (Rich in T and popular tickers!)
    { symbol: 'TSLA', desc: 'Tesla, Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'tesla tsla elon musk xe dien' },
    { symbol: 'TSM', desc: 'Taiwan Semiconductor TSMC (NYSE)', group: 'Cổ phiếu & ETF', tags: 'tsmc tsm chip ban dan' },
    { symbol: 'T', desc: 'AT&T Inc. (NYSE)', group: 'Cổ phiếu & ETF', tags: 'att t vien thong' },
    { symbol: 'TMUS', desc: 'T-Mobile US, Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'tmobile tmus vien thong' },
    { symbol: 'TGT', desc: 'Target Corporation (NYSE)', group: 'Cổ phiếu & ETF', tags: 'target tgt ban le' },
    { symbol: 'TXN', desc: 'Texas Instruments (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'texas txn chip' },
    { symbol: 'TQQQ', desc: 'ProShares UltraPro QQQ 3x (ETF)', group: 'Cổ phiếu & ETF', tags: 'tqqq nasdaq etf 3x' },
    { symbol: 'TLT', desc: 'iShares 20+ Year Treasury Bond ETF', group: 'Cổ phiếu & ETF', tags: 'tlt trai phieu bond etf' },
    { symbol: 'TWLO', desc: 'Twilio Inc. (NYSE)', group: 'Cổ phiếu & ETF', tags: 'twilio twlo cloud' },
    { symbol: 'TTD', desc: 'The Trade Desk, Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'trade desk ttd' },
    { symbol: 'AAPL', desc: 'Apple Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'apple aapl iphone' },
    { symbol: 'NVDA', desc: 'NVIDIA Corporation (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'nvidia nvda ai gpu chip' },
    { symbol: 'MSFT', desc: 'Microsoft Corporation (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'microsoft msft windows ai' },
    { symbol: 'GOOGL', desc: 'Alphabet Inc. Google (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'google googl alphabet ai' },
    { symbol: 'AMZN', desc: 'Amazon.com, Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'amazon amzn aws' },
    { symbol: 'META', desc: 'Meta Platforms, Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'meta facebook instagram' },
    { symbol: 'AMD', desc: 'Advanced Micro Devices (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'amd chip gpu cpu' },
    { symbol: 'NFLX', desc: 'Netflix, Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'netflix nflx phim' },
    { symbol: 'INTC', desc: 'Intel Corporation (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'intel intc chip' },
    { symbol: 'PLTR', desc: 'Palantir Technologies (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'palantir pltr ai' },
    { symbol: 'COIN', desc: 'Coinbase Global, Inc. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'coinbase coin crypto' },
    { symbol: 'MSTR', desc: 'MicroStrategy Incorporated (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'microstrategy mstr bitcoin' },
    { symbol: 'SPY', desc: 'SPDR S&P 500 ETF Trust', group: 'Cổ phiếu & ETF', tags: 'spy sp500 etf' },
    { symbol: 'QQQ', desc: 'Invesco QQQ Trust (Nasdaq 100 ETF)', group: 'Cổ phiếu & ETF', tags: 'qqq nasdaq etf' },
    { symbol: 'GLD', desc: 'SPDR Gold Shares ETF', group: 'Cổ phiếu & ETF', tags: 'gld gold vang etf' },
    { symbol: 'BABA', desc: 'Alibaba Group Holding (NYSE)', group: 'Cổ phiếu & ETF', tags: 'alibaba baba trung quoc' },
    { symbol: 'DIS', desc: 'The Walt Disney Company (NYSE)', group: 'Cổ phiếu & ETF', tags: 'disney dis' },
    { symbol: 'KO', desc: 'The Coca-Cola Company (NYSE)', group: 'Cổ phiếu & ETF', tags: 'coca cola ko' },
    { symbol: 'JPM', desc: 'JPMorgan Chase & Co. (NYSE)', group: 'Cổ phiếu & ETF', tags: 'jpmorgan jpm bank' },
    { symbol: 'V', desc: 'Visa Inc. (NYSE)', group: 'Cổ phiếu & ETF', tags: 'visa v thanh toan' },
    { symbol: 'MA', desc: 'Mastercard Incorporated (NYSE)', group: 'Cổ phiếu & ETF', tags: 'mastercard ma' },
    { symbol: 'UBER', desc: 'Uber Technologies, Inc. (NYSE)', group: 'Cổ phiếu & ETF', tags: 'uber' },
    { symbol: 'SHOP', desc: 'Shopify Inc. (NYSE)', group: 'Cổ phiếu & ETF', tags: 'shopify shop' },
    { symbol: 'VFS', desc: 'VinFast Auto Ltd. (NASDAQ)', group: 'Cổ phiếu & ETF', tags: 'vinfast vfs viet nam xe dien' }
  ];

  function searchCatalog(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return SYMBOL_CATALOG.slice(0, 16);
    const scored = [];
    for (const item of SYMBOL_CATALOG) {
      const sym = item.symbol.toLowerCase();
      const desc = item.desc.toLowerCase();
      const tags = item.tags.toLowerCase();
      let score = 0;
      if (sym === q) score = 100;
      else if (sym.startsWith(q)) score = 80;
      else if (desc.startsWith(q)) score = 60;
      else if (sym.includes(q)) score = 45;
      else if (desc.includes(q) || tags.includes(q)) score = 25;
      if (score > 0) scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score || a.item.symbol.localeCompare(b.item.symbol));
    return scored.slice(0, 24).map(x => x.item);
  }

  function stripDiacriticsLower(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function validateStrongPassword(password, name = '', email = '') {
    const pwd = String(password || '');
    if (pwd.length < 6) return { ok: false, score: 1, label: 'Quá ngắn', error: 'Mật khẩu tối thiểu 6 ký tự.' };
    const low = pwd.toLowerCase();
    const weakSet = new Set([
      '123456','1234567','12345678','123456789','1234567890','654321','000000','111111','222222',
      '333333','444444','555555','666666','777777','888888','999999','abcdef','abc123','qwerty',
      'qwerty123','password','pass123','admin123','112233','121212','123123','012345'
    ]);
    if (weakSet.has(low)) return { ok: false, score: 1, label: 'Quá dễ đoán', error: 'Tránh mật khẩu phổ biến như 123456, 000000, qwerty...' };
    if (/^(.)\1+$/.test(pwd)) return { ok: false, score: 1, label: 'Quá yếu', error: 'Không được lặp lại cùng một ký tự (VD: 000000, aaaaaa).' };
    let isAsc = true, isDesc = true;
    for (let i = 1; i < low.length; i++) {
      if (low.charCodeAt(i) !== low.charCodeAt(i - 1) + 1) isAsc = false;
      if (low.charCodeAt(i) !== low.charCodeAt(i - 1) - 1) isDesc = false;
    }
    if (isAsc || isDesc) return { ok: false, score: 1, label: 'Quá yếu', error: 'Không dùng dãy ký tự liên tiếp (VD: 123456, abcdef).' };

    const normPwd = stripDiacriticsLower(pwd);
    const tokens = String(name || '').split(/\s+/).map(stripDiacriticsLower).filter(t => t.length >= 2);
    const emailLocal = stripDiacriticsLower(String(email || '').split('@')[0] || '');
    const fullName = stripDiacriticsLower(name);
    for (const pw of [...new Set([...tokens, fullName, emailLocal].filter(x => x.length >= 3))]) {
      if (normPwd === pw || new RegExp(`^${pw}\d{1,6}$`).test(normPwd) || new RegExp(`^\d{1,6}${pw}$`).test(normPwd)) {
        return { ok: false, score: 1, label: 'Dễ đoán theo tên', error: 'Tránh đặt mật khẩu kiểu Tên1234 hoặc Email + số đơn giản.' };
      }
    }

    let score = 2;
    if (pwd.length >= 8) score++;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
    if (/\d/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score++;
    return {
      ok: true,
      score: Math.min(4, score),
      label: score >= 4 ? 'Rất mạnh' : score === 3 ? 'Mạnh' : 'Đạt chuẩn',
      error: ''
    };
  }

  // --------------------------------------------------------------------------
  // 3. FULL DYNAMIC COMPARISON MATRIX (SHARED BY PRICING MODAL & ADMIN PANEL)
  // --------------------------------------------------------------------------
  const COMPARISON_ROWS = [
    // Primary Highlights (Always shown first)
    { key: 'charts_per_tab', label: 'Các biểu đồ trên mỗi tab', type: 'value', defaultFree: '1', section: 'primary', tip: 'Số biểu đồ hiển thị song song cùng lúc trong một không gian làm việc.' },
    { key: 'max_indicators', label: 'Chỉ báo trên mỗi biểu đồ', type: 'value', defaultFree: '3', section: 'primary', tip: 'Tổng số chỉ báo Web Worker / Pine Script gắn cùng lúc trên biểu đồ.' },
    { key: 'historical_bars', label: 'Thanh lịch sử', type: 'value', defaultFree: '5K', section: 'primary', tip: 'Độ sâu dữ liệu nến lịch sử có thể tải và phân tích trực tuyến (kèm nhập CSV MT5).' },
    { key: 'parallel_connections', label: 'Kết nối biểu đồ song song', type: 'value', defaultFree: '2', section: 'primary', tip: 'Số kết nối dữ liệu thời gian thực mở song song trên nhiều thiết bị.' },
    { key: 'max_alerts', label: 'Cảnh báo giá', type: 'value', defaultFree: '5', section: 'primary', tip: 'Số lượng cảnh báo giá chủ động chạy đồng thời.' },
    { key: 'technical_alerts', label: 'Cảnh báo kỹ thuật', type: 'value', defaultFree: '0', section: 'primary', tip: 'Cảnh báo theo điều kiện chỉ báo, cấu trúc SMC và AI Sentinel.' },
    { key: 'watchlist_alerts', label: 'Cảnh báo của danh sách theo dõi', type: 'value', defaultFree: '0', section: 'primary', tip: 'Quét tự động toàn bộ mã trong danh sách theo dõi.' },
    { key: 'daily_ai_limit', label: 'Lượt Quant AI mỗi ngày', type: 'value', defaultFree: '10', section: 'primary', tip: 'Số lượt hỏi phân tích biểu đồ, tạo chỉ báo và phân tích tin tức mỗi ngày.' },
    { key: 'allow_ai', label: 'Trợ lý Quant AI Copilot', type: 'bool', defaultFree: true, section: 'primary', tip: 'Đọc trực tiếp cấu trúc nến đang mở, phân tích đa khung & đề xuất RR.' },
    { key: 'allow_ai_indicator_gen', label: 'AI tự viết Chỉ báo lên Chart', type: 'bool', defaultFree: true, section: 'primary', tip: 'Sinh mã chỉ báo tự động & gắn trực tiếp lên biểu đồ kèm cửa sổ Inputs/Style.' },
    { key: 'allow_sentinel', label: 'AI Sentinel theo dõi liên tục', type: 'bool', defaultFree: false, section: 'primary', tip: 'Giám sát chart liên tục theo phương pháp bạn huấn luyện (Elliott/ICT/SMC).' },
    { key: 'allow_replay', label: 'Chế độ phát lại thanh (Bar Replay)', type: 'bool', defaultFree: true, section: 'primary', tip: 'Tua từng nến lịch sử kết hợp Paper Trading tính Lot theo % Risk.' },

    // Extended TradingView-grade Features (Expandable via "Hiển thị tất cả tính năng")
    { key: 'allow_training_profiles', label: 'Huấn luyện AI riêng (RAG Tài liệu)', type: 'bool', defaultFree: true, section: 'extended', tip: 'Nạp file .txt/.md phương pháp riêng để AI phân tích chuẩn hệ thống của bạn.' },
    { key: 'allow_nfp_analyzer', label: 'Phân tích Tin mạnh (NFP/CPI/FOMC)', type: 'bool', defaultFree: false, section: 'extended', tip: 'Thống kê hành vi 1-4h & 15 phút trước tin, đo xác suất quét 2 đầu whipsaw.' },
    { key: 'allow_pinescript', label: 'Kho Pine Script & Chuyển đổi JS', type: 'bool', defaultFree: true, section: 'extended', tip: 'Nạp file .pine, lưu kho cá nhân và chạy siêu mượt trong Web Worker.' },
    { key: 'allow_telegram_alerts', label: 'Cảnh báo Telegram Bot tự động', type: 'bool', defaultFree: false, section: 'extended', tip: 'Đẩy tức thì tín hiệu giá và phân tích Sentinel về Telegram cá nhân.' },
    { key: 'no_ads', label: 'Không có quảng cáo', type: 'bool', defaultFree: false, section: 'extended', tip: 'Trải nghiệm giao dịch sạch sẽ không bị gián đoạn.' },
    { key: 'volume_profile', label: 'Volume Profile', type: 'bool', defaultFree: false, section: 'extended', tip: 'Phân bố khối lượng theo mức giá (POC, VAH, VAL).' },
    { key: 'custom_timeframes', label: 'Khung thời gian biểu đồ tùy chỉnh', type: 'bool', defaultFree: false, section: 'extended', tip: 'Tạo các khung tùy biến như 2m, 6m, 45m, 2h, 6h.' },
    { key: 'second_intervals', label: 'Khoảng thời gian theo giây đặt trước', type: 'bool', defaultFree: false, section: 'extended', tip: 'Theo dõi nến 1s, 5s, 15s, 30s cho Scalping.' },
    { key: 'custom_second_intervals', label: 'Tùy chỉnh khoảng thời gian theo giây', type: 'bool', defaultFree: false, section: 'extended', tip: 'Đặt bất kỳ bước giây nào theo chiến lược cá nhân.' },
    { key: 'range_bars', label: 'Khoảng cách thanh tùy chỉnh (Range Bars)', type: 'bool', defaultFree: false, section: 'extended', tip: 'Lọc nhiễu thời gian, chỉ đóng nến khi giá đi đủ biên độ.' },
    { key: 'multiple_watchlists', label: 'Nhiều danh sách theo dõi', type: 'value', defaultFree: '1', section: 'extended', tip: 'Tạo nhiều nhóm danh sách tách biệt cho Vàng, Forex, Crypto, Chỉ số.' },
    { key: 'saved_layouts', label: 'Số lượng bố cục biểu đồ đã lưu', type: 'value', defaultFree: '1', section: 'extended', tip: 'Lưu và đồng bộ nhiều bố cục chart khác nhau lên Cloudflare D1.' },
    { key: 'data_export', label: 'Xuất dữ liệu biểu đồ', type: 'bool', defaultFree: false, section: 'extended', tip: 'Xuất dữ liệu OHLCV và chỉ báo ra CSV/JSON.' },
    { key: 'non_standard_charts', label: 'Biểu đồ Renko, Kagi, P&F & Line Break', type: 'bool', defaultFree: false, section: 'extended', tip: 'Các dạng biểu đồ lọc nhiễu theo hành động giá.' },
    { key: 'formula_charts', label: 'Biểu đồ dựa trên công thức tùy chỉnh', type: 'bool', defaultFree: false, section: 'extended', tip: 'Tạo spread giữa các cặp tài sản như XAUUSD/DXY.' },
    { key: 'multi_condition_alerts', label: 'Cảnh báo đa điều kiện', type: 'bool', defaultFree: false, section: 'extended', tip: 'Kết hợp đồng thời nhiều điều kiện giá và chỉ báo.' },
    { key: 'time_price_opportunity', label: 'Cơ hội giá theo thời gian (TPO)', type: 'bool', defaultFree: false, section: 'extended', tip: 'Biểu đồ Market Profile theo từng khung phiên.' },
    { key: 'volume_footprint', label: 'Dấu chân Khối lượng (Footprint)', type: 'bool', defaultFree: false, section: 'extended', tip: 'Theo dõi độ mất cân bằng mua/bán ngay trong thân nến.' },
    { key: 'volume_candles', label: 'Nến Khối lượng', type: 'bool', defaultFree: false, section: 'extended', tip: 'Thể hiện trực quan khối lượng khớp theo độ rộng thân nến.' },
    { key: 'auto_chart_patterns', label: 'Mô hình Biểu đồ Tự động', type: 'bool', defaultFree: false, section: 'extended', tip: 'Tự động phát hiện cấu trúc BOS/CHoCH, mô hình giá và vùng thanh khoản.' },
    { key: 'unlimited_alerts', label: 'Cảnh báo không hết hạn', type: 'bool', defaultFree: false, section: 'extended', tip: 'Cảnh báo duy trì hoạt động liên tục không tự tắt sau 30 ngày.' },
    { key: 'invite_only_scripts', label: 'Xuất bản tập lệnh chỉ định (Invite-only)', type: 'bool', defaultFree: false, section: 'extended', tip: 'Chia sẻ chỉ báo nội bộ có kiểm soát truy cập.' },
    { key: 'tick_intervals', label: 'Khoảng thời gian dựa trên Tick', type: 'bool', defaultFree: false, section: 'extended', tip: 'Đóng nến theo số lần nhảy giá (100T, 500T, 1000T).' },
    { key: 'pro_market_data', label: 'Dữ liệu thị trường chuyên nghiệp', type: 'bool', defaultFree: false, section: 'extended', tip: 'Ưu tiên kết nối nguồn dữ liệu độ trễ thấp.' },
    { key: 'priority_support', label: 'Hỗ trợ ưu tiên hàng đầu', type: 'bool', defaultFree: false, section: 'extended', tip: 'Hỗ trợ kỹ thuật và chuyển đổi chỉ báo ưu tiên trực tiếp từ đội ngũ Kinetix.' }
  ];

  // --------------------------------------------------------------------------
  // 4. LONG-FORM LEGAL DOCUMENTS (TERMS, PRIVACY, COOKIE, GENERAL RULES)
  // --------------------------------------------------------------------------
  function getLegalDocHtml(docType = 'terms') {
    const appName = window.KinetixApp?.getPublicConfig()?.app_name || 'Kinetix Terminal';
    const updatedDate = '28/11/2026';

    if (docType === 'privacy') {
      return `
        <div class="legal-doc selectable">
          <div class="legal-meta">Cập nhật lần cuối: ${updatedDate} · Áp dụng cho Web PWA & Ứng dụng di động ${appName}</div>
          <h2>Chính sách về Quyền riêng tư</h2>
          <p>${appName} tôn trọng tuyệt đối quyền riêng tư và quyền kiểm soát dữ liệu của người dùng. Chính sách này giải thích rõ những dữ liệu nào được thu thập, cách dữ liệu được bảo vệ trên hạ tầng đám mây và lưu trữ cục bộ (IndexedDB), cũng như các quyền hợp pháp của bạn.</p>

          <h3>1. Thông tin chúng tôi thu thập</h3>
          <ul>
            <li><strong>Thông tin tài khoản:</strong> Địa chỉ email, tên hiển thị, ảnh đại diện (nếu đăng nhập bằng Google OAuth 2.0) và mã định danh thiết bị ẩn danh nhằm thực thi giới hạn thiết bị đăng nhập theo gói dịch vụ.</li>
            <li><strong>Dữ liệu giao dịch cá nhân hóa:</strong> Danh sách theo dõi (Watchlist), nét vẽ kỹ thuật trên biểu đồ, cảnh báo giá, nhật ký giao dịch (Trade Journal), mã nguồn Pine Script bạn tải lên và hồ sơ huấn luyện AI (Training Profiles/RAG).</li>
            <li><strong>Dữ liệu lưu cục bộ trên thiết bị của bạn:</strong> Lịch sử nến M1/M5 bạn nhập từ tệp CSV MetaTrader 5 và bộ nhớ đệm hiển thị nhanh được lưu trực tiếp trong IndexedDB của trình duyệt/thiết bị và không tự động tải lên máy chủ nếu bạn không kích hoạt đồng bộ.</li>
            <li><strong>Nhật ký an ninh hệ thống:</strong> Hệ thống tường lửa bảo mật ghi nhận các yêu cầu bất thường có dấu hiệu cố ý can thiệp quyền quản trị, thao túng số dư ví hoặc trích xuất khóa API nội bộ nhằm bảo vệ an toàn chung cho nền tảng.</li>
          </ul>

          <h3>2. Mục đích sử dụng thông tin</h3>
          <ul>
            <li>Cung cấp, duy trì và đồng bộ hóa không gian biểu đồ đa thiết bị (Điện thoại, iPad, Máy tính).</li>
            <li>Xác thực đăng nhập an toàn (PBKDF2-SHA256, JWT có kiểm soát phiên mật khẩu, Google OAuth 2.0).</li>
            <li>Xử lý đơn hàng Thanh toán tự động 24/24, lưu lịch sử giao dịch ví và kích hoạt gói dịch vụ đúng thứ hạng chống hạ cấp ngược.</li>
            <li>Gửi email đặt lại mật khẩu (OTP 6 số & liên kết bảo mật) hoặc gửi cảnh báo giao dịch về Telegram Bot do chính bạn cấu hình.</li>
          </ul>

          <h3>3. Bảo mật dữ liệu & Quyền lưu trữ</h3>
          <p>Mật khẩu được băm một chiều bằng thuật toán PBKDF2-SHA256 kết hợp muối ngẫu nhiên riêng cho từng tài khoản. Mọi kết nối giữa ứng dụng và máy chủ đều đi qua giao thức mã hóa HTTPS/TLS. Chúng tôi không bao giờ bán, cho thuê hoặc chia sẻ danh sách email, chiến lược giao dịch hay tệp tài liệu huấn luyện của bạn cho bất kỳ bên thứ ba nào.</p>

          <h3>4. Dịch vụ bên thứ ba & Xử lý AI</h3>
          <p>Khi bạn chủ động gửi câu hỏi cho Quant AI hoặc bật AI Sentinel, ngữ cảnh biểu đồ và trích đoạn câu hỏi cần thiết sẽ được chuyển tiếp qua máy chủ trung gian tới nhà cung cấp mô hình AI tương ứng (OpenAI, Google Gemini, Anthropic...) để tạo phản hồi. Bạn có toàn quyền xóa lịch sử hội thoại hoặc tắt hồ sơ huấn luyện bất cứ lúc nào.</p>

          <h3>5. Quyền kiểm soát & Xóa tài khoản</h3>
          <p>Bạn có quyền xem, chỉnh sửa tên hiển thị, đổi mật khẩu, gỡ liên kết Google (sau khi đã thiết lập mật khẩu đăng nhập) hoặc yêu cầu <strong>Xóa vĩnh viễn tài khoản</strong> trực tiếp trong mục <em>Cài đặt → Xóa tài khoản</em>. Toàn bộ nét vẽ, nhật ký, cảnh báo và lịch sử trò chuyện liên kết với tài khoản sẽ bị xóa sạch khỏi cơ sở dữ liệu ngay lập tức.</p>
        </div>`;
    }

    if (docType === 'cookie') {
      return `
        <div class="legal-doc selectable">
          <div class="legal-meta">Cập nhật lần cuối: ${updatedDate} · ${appName}</div>
          <h2>Chính sách về Cookie & Bộ nhớ Cục bộ</h2>
          <p>${appName} sử dụng cơ chế lưu trữ hiện đại (<code>localStorage</code>, <code>IndexedDB</code> và <code>Service Worker Cache</code>) nhằm đảm bảo biểu đồ mở dưới 200ms ngay cả khi kết nối mạng yếu.</p>
          <h3>1. Lưu trữ thiết yếu (Bắt buộc)</h3>
          <p>Lưu phiên đăng nhập JWT, mã nhận diện thiết bị, cấu hình giao diện tối OLED, trạng thái bật/tắt logo và bộ công cụ vẽ yêu thích.</p>
          <h3>2. Bộ nhớ đệm hiệu suất & Ngoại tuyến</h3>
          <p>Service Worker lưu tệp lõi giao diện theo chiến lược Network-First giúp ứng dụng PWA và Android APK phản hồi tức thì. IndexedDB lưu trữ nến lịch sử và file CSV MT5 của riêng bạn trên máy.</p>
          <h3>3. Quản lý & Xóa bộ nhớ</h3>
          <p>Bạn có thể xóa toàn bộ dữ liệu cục bộ bất kỳ lúc nào thông qua cài đặt trình duyệt hoặc đăng xuất khỏi tài khoản.</p>
        </div>`;
    }

    if (docType === 'rules') {
      return `
        <div class="legal-doc selectable">
          <div class="legal-meta">Cập nhật lần cuối: ${updatedDate} · ${appName}</div>
          <h2>Quy Tắc Chung & Cộng Đồng Pine Script</h2>
          <ul>
            <li><strong>Tôn trọng an toàn hệ thống:</strong> Nghiêm cấm mọi hành vi sử dụng câu lệnh AI để dò tìm khóa API, leo thang đặc quyền, thao túng số dư ví hoặc chèn mã độc đánh cắp phiên đăng nhập vào chỉ báo. Tài khoản vi phạm sẽ bị tường lửa tự động ghi nhận và có thể bị khóa vĩnh viễn.</li>
            <li><strong>Chia sẻ Pine Script minh bạch:</strong> Không đăng tải mã nguồn có bản quyền trái phép, không chứa đường dẫn lừa đảo hoặc cam kết lợi nhuận ảo. Các kịch bản cộng đồng phải tuân thủ quy trình kiểm duyệt của Quản trị viên.</li>
            <li><strong>Không lạm dụng tài nguyên:</strong> Không sử dụng công cụ tự động gửi yêu cầu ồ ạt (spam/DDoS) gây ảnh hưởng đến tốc độ chung của cộng đồng.</li>
          </ul>
        </div>`;
    }

    // Default: Comprehensive Terms of Service
    return `
      <div class="legal-doc selectable">
        <div class="legal-meta">Hiệu lực từ: ${updatedDate} · Phiên bản 3.0 · ${appName}</div>
        <h2>Điều khoản Sử dụng Dịch vụ</h2>
        <p>Chào mừng bạn đến với <strong>${appName}</strong>. Bằng việc truy cập trang web, cài đặt ứng dụng PWA/Android APK, đăng ký tài khoản hoặc nhấn nút "Tiếp tục với Google", bạn xác nhận đã đọc, hiểu và đồng ý bị ràng buộc bởi toàn bộ các điều khoản dưới đây.</p>

        <h3>1. Phạm vi Dịch vụ & Bản chất Công cụ</h3>
        <p>${appName} cung cấp nền tảng phân tích biểu đồ kỹ thuật đa khung thời gian, trình chạy chỉ báo cục bộ trên Web Worker, công cụ mô phỏng Bar Replay, Paper Trading, bộ tổng hợp tin tức thị trường, phân tích sự kiện kinh tế vĩ mô (NFP/CPI/FOMC) và trợ lý phân tích Quant AI. Hệ thống là <strong>công cụ hỗ trợ nghiên cứu và trực quan hóa dữ liệu</strong>, không phải sàn môi giới tài chính, không giữ tiền ký quỹ đầu tư và không thực hiện khớp lệnh tiền thật thay cho người dùng.</p>

        <h3>2. Tuyên bố Miễn trừ Trách nhiệm Tài chính (Rất quan trọng)</h3>
        <ul>
          <li>Mọi phân tích từ Quant AI, AI Sentinel, Đồng hồ Kỹ thuật, chỉ báo Pine Script hay thống kê lịch sử NFP chỉ mang tính chất <strong>tham khảo kỹ thuật và giáo dục</strong>, tuyệt đối không cấu thành lời khuyên đầu tư, khuyến nghị mua/bán hay cam kết lợi nhuận.</li>
          <li>Giao dịch thị trường tài chính (Vàng XAUUSD, Ngoại hối Forex, Tiền điện tử Crypto, Chỉ số tương lai NASDAQ/SP500) tiềm ẩn rủi ro mất vốn rất cao. Bạn hoàn toàn tự chịu trách nhiệm trước mọi quyết định giao dịch thực tế của mình.</li>
          <li>Dữ liệu giá hiển thị có thể có độ trễ nhất định tùy theo nguồn cung cấp dữ liệu miễn phí/bên thứ ba và không thay thế báo giá khớp lệnh trực tiếp tại sàn giao dịch của bạn.</li>
        </ul>

        <h3>3. Tài khoản Người dùng & Bảo mật</h3>
        <ul>
          <li>Bạn chịu trách nhiệm bảo mật thông tin đăng nhập, mật khẩu và các thiết bị đã cấp quyền truy cập. Không chia sẻ tài khoản vượt quá số lượng thiết bị cho phép của gói dịch vụ.</li>
          <li>Khi đăng nhập bằng Google OAuth 2.0, bạn có thể sử dụng ngay tài khoản mà không cần mật khẩu riêng; để gỡ liên kết Google, bạn cần thiết lập mật khẩu đăng nhập mới trước đó nhằm đảm bảo không bị mất quyền truy cập tài khoản.</li>
          <li>Quản trị viên có quyền tạm khóa quyền sử dụng AI hoặc khóa tài khoản nếu phát hiện hành vi tấn công tường lửa AI, cố ý gian lận thanh toán hoặc gây hại cho hạ tầng.</li>
        </ul>

        <h3>4. Chỉ báo Tự code, Pine Script & Môi trường Sandbox</h3>
        <p>Mọi mã nguồn chỉ báo do bạn tải lên hoặc do Quant AI sinh ra đều được thực thi trong môi trường Web Worker cô lập (khóa quyền truy cập mạng, DOM và phiên đăng nhập) kèm cơ chế tự ngắt an toàn nếu vượt quá giới hạn thời gian xử lý. Bạn giữ nguyên quyền sở hữu trí tuệ đối với mã nguồn và tài liệu phương pháp giao dịch (RAG) do chính bạn tạo ra.</p>

        <h3>5. Thanh toán tự động 24/24, Gói Dịch vụ & Cơ chế Chống Hạ cấp Ngược</h3>
        <ul>
          <li>Các gói nâng cấp và bảng quyền lợi chi tiết được quản trị viên thiết lập linh hoạt và công khai minh bạch trước khi bạn xác nhận thanh toán.</li>
          <li>Đơn hàng Thanh toán tự động 24/24 được khóa giá khuyến mãi trong thời gian quy định (mặc định 15 phút). Sau khi chuyển khoản đúng số tiền và đúng mã nội dung, hệ thống tự động đối soát và kích hoạt tức thì 24/24 trong 3–5 giây.</li>
          <li><strong>Bảo vệ quyền lợi gói cao (Anti-Downgrade):</strong> Nếu bạn đang sử dụng gói có thứ hạng cao hơn còn hạn và mua thêm gói thấp hơn, hệ thống sẽ không hạ cấp gói hiện tại mà tự động xếp gói mới vào hàng chờ để kích hoạt nối tiếp ngay khi gói cao hết hạn.</li>
          <li>Số dư ví nạp vào dùng để gia hạn/mua gói dịch vụ trên nền tảng và không quy đổi ngược thành tiền mặt, trừ trường hợp lỗi kỹ thuật kép được Quản trị viên xác minh.</li>
        </ul>

        <h3>6. Thay đổi Điều khoản & Liên hệ</h3>
        <p>Chúng tôi có thể cập nhật Điều khoản này để phù hợp với các tính năng mới và quy định hiện hành. Thông báo thay đổi quan trọng sẽ được hiển thị trong mục Hộp thư đến của ứng dụng. Mọi thắc mắc hoặc yêu cầu hỗ trợ vui lòng gửi qua mục <em>Trung tâm Trợ giúp</em> trong ứng dụng.</p>
      </div>`;
  }

  // --------------------------------------------------------------------------
  // 5. SAFE RICH MARKDOWN RENDERER (FOR QUANT AI MESSAGES)
  // --------------------------------------------------------------------------
  function renderMarkdown(rawText) {
    const esc = window.KinetixStorage.escapeHtml(rawText || '');
    // Extract fenced code blocks first
    const codeBlocks = [];
    let text = esc.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      const cid = 'cb_' + Math.random().toString(36).slice(2, 9);
      window._kinetixCodeSnippets = window._kinetixCodeSnippets || {};
      window._kinetixCodeSnippets[cid] = code.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      codeBlocks.push(`
        <div class="ai-code-block">
          <div class="ai-code-head">
            <span class="mono">${lang || 'code'}</span>
            <button class="btn btn-sm btn-ghost" onclick="window.KinetixUI.copyCodeBlock('${cid}')">Sao chép</button>
          </div>
          <pre class="mono selectable"><code>${code}</code></pre>
        </div>`);
      return `@@CODEBLOCK_${idx}@@`;
    });

    // Headings, bold, inline code, bullet lists
    text = text
      .replace(/^###\s+(.+)$/gm, '<div class="ai-md-h3">$1</div>')
      .replace(/^##\s+(.+)$/gm, '<div class="ai-md-h2">$1</div>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`\n]+)`/g, '<code class="ai-inline-code">$1</code>')
      .replace(/^[-*]\s+(.+)$/gm, '<div class="ai-md-li">• $1</div>')
      .replace(/\n/g, '<br>');

    for (let i = 0; i < codeBlocks.length; i++) {
      text = text.replace(`@@CODEBLOCK_${i}@@`, codeBlocks[i]);
    }
    return text;
  }

  function copyCodeBlock(cid) {
    const txt = window._kinetixCodeSnippets?.[cid] || '';
    if (!txt) return;
    navigator.clipboard?.writeText(txt).then(() => {
      if (window.KinetixApp) window.KinetixApp.toast('Đã sao chép đoạn mã!');
    }).catch(() => {});
  }

  return {
    getAssetLogoHtml,
    searchCatalog,
    COMPARISON_ROWS,
    getLegalDocHtml,
    renderMarkdown,
    copyCodeBlock,
    validateStrongPassword
  };
})();
