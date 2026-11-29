/**
 * Kinetix Bar Replay + Paper Trading (% Risk Lot Calculator) + Trade Journal Snapshot
 */
window.KinetixReplay = (function () {
  let replayActive = false;
  let replayIndex = 0;
  let playTimer = null;
  let speedMs = 900;

  let paperBalance = Number(localStorage.getItem('kinetix_paper_balance') || 10000);
  let paperPositions = [];

  function toggleReplayDock() {
    if (window.KinetixApp && !window.KinetixApp.getFeature('allow_replay', true)) {
      window.KinetixApp.toast('Gói hiện tại chưa mở chế độ Bar Replay.');
      return;
    }
    const dock = document.getElementById('replay-dock');
    const btn = document.getElementById('btn-replay-toggle');
    if (!dock) return;
    const willOpen = !dock.classList.contains('open');
    dock.classList.toggle('open', willOpen);
    if (btn) btn.classList.toggle('active', willOpen);
    if (!willOpen) exitReplay();
  }

  function cutAtStart() {
    const all = window.KinetixChart.getAllCandles();
    if (all.length < 40) return;
    replayActive = true;
    replayIndex = Math.max(30, Math.floor(all.length * 0.65));
    window.KinetixChart.renderMainData(all.slice(0, replayIndex));
    updateReplayLabel();
    window.KinetixApp.toast('Đã cắt biểu đồ tại 65% lịch sử. Bấm Phát hoặc +1 Nến.');
  }

  function stepForward() {
    if (!replayActive) cutAtStart();
    const all = window.KinetixChart.getAllCandles();
    if (replayIndex >= all.length) {
      pause();
      window.KinetixApp.toast('Đã phát hết toàn bộ nến lịch sử.');
      return;
    }
    replayIndex++;
    const slice = all.slice(0, replayIndex);
    window.KinetixChart.renderMainData(slice);
    onLivePrice(slice[slice.length - 1].close);
    updateReplayLabel();
  }

  function togglePlay() {
    if (playTimer) {
      pause();
    } else {
      if (!replayActive) cutAtStart();
      playTimer = setInterval(stepForward, speedMs);
      const btn = document.getElementById('btn-replay-play');
      if (btn) btn.textContent = 'Tạm dừng';
    }
  }

  function pause() {
    if (playTimer) clearInterval(playTimer);
    playTimer = null;
    const btn = document.getElementById('btn-replay-play');
    if (btn) btn.textContent = 'Phát';
  }

  function setSpeed(ms) {
    speedMs = Number(ms) || 900;
    if (playTimer) {
      pause();
      togglePlay();
    }
  }

  function exitReplay() {
    pause();
    replayActive = false;
    window.KinetixChart.renderMainData(window.KinetixChart.getAllCandles());
    const lbl = document.getElementById('replay-progress-label');
    if (lbl) lbl.textContent = 'Replay tắt';
  }

  function updateReplayLabel() {
    const all = window.KinetixChart.getAllCandles();
    const lbl = document.getElementById('replay-progress-label');
    if (lbl) lbl.textContent = `Nến ${replayIndex} / ${all.length}`;
  }

  function togglePaperDock() {
    if (window.KinetixApp && !window.KinetixApp.getFeature('allow_paper_trading', true)) {
      window.KinetixApp.toast('Gói hiện tại chưa mở chế độ Paper Trading.');
      return;
    }
    const dock = document.getElementById('paper-dock');
    const btn = document.getElementById('btn-trade-paper-toggle');
    if (!dock) return;
    const open = !dock.classList.contains('open');
    dock.classList.toggle('open', open);
    if (btn) btn.classList.toggle('active', open);
    updatePaperDisplay();
  }

  function placePaperOrder(direction) {
    const candles = window.KinetixChart.getVisibleCandles();
    if (!candles.length) return;
    const price = candles[candles.length - 1].close;
    const riskPct = Math.max(0.1, parseFloat(document.getElementById('paper-risk-pct')?.value || '1'));
    const slPts = Math.max(0.1, parseFloat(document.getElementById('paper-sl-pts')?.value || '5'));
    const riskUsd = paperBalance * (riskPct / 100);
    const qty = riskUsd / slPts;
    const sl = direction === 'LONG' ? price - slPts : price + slPts;
    const tp = direction === 'LONG' ? price + slPts * 2 : price - slPts * 2;
    paperPositions.push({
      id: 'pos_' + Date.now().toString(36),
      symbol: window.KinetixChart.getSymbol(),
      direction, entry: price, sl, tp, qty, riskUsd
    });
    updatePaperDisplay(price);
    window.KinetixApp.toast(`Đã vào Paper ${direction} @ ${price.toFixed(2)} (Risk ${riskPct}% = $${riskUsd.toFixed(0)})`);
  }

  function calcUnrealizedPnl(price) {
    return paperPositions.reduce((sum, p) => {
      const diff = p.direction === 'LONG' ? (price - p.entry) : (p.entry - price);
      return sum + diff * p.qty;
    }, 0);
  }

  function onLivePrice(price) {
    if (!paperPositions.length) return;
    updatePaperDisplay(price);
  }

  function closeAllPaper() {
    const candles = window.KinetixChart.getVisibleCandles();
    const price = candles.length ? candles[candles.length - 1].close : 0;
    const pnl = calcUnrealizedPnl(price);
    paperBalance += pnl;
    localStorage.setItem('kinetix_paper_balance', String(paperBalance.toFixed(2)));
    paperPositions = [];
    updatePaperDisplay(price);
    window.KinetixApp.toast(`Đã chốt toàn bộ lệnh Paper. PnL: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`);
  }

  function updatePaperDisplay(overridePrice) {
    const el = document.getElementById('paper-pnl-display');
    if (!el) return;
    const candles = window.KinetixChart.getVisibleCandles();
    const price = overridePrice ?? (candles.length ? candles[candles.length - 1].close : 0);
    const pnl = calcUnrealizedPnl(price);
    const col = pnl >= 0 ? 'var(--bull)' : 'var(--bear)';
    el.innerHTML = `Vốn ảo: $${paperBalance.toFixed(2)} | Lệnh: ${paperPositions.length} | <span style="color:${col}">PnL: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}</span>`;
  }

  async function snapshotToJournal() {
    const snap = window.KinetixChart.takeSnapshotDataUrl();
    const sym = window.KinetixChart.getSymbol();
    const tf = window.KinetixChart.getTf();
    const dlg = await window.KinetixApp.showDialog({
      title: `Lưu Nhật ký Trade (${sym} · ${tf})`,
      message: 'Ghi chú kịch bản, lý do vào lệnh và tâm lý giao dịch:',
      inputDefault: 'Setup cấu trúc + thanh khoản',
      confirmText: 'Lưu Nhật ký'
    });
    if (!dlg || !dlg.confirmed || !dlg.value) return;
    const note = dlg.value;

    let mediaId = null;
    if (snap && window.KinetixStorage.getToken() && window.KinetixStorage.getApiBase()) {
      try {
        const up = await window.KinetixStorage.api('/api/media/upload', {
          method: 'POST',
          body: { purpose: 'journal', data_base64: snap, mime_type: 'image/webp', contrast_text: '#FFFFFF' }
        });
        mediaId = up.id;
      } catch (_) {}
      try {
        await window.KinetixStorage.api('/api/journal', {
          method: 'POST',
          body: { symbol: sym, timeframe: tf, direction: paperPositions[0]?.direction || 'NOTE', notes: note, snapshot_media_id: mediaId }
        });
        window.KinetixApp.toast('Đã chụp biểu đồ & lưu vào Nhật ký Trade trên Cloud.');
        return;
      } catch (_) {}
    }

    const localJournal = (await window.KinetixStorage.idbGet('kv', 'local_journal')) || [];
    localJournal.unshift({ id: 'lj_' + Date.now(), symbol: sym, timeframe: tf, notes: note, snapshot_local: snap, created_at: Date.now() });
    await window.KinetixStorage.idbSet('kv', 'local_journal', localJournal.slice(0, 50));
    window.KinetixApp.toast('Đã lưu ảnh chụp chart vào Nhật ký cục bộ.');
  }

  function confirmExitReplay() {
    const sym = window.KinetixChart.getSymbol();
    window.KinetixApp.openSheet('Xác nhận thoát Bar Replay', `
      <p style="font-size:14px;color:var(--text-secondary);margin:0 0 16px;">Bạn có muốn thoát chế độ Bar Replay dành cho <strong>${sym}</strong> không?</p>
      <div class="hub-grid-2">
        <button class="btn" onclick="window.KinetixApp.closeSheet()">KHÔNG</button>
        <button class="btn btn-primary" onclick="window.KinetixApp.closeSheet();window.KinetixReplay.toggleReplayDock()">CÓ</button>
      </div>
    `);
  }

  return {
    toggleReplayDock,
    confirmExitReplay,
    cutAtStart,
    stepForward,
    togglePlay,
    pause,
    setSpeed,
    exitReplay,
    togglePaperDock,
    placePaperOrder,
    closeAllPaper,
    onLivePrice,
    snapshotToJournal,
    isActive: () => replayActive
  };
})();
