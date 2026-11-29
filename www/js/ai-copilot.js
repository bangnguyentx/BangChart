/**
 * Kinetix Quant AI Copilot v4 (Vela Quant Minimalist UX from video_2.mp4 + Full App Capabilities)
 * - Centered Hero Welcome ("Hôm nay mình làm gì, [Tên]?") + Rotating Hint + Tab Autofill
 * - Left Sliding Drawer (Search, Recent Chats, Training Profiles RAG, AI Sentinel, "+ Đoạn chat mới")
 * - "+" Attachment Sheet (Thư viện ảnh, Chụp ảnh, Tệp RAG/Pine, Gợi ý)
 * - "Tất cả thao tác nhanh" Tabbed Sheet (Biểu đồ của tôi, Chỉ báo, Chiến lược, Sửa mã của tôi, NFP & Sentinel)
 * - Top-right "⋮" Settings Sheet (Knowledge Mode, Reasoning Effort, Fast, Backtest loop, Web Search)
 * - Preserves 100% of One-Shot Indicator Gen, AI Draw Bridge, Voice-to-Text, Training RAG & AI Sentinel
 */
window.KinetixAI = (function () {
  let activeConversationId = null;
  let selectedModelId = '';
  let selectedProfileId = '';
  let knowledgeMode = 'user_docs_plus_ai';
  let reasoningEffort = 'medium';
  let fastMode = false;
  let backtestLoop = false;
  let webSearchOn = true;
  let pendingMode = 'chat';
  let recognition = null;
  let isListening = false;
  let sentinelRules = [];
  let conversationsCache = [];
  let lastEvalBarTime = 0;
  let inChatStream = false;

  const ROTATING_HINTS = [
    'Chuyển sang thang logarit',
    'Tạo Supertrend đổi màu theo xu hướng',
    'Chuyển sang nến Heikin Ashi',
    'Tìm các mức giá liên tục phản ứng trên chart',
    'Phân tích cấu trúc BOS/CHoCH và vùng OB hiện tại'
  ];
  const TRY_LABELS = ['Biểu đồ của tôi', 'Chỉ báo', 'Chiến lược', 'Sửa mã của tôi'];
  let hintIdx = 0;
  let hintTimer = null;

  const QUICK_ACTION_TABS = {
    chart: {
      label: 'Biểu đồ của tôi',
      items: [
        'Giải thích các công cụ và chỉ báo đang mở trên biểu đồ của tôi',
        'Xem biểu đồ của tôi và gợi ý một chỉ báo phù hợp nhất để giao dịch',
        'Xem biểu đồ hiện tại và đề xuất kịch bản Long/Short kèm SL, TP1 (BE), TP2'
      ]
    },
    indicator: {
      label: 'Chỉ báo',
      items: [
        'Tạo chỉ báo SMC tự động vẽ cấu trúc BOS/CHoCH, mũi tên Entry và vùng OB có bảng Inputs/Style',
        'Tạo chỉ báo Supertrend đổi màu theo xu hướng gắn trực tiếp lên biểu đồ',
        'Tạo chỉ báo VWAP + Độ lệch chuẩn ±2σ để bắt điểm hồi quy'
      ]
    },
    strategy: {
      label: 'Chiến lược',
      items: [
        'Lập kế hoạch vào lệnh đa khung theo phương pháp Elliott / SMC với tỷ lệ RR tối thiểu 1:2',
        'Đánh giá rủi ro quét thanh khoản 2 đầu trước tin NFP / CPI / FOMC',
        'Kiểm tra điều kiện vô hiệu hóa setup (Invalidation) của xu hướng hiện tại'
      ]
    },
    code: {
      label: 'Sửa mã của tôi',
      items: [
        'Sửa lỗi trong script Pine Script / JS của tôi',
        'Kiểm tra script của tôi xem có bị repaint không và sửa mọi chỗ bị repaint',
        'Giải thích từng bước cách hoạt động của chỉ báo trong trình soạn thảo Pine Editor'
      ]
    }
  };

  const BUILTIN_METHODS = [
    'SMC (Smart Money Concepts)',
    'ICT (Killzone + Liquidity + FVG)',
    'Sóng Elliott (Impulse / Corrective)',
    'MSNR (Major Support & Resistance)',
    'Wyckoff (Accumulation / Distribution)',
    'Price Action thuần + Thanh khoản'
  ];

  const THINKING_LEVELS = [
    { id: 'off', label: 'Tức thì (Tắt)', desc: 'Phản hồi nhanh nhất, 0 token suy nghĩ', dot: '#8A93A6' },
    { id: 'low', label: 'Cân bằng', desc: 'Phân tích nhanh cấu trúc & RR', dot: '#60A5FA' },
    { id: 'medium', label: 'Sâu', desc: 'Suy luận đa khung + lọc nhiễu', dot: '#22D3EE' },
    { id: 'high', label: 'Tối đa', desc: 'Tư duy định lượng chuyên sâu nhất', dot: '#FBBF24' }
  ];

  function toggleThinkingPopover(ev) {
    if (ev) ev.stopPropagation();
    const pop = document.getElementById('ai-thinking-popover');
    if (!pop) return;
    const willOpen = pop.classList.contains('hidden');
    if (!willOpen) return pop.classList.add('hidden');
    pop.innerHTML = THINKING_LEVELS.map(lv => `
      <button class="thinking-opt ${reasoningEffort === lv.id ? 'active' : ''}" onclick="window.KinetixAI.selectThinkingLevel('${lv.id}')">
        <div>
          <div style="font-size:12.5px;font-weight:600;display:flex;align-items:center;gap:6px;">
            <span style="width:8px;height:8px;border-radius:50%;background:${lv.dot};display:inline-block;"></span>
            <span>${lv.label}</span>
          </div>
          <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${lv.desc}</div>
        </div>
        <span style="color:var(--promo-cyan);font-weight:700;">${reasoningEffort === lv.id ? '✓' : ''}</span>
      </button>
    `).join('');
    pop.classList.remove('hidden');
    setTimeout(() => {
      document.addEventListener('click', () => pop.classList.add('hidden'), { once: true });
    }, 10);
  }

  function selectThinkingLevel(lvl) {
    reasoningEffort = lvl;
    fastMode = (lvl === 'off');
    const btn = document.getElementById('btn-ai-thinking');
    const info = THINKING_LEVELS.find(x => x.id === lvl) || THINKING_LEVELS[2];
    if (btn) {
      btn.className = `thinking-circle-btn lvl-${lvl}`;
      btn.title = `Mức độ suy nghĩ: ${info.label}`;
    }
    document.getElementById('ai-thinking-popover')?.classList.add('hidden');
    window.KinetixStorage.triggerHaptic('selection');
    window.KinetixApp?.toast(`Mức độ suy nghĩ: ${info.label}`);
  }

  function init() {
    const inp = document.getElementById('ai-chat-input');
    if (inp) {
      window.KinetixStorage.attachTelexGuard(inp, () => sendMessage());
      inp.addEventListener('input', () => {
        if (inp.value === '/') openQuickActionsSheet();
      });
    }
    startHintRotation();
    refreshHeroGreeting();
    loadSentinelRules();
    loadRecentConversations();
  }

  function startHintRotation() {
    if (hintTimer) clearInterval(hintTimer);
    hintTimer = setInterval(() => {
      hintIdx = (hintIdx + 1) % ROTATING_HINTS.length;
      const inp = document.getElementById('ai-chat-input');
      if (inp && !inp.value) inp.placeholder = ROTATING_HINTS[hintIdx];
      const tr = document.getElementById('vq-try-rotator');
      if (tr) tr.textContent = TRY_LABELS[hintIdx % TRY_LABELS.length];
    }, 3400);
  }

  function acceptRotatingHint() {
    const inp = document.getElementById('ai-chat-input');
    if (!inp) return;
    inp.value = ROTATING_HINTS[hintIdx];
    inp.focus();
  }

  function refreshHeroGreeting() {
    const u = window.KinetixApp?.getCurrentUser?.();
    const rawName = u ? (u.name || u.email.split('@')[0]) : 'bạn';
    const firstWord = rawName.trim().split(/\s+/).slice(-1)[0] || 'bạn';
    const el = document.getElementById('vq-hero-greeting');
    if (el) el.textContent = `Hôm nay mình làm gì, ${firstWord}?`;
  }

  function setChatStreamMode(active) {
    inChatStream = active;
    const hero = document.getElementById('vq-hero-stage');
    const list = document.getElementById('ai-messages-list');
    const dock = document.getElementById('vq-bottom-composer-dock');
    const card = document.getElementById('vq-hero-composer-host');

    if (active) {
      hero?.classList.add('hidden');
      list?.classList.remove('hidden');
      dock?.classList.remove('hidden');
      if (card && dock && !dock.contains(card)) dock.appendChild(card);
    } else {
      list?.classList.add('hidden');
      dock?.classList.add('hidden');
      hero?.classList.remove('hidden');
      if (card && hero && !hero.contains(card)) {
        const tryBtn = hero.querySelector('.vq-try-pill');
        hero.insertBefore(card, tryBtn || null);
      }
      refreshHeroGreeting();
    }
  }

  async function loadRecentConversations() {
    if (!window.KinetixStorage.getToken() || !window.KinetixStorage.getApiBase()) return;
    try {
      const res = await window.KinetixStorage.api('/api/ai/conversations');
      conversationsCache = res.conversations || [];
      renderRecentCardOnHero();
      renderDrawerHistory('');
    } catch (_) {}
  }

  function renderRecentCardOnHero() {
    const slot = document.getElementById('vq-recent-card-slot');
    if (!slot) return;
    const latest = conversationsCache[0];
    if (!latest) {
      slot.innerHTML = '';
      return;
    }
    slot.innerHTML = `
      <div class="vq-recent-card" onclick="window.KinetixAI.loadConversation('${latest.id}')">
        <div style="min-width:0;">
          <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:2px;">Đoạn chat gần nhất của bạn</div>
          <div style="font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${window.KinetixStorage.escapeHtml(latest.title)}</div>
        </div>
        <span style="color:var(--text-muted);font-size:16px;">›</span>
      </div>`;
  }

  function openLeftDrawer() {
    document.getElementById('ai-drawer-backdrop')?.classList.add('open');
    document.getElementById('ai-left-drawer')?.classList.add('open');
    loadRecentConversations();
  }

  function closeLeftDrawer() {
    document.getElementById('ai-drawer-backdrop')?.classList.remove('open');
    document.getElementById('ai-left-drawer')?.classList.remove('open');
  }

  function renderDrawerHistory(q = '') {
    const host = document.getElementById('ai-drawer-history-list');
    if (!host) return;
    const low = q.trim().toLowerCase();
    const list = conversationsCache.filter(c => !low || (c.title || '').toLowerCase().includes(low));
    host.innerHTML = list.length ? list.map(c => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:9px 8px;border-radius:8px;cursor:pointer;background:${c.id === activeConversationId ? 'var(--bg-surface-2)' : 'transparent'};" onclick="window.KinetixAI.loadConversation('${c.id}');window.KinetixAI.closeLeftDrawer();">
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${window.KinetixStorage.escapeHtml(c.title)}</div>
          <div style="font-size:11px;color:var(--text-muted);">${window.KinetixStorage.escapeHtml(c.symbol || '')} · ${window.KinetixStorage.escapeHtml(c.timeframe || '')}</div>
        </div>
        <button class="btn btn-sm btn-ghost" onclick="event.stopPropagation();window.KinetixAI.deleteConversation('${c.id}')">✕</button>
      </div>
    `).join('') : '<div style="font-size:12.5px;color:var(--text-muted);padding:8px;">Chưa có lịch sử trò chuyện.</div>';
  }

  function openAttachSheet() {
    window.KinetixApp.openSheet('Thêm vào tin nhắn', `
      <div class="card" style="padding:4px 14px;">
        <div class="menu-list-row" onclick="window.KinetixApp.closeSheet();window.KinetixAI.attachChartSnapshot()">
          <div class="menu-list-left"><span>Chụp trạng thái Biểu đồ hiện tại</span></div><span>›</span>
        </div>
        <div class="menu-list-row" onclick="window.KinetixApp.closeSheet();window.KinetixAI.openTrainingProfilesSheet()">
          <div class="menu-list-left"><span>Tệp phương pháp & Hồ sơ Huấn luyện (RAG)</span></div><span>›</span>
        </div>
        <div class="menu-list-row" onclick="window.KinetixApp.closeSheet();window.KinetixApp.openPineEditorModal()">
          <div class="menu-list-left"><span>Mở Trình soạn thảo Pine Script</span></div><span>›</span>
        </div>
        <div class="menu-list-row" onclick="window.KinetixApp.closeSheet();window.KinetixAI.openQuickActionsSheet()">
          <div class="menu-list-left"><span>Gợi ý câu lệnh nhanh</span></div><span>›</span>
        </div>
      </div>
    `);
  }

  function attachChartSnapshot() {
    const sym = window.KinetixChart.getSymbol();
    const tf = window.KinetixChart.getTf();
    const inp = document.getElementById('ai-chat-input');
    if (inp) {
      inp.value = `Phân tích trực tiếp biểu đồ ${sym} khung ${tf} hiện tại: cấu trúc sóng, vùng thanh khoản và điểm vào tối ưu.`;
      inp.focus();
    }
  }

  function openQuickActionsSheet(activeKey = 'chart') {
    const keys = Object.keys(QUICK_ACTION_TABS);
    const active = QUICK_ACTION_TABS[activeKey] || QUICK_ACTION_TABS.chart;
    window.KinetixApp.openSheet('Tất cả thao tác nhanh', `
      <div style="display:flex;gap:6px;overflow-x:auto;margin-bottom:12px;">
        ${keys.map(k => `<button class="chip-btn ${k === activeKey ? 'active' : ''}" onclick="window.KinetixAI.openQuickActionsSheet('${k}')">${QUICK_ACTION_TABS[k].label}</button>`).join('')}
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${active.items.map(promptStr => `
          <div class="card" style="margin:0;padding:12px 14px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;" onclick="window.KinetixAI.runQuickAction('${activeKey}', '${window.KinetixStorage.escapeHtml(promptStr)}')">
            <span style="font-size:13.5px;line-height:1.4;">${window.KinetixStorage.escapeHtml(promptStr)}</span>
            <span style="color:var(--text-muted);">›</span>
          </div>
        `).join('')}
      </div>
    `);
  }

  function runQuickAction(tabKey, text) {
    window.KinetixApp.closeSheet();
    const mode = tabKey === 'indicator' ? 'indicator_gen' : 'chat';
    const preset = (tabKey === 'indicator' || tabKey === 'strategy') ? 'astra' : 'sol';
    sendMessage(text, mode, preset);
  }

  function openAiSettingsSheet() {
    window.KinetixApp.openSheet('Tùy chọn Quant AI & Sentinel', `
      <div class="card">
        <div class="field"><label>Chế độ dùng Kiến thức & RAG</label>
          <select class="select" onchange="window.KinetixAI.setAiOption('knowledgeMode', this.value)">
            <option value="user_docs_plus_ai" ${knowledgeMode === 'user_docs_plus_ai' ? 'selected' : ''}>File user + Kiến thức AI</option>
            <option value="ai_only" ${knowledgeMode === 'ai_only' ? 'selected' : ''}>Chỉ kiến thức AI</option>
            <option value="interactive_coach" ${knowledgeMode === 'interactive_coach' ? 'selected' : ''}>Gia sư chỉ tay vẽ chart</option>
          </select>
        </div>
        <div class="field"><label>Mức độ Suy luận (Reasoning Effort)</label>
          <select class="select" onchange="window.KinetixAI.setAiOption('reasoningEffort', this.value)">
            <option value="low" ${reasoningEffort === 'low' ? 'selected' : ''}>Thấp (Nhanh)</option>
            <option value="medium" ${reasoningEffort === 'medium' ? 'selected' : ''}>Trung bình</option>
            <option value="high" ${reasoningEffort === 'high' ? 'selected' : ''}>Cao (Phân tích sâu)</option>
          </select>
        </div>
        <div class="switch-row"><span>Chế độ Fast (Phản hồi ngắn gọn tốc độ cao)</span><input type="checkbox" class="ios-switch" ${fastMode ? 'checked' : ''} onchange="window.KinetixAI.setAiOption('fastMode', this.checked)"></div>
        <div class="switch-row"><span>Backtest Loop (Tự kiểm tra điều kiện vô hiệu hóa)</span><input type="checkbox" class="ios-switch" ${backtestLoop ? 'checked' : ''} onchange="window.KinetixAI.setAiOption('backtestLoop', this.checked)"></div>
        <div class="switch-row"><span>Đính kèm Tin tức uy tín & Live Web Search</span><input type="checkbox" class="ios-switch" ${webSearchOn ? 'checked' : ''} onchange="window.KinetixAI.setAiOption('webSearchOn', this.checked)"></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" style="flex:1;" onclick="window.KinetixAI.openSentinelModal()">Mở AI Sentinel Live</button>
        <button class="btn" style="flex:1;" onclick="window.KinetixAI.openTrainingProfilesSheet()">Hồ sơ Huấn luyện</button>
      </div>
    `);
  }

  function setAiOption(k, v) {
    if (k === 'knowledgeMode') knowledgeMode = v;
    if (k === 'reasoningEffort') reasoningEffort = v;
    if (k === 'fastMode') fastMode = Boolean(v);
    if (k === 'backtestLoop') backtestLoop = Boolean(v);
    if (k === 'webSearchOn') webSearchOn = Boolean(v);
  }

  function appendMessage(role, content, meta = {}) {
    if (!inChatStream) setChatStreamMode(true);
    const list = document.getElementById('ai-messages-list');
    if (!list) return;
    const div = document.createElement('div');
    div.className = `ai-msg ${role}`;
    const safeText = (role === 'assistant' && window.KinetixUI)
      ? window.KinetixUI.renderMarkdown(content)
      : window.KinetixStorage.escapeHtml(content);
    let extraHtml = '';

    if (meta.generated_indicator) {
      const indId = 'ai_ind_' + Date.now().toString(36);
      window._kinetixPendingIndicators = window._kinetixPendingIndicators || {};
      window._kinetixPendingIndicators[indId] = meta.generated_indicator;
      extraHtml += `
        <div style="margin-top:10px;padding:10px;border-radius:8px;background:var(--bg-surface-1);border:1px solid var(--border-accent);">
          <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Chỉ báo mới: ${window.KinetixStorage.escapeHtml(meta.generated_indicator.name)}</div>
          <button class="btn btn-sm btn-primary" onclick="window.KinetixAI.injectGeneratedIndicator('${indId}')">Gắn trực tiếp lên Biểu đồ</button>
        </div>`;
    }

    if (Array.isArray(meta.draw_commands) && meta.draw_commands.length) {
      const drwId = 'ai_drw_' + Date.now().toString(36);
      window._kinetixPendingDraws = window._kinetixPendingDraws || {};
      window._kinetixPendingDraws[drwId] = meta.draw_commands;
      extraHtml += `<div style="margin-top:8px;"><button class="btn btn-sm" onclick="window.KinetixAI.applyPendingDraws('${drwId}')">Vẽ ${meta.draw_commands.length} vùng minh họa lên Biểu đồ</button></div>`;
    }

    if (meta.model_used) {
      extraHtml += `<div style="margin-top:6px;font-size:11px;color:var(--text-muted);">${window.KinetixStorage.escapeHtml(meta.model_used)} · ${meta.charged_tokens || 0} tokens</div>`;
    }

    let thoughtHtml = '';
    if (role === 'assistant' && meta.reasoning_text) {
      thoughtHtml = `<details class="ai-thought-box"><summary>Quá trình phân tích chuyên sâu ⌄</summary><div class="ai-thought-content">${window.KinetixStorage.escapeHtml(meta.reasoning_text)}</div></details>`;
    }
    div.innerHTML = thoughtHtml + safeText + extraHtml;
    list.appendChild(div);
    list.scrollTop = list.scrollHeight;
  }

  function injectGeneratedIndicator(key) {
    const ind = window._kinetixPendingIndicators?.[key];
    if (!ind) return;
    const ok = window.KinetixChart.addIndicator({ name: ind.name, js_code: ind.js_code, schema: ind.inputs || [] });
    if (ok) {
      window.KinetixApp.switchTab('chart');
      window.KinetixApp.toast(`Đã gắn chỉ báo "${ind.name}" lên biểu đồ!`);
    }
  }

  function applyPendingDraws(key) {
    const cmds = window._kinetixPendingDraws?.[key];
    if (!cmds) return;
    window.KinetixChart.applyAiDrawCommands(cmds);
    window.KinetixApp.switchTab('chart');
    window.KinetixApp.toast('Đã vẽ vùng phân tích AI lên biểu đồ.');
  }

  function resolveQuickAnalysisPreset(modeToUse, explicitPreset) {
    if (explicitPreset === 'sol' || explicitPreset === 'astra') return explicitPreset;
    if (modeToUse === 'indicator_gen' || reasoningEffort === 'high') return 'astra';
    return 'sol';
  }

  async function sendMessage(overrideText, overrideMode, analysisPreset = null) {
    const inp = document.getElementById('ai-chat-input');
    const text = (overrideText ?? inp?.value ?? '').trim();
    if (!text) return;

    // Instant local chart shortcuts (matching video_2.mp4 hints!)
    if (/^chuyển sang thang logarit$/i.test(text)) {
      if (inp) inp.value = '';
      window.KinetixChart.toggleLogScale();
      window.KinetixApp.switchTab('chart');
      return;
    }
    if (/^chuyển sang nến heikin ashi$/i.test(text)) {
      if (inp) inp.value = '';
      window.KinetixChart.setChartType('heikin_ashi');
      window.KinetixApp.switchTab('chart');
      window.KinetixApp.toast('Đã chuyển sang biểu đồ Heikin Ashi.');
      return;
    }

    if (!window.KinetixStorage.getToken()) {
      window.KinetixApp.toast('Vui lòng đăng nhập để sử dụng Quant AI.');
      window.KinetixApp.openAuthModal('welcome');
      return;
    }

    if (inp && !overrideText) inp.value = '';
    const autoIndMode = /(tạo chỉ báo|viết indicator|tạo supertrend|vẽ bos|indicator)/i.test(text) ? 'indicator_gen' : 'chat';
    const modeToUse = overrideMode || (pendingMode !== 'chat' ? pendingMode : autoIndMode);
    pendingMode = 'chat';
    appendMessage('user', text);

    const sendBtn = document.getElementById('btn-ai-send');
    if (sendBtn) sendBtn.disabled = true;

    try {
      const res = await window.KinetixStorage.api('/api/ai/chat', {
        method: 'POST',
        body: {
          conversation_id: activeConversationId,
          message: text,
          mode: modeToUse,
          model_id: selectedModelId || undefined,
          analysis_preset: selectedModelId ? undefined : resolveQuickAnalysisPreset(modeToUse, analysisPreset),
          profile_id: selectedProfileId || undefined,
          knowledge_mode: knowledgeMode,
          thinking_level: reasoningEffort,
          reasoning_effort: reasoningEffort,
          fast_mode: fastMode || reasoningEffort === 'off',
          backtest_loop: backtestLoop,
          include_news: webSearchOn,
          use_web_search: webSearchOn,
          symbol: window.KinetixChart.getSymbol(),
          timeframe: window.KinetixChart.getTf(),
          chart_context: window.KinetixChart.getChartContextForAI()
        }
      });

      activeConversationId = res.conversation_id || activeConversationId;
      appendMessage('assistant', res.content, res);
      loadRecentConversations();

      if (res.generated_indicator && modeToUse === 'indicator_gen') {
        const autoOk = window.KinetixChart.addIndicator({
          name: res.generated_indicator.name,
          js_code: res.generated_indicator.js_code,
          schema: res.generated_indicator.inputs || []
        });
        if (autoOk) window.KinetixApp.toast(`AI đã gắn chỉ báo "${res.generated_indicator.name}" lên Chart!`);
      }
      if (Array.isArray(res.draw_commands) && res.draw_commands.length) {
        window.KinetixChart.applyAiDrawCommands(res.draw_commands);
      }
    } catch (err) {
      appendMessage('assistant', `Không thể xử lý yêu cầu: ${err.message}`);
    } finally {
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function applyQuickPrompt(kind) {
    const sym = window.KinetixChart.getSymbol();
    const tf = window.KinetixChart.getTf();
    const inp = document.getElementById('ai-chat-input');
    if (!inp) return;
    if (kind === 'indicator_gen') {
      pendingMode = 'indicator_gen';
      inp.value = `Tạo chỉ báo SMC tự động vẽ cấu trúc BOS/CHoCH, mũi tên Entry và vùng OB cho ${sym} có bảng Inputs & Style.`;
    } else {
      inp.value = `Phân tích cấu trúc giá, vùng thanh khoản và kịch bản Long/Short của ${sym} khung ${tf}.`;
    }
    inp.focus();
  }

  function toggleVoice() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) return window.KinetixApp.toast('Trình duyệt hiện tại không hỗ trợ nhập giọng nói.');
    const btn = document.getElementById('btn-ai-voice');
    if (isListening && recognition) return recognition.stop();
    recognition = new SpeechRec();
    recognition.lang = 'vi-VN';
    recognition.interimResults = true;
    recognition.onstart = () => {
      isListening = true;
      if (btn) btn.innerHTML = '<div class="voice-wave"><span></span><span></span><span></span></div>';
    };
    recognition.onresult = (e) => {
      const t = Array.from(e.results).map(r => r[0].transcript).join('');
      const inp = document.getElementById('ai-chat-input');
      if (inp) inp.value = t;
    };
    recognition.onend = () => {
      isListening = false;
      if (btn) btn.innerHTML = '<svg class="svg-icon svg-icon-sm" viewBox="0 0 24 24"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';
    };
    recognition.start();
  }

  function newConversation() {
    activeConversationId = null;
    const list = document.getElementById('ai-messages-list');
    if (list) list.innerHTML = '';
    setChatStreamMode(false);
    loadRecentConversations();
  }

  async function loadConversation(id) {
    try {
      const res = await window.KinetixStorage.api(`/api/ai/conversations/${id}/messages`);
      activeConversationId = id;
      const list = document.getElementById('ai-messages-list');
      if (list) list.innerHTML = '';
      setChatStreamMode(true);
      for (const m of (res.messages || [])) appendMessage(m.role, m.content, m.meta || {});
    } catch (err) { window.KinetixApp.toast(err.message); }
  }

  async function deleteConversation(id) {
    await window.KinetixStorage.api(`/api/ai/conversations/${id}`, { method: 'DELETE' }).catch(() => {});
    if (activeConversationId === id) newConversation();
    loadRecentConversations();
  }

  function getAllowedModelsForCurrentUser() {
    const allModels = window.KinetixApp.getPublicConfig()?.models || [];
    const user = window.KinetixApp.getCurrentUser?.();
    if (user && (user.role === 'super_admin' || user.role === 'admin')) return allModels;
    const allowAi = window.KinetixApp.getFeature('allow_ai', false);
    if (!allowAi) return [];
    const allowedList = window.KinetixApp.getFeature('allowed_models', []);
    if (!Array.isArray(allowedList) || !allowedList.length) return [];
    if (allowedList.includes('*')) return allModels;
    return allModels.filter(m => allowedList.includes(m.id) || allowedList.includes(m.model_id));
  }

  function openModelPickerSheet() {
    const models = getAllowedModelsForCurrentUser();
    if (selectedModelId && !models.some(m => m.id === selectedModelId)) {
      selectedModelId = '';
      const btn = document.getElementById('btn-ai-model-label');
      if (btn) btn.textContent = 'Tự động ⌄';
    }

    if (!models.length) {
      window.KinetixApp.openSheet('CHỌN MÔ HÌNH AI', `
        <div class="card" style="text-align:center;padding:20px 16px;">
          <div style="font-size:15px;font-weight:700;margin-bottom:6px;">Chưa có mô hình AI khả dụng cho gói hiện tại</div>
          <p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px;">
            Gói tài khoản hiện tại của bạn chưa mở quyền dùng Quant AI. Nâng cấp gói để mở khóa ngay các mô hình AI phân tích biểu đồ.
          </p>
          <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixApp.closeSheet();window.KinetixApp.openPricingModal();">Xem các gói nâng cấp</button>
        </div>
      `);
      return;
    }

    window.KinetixApp.openSheet('CHỌN MÔ HÌNH AI', `
      <div class="card" style="padding:12px 14px;cursor:pointer;border-color:${!selectedModelId ? 'var(--accent)' : 'var(--border-subtle)'};" onclick="window.KinetixAI.selectModel('', 'Tự động')">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>Tự động</strong>
          <span style="color:var(--accent);font-weight:700;">${!selectedModelId ? '✓' : ''}</span>
        </div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Tự chọn model tối ưu nhất thuộc gói của bạn</div>
      </div>
      ${models.map(m => `
        <div class="card" style="padding:12px 14px;cursor:pointer;border-color:${selectedModelId === m.id ? 'var(--accent)' : 'var(--border-subtle)'}" onclick="window.KinetixAI.selectModel('${m.id}', '${window.KinetixStorage.escapeHtml(m.display_name)}')">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <strong style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${window.KinetixStorage.escapeHtml(m.display_name)}</strong>
            <span class="mono" style="font-size:11.5px;color:var(--text-secondary);flex-shrink:0;">x${m.token_multiplier} ${selectedModelId === m.id ? '<span style="color:var(--accent);font-weight:700;">✓</span>' : ''}</span>
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${window.KinetixStorage.escapeHtml(m.model_id)}</div>
        </div>
      `).join('')}
    `);
  }

  function selectModel(id, name) {
    selectedModelId = id;
    const btn = document.getElementById('btn-ai-model-label');
    if (btn) btn.textContent = `${name.slice(0, 16)} ⌄`;
    window.KinetixApp.closeSheet();
  }

  // TRAINING PROFILES (ELLIOTT / ICT / SMC / RAG DOCS)
  async function openTrainingProfilesSheet() {
    if (!window.KinetixStorage.getToken()) return window.KinetixApp.openAuthModal('welcome');
    try {
      const res = await window.KinetixStorage.api('/api/training/profiles');
      const profiles = res.profiles || [];
      window.KinetixApp.openSheet('Huấn luyện AI (Elliott / ICT / SMC / RAG)', `
        <div class="card">
          <div class="card-title">Tạo / Cập nhật Hồ sơ Huấn luyện mới</div>
          <div class="field"><label>Tên phương pháp của bạn</label><input id="tr-name" class="input" placeholder="VD: Elliott hiện đại nâng cao"></div>
          <div class="grid-2">
            <div class="field"><label>Nhóm phương pháp</label>
              <select id="tr-cat" class="select">
                <option value="Elliott">Elliott</option><option value="ICT">ICT</option><option value="SMC">SMC</option>
                <option value="MSNR">MSNR</option><option value="Wyckoff">Wyckoff</option><option value="Price Action">Price Action</option><option value="Custom">Custom</option>
              </select>
            </div>
            <div class="field"><label>Chế độ dùng kiến thức</label>
              <select id="tr-mode" class="select">
                <option value="user_docs_plus_ai">File user + Kiến thức AI</option>
                <option value="interactive_coach">Gia sư chỉ tay vẽ chart</option>
                <option value="ai_only">Chỉ kiến thức AI</option>
              </select>
            </div>
          </div>
          <div class="field"><label>Quy tắc cốt lõi dạy AI</label><textarea id="tr-rules" class="textarea" placeholder="Nhập chi tiết quy tắc giao dịch, đếm sóng, SL/TP..."></textarea></div>
          <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixAI.saveTrainingProfile()">Lưu Hồ sơ Huấn luyện</button>
        </div>
        ${profiles.map(p => `
          <div class="card" style="border-color:${selectedProfileId === p.id ? 'var(--accent)' : 'var(--border-subtle)'}">
            <div class="card-title">
              <span>${window.KinetixStorage.escapeHtml(p.name)} <small style="color:var(--text-secondary);">(${p.category})</small></span>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm ${selectedProfileId === p.id ? 'btn-primary' : ''}" onclick="window.KinetixAI.selectProfile('${p.id}', '${window.KinetixStorage.escapeHtml(p.name)}')">${selectedProfileId === p.id ? 'Đang dùng' : 'Chọn'}</button>
                <button class="btn btn-sm btn-ghost" onclick="window.KinetixAI.deleteProfile('${p.id}')">Xóa</button>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
              ${(p.docs || []).length ? (p.docs || []).map(d => `
                <span class="chip-btn" style="font-size:11px;min-height:24px;padding:0 8px;">
                  ${window.KinetixStorage.escapeHtml(d.filename)}
                  <button style="background:none;border:none;color:var(--bear);cursor:pointer;margin-left:4px;padding:0;" onclick="window.KinetixAI.deleteProfileDoc('${d.id}')" title="Xóa tài liệu">✕</button>
                </span>
              `).join('') : '<span style="font-size:11px;color:var(--text-muted);">Chưa nạp tài liệu RAG nào</span>'}
            </div>
            <input type="file" id="tr-doc-file-${p.id}" accept=".txt,.md,.csv,.json" class="hidden" onchange="window.KinetixAI.uploadProfileDoc('${p.id}', this)">
            <button class="btn btn-sm" onclick="document.getElementById('tr-doc-file-${p.id}').click()">+ Nạp file tài liệu (.txt/.md)</button>
          </div>
        `).join('')}
      `, true);
      window.KinetixStorage.attachTelexGuard(document.getElementById('tr-name'));
      window.KinetixStorage.attachTelexGuard(document.getElementById('tr-rules'));
    } catch (err) { window.KinetixApp.toast(err.message); }
  }

  async function saveTrainingProfile() {
    const name = document.getElementById('tr-name')?.value.trim();
    if (!name) return window.KinetixApp.toast('Vui lòng đặt tên Hồ sơ.');
    await window.KinetixStorage.api('/api/training/profiles', {
      method: 'POST',
      body: {
        name,
        category: document.getElementById('tr-cat')?.value || 'Custom',
        knowledge_mode: document.getElementById('tr-mode')?.value || 'user_docs_plus_ai',
        rules_prompt: document.getElementById('tr-rules')?.value.trim() || ''
      }
    });
    window.KinetixApp.toast(`Đã lưu hồ sơ "${name}".`);
    openTrainingProfilesSheet();
  }

  async function uploadProfileDoc(profileId, inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;
    const content_text = await file.text();
    await window.KinetixStorage.api(`/api/training/profiles/${profileId}/docs`, {
      method: 'POST', body: { filename: file.name, content_text }
    });
    window.KinetixApp.toast(`Đã nạp tài liệu "${file.name}" vào kho RAG!`);
    openTrainingProfilesSheet();
  }

  function selectProfile(id, name) {
    selectedProfileId = selectedProfileId === id ? '' : id;
    window.KinetixApp.toast(selectedProfileId ? `Đã chọn hồ sơ "${name}" cho Quant AI.` : 'Đã tắt hồ sơ riêng.');
    openTrainingProfilesSheet();
  }

  async function deleteProfileDoc(docId) {
    try {
      await window.KinetixStorage.api(`/api/training/docs/${docId}`, { method: 'DELETE' });
      window.KinetixApp.toast('Đã xóa tài liệu RAG.');
      openTrainingProfilesSheet();
    } catch (err) { window.KinetixApp.toast(err.message); }
  }

  async function deleteProfile(id) {
    await window.KinetixStorage.api(`/api/training/profiles/${id}`, { method: 'DELETE' });
    if (selectedProfileId === id) selectedProfileId = '';
    openTrainingProfilesSheet();
  }

  // AI SENTINEL (REQUIRES METHOD OR TRAINING PROFILE BEFORE ENABLING)
  async function loadSentinelRules() {
    if (!window.KinetixStorage.getToken() || !window.KinetixStorage.getApiBase()) return updateSentinelBadge();
    try {
      const res = await window.KinetixStorage.api('/api/sentinel/rules');
      sentinelRules = res.rules || [];
      updateSentinelBadge();
    } catch (_) {}
  }

  function updateSentinelBadge() {
    const activeCount = sentinelRules.filter(r => r.is_active).length;
    const btn = document.getElementById('btn-top-sentinel');
    const lbl = document.getElementById('sentinel-status-label');
    if (btn) btn.classList.toggle('sentinel-on', activeCount > 0);
    if (lbl) lbl.textContent = activeCount > 0 ? `Sentinel (${activeCount})` : 'Sentinel';
  }

  async function openSentinelModal() {
    if (!window.KinetixStorage.getToken()) return window.KinetixApp.openAuthModal('welcome');
    if (!window.KinetixApp.getFeature('allow_sentinel', false)) return window.KinetixApp.toast('Gói hiện tại chưa mở AI Sentinel.');
    let profiles = [];
    try {
      const [pr, sr] = await Promise.all([
        window.KinetixStorage.api('/api/training/profiles'),
        window.KinetixStorage.api('/api/sentinel/rules')
      ]);
      profiles = pr.profiles || [];
      sentinelRules = sr.rules || [];
    } catch (_) {}

    const sym = window.KinetixChart.getSymbol();
    window.KinetixApp.openSheet('AI Sentinel — Theo dõi Chart Liên tục', `
      <div class="card">
        <div class="card-title">Bật Theo dõi mới cho ${sym}</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 12px;">
          Bắt buộc chọn <strong>Phương pháp giao dịch</strong> hoặc <strong>Hồ sơ Huấn luyện riêng</strong> (VD: Elliott hiện đại nâng cao) trước khi bật.
        </p>
        <div class="field"><label>Nguồn phương pháp (Bắt buộc)</label>
          <select id="snt-method-source" class="select" onchange="window.KinetixAI.onSentinelSourceChange(this.value)">
            <option value="profile">Hồ sơ Huấn luyện của tôi (RAG)</option>
            <option value="builtin">Phương pháp chuẩn có sẵn (SMC / ICT / Elliott...)</option>
          </select>
        </div>
        <div id="snt-profile-wrap" class="field"><label>Chọn Hồ sơ Huấn luyện</label>
          <select id="snt-profile-id" class="select">
            <option value="">-- Chọn hồ sơ --</option>
            ${profiles.map(p => `<option value="${p.id}">${window.KinetixStorage.escapeHtml(p.name)} (${p.category})</option>`).join('')}
          </select>
        </div>
        <div id="snt-builtin-wrap" class="field hidden"><label>Chọn Phương pháp có sẵn</label>
          <select id="snt-builtin-name" class="select">${BUILTIN_METHODS.map(m => `<option value="${m}">${m}</option>`).join('')}</select>
        </div>
        <div class="grid-2">
          <div class="field"><label>Kích hoạt POI 0 đồng</label>
            <select id="snt-poi-trigger" class="select">
              <option value="candle_close">Khi đóng nến</option>
              <option value="price_above">Giá vượt trên mốc...</option>
              <option value="price_below">Giá giảm dưới mốc...</option>
            </select>
          </div>
          <div class="field"><label>Mốc giá POI</label><input id="snt-poi-price" type="number" step="0.01" class="input" placeholder="VD: 3650.00"></div>
        </div>
        <div class="switch-row"><span>Bắn nhận định về Telegram cá nhân</span><input id="snt-tg" type="checkbox" class="ios-switch" checked></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button class="btn btn-primary" style="flex:1;" onclick="window.KinetixAI.activateSentinelRule()">Bật Theo dõi</button>
          <button class="btn" onclick="window.KinetixAI.openTrainingProfilesSheet()">+ Tạo Hồ sơ</button>
        </div>
      </div>
      ${sentinelRules.map(r => `
        <div class="card">
          <div class="card-title">
            <span>${r.symbol} · ${window.KinetixStorage.escapeHtml(r.method_name || 'Hồ sơ riêng')}</span>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-primary" onclick="window.KinetixAI.runSentinelNow('${r.id}')">Quét ngay</button>
              <button class="btn btn-sm btn-bear" onclick="window.KinetixAI.deleteSentinelRule('${r.id}')">Tắt</button>
            </div>
          </div>
          ${r.last_analysis?.summary ? `<div style="font-size:12px;color:var(--text-secondary);white-space:pre-wrap;">${window.KinetixStorage.escapeHtml(r.last_analysis.summary).slice(0, 280)}</div>` : ''}
        </div>
      `).join('')}
    `, true);
  }

  function onSentinelSourceChange(val) {
    document.getElementById('snt-profile-wrap')?.classList.toggle('hidden', val !== 'profile');
    document.getElementById('snt-builtin-wrap')?.classList.toggle('hidden', val !== 'builtin');
  }

  async function activateSentinelRule() {
    const src = document.getElementById('snt-method-source')?.value || 'profile';
    const profileSel = document.getElementById('snt-profile-id');
    const builtinSel = document.getElementById('snt-builtin-name');
    const profile_id = src === 'profile' ? profileSel?.value : null;
    const method_name = src === 'profile' ? (profileSel?.options[profileSel.selectedIndex]?.text || '') : (builtinSel?.value || '');
    if (src === 'profile' && !profile_id) return window.KinetixApp.toast('Vui lòng chọn Hồ sơ Huấn luyện trước khi bật!');

    await window.KinetixStorage.api('/api/sentinel/rules', {
      method: 'POST',
      body: {
        symbol: window.KinetixChart.getSymbol(),
        timeframes: [window.KinetixChart.getTf(), '15m', '1h'],
        method_type: src, method_name, profile_id,
        poi_conditions: { trigger: document.getElementById('snt-poi-trigger')?.value || 'candle_close', price: parseFloat(document.getElementById('snt-poi-price')?.value || '0') || null },
        model_id: selectedModelId || null,
        notify_telegram: Boolean(document.getElementById('snt-tg')?.checked),
        is_active: true
      }
    });
    await loadSentinelRules();
    window.KinetixApp.toast(`Đã bật AI Sentinel theo "${method_name}"!`);
    openSentinelModal();
  }

  async function deleteSentinelRule(id) {
    await window.KinetixStorage.api(`/api/sentinel/rules/${id}`, { method: 'DELETE' });
    await loadSentinelRules();
    openSentinelModal();
  }

  async function runSentinelNow(ruleId) {
    const rule = sentinelRules.find(r => r.id === ruleId);
    if (!rule) return;
    window.KinetixApp.toast(`AI Sentinel đang quét ${rule.symbol}...`);
    try {
      const res = await window.KinetixStorage.api('/api/ai/chat', {
        method: 'POST',
        body: {
          mode: 'sentinel_eval', analysis_preset: 'astra', sentinel_rule_id: rule.id, profile_id: rule.profile_id, method_name: rule.method_name,
          notify_telegram: Boolean(rule.notify_telegram), include_news: true, symbol: rule.symbol,
          timeframe: window.KinetixChart.getTf(), chart_context: window.KinetixChart.getChartContextForAI(),
          message: `Đánh giá ngay điều kiện vào lệnh trên ${rule.symbol} theo đúng phương pháp "${rule.method_name}".`
        }
      });
      if (Array.isArray(res.draw_commands) && res.draw_commands.length) window.KinetixChart.applyAiDrawCommands(res.draw_commands);
      window.KinetixApp.toast('AI Sentinel đã hoàn tất phân tích!');
      await loadSentinelRules();
    } catch (err) { window.KinetixApp.toast(err.message); }
  }

  function onLiveBar(symbol, tf, bar) {
    const matching = sentinelRules.filter(r => r.is_active && r.symbol === symbol);
    for (const rule of matching) {
      const cond = rule.poi_conditions || {};
      const triggered = (cond.trigger === 'candle_close' && bar.isFinal)
        || (cond.trigger === 'price_above' && cond.price && bar.close >= cond.price)
        || (cond.trigger === 'price_below' && cond.price && bar.close <= cond.price);
      if (triggered && bar.time !== lastEvalBarTime) {
        lastEvalBarTime = bar.time;
        runSentinelNow(rule.id);
      }
    }
  }

  return {
    init,
    refreshHeroGreeting,
    acceptRotatingHint,
    openLeftDrawer,
    closeLeftDrawer,
    filterDrawerHistory: (q) => renderDrawerHistory(q),
    openAttachSheet,
    attachChartSnapshot,
    openQuickActionsSheet,
    runQuickAction,
    openAiSettingsSheet,
    setAiOption,
    sendMessage,
    applyQuickPrompt,
    toggleVoice,
    newConversation,
    loadConversation,
    deleteConversation,
    openModelPickerSheet,
    selectModel,
    openTrainingProfilesSheet,
    saveTrainingProfile,
    uploadProfileDoc,
    selectProfile,
    deleteProfile,
    deleteProfileDoc,
    toggleThinkingPopover,
    selectThinkingLevel,
    openSentinelModal,
    onSentinelSourceChange,
    activateSentinelRule,
    deleteSentinelRule,
    runSentinelNow,
    injectGeneratedIndicator,
    applyPendingDraws,
    onLiveBar,
    loadSentinelRules
  };
})();
