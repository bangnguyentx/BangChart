/**
 * Kinetix Quant AI Copilot:
 * - Direct live Chart inspection + One-Shot Indicator generator + AI Draw Bridge
 * - Voice-to-Text with animated waveform, / commands, Folders, Reasoning Effort, Fast, Backtest loop
 * - User Training Profiles (Elliott, ICT, SMC, MSNR, Wyckoff...) + Document Upload (RAG) + 3 Knowledge Modes
 * - AI Sentinel Continuous Monitor: MUST choose Built-in Method or User Training Profile before turning ON!
 *   Dual-trigger (0-cost local candle-close/POI check -> calls AI only on trigger).
 */
window.KinetixAI = (function () {
  let activeConversationId = null;
  let selectedModelId = '';
  let selectedProfileId = '';
  let fastMode = false;
  let backtestLoop = false;
  let webSearchOn = true;
  let pendingMode = 'chat';
  let recognition = null;
  let isListening = false;
  let sentinelRules = [];
  let lastEvalBarTime = 0;

  const BUILTIN_METHODS = [
    'SMC (Smart Money Concepts)',
    'ICT (Killzone + Liquidity + FVG)',
    'Sóng Elliott (Impulse / Corrective)',
    'MSNR (Major Support & Resistance)',
    'Wyckoff (Accumulation / Distribution)',
    'Price Action thuần + Thanh khoản'
  ];

  function init() {
    const inp = document.getElementById('ai-chat-input');
    if (inp) {
      window.KinetixStorage.attachTelexGuard(inp, () => sendMessage());
      inp.addEventListener('input', () => {
        if (inp.value === '/') openSlashCommandsSheet();
      });
    }
    renderWelcomeMessage();
    loadSentinelRules();
  }

  function renderWelcomeMessage() {
    const list = document.getElementById('ai-messages-list');
    if (!list || list.children.length > 0) return;
    list.innerHTML = `
      <div class="ai-msg assistant">
        <strong>Kinetix Quant AI sẵn sàng.</strong>
        Tôi có thể đọc trực tiếp biểu đồ đang mở, viết Indicator chạy ngay trên Chart (tự tạo bảng Inputs/Style), phân tích tin NFP/CPI/FOMC đa khung, và theo dõi chart liên tục theo phương pháp bạn huấn luyện (ví dụ: Elliott hiện đại nâng cao).
      </div>
    `;
  }

  function appendMessage(role, content, meta = {}) {
    const list = document.getElementById('ai-messages-list');
    if (!list) return;
    const div = document.createElement('div');
    div.className = `ai-msg ${role}`;
    const safeText = (role === 'assistant' && window.KinetixUI) ? window.KinetixUI.renderMarkdown(content) : window.KinetixStorage.escapeHtml(content);
    let extraHtml = '';

    if (meta.generated_indicator) {
      const indId = 'ai_ind_' + Date.now().toString(36);
      window._kinetixPendingIndicators = window._kinetixPendingIndicators || {};
      window._kinetixPendingIndicators[indId] = meta.generated_indicator;
      extraHtml += `
        <div style="margin-top:10px;padding:10px;border-radius:8px;background:var(--bg-surface-1);border:1px solid var(--border-accent);">
          <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Chỉ báo mới: ${window.KinetixStorage.escapeHtml(meta.generated_indicator.name)}</div>
          <button class="btn btn-sm btn-primary" onclick="window.KinetixAI.injectGeneratedIndicator('${indId}')">Gắn trực tiếp lên Biểu đồ</button>
        </div>
      `;
    }

    if (Array.isArray(meta.draw_commands) && meta.draw_commands.length) {
      const drwId = 'ai_drw_' + Date.now().toString(36);
      window._kinetixPendingDraws = window._kinetixPendingDraws || {};
      window._kinetixPendingDraws[drwId] = meta.draw_commands;
      extraHtml += `
        <div style="margin-top:8px;">
          <button class="btn btn-sm" onclick="window.KinetixAI.applyPendingDraws('${drwId}')">Vẽ ${meta.draw_commands.length} vùng minh họa lên Biểu đồ</button>
        </div>
      `;
    }

    if (meta.model_used) {
      extraHtml += `<div style="margin-top:6px;font-size:11px;color:var(--text-muted);">${window.KinetixStorage.escapeHtml(meta.model_used)} · ${meta.charged_tokens || 0} tokens</div>`;
    }

    div.innerHTML = safeText + extraHtml;
    list.appendChild(div);
    list.scrollTop = list.scrollHeight;
  }

  function injectGeneratedIndicator(key) {
    const ind = window._kinetixPendingIndicators?.[key];
    if (!ind) return;
    const ok = window.KinetixChart.addIndicator({
      name: ind.name,
      js_code: ind.js_code,
      schema: ind.inputs || []
    });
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
    window.KinetixApp.toast('Đã vẽ vùng phân tích AI trực tiếp lên chart.');
  }

  async function sendMessage(overrideText, overrideMode) {
    const inp = document.getElementById('ai-chat-input');
    const text = (overrideText ?? inp?.value ?? '').trim();
    if (!text) return;
    if (!window.KinetixStorage.getToken()) {
      window.KinetixApp.toast('Vui lòng đăng nhập để sử dụng Quant AI.');
      window.KinetixApp.openAuthModal();
      return;
    }

    if (inp && !overrideText) inp.value = '';
    const modeToUse = overrideMode || pendingMode;
    pendingMode = 'chat';
    appendMessage('user', text);

    const sendBtn = document.getElementById('btn-ai-send');
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Đang xử lý...'; }

    try {
      const knowledgeMode = document.getElementById('ai-knowledge-mode')?.value || 'user_docs_plus_ai';
      const reasoning = document.getElementById('ai-reasoning-effort')?.value || 'medium';
      const res = await window.KinetixStorage.api('/api/ai/chat', {
        method: 'POST',
        body: {
          conversation_id: activeConversationId,
          message: text,
          mode: modeToUse,
          model_id: selectedModelId || undefined,
          profile_id: selectedProfileId || undefined,
          knowledge_mode: knowledgeMode,
          reasoning_effort: reasoning,
          fast_mode: fastMode,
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

      if (res.generated_indicator && modeToUse === 'indicator_gen') {
        const autoOk = window.KinetixChart.addIndicator({
          name: res.generated_indicator.name,
          js_code: res.generated_indicator.js_code,
          schema: res.generated_indicator.inputs || []
        });
        if (autoOk) window.KinetixApp.toast(`AI đã tự động gắn chỉ báo "${res.generated_indicator.name}" lên Chart!`);
      }
      if (Array.isArray(res.draw_commands) && res.draw_commands.length) {
        window.KinetixChart.applyAiDrawCommands(res.draw_commands);
      }
    } catch (err) {
      appendMessage('assistant', `Không thể xử lý yêu cầu: ${err.message}`);
    } finally {
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Gửi'; }
    }
  }

  function applyQuickPrompt(kind) {
    const sym = window.KinetixChart.getSymbol();
    const tf = window.KinetixChart.getTf();
    const inp = document.getElementById('ai-chat-input');
    if (!inp) return;
    if (kind === 'my_chart') {
      inp.value = `Phân tích cấu trúc giá, vùng thanh khoản và kịch bản Long/Short hiện tại của ${sym} khung ${tf}.`;
    } else if (kind === 'indicator_gen') {
      pendingMode = 'indicator_gen';
      inp.value = `Tạo chỉ báo SMC tự động vẽ cấu trúc BOS/CHoCH, mũi tên Entry và vùng OB cho ${sym} có đầy đủ bảng Inputs & Style.`;
      window.KinetixApp.toast('Đã bật chế độ AI viết Indicator gắn trực tiếp lên Chart.');
    } else if (kind === 'strategy') {
      inp.value = `Xây dựng kế hoạch vào lệnh cho ${sym} (${tf}) gồm Entry, SL, TP1 (1R dời hòa vốn), TP2 (2R) và điều kiện vô hiệu hóa.`;
    } else if (kind === 'nfp') {
      inp.value = `Tổng hợp tin tức nóng mới nhất và đánh giá rủi ro biến động NFP/CPI/FOMC ảnh hưởng đến ${sym}.`;
    } else if (kind === 'fix_code') {
      inp.value = `Kiểm tra lỗi và chuyển đoạn Pine Script sau sang chỉ báo Kinetix JS tối ưu: \n`;
    }
    inp.focus();
  }

  function openSlashCommandsSheet() {
    window.KinetixApp.openSheet('Lệnh nhanh (/ commands)', `
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn" style="justify-content:flex-start;" onclick="window.KinetixApp.closeSheet();window.KinetixAI.applyQuickPrompt('my_chart')">/chart — Đọc và phân tích biểu đồ đang mở</button>
        <button class="btn" style="justify-content:flex-start;" onclick="window.KinetixApp.closeSheet();window.KinetixAI.applyQuickPrompt('indicator_gen')">/indicator — AI tự viết chỉ báo & gắn thẳng lên chart</button>
        <button class="btn" style="justify-content:flex-start;" onclick="window.KinetixApp.closeSheet();window.KinetixAI.applyQuickPrompt('strategy')">/plan — Lập kịch bản Entry / SL / TP1-BE / TP2</button>
        <button class="btn" style="justify-content:flex-start;" onclick="window.KinetixApp.closeSheet();window.KinetixAI.applyQuickPrompt('nfp')">/macro — Đọc tin tức uy tín & đánh giá NFP/FOMC</button>
        <button class="btn" style="justify-content:flex-start;" onclick="window.KinetixApp.closeSheet();window.KinetixAI.openSentinelModal()">/sentinel — Bật theo dõi chart liên tục theo phương pháp</button>
      </div>
    `);
  }

  function toggleFast() {
    fastMode = !fastMode;
    document.getElementById('btn-ai-fast')?.classList.toggle('active', fastMode);
  }

  function toggleBacktestLoop() {
    backtestLoop = !backtestLoop;
    document.getElementById('btn-ai-backtest-loop')?.classList.toggle('active', backtestLoop);
  }

  function toggleWebSearch() {
    webSearchOn = !webSearchOn;
    document.getElementById('btn-ai-web-search')?.classList.toggle('active', webSearchOn);
  }

  function toggleVoice() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      window.KinetixApp.toast('Trình duyệt hiện tại không hỗ trợ nhập giọng nói.');
      return;
    }
    const btn = document.getElementById('btn-ai-voice');
    if (isListening && recognition) {
      recognition.stop();
      return;
    }
    recognition = new SpeechRec();
    recognition.lang = 'vi-VN';
    recognition.interimResults = true;
    recognition.onstart = () => {
      isListening = true;
      if (btn) btn.innerHTML = '<div class="voice-wave"><span></span><span></span><span></span></div>';
    };
    recognition.onresult = (e) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
      const inp = document.getElementById('ai-chat-input');
      if (inp) inp.value = transcript;
    };
    recognition.onend = () => {
      isListening = false;
      if (btn) btn.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';
    };
    recognition.start();
  }

  function newConversation() {
    activeConversationId = null;
    const list = document.getElementById('ai-messages-list');
    if (list) list.innerHTML = '';
    renderWelcomeMessage();
    window.KinetixApp.toast('Đã tạo cuộc trò chuyện mới.');
  }

  async function openConversationsSheet() {
    if (!window.KinetixStorage.getToken()) return window.KinetixApp.openAuthModal();
    try {
      const res = await window.KinetixStorage.api('/api/ai/conversations');
      const items = res.conversations || [];
      window.KinetixApp.openSheet('Thư mục & Lịch sử Chat AI', `
        <button class="btn btn-primary btn-sm" style="margin-bottom:12px;" onclick="window.KinetixAI.newConversation();window.KinetixApp.closeSheet();">+ Cuộc trò chuyện mới</button>
        ${items.length ? items.map(c => `
          <div class="card" style="padding:10px 12px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;" onclick="window.KinetixAI.loadConversation('${c.id}')">
            <div style="min-width:0;">
              <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${window.KinetixStorage.escapeHtml(c.title)}</div>
              <div style="font-size:11px;color:var(--text-secondary);">${window.KinetixStorage.escapeHtml(c.folder_name)} · ${window.KinetixStorage.escapeHtml(c.symbol)} ${window.KinetixStorage.escapeHtml(c.timeframe)}</div>
            </div>
            <button class="btn btn-sm btn-ghost" onclick="event.stopPropagation();window.KinetixAI.deleteConversation('${c.id}')">Xóa</button>
          </div>
        `).join('') : '<p style="color:var(--text-secondary);">Chưa có lịch sử trò chuyện.</p>'}
      `);
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function loadConversation(id) {
    try {
      const res = await window.KinetixStorage.api(`/api/ai/conversations/${id}/messages`);
      activeConversationId = id;
      const list = document.getElementById('ai-messages-list');
      if (list) list.innerHTML = '';
      for (const m of (res.messages || [])) appendMessage(m.role, m.content, m.meta || {});
      window.KinetixApp.closeSheet();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function deleteConversation(id) {
    try {
      await window.KinetixStorage.api(`/api/ai/conversations/${id}`, { method: 'DELETE' });
      if (activeConversationId === id) newConversation();
      openConversationsSheet();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  function openModelPickerSheet() {
    const models = window.KinetixApp.getPublicConfig()?.models || [];
    window.KinetixApp.openSheet('Chọn Model AI', `
      <input id="model-search-inp" class="input" style="margin-bottom:12px;" placeholder="Tìm model (GPT, Claude, Gemini, DeepSeek...)" oninput="window.KinetixAI.filterModels(this.value)">
      <div id="model-picker-list"></div>
    `);
    window.KinetixStorage.attachTelexGuard(document.getElementById('model-search-inp'));
    renderModelList(models, '');
  }

  function renderModelList(models, q) {
    const host = document.getElementById('model-picker-list');
    if (!host) return;
    const filtered = models.filter(m => !q || m.display_name.toLowerCase().includes(q.toLowerCase()) || m.model_id.toLowerCase().includes(q.toLowerCase()));
    host.innerHTML = filtered.length ? filtered.map(m => `
      <div class="card" style="padding:10px 12px;cursor:pointer;border-color:${selectedModelId === m.id ? 'var(--accent)' : 'var(--border-subtle)'}" onclick="window.KinetixAI.selectModel('${m.id}', '${window.KinetixStorage.escapeHtml(m.display_name)}')">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>${window.KinetixStorage.escapeHtml(m.display_name)}</strong>
          <span class="mono" style="font-size:11px;color:var(--text-secondary);">x${m.token_multiplier}</span>
        </div>
        <div style="font-size:11px;color:var(--text-muted);">${window.KinetixStorage.escapeHtml(m.model_id)} ${m.supports_reasoning ? '· Reasoning' : ''}</div>
      </div>
    `).join('') : '<p style="color:var(--text-secondary);">Admin chưa thêm model AI nào trong bảng Quản trị.</p>';
  }

  function filterModels(q) {
    renderModelList(window.KinetixApp.getPublicConfig()?.models || [], q);
  }

  function selectModel(id, name) {
    selectedModelId = id;
    const btn = document.getElementById('btn-ai-model-label');
    if (btn) btn.textContent = `Model: ${name.slice(0, 18)}`;
    window.KinetixApp.closeSheet();
  }

  // --------------------------------------------------------------------------
  // USER TRAINING PROFILES (ELLIOTT / ICT / SMC / UPLOAD RAG DOCS)
  // --------------------------------------------------------------------------
  async function openTrainingProfilesSheet() {
    if (!window.KinetixStorage.getToken()) return window.KinetixApp.openAuthModal();
    try {
      const res = await window.KinetixStorage.api('/api/training/profiles');
      const profiles = res.profiles || [];
      window._kinetixProfilesCache = profiles;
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
          <div class="field"><label>Quy tắc cốt lõi dạy AI (vào lệnh, đếm sóng, lọc nhiễu, SL/TP)</label><textarea id="tr-rules" class="textarea" placeholder="Nhập chi tiết quy tắc giao dịch, mẫu hình cấm vào lệnh, quản trị vốn..."></textarea></div>
          <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixAI.saveTrainingProfile()">Lưu Hồ sơ Huấn luyện</button>
        </div>

        <div style="font-size:13px;font-weight:600;margin:12px 0 8px;">Danh sách Hồ sơ đã huấn luyện (${profiles.length})</div>
        ${profiles.map(p => `
          <div class="card" style="border-color:${selectedProfileId === p.id ? 'var(--accent)' : 'var(--border-subtle)'}">
            <div class="card-title">
              <span>${window.KinetixStorage.escapeHtml(p.name)} <small style="color:var(--text-secondary);">(${p.category})</small></span>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm ${selectedProfileId === p.id ? 'btn-primary' : ''}" onclick="window.KinetixAI.selectProfile('${p.id}', '${window.KinetixStorage.escapeHtml(p.name)}')">${selectedProfileId === p.id ? 'Đang dùng' : 'Chọn'}</button>
                <button class="btn btn-sm btn-ghost" onclick="window.KinetixAI.deleteProfile('${p.id}')">Xóa</button>
              </div>
            </div>
            <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">${window.KinetixStorage.escapeHtml(p.rules_prompt).slice(0, 180)}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:8px;">Tài liệu RAG đã nạp: ${(p.docs || []).map(d => d.filename).join(', ') || 'Chưa có'}</div>
            <div style="display:flex;gap:6px;">
              <input type="file" id="tr-doc-file-${p.id}" accept=".txt,.md,.csv,.json" class="hidden" onchange="window.KinetixAI.uploadProfileDoc('${p.id}', this)">
              <button class="btn btn-sm" onclick="document.getElementById('tr-doc-file-${p.id}').click()">+ Nạp file tài liệu (.txt/.md)</button>
            </div>
          </div>
        `).join('')}
      `, true);
      window.KinetixStorage.attachTelexGuard(document.getElementById('tr-name'));
      window.KinetixStorage.attachTelexGuard(document.getElementById('tr-rules'));
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function saveTrainingProfile() {
    const name = document.getElementById('tr-name')?.value.trim();
    const category = document.getElementById('tr-cat')?.value || 'Custom';
    const knowledge_mode = document.getElementById('tr-mode')?.value || 'user_docs_plus_ai';
    const rules_prompt = document.getElementById('tr-rules')?.value.trim() || '';
    if (!name) return window.KinetixApp.toast('Vui lòng đặt tên cho Hồ sơ Huấn luyện.');
    try {
      await window.KinetixStorage.api('/api/training/profiles', {
        method: 'POST',
        body: { name, category, knowledge_mode, rules_prompt }
      });
      window.KinetixApp.toast(`Đã lưu hồ sơ "${name}".`);
      openTrainingProfilesSheet();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function uploadProfileDoc(profileId, inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const content_text = await file.text();
      await window.KinetixStorage.api(`/api/training/profiles/${profileId}/docs`, {
        method: 'POST',
        body: { filename: file.name, content_text }
      });
      window.KinetixApp.toast(`Đã nạp tài liệu "${file.name}" vào kho RAG!`);
      openTrainingProfilesSheet();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  function selectProfile(id, name) {
    selectedProfileId = selectedProfileId === id ? '' : id;
    const btn = document.getElementById('btn-ai-profile-label');
    if (btn) btn.textContent = selectedProfileId ? `PP: ${name.slice(0, 14)}` : 'Huấn luyện';
    window.KinetixApp.toast(selectedProfileId ? `Đã kích hoạt hồ sơ "${name}" cho Quant AI.` : 'Đã tắt hồ sơ riêng.');
    openTrainingProfilesSheet();
  }

  async function deleteProfile(id) {
    try {
      await window.KinetixStorage.api(`/api/training/profiles/${id}`, { method: 'DELETE' });
      if (selectedProfileId === id) selectedProfileId = '';
      openTrainingProfilesSheet();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  // --------------------------------------------------------------------------
  // AI SENTINEL (CONTINUOUS CHART MONITOR — MUST SELECT METHOD OR TRAINING PROFILE)
  // --------------------------------------------------------------------------
  async function loadSentinelRules() {
    if (!window.KinetixStorage.getToken() || !window.KinetixStorage.getApiBase()) {
      updateSentinelBadge();
      return;
    }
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
    if (lbl) lbl.textContent = activeCount > 0 ? `Sentinel: Bật (${activeCount})` : 'Sentinel: Tắt';
  }

  async function openSentinelModal() {
    if (!window.KinetixStorage.getToken()) return window.KinetixApp.openAuthModal();
    if (!window.KinetixApp.getFeature('allow_sentinel', false)) {
      return window.KinetixApp.toast('Gói hiện tại chưa mở AI Sentinel Theo dõi liên tục.');
    }
    let profiles = [];
    try {
      const pr = await window.KinetixStorage.api('/api/training/profiles');
      profiles = pr.profiles || [];
      const sr = await window.KinetixStorage.api('/api/sentinel/rules');
      sentinelRules = sr.rules || [];
    } catch (_) {}

    const sym = window.KinetixChart.getSymbol();
    window.KinetixApp.openSheet('AI Sentinel — Theo dõi Chart Liên tục', `
      <div class="card">
        <div class="card-title">Bật Theo dõi mới cho ${sym}</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 12px;">
          Bắt buộc chọn <strong>Phương pháp giao dịch</strong> hoặc <strong>Hồ sơ Huấn luyện riêng</strong> (VD: Elliott hiện đại nâng cao) trước khi bật. Hệ thống chạy lọc POI 0 đồng theo nến và chỉ gọi AI xác nhận khi chạm điều kiện.
        </p>
        <div class="field">
          <label>Nguồn phương pháp giao dịch (Bắt buộc)</label>
          <select id="snt-method-source" class="select" onchange="window.KinetixAI.onSentinelSourceChange(this.value)">
            <option value="profile">Hồ sơ Huấn luyện của tôi (RAG / Phương pháp riêng)</option>
            <option value="builtin">Phương pháp chuẩn có sẵn (SMC / ICT / Elliott / MSNR...)</option>
          </select>
        </div>
        <div id="snt-profile-wrap" class="field">
          <label>Chọn Hồ sơ Huấn luyện của bạn</label>
          <select id="snt-profile-id" class="select">
            <option value="">-- Chọn hồ sơ (hoặc bấm Huấn luyện để tạo mới) --</option>
            ${profiles.map(p => `<option value="${p.id}">${window.KinetixStorage.escapeHtml(p.name)} (${p.category})</option>`).join('')}
          </select>
        </div>
        <div id="snt-builtin-wrap" class="field hidden">
          <label>Chọn Phương pháp có sẵn</label>
          <select id="snt-builtin-name" class="select">
            ${BUILTIN_METHODS.map(m => `<option value="${m}">${m}</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="field"><label>Điều kiện kích hoạt 0 đồng (POI)</label>
            <select id="snt-poi-trigger" class="select">
              <option value="candle_close">Khi đóng nến khung hiện tại</option>
              <option value="price_above">Giá vượt lên trên mốc...</option>
              <option value="price_below">Giá giảm xuống dưới mốc...</option>
            </select>
          </div>
          <div class="field"><label>Mốc giá POI (nếu chọn vượt/giảm)</label><input id="snt-poi-price" type="number" step="0.01" class="input" placeholder="VD: 2685.50"></div>
        </div>
        <div class="switch-row">
          <span>Bắn nhận định + kế hoạch về Telegram cá nhân</span>
          <input id="snt-tg" type="checkbox" checked>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button class="btn btn-primary" style="flex:1;" onclick="window.KinetixAI.activateSentinelRule()">Bật Theo dõi Liên tục</button>
          <button class="btn" onclick="window.KinetixAI.openTrainingProfilesSheet()">+ Tạo Hồ sơ mới</button>
        </div>
      </div>

      <div style="font-size:13px;font-weight:600;margin:12px 0 8px;">Danh sách Bộ theo dõi đang chạy (${sentinelRules.length})</div>
      ${sentinelRules.map(r => `
        <div class="card">
          <div class="card-title">
            <span>${r.symbol} · ${window.KinetixStorage.escapeHtml(r.method_name || 'Hồ sơ riêng')}</span>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-primary" onclick="window.KinetixAI.runSentinelNow('${r.id}')">Quét AI ngay</button>
              <button class="btn btn-sm btn-bear" onclick="window.KinetixAI.deleteSentinelRule('${r.id}')">Tắt & Xóa</button>
            </div>
          </div>
          <div style="font-size:12px;color:var(--text-secondary);">Điều kiện: ${window.KinetixStorage.escapeHtml(r.poi_conditions?.trigger || 'candle_close')} ${r.poi_conditions?.price ? '@ ' + r.poi_conditions.price : ''}</div>
          ${r.last_analysis?.summary ? `<div style="margin-top:8px;font-size:12px;padding:8px;background:var(--bg-surface-2);border-radius:6px;white-space:pre-wrap;">${window.KinetixStorage.escapeHtml(r.last_analysis.summary).slice(0, 320)}</div>` : ''}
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
    const method_name = src === 'profile'
      ? (profileSel?.options[profileSel.selectedIndex]?.text || '')
      : (builtinSel?.value || '');

    if (src === 'profile' && !profile_id) {
      return window.KinetixApp.toast('Vui lòng chọn 1 Hồ sơ Huấn luyện (hoặc chuyển sang Phương pháp có sẵn) trước khi bật!');
    }
    const trigger = document.getElementById('snt-poi-trigger')?.value || 'candle_close';
    const priceVal = parseFloat(document.getElementById('snt-poi-price')?.value || '0') || null;
    const notify_telegram = Boolean(document.getElementById('snt-tg')?.checked);

    try {
      await window.KinetixStorage.api('/api/sentinel/rules', {
        method: 'POST',
        body: {
          symbol: window.KinetixChart.getSymbol(),
          timeframes: [window.KinetixChart.getTf(), '15m', '1h'],
          method_type: src,
          method_name,
          profile_id,
          poi_conditions: { trigger, price: priceVal },
          model_id: selectedModelId || null,
          notify_telegram,
          is_active: true
        }
      });
      await loadSentinelRules();
      window.KinetixApp.toast(`Đã bật AI Sentinel theo "${method_name}"!`);
      openSentinelModal();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function deleteSentinelRule(id) {
    try {
      await window.KinetixStorage.api(`/api/sentinel/rules/${id}`, { method: 'DELETE' });
      await loadSentinelRules();
      openSentinelModal();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function runSentinelNow(ruleId) {
    const rule = sentinelRules.find(r => r.id === ruleId);
    if (!rule) return;
    window.KinetixApp.toast(`AI Sentinel đang quét ${rule.symbol} theo ${rule.method_name}...`);
    try {
      const res = await window.KinetixStorage.api('/api/ai/chat', {
        method: 'POST',
        body: {
          mode: 'sentinel_eval',
          sentinel_rule_id: rule.id,
          profile_id: rule.profile_id,
          method_name: rule.method_name,
          notify_telegram: Boolean(rule.notify_telegram),
          include_news: true,
          symbol: rule.symbol,
          timeframe: window.KinetixChart.getTf(),
          chart_context: window.KinetixChart.getChartContextForAI(),
          message: `Đánh giá ngay điều kiện vào lệnh hiện tại trên ${rule.symbol} theo đúng phương pháp "${rule.method_name}". Nếu có setup rõ ràng, vẽ vùng POI/Entry/SL/TP lên chart.`
        }
      });
      if (Array.isArray(res.draw_commands) && res.draw_commands.length) {
        window.KinetixChart.applyAiDrawCommands(res.draw_commands);
      }
      window.KinetixApp.toast('AI Sentinel đã hoàn tất phân tích & cập nhật lên Chart.');
      await loadSentinelRules();
      if (document.getElementById('bottom-sheet')?.classList.contains('open')) openSentinelModal();
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  // Dual-trigger local POI / candle close hook (0-cost until condition met)
  function onLiveBar(symbol, tf, bar) {
    if (!sentinelRules.length) return;
    const matching = sentinelRules.filter(r => r.is_active && r.symbol === symbol);
    if (!matching.length) return;
    for (const rule of matching) {
      const cond = rule.poi_conditions || {};
      let triggered = false;
      if (cond.trigger === 'candle_close' && bar.isFinal && bar.time !== lastEvalBarTime) {
        triggered = true;
      } else if (cond.trigger === 'price_above' && cond.price && bar.close >= cond.price && bar.time !== lastEvalBarTime) {
        triggered = true;
      } else if (cond.trigger === 'price_below' && cond.price && bar.close <= cond.price && bar.time !== lastEvalBarTime) {
        triggered = true;
      }
      if (triggered) {
        lastEvalBarTime = bar.time;
        runSentinelNow(rule.id);
      }
    }
  }

  return {
    init,
    sendMessage,
    applyQuickPrompt,
    toggleFast,
    toggleBacktestLoop,
    toggleWebSearch,
    toggleVoice,
    newConversation,
    openConversationsSheet,
    loadConversation,
    deleteConversation,
    openModelPickerSheet,
    filterModels,
    selectModel,
    openTrainingProfilesSheet,
    saveTrainingProfile,
    uploadProfileDoc,
    selectProfile,
    deleteProfile,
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
