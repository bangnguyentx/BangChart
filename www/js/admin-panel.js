/**
 * Kinetix Super Admin Panel (9 Full Dynamic Tabs — Zero Hardcoded Paid Plans)
 * Includes exact VietQR (SePay/Casso) Configuration Card, Dynamic Plan & BG Image Builder,
 * 2 One-Click Free Plan Presets (Open 5A / Strict 5C), API Key Pool & /models Scanner,
 * AI Security Firewall Audit Logs, Pine & Macro Moderation, and JSON Backup/Restore.
 */
window.KinetixAdmin = (function () {
  const TABS = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'payment', label: 'Thanh toán & Tích hợp' },
    { id: 'plans', label: 'Gói & Quyền' },
    { id: 'vouchers', label: 'Key & Voucher' },
    { id: 'models', label: 'API & Model' },
    { id: 'users', label: 'Người dùng' },
    { id: 'content', label: 'Pine & Macro' },
    { id: 'security', label: 'An ninh AI' },
    { id: 'system', label: 'Hệ thống' }
  ];

  const VN_BANKS = [
    ['MB', 'MBBank (MB)'], ['VCB', 'Vietcombank (VCB)'], ['TCB', 'Techcombank (TCB)'],
    ['ACB', 'ACB'], ['VPB', 'VPBank (VPB)'], ['TPB', 'TPBank (TPB)'],
    ['BIDV', 'BIDV'], ['ICB', 'VietinBank (ICB)'], ['VIB', 'VIB'], ['MSB', 'MSB']
  ];

  let activeTab = 'overview';
  let cachedSettings = null;
  let cachedMeta = {};

  function open() {
    const modal = document.getElementById('admin-modal');
    if (!modal) return;
    modal.classList.add('open');
    renderTabsBar();
    loadTab(activeTab);
  }

  function close() {
    document.getElementById('admin-modal')?.classList.remove('open');
  }

  function renderTabsBar() {
    const bar = document.getElementById('admin-tabs-bar');
    if (!bar) return;
    bar.innerHTML = TABS.map(t => `
      <button class="admin-tab-pill ${activeTab === t.id ? 'active' : ''}" onclick="window.KinetixAdmin.switchTab('${t.id}')">${t.label}</button>
    `).join('');
  }

  function switchTab(id) {
    activeTab = id;
    renderTabsBar();
    loadTab(id);
  }

  function reloadCurrentTab() {
    loadTab(activeTab);
  }

  async function loadTab(id) {
    const body = document.getElementById('admin-panel-body');
    if (!body) return;
    body.innerHTML = '<div class="card">Đang tải dữ liệu quản trị...</div>';
    try {
      if (id === 'overview') await renderOverview(body);
      else if (id === 'payment') await renderPaymentTab(body);
      else if (id === 'plans') await renderPlansTab(body);
      else if (id === 'vouchers') await renderVouchersTab(body);
      else if (id === 'models') await renderModelsTab(body);
      else if (id === 'users') await renderUsersTab(body);
      else if (id === 'content') await renderContentTab(body);
      else if (id === 'security') await renderSecurityTab(body);
      else if (id === 'system') await renderSystemTab(body);
    } catch (err) {
      body.innerHTML = `<div class="card" style="color:var(--bear);">Lỗi tải dữ liệu: ${window.KinetixStorage.escapeHtml(err.message)}</div>`;
    }
  }

  // TAB 1: OVERVIEW
  async function renderOverview(body) {
    const data = await window.KinetixStorage.api('/api/admin/overview');
    const s = data.stats || {};
    body.innerHTML = `
      <div class="grid-3">
        <div class="card"><div style="font-size:12px;color:var(--text-secondary);">Tổng người dùng</div><div class="mono" style="font-size:24px;font-weight:600;margin-top:4px;">${s.total_users || 0}</div></div>
        <div class="card"><div style="font-size:12px;color:var(--text-secondary);">Doanh thu thật (VND)</div><div class="mono" style="font-size:24px;font-weight:600;color:var(--bull);margin-top:4px;">${Number(s.revenue_vnd || 0).toLocaleString()}đ</div></div>
        <div class="card"><div style="font-size:12px;color:var(--text-secondary);">Đơn đã thanh toán</div><div class="mono" style="font-size:24px;font-weight:600;margin-top:4px;">${s.paid_orders || 0}</div></div>
        <div class="card"><div style="font-size:12px;color:var(--text-secondary);">Cảnh báo An ninh AI (Mở)</div><div class="mono" style="font-size:24px;font-weight:600;color:${s.open_security_alerts > 0 ? 'var(--bear)' : 'var(--text-primary)'};margin-top:4px;">${s.open_security_alerts || 0}</div></div>
        <div class="card"><div style="font-size:12px;color:var(--text-secondary);">Pine Script chờ duyệt</div><div class="mono" style="font-size:24px;font-weight:600;margin-top:4px;">${s.pending_pine_scripts || 0}</div></div>
        <div class="card"><div style="font-size:12px;color:var(--text-secondary);">Lượt trả lời AI</div><div class="mono" style="font-size:24px;font-weight:600;margin-top:4px;">${s.total_ai_replies || 0}</div></div>
      </div>
      <div class="card">
        <div class="card-title">Đường dẫn tích hợp hệ thống</div>
        <div class="field"><label>SePay Webhook URL</label><div style="display:flex;gap:8px;"><input class="input mono" readonly value="${data.webhook_url_sepay}"><button class="btn" onclick="window.KinetixAdmin.copyText('${data.webhook_url_sepay}')">Copy URL</button></div></div>
        <div class="field"><label>Google OAuth Authorized Redirect URI</label><div style="display:flex;gap:8px;"><input class="input mono" readonly value="${data.oauth_redirect_uri}"><button class="btn" onclick="window.KinetixAdmin.copyText('${data.oauth_redirect_uri}')">Copy URL</button></div></div>
      </div>
    `;
  }

  // TAB 2: PAYMENT (VIETQR SEPAY / CASSO CARD + HOLIDAY PROMO + TRIAL)
  async function renderPaymentTab(body) {
    const res = await window.KinetixStorage.api('/api/admin/settings');
    cachedSettings = res.settings;
    cachedMeta = res;
    const p = res.settings.payment || {};
    const pr = res.settings.promo || {};
    const tr = res.settings.trial || {};
    const plansRes = await window.KinetixStorage.api('/api/admin/plans');
    const plans = plansRes.plans || [];

    body.innerHTML = `
      <div class="card">
        <div class="card-title">Cấu hình Thanh toán VietQR Tự động (SePay / Casso)</div>
        <div class="grid-2">
          <div class="field">
            <label>Mã Ngân hàng</label>
            <select id="adm-bank-code" class="select">
              <option value="">-- Chọn ngân hàng --</option>
              ${VN_BANKS.map(([code, name]) => `<option value="${code}" ${p.bank_code === code ? 'selected' : ''}>${name}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Số tài khoản</label>
            <input id="adm-acc-no" class="input mono" value="${window.KinetixStorage.escapeHtml(p.account_no || '')}" placeholder="Nhập số tài khoản ngân hàng">
          </div>
          <div class="field">
            <label>Chủ tài khoản (Không dấu)</label>
            <input id="adm-acc-name" class="input" value="${window.KinetixStorage.escapeHtml(p.account_name || '')}" placeholder="VD: NGUYEN VAN A">
          </div>
          <div class="field">
            <label>Webhook Secret (SePay/Casso)</label>
            <input id="adm-wh-secret" type="password" class="input" value="${window.KinetixStorage.escapeHtml(p.webhook_secret || '')}" placeholder="Nhập API Key / Secret webhook">
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;margin:8px 0 12px;background:var(--bg-surface-2);padding:10px;border-radius:10px;border:1px solid var(--border-subtle);">
          <div class="mono" style="flex:1;min-width:0;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${res.webhook_url_sepay}</div>
          <button class="btn btn-sm" onclick="window.KinetixAdmin.copyText('${res.webhook_url_sepay}')">Copy URL</button>
        </div>
        <div class="grid-2">
          <div class="field"><label>Tiền tố mã đơn (VD: KTX)</label><input id="adm-order-prefix" class="input" value="${window.KinetixStorage.escapeHtml(p.order_prefix || 'KTX')}"></div>
          <div class="field"><label>Thời gian khóa giá QR (phút)</label><input id="adm-lock-min" type="number" class="input" value="${p.order_lock_minutes || 15}"></div>
        </div>
        <div class="switch-row">
          <span>Chế độ Test mua gói (Sandbox — cho phép Admin duyệt đơn thử)</span>
          <input id="adm-sandbox" type="checkbox" ${p.sandbox_mode ? 'checked' : ''}>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixAdmin.savePaymentSettings()">Lưu cấu hình Thanh toán</button>
          <button class="btn" onclick="window.KinetixAdmin.testVietQr()">Test tạo QR (10,000đ)</button>
        </div>
        <div id="adm-test-qr-box" style="margin-top:12px;"></div>
      </div>

      <div class="card">
        <div class="card-title">Chiến dịch Khuyến mãi Ngày lễ (Giờ VN)</div>
        <div class="switch-row"><span>Bật chiến dịch khuyến mãi</span><input id="adm-promo-on" type="checkbox" ${pr.enabled ? 'checked' : ''}></div>
        <div class="grid-2" style="margin-top:8px;">
          <div class="field"><label>Tên sự kiện</label><input id="adm-promo-title" class="input" value="${window.KinetixStorage.escapeHtml(pr.title || '')}" placeholder="VD: Siêu sale cuối năm"></div>
          <div class="field"><label>Trần cộng dồn tối đa (%)</label><input id="adm-promo-cap" type="number" class="input" value="${pr.max_stack_percent || 50}"></div>
          <div class="field"><label>Giảm giá mua gói (%)</label><input id="adm-promo-disc" type="number" class="input" value="${pr.plan_discount_percent || 0}"></div>
          <div class="field"><label>Thưởng nạp ví (%)</label><input id="adm-promo-bonus" type="number" class="input" value="${pr.wallet_bonus_percent || 0}"></div>
        </div>
        <button class="btn btn-primary" onclick="window.KinetixAdmin.savePromoAndTrial()">Lưu Khuyến mãi & Trial</button>
      </div>

      <div class="card">
        <div class="card-title">Tặng Dùng thử (Trial) Tự động cho Tài khoản mới</div>
        <div class="switch-row"><span>Tự động tặng Trial khi đăng ký mới</span><input id="adm-trial-on" type="checkbox" ${tr.enabled ? 'checked' : ''}></div>
        <div class="grid-3" style="margin-top:8px;">
          <div class="field"><label>Gói tặng Trial</label>
            <select id="adm-trial-plan" class="select">
              <option value="">-- Chọn gói đã tạo --</option>
              ${plans.filter(x => !x.is_default).map(x => `<option value="${x.id}" ${tr.target_plan_id === x.id ? 'selected' : ''}>${window.KinetixStorage.escapeHtml(x.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Số ngày Trial</label><input id="adm-trial-days" type="number" class="input" value="${tr.days || 3}"></div>
          <div class="field"><label>Token tặng kèm</label><input id="adm-trial-tokens" type="number" class="input" value="${tr.bonus_tokens || 50000}"></div>
        </div>
      </div>
    `;
  }

  async function savePaymentSettings() {
    await window.KinetixStorage.api('/api/admin/settings', {
      method: 'PUT',
      body: {
        payment: {
          bank_code: document.getElementById('adm-bank-code').value,
          account_no: document.getElementById('adm-acc-no').value.trim(),
          account_name: document.getElementById('adm-acc-name').value.trim().toUpperCase(),
          webhook_secret: document.getElementById('adm-wh-secret').value.trim(),
          order_prefix: document.getElementById('adm-order-prefix').value.trim().toUpperCase() || 'KTX',
          order_lock_minutes: Number(document.getElementById('adm-lock-min').value || 15),
          sandbox_mode: document.getElementById('adm-sandbox').checked
        }
      }
    });
    window.KinetixApp.toast('Đã lưu cấu hình VietQR (SePay/Casso) thành công.');
  }

  async function testVietQr() {
    const box = document.getElementById('adm-test-qr-box');
    try {
      const res = await window.KinetixStorage.api('/api/admin/settings/test-qr', {
        method: 'POST',
        body: {
          bank_code: document.getElementById('adm-bank-code').value,
          account_no: document.getElementById('adm-acc-no').value.trim(),
          account_name: document.getElementById('adm-acc-name').value.trim().toUpperCase(),
          amount: 10000
        }
      });
      box.innerHTML = `<div style="text-align:center;padding:12px;background:var(--bg-surface-2);border-radius:10px;">
        <img src="${res.qr_url}" alt="VietQR Test" style="max-width:220px;border-radius:8px;background:#fff;padding:6px;">
        <div class="mono" style="margin-top:6px;font-size:12px;">Nội dung CK: <strong>${res.order_code}</strong> · 10,000đ</div>
      </div>`;
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function savePromoAndTrial() {
    await window.KinetixStorage.api('/api/admin/settings', {
      method: 'PUT',
      body: {
        promo: {
          enabled: document.getElementById('adm-promo-on').checked,
          title: document.getElementById('adm-promo-title').value.trim(),
          max_stack_percent: Number(document.getElementById('adm-promo-cap').value || 50),
          plan_discount_percent: Number(document.getElementById('adm-promo-disc').value || 0),
          wallet_bonus_percent: Number(document.getElementById('adm-promo-bonus').value || 0)
        },
        trial: {
          enabled: document.getElementById('adm-trial-on').checked,
          target_plan_id: document.getElementById('adm-trial-plan').value,
          days: Number(document.getElementById('adm-trial-days').value || 3),
          bonus_tokens: Number(document.getElementById('adm-trial-tokens').value || 50000)
        }
      }
    });
    window.KinetixApp.toast('Đã lưu chiến dịch Khuyến mãi & Trial.');
  }

  // TAB 3: DYNAMIC PLANS & FEATURE MATRIX (NO HARDCODED PAID PLANS + 5A/5C PRESETS + PLAN BG UPLOAD)
  async function renderPlansTab(body) {
    const [plansRes, modelsRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/plans'),
      window.KinetixStorage.api('/api/admin/models')
    ]);
    const plans = plansRes.plans || [];
    const models = modelsRes.models || [];
    window._admPlans = plans;
    window._admModels = models;

    body.innerHTML = `
      <div class="card">
        <div class="card-title">Thiết lập nhanh 1 chạm cho Gói Thường (Mặc định)</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixAdmin.applyFreePreset('open_5a')">Preset 5A: Mở rộng (Replay + 3 Ind + 10 lượt AI)</button>
          <button class="btn btn-bear" onclick="window.KinetixAdmin.applyFreePreset('strict_5c')">Preset 5C: Khóa chặt (Chỉ Chart + Vẽ cơ bản)</button>
          <button class="btn" onclick="window.KinetixAdmin.openPlanEditor(null)">+ Tạo Gói trả phí mới</button>
        </div>
      </div>

      <div class="grid-2">
        ${plans.map(p => {
          const bg = p.bg_media_id ? `${window.KinetixStorage.getApiBase()}/api/media/${p.bg_media_id}` : (p.bg_image_url || '');
          const f = p.features || {};
          return `
            <div class="plan-card" style="${bg ? `background-image:url('${bg}')` : ''}">
              ${bg ? '<div class="plan-card-scrim"></div>' : ''}
              <div class="plan-card-inner">
                <div class="card-title">
                  <span>${window.KinetixStorage.escapeHtml(p.name)} <small class="mono">(Rank ${p.rank})</small></span>
                  <div style="display:flex;gap:6px;">
                    <button class="btn btn-sm" onclick="window.KinetixAdmin.openPlanEditor('${p.id}')">Sửa</button>
                    ${!p.is_default ? `<button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.deletePlan('${p.id}')">Xóa</button>` : ''}
                  </div>
                </div>
                <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">${window.KinetixStorage.escapeHtml(p.description || '')}</div>
                <div style="font-size:12px;line-height:1.6;">
                  Replay: <strong>${f.allow_replay ? 'Bật' : 'Tắt'}</strong> ·
                  AI: <strong>${f.allow_ai ? `Bật (${f.daily_ai_limit}/ngày)` : 'Tắt'}</strong> ·
                  Sentinel: <strong>${f.allow_sentinel ? 'Bật' : 'Tắt'}</strong> ·
                  NFP: <strong>${f.allow_nfp_analyzer ? 'Bật' : 'Tắt'}</strong> ·
                  Pine: <strong>${f.allow_pinescript ? 'Bật' : 'Tắt'}</strong> ·
                  Max Ind: <strong>${f.max_indicators || 0}</strong>
                </div>
                <div class="mono" style="margin-top:8px;font-size:12px;color:var(--bull);">
                  ${(p.prices || []).map(pr => `${pr.label}: ${Number(pr.price_vnd).toLocaleString()}đ`).join(' | ') || (p.is_default ? 'Miễn phí mặc định' : 'Chưa đặt giá')}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  async function applyFreePreset(preset) {
    await window.KinetixStorage.api('/api/admin/plans/free-preset', { method: 'POST', body: { preset } });
    window.KinetixApp.toast(`Đã áp dụng Preset ${preset === 'strict_5c' ? '5C Khóa chặt' : '5A Mở rộng'} cho Gói Thường.`);
    loadTab('plans');
  }

  function openPlanEditor(planId) {
    const plan = (window._admPlans || []).find(p => p.id === planId) || {
      id: '', slug: '', name: '', description: '', badge_text: 'PRO', rank: 1, accent_color: '#2962FF',
      bg_media_id: '', bg_image_url: '',
      prices: [{ label: '1 Tháng', days: 30, price_vnd: 99000 }, { label: '1 Năm', days: 365, price_vnd: 890000 }],
      features: {
        allow_replay: true, allow_paper_trading: true, allow_ai: true, allow_ai_indicator_gen: true,
        allow_sentinel: true, allow_pinescript: true, allow_pine_publish: true, allow_nfp_analyzer: true,
        allow_news: true, allow_training_profiles: true, allow_journal: true, allow_telegram_alerts: true,
        max_indicators: 15, max_alerts: 30, max_watchlists: 10, max_devices: 3, daily_ai_limit: 100, allowed_models: ['*']
      }
    };
    const f = plan.features || {};
    const pricesText = (plan.prices || []).map(p => `${p.label}|${p.days}|${p.price_vnd}`).join('\n');
    const allowedModelsStr = Array.isArray(f.allowed_models) ? f.allowed_models.join(',') : '*';

    window.KinetixApp.openSheet(plan.id ? `Chỉnh sửa Gói: ${plan.name}` : 'Tạo Gói Dịch Vụ Động mới', `
      <input type="hidden" id="pe-id" value="${plan.id || ''}">
      <input type="hidden" id="pe-bg-media-id" value="${plan.bg_media_id || ''}">
      <div class="grid-2">
        <div class="field"><label>Tên gói</label><input id="pe-name" class="input" value="${window.KinetixStorage.escapeHtml(plan.name)}"></div>
        <div class="field"><label>Hạng gói (Rank — chống hạ cấp ngược)</label><input id="pe-rank" type="number" class="input" value="${plan.rank}" ${plan.id === 'free' ? 'disabled' : ''}></div>
      </div>
      <div class="field"><label>Mô tả ngắn hiển thị cho User</label><input id="pe-desc" class="input" value="${window.KinetixStorage.escapeHtml(plan.description || '')}"></div>
      <div class="card" style="padding:12px;">
        <div style="font-size:12px;font-weight:600;margin-bottom:8px;">Ảnh nền thẻ Gói (Upload WebP <=180KB HOẶC dán URL ngoài)</div>
        <div style="display:flex;gap:8px;margin-bottom:8px;">
          <input type="file" id="pe-bg-file" accept="image/*" class="hidden" onchange="window.KinetixAdmin.uploadPlanBg(this)">
          <button class="btn btn-sm" onclick="document.getElementById('pe-bg-file').click()">Upload ảnh nén WebP</button>
          <span id="pe-bg-status" style="font-size:11px;color:var(--text-secondary);align-self:center;">${plan.bg_media_id ? 'Đã gắn Media ID: ' + plan.bg_media_id : 'Chưa upload'}</span>
        </div>
        <input id="pe-bg-url" class="input" value="${window.KinetixStorage.escapeHtml(plan.bg_image_url || '')}" placeholder="Hoặc dán URL ảnh ngoài (https://...)">
      </div>

      ${plan.id !== 'free' ? `
        <div class="field">
          <label>Bảng giá chu kỳ (mỗi dòng: Tên chu kỳ|Số ngày|Giá VND)</label>
          <textarea id="pe-prices" class="textarea mono">${pricesText}</textarea>
        </div>` : ''}

      <div class="card" style="padding:12px;">
        <div style="font-size:12px;font-weight:600;margin-bottom:6px;">Ma trận Quyền tính năng (Bật / Tắt toàn quyền)</div>
        ${[
          ['allow_replay', 'Bar Replay từng nến'],
          ['allow_paper_trading', 'Paper Trading & Tính Lot Risk%'],
          ['allow_ai', 'Trợ lý Quant AI'],
          ['allow_ai_indicator_gen', 'AI tự viết Chỉ báo lên Chart'],
          ['allow_sentinel', 'AI Sentinel Theo dõi Chart liên tục'],
          ['allow_training_profiles', 'Huấn luyện AI (Elliott/ICT + Upload RAG)'],
          ['allow_pinescript', 'Dùng & Nạp Pine Script'],
          ['allow_pine_publish', 'Đăng chia sẻ Pine Script cộng đồng'],
          ['allow_nfp_analyzer', 'Bộ phân tích Tin mạnh NFP/CPI/FOMC'],
          ['allow_telegram_alerts', 'Bắn cảnh báo về Telegram'],
          ['allow_journal', 'Nhật ký giao dịch chụp chart']
        ].map(([k, lbl]) => `<div class="switch-row"><span>${lbl}</span><input type="checkbox" data-pf="${k}" ${f[k] ? 'checked' : ''}></div>`).join('')}
      </div>

      <div class="grid-2">
        <div class="field"><label>Số chỉ báo tối đa</label><input id="pe-max-ind" type="number" class="input" value="${f.max_indicators ?? 5}"></div>
        <div class="field"><label>Lượt AI tối đa/ngày</label><input id="pe-ai-day" type="number" class="input" value="${f.daily_ai_limit ?? 20}"></div>
        <div class="field"><label>Số cảnh báo tối đa</label><input id="pe-max-alt" type="number" class="input" value="${f.max_alerts ?? 10}"></div>
        <div class="field"><label>Số thiết bị tối đa</label><input id="pe-max-dev" type="number" class="input" value="${f.max_devices ?? 2}"></div>
      </div>
      <div class="field">
        <label>Danh sách Model AI được phép (* = tất cả, hoặc danh sách model_id cách bằng dấu phẩy)</label>
        <input id="pe-models" class="input mono" value="${window.KinetixStorage.escapeHtml(allowedModelsStr)}">
      </div>
      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixAdmin.savePlanEditor()">Lưu Gói Dịch Vụ</button>
    `, true);
  }

  async function uploadPlanBg(inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const comp = await window.KinetixStorage.compressImageSafe(file, 180000, 1080);
      const up = await window.KinetixStorage.api('/api/media/upload', {
        method: 'POST',
        body: { purpose: 'plan_bg', data_base64: comp.data_base64, mime_type: comp.mime_type, contrast_text: comp.contrast_text }
      });
      document.getElementById('pe-bg-media-id').value = up.id;
      document.getElementById('pe-bg-status').textContent = `Đã nén & lưu (${Math.round((up.size_bytes || 0) / 1024)}KB)`;
      window.KinetixApp.toast('Upload ảnh nền gói thành công!');
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function savePlanEditor() {
    const id = document.getElementById('pe-id').value || undefined;
    const name = document.getElementById('pe-name').value.trim();
    if (!name) return window.KinetixApp.toast('Vui lòng nhập tên gói.');
    const features = {};
    document.querySelectorAll('[data-pf]').forEach(el => { features[el.dataset.pf] = el.checked; });
    features.max_indicators = Number(document.getElementById('pe-max-ind').value || 5);
    features.daily_ai_limit = Number(document.getElementById('pe-ai-day').value || 10);
    features.max_alerts = Number(document.getElementById('pe-max-alt').value || 5);
    features.max_devices = Number(document.getElementById('pe-max-dev').value || 2);
    features.allowed_models = document.getElementById('pe-models').value.split(',').map(s => s.trim()).filter(Boolean);

    const prices = [];
    const pricesEl = document.getElementById('pe-prices');
    if (pricesEl) {
      for (const line of pricesEl.value.split(/\r?\n/).filter(Boolean)) {
        const [label, days, price] = line.split('|').map(s => s.trim());
        if (label && Number(days) > 0 && Number(price) > 0) {
          prices.push({ label, days: Number(days), price_vnd: Number(price) });
        }
      }
    }

    await window.KinetixStorage.api('/api/admin/plans', {
      method: 'POST',
      body: {
        id,
        name,
        rank: id === 'free' ? 0 : Number(document.getElementById('pe-rank').value || 1),
        description: document.getElementById('pe-desc').value.trim(),
        bg_media_id: document.getElementById('pe-bg-media-id').value || null,
        bg_image_url: document.getElementById('pe-bg-url').value.trim() || null,
        prices,
        features
      }
    });
    window.KinetixApp.closeSheet();
    window.KinetixApp.toast('Đã lưu gói dịch vụ!');
    loadTab('plans');
  }

  async function deletePlan(id) {
    if (!confirm('Xóa gói này?')) return;
    await window.KinetixStorage.api(`/api/admin/plans/${id}`, { method: 'DELETE' });
    loadTab('plans');
  }

  // TAB 4: VOUCHERS
  async function renderVouchersTab(body) {
    const res = await window.KinetixStorage.api('/api/admin/vouchers');
    const list = res.vouchers || [];
    body.innerHTML = `
      <div class="card">
        <div class="card-title">Tạo Key Quà Tặng / Mã Giảm Giá</div>
        <div class="grid-3">
          <div class="field"><label>Mã Code</label><input id="vc-code" class="input mono" placeholder="VD: KTX2026"></div>
          <div class="field"><label>Loại</label>
            <select id="vc-type" class="select">
              <option value="percent">Giảm % đơn hàng</option>
              <option value="fixed_vnd">Giảm tiền VND</option>
              <option value="gift_tokens">Tặng AI Tokens</option>
              <option value="gift_plan">Tặng ngày Gói</option>
            </select>
          </div>
          <div class="field"><label>Giá trị (% / VND / Tokens)</label><input id="vc-val" type="number" class="input" value="20"></div>
        </div>
        <button class="btn btn-primary" onclick="window.KinetixAdmin.createVoucher()">Tạo mã mới</button>
      </div>
      <div class="card">
        <table class="data-table">
          <thead><tr><th>Mã</th><th>Loại</th><th>Giá trị</th><th>Lượt dùng</th><th></th></tr></thead>
          <tbody>
            ${list.map(v => `<tr>
              <td class="mono"><strong>${v.code}</strong></td>
              <td>${v.voucher_type}</td>
              <td class="mono">${Number(v.value).toLocaleString()}</td>
              <td class="mono">${v.used_count}/${v.max_uses}</td>
              <td><button class="btn btn-sm btn-ghost" onclick="window.KinetixAdmin.deleteVoucher('${v.id}')">Xóa</button></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function createVoucher() {
    await window.KinetixStorage.api('/api/admin/vouchers', {
      method: 'POST',
      body: {
        code: document.getElementById('vc-code').value.trim().toUpperCase(),
        voucher_type: document.getElementById('vc-type').value,
        value: Number(document.getElementById('vc-val').value || 10)
      }
    });
    window.KinetixApp.toast('Đã tạo mã khuyến mãi.');
    loadTab('vouchers');
  }

  async function deleteVoucher(id) {
    await window.KinetixStorage.api(`/api/admin/vouchers/${id}`, { method: 'DELETE' });
    loadTab('vouchers');
  }

  // TAB 5: API PROVIDERS (KEY POOL) & AI MODELS (/models SCAN)
  async function renderModelsTab(body) {
    const [pRes, mRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/providers'),
      window.KinetixStorage.api('/api/admin/models')
    ]);
    const providers = pRes.providers || [];
    const models = mRes.models || [];
    body.innerHTML = `
      <div class="card">
        <div class="card-title">Thêm Nguồn API AI (Key Pool xoay vòng tự động)</div>
        <div class="grid-3">
          <div class="field"><label>Tên nguồn</label><input id="ap-name" class="input" placeholder="VD: OpenAI / Gemini / DeepSeek"></div>
          <div class="field"><label>Chuẩn giao thức</label>
            <select id="ap-type" class="select">
              <option value="openai_compatible">OpenAI-Compatible (/v1)</option>
              <option value="gemini">Google Gemini API</option>
              <option value="anthropic">Anthropic Claude API</option>
            </select>
          </div>
          <div class="field"><label>Base URL</label><input id="ap-url" class="input mono" value="https://api.openai.com/v1"></div>
        </div>
        <div class="field"><label>Danh sách API Key (mỗi dòng 1 Key để xoay vòng tự động)</label><textarea id="ap-keys" class="textarea mono" placeholder="sk-..."></textarea></div>
        <button class="btn btn-primary" onclick="window.KinetixAdmin.saveProvider()">Lưu nguồn API</button>
      </div>

      ${providers.map(p => `
        <div class="card">
          <div class="card-title">
            <span>${window.KinetixStorage.escapeHtml(p.name)} <small class="mono">(${p.provider_type} · ${(p.api_keys || []).length} keys)</small></span>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-primary" onclick="window.KinetixAdmin.scanProviderModels('${p.id}')">Quét /models</button>
              <button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.deleteProvider('${p.id}')">Xóa</button>
            </div>
          </div>
          <div class="mono" style="font-size:11px;color:var(--text-secondary);">${window.KinetixStorage.escapeHtml(p.base_url)}</div>
          <div id="scan-out-${p.id}" style="margin-top:8px;"></div>
        </div>
      `).join('')}

      <div class="card">
        <div class="card-title">Thêm / Sửa Model AI cho người dùng</div>
        <div class="grid-3">
          <div class="field"><label>Nguồn API</label>
            <select id="am-prov" class="select">${providers.map(p => `<option value="${p.id}">${window.KinetixStorage.escapeHtml(p.name)}</option>`).join('')}</select>
          </div>
          <div class="field"><label>Model ID chính xác</label><input id="am-id" class="input mono" placeholder="gpt-4o-mini / gemini-2.5-flash"></div>
          <div class="field"><label>Tên hiển thị</label><input id="am-name" class="input" placeholder="Gemini 2.5 Flash"></div>
          <div class="field"><label>Hệ số nhân Token (VD: 1.0, 4.0)</label><input id="am-mult" type="number" step="0.1" class="input" value="1.0"></div>
        </div>
        <button class="btn btn-primary" onclick="window.KinetixAdmin.saveModel()">Thêm Model</button>
        <table class="data-table" style="margin-top:12px;">
          <thead><tr><th>Tên hiển thị</th><th>Model ID</th><th>Hệ số</th><th></th></tr></thead>
          <tbody>
            ${models.map(m => `<tr>
              <td><strong>${window.KinetixStorage.escapeHtml(m.display_name)}</strong></td>
              <td class="mono">${window.KinetixStorage.escapeHtml(m.model_id)}</td>
              <td class="mono">x${m.token_multiplier}</td>
              <td><button class="btn btn-sm btn-ghost" onclick="window.KinetixAdmin.deleteModel('${m.id}')">Xóa</button></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function saveProvider() {
    await window.KinetixStorage.api('/api/admin/providers', {
      method: 'POST',
      body: {
        name: document.getElementById('ap-name').value.trim(),
        provider_type: document.getElementById('ap-type').value,
        base_url: document.getElementById('ap-url').value.trim(),
        api_keys: document.getElementById('ap-keys').value
      }
    });
    window.KinetixApp.toast('Đã thêm nguồn API.');
    loadTab('models');
  }

  async function scanProviderModels(provId) {
    const out = document.getElementById(`scan-out-${provId}`);
    if (out) out.textContent = 'Đang quét /models...';
    try {
      const res = await window.KinetixStorage.api(`/api/admin/providers/${provId}/scan-models`, { method: 'POST' });
      const list = res.models || [];
      if (out) {
        out.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px;">${list.slice(0, 24).map(mid => `
          <button class="chip-btn" onclick="document.getElementById('am-prov').value='${provId}';document.getElementById('am-id').value='${mid}';document.getElementById('am-name').value='${mid}';">${mid}</button>
        `).join('')}</div>`;
      }
    } catch (err) {
      if (out) out.textContent = err.message;
    }
  }

  async function deleteProvider(id) {
    await window.KinetixStorage.api(`/api/admin/providers/${id}`, { method: 'DELETE' });
    loadTab('models');
  }

  async function saveModel() {
    await window.KinetixStorage.api('/api/admin/models', {
      method: 'POST',
      body: {
        provider_id: document.getElementById('am-prov').value,
        model_id: document.getElementById('am-id').value.trim(),
        display_name: document.getElementById('am-name').value.trim(),
        token_multiplier: Number(document.getElementById('am-mult').value || 1)
      }
    });
    window.KinetixApp.toast('Đã thêm Model AI.');
    loadTab('models');
  }

  async function deleteModel(id) {
    await window.KinetixStorage.api(`/api/admin/models/${id}`, { method: 'DELETE' });
    loadTab('models');
  }

  // TAB 6: USERS (9 QUICK ACTIONS)
  async function renderUsersTab(body) {
    const res = await window.KinetixStorage.api('/api/admin/users');
    const users = res.users || [];
    body.innerHTML = `
      <div class="card">
        <div class="card-title">Quản lý Người dùng (${users.length})</div>
        ${users.map(u => `
          <div class="card" style="background:var(--bg-surface-2);padding:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <strong>${window.KinetixStorage.escapeHtml(u.email)}</strong>
                <span class="chip-btn" style="margin-left:6px;">${u.role} · ${u.plan_id}</span>
                ${u.is_banned ? '<span class="chg-pill chg-down">BỊ KHÓA</span>' : ''}
                ${u.ai_banned ? '<span class="chg-pill chg-down">CẤM AI</span>' : ''}
                <div class="mono" style="font-size:11px;color:var(--text-secondary);margin-top:4px;">Ví: ${Number(u.wallet_balance).toLocaleString()}đ · Tokens: ${Number(u.token_balance).toLocaleString()} · AI hôm nay: ${u.daily_ai_used}</div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'add_wallet')">+ Cộng Ví</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'add_tokens')">+ Token</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'set_password')">Đổi MK</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'reset_daily_limit')">Reset lượt</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'reset_devices')">Reset máy</button>
                <button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.userAction('${u.id}', 'toggle_ban')">${u.is_banned ? 'Mở khóa' : 'Khóa TK'}</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  async function userAction(userId, action) {
    let body = { action };
    if (action === 'add_wallet') {
      const amt = prompt('Nhập số tiền VND muốn cộng (nhập số âm để trừ):', '50000');
      if (amt === null) return;
      body.amount = Number(amt);
    } else if (action === 'add_tokens') {
      const amt = prompt('Nhập số AI Token muốn cộng:', '100000');
      if (amt === null) return;
      body.amount = Number(amt);
    } else if (action === 'set_password') {
      const pwd = prompt('Nhập mật khẩu mới cho người dùng (tối thiểu 6 ký tự):');
      if (!pwd) return;
      body.new_password = pwd;
    }
    await window.KinetixStorage.api(`/api/admin/users/${userId}/action`, { method: 'POST', body });
    window.KinetixApp.toast('Đã cập nhật tài khoản người dùng.');
    loadTab('users');
  }

  // TAB 7: PINE MODERATION & MACRO EVENTS
  async function renderContentTab(body) {
    const [pRes, mRes, sRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/pine-pending'),
      window.KinetixStorage.api('/api/macro/events'),
      window.KinetixStorage.api('/api/admin/settings')
    ]);
    const pineMode = sRes.settings?.general?.pine_mode || 'require_approval';
    const scripts = pRes.scripts || [];
    const events = mRes.events || [];
    body.innerHTML = `
      <div class="card">
        <div class="card-title">Chế độ Kho Pine Script Cộng đồng</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select id="adm-pine-mode" class="select" style="max-width:280px;">
            <option value="open_community" ${pineMode === 'open_community' ? 'selected' : ''}>Mở cộng đồng (Tự đăng ngay)</option>
            <option value="require_approval" ${pineMode === 'require_approval' ? 'selected' : ''}>Duyệt trước (Admin kiểm duyệt)</option>
            <option value="admin_only" ${pineMode === 'admin_only' ? 'selected' : ''}>Chỉ Admin đăng cộng đồng</option>
          </select>
          <button class="btn btn-primary" onclick="window.KinetixAdmin.savePineMode()">Lưu chế độ</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Kiểm duyệt Pine Script (${scripts.length})</div>
        ${scripts.map(s => `
          <div class="switch-row">
            <div>
              <strong>${window.KinetixStorage.escapeHtml(s.title)}</strong> <small class="mono">(${s.visibility})</small>
              <div style="font-size:11px;color:var(--text-secondary);">Tác giả: ${window.KinetixStorage.escapeHtml(s.author_name)}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-bull" onclick="window.KinetixAdmin.moderatePine('${s.id}', 'approve')">Duyệt</button>
              <button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.moderatePine('${s.id}', 'reject')">Từ chối</button>
            </div>
          </div>
        `).join('') || '<p style="color:var(--text-secondary);">Không có Pine Script nào chờ duyệt.</p>'}
      </div>

      <div class="card">
        <div class="card-title">Lịch Sự kiện Kinh tế Vĩ mô (NFP / CPI / FOMC)</div>
        <div class="grid-3">
          <div class="field"><label>Mã sự kiện</label><input id="me-code" class="input" value="NFP"></div>
          <div class="field"><label>Tiêu đề</label><input id="me-title" class="input" placeholder="US Non-Farm Payrolls"></div>
          <div class="field"><label>Ngày giờ UTC (ISO)</label><input id="me-time" class="input mono" value="2027-01-08T13:30:00Z"></div>
        </div>
        <button class="btn btn-primary" onclick="window.KinetixAdmin.addMacroEvent()">Thêm sự kiện Macro</button>
        <div style="margin-top:10px;">
          ${events.slice(0, 8).map(e => `
            <div class="switch-row">
              <span><strong>${e.event_code}</strong> · ${window.KinetixStorage.escapeHtml(e.title)} (${new Date(e.event_time).toLocaleString('vi-VN')})</span>
              <button class="btn btn-sm btn-ghost" onclick="window.KinetixAdmin.deleteMacroEvent('${e.id}')">Xóa</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  async function savePineMode() {
    const mode = document.getElementById('adm-pine-mode').value;
    await window.KinetixStorage.api('/api/admin/settings', { method: 'PUT', body: { general: { pine_mode: mode } } });
    window.KinetixApp.toast('Đã cập nhật chế độ Kho Pine Script.');
  }

  async function moderatePine(id, decision) {
    await window.KinetixStorage.api(`/api/admin/pine/${id}/moderate`, { method: 'POST', body: { decision } });
    loadTab('content');
  }

  async function addMacroEvent() {
    const ts = Date.parse(document.getElementById('me-time').value);
    if (!Number.isFinite(ts)) return window.KinetixApp.toast('Định dạng thời gian ISO không hợp lệ.');
    await window.KinetixStorage.api('/api/admin/macro-events', {
      method: 'POST',
      body: {
        event_code: document.getElementById('me-code').value.trim(),
        title: document.getElementById('me-title').value.trim(),
        event_time: ts
      }
    });
    loadTab('content');
  }

  async function deleteMacroEvent(id) {
    await window.KinetixStorage.api(`/api/admin/macro-events/${id}`, { method: 'DELETE' });
    loadTab('content');
  }

  // TAB 8: AI SECURITY FIREWALL AUDIT LOGS
  async function renderSecurityTab(body) {
    const res = await window.KinetixStorage.api('/api/admin/security-logs');
    const logs = res.logs || [];
    body.innerHTML = `
      <div class="card">
        <div class="card-title">Nhật ký Chặn Dò API / Thao túng Quyền AI (${logs.length})</div>
        ${logs.map(l => `
          <div class="card" style="background:var(--bg-surface-2);border-color:${l.status === 'open' ? 'var(--bear)' : 'var(--border-subtle)'};">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <strong>${window.KinetixStorage.escapeHtml(l.user_email)}</strong>
                <span class="chg-pill chg-down" style="margin-left:6px;">${l.category}</span>
                <span class="mono" style="font-size:11px;color:var(--text-secondary);margin-left:6px;">${l.status}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.resolveSecurity('${l.id}', 'ban_user')">Khóa TK</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.resolveSecurity('${l.id}', 'ban_ai')">Cấm AI</button>
                <button class="btn btn-sm btn-ghost" onclick="window.KinetixAdmin.resolveSecurity('${l.id}', 'dismiss')">Bỏ qua</button>
              </div>
            </div>
            <div class="mono" style="font-size:12px;margin-top:8px;color:var(--text-primary);background:var(--bg-oled);padding:8px;border-radius:6px;">${window.KinetixStorage.escapeHtml(l.prompt_excerpt)}</div>
          </div>
        `).join('') || '<p style="color:var(--text-secondary);">Chưa phát hiện hành vi tấn công hay thao túng AI nào.</p>'}
      </div>
    `;
  }

  async function resolveSecurity(id, decision) {
    await window.KinetixStorage.api(`/api/admin/security-logs/${id}/resolve`, { method: 'POST', body: { decision } });
    window.KinetixApp.toast('Đã xử lý cảnh báo an ninh.');
    loadTab('security');
  }

  // TAB 9: SYSTEM, OAUTH, EMAIL GAS/RESEND/BREVO, TELEGRAM, MAINTENANCE, BACKUP/RESTORE
  async function renderSystemTab(body) {
    const res = await window.KinetixStorage.api('/api/admin/settings');
    const s = res.settings;
    body.innerHTML = `
      <div class="card">
        <div class="card-title">Thương hiệu, Thông báo & Chế độ Bảo trì</div>
        <div class="grid-2">
          <div class="field"><label>Tên Ứng dụng</label><input id="sys-app-name" class="input" value="${window.KinetixStorage.escapeHtml(s.general.app_name || '')}"></div>
          <div class="field"><label>Thông báo toàn app (để trống = ẩn)</label><input id="sys-ann" class="input" value="${window.KinetixStorage.escapeHtml(s.general.announcement || '')}"></div>
        </div>
        <div class="switch-row"><span>Bật Chế độ Bảo trì (Chặn user thường, Admin vẫn vào bình thường)</span><input id="sys-maint" type="checkbox" ${s.general.maintenance_mode ? 'checked' : ''}></div>
        <div class="field" style="margin-top:8px;"><label>Tin nhắn bảo trì</label><input id="sys-maint-msg" class="input" value="${window.KinetixStorage.escapeHtml(s.general.maintenance_message || '')}"></div>
      </div>

      <div class="card">
        <div class="card-title">Google OAuth 2.0 (Web & Android APK)</div>
        <div class="grid-2">
          <div class="field"><label>Google Client ID</label><input id="sys-g-cid" class="input mono" value="${window.KinetixStorage.escapeHtml(s.oauth.google_client_id || '')}"></div>
          <div class="field"><label>Google Client Secret</label><input id="sys-g-sec" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.oauth.google_client_secret || '')}"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Trạm Gửi Email Miễn phí (Google Apps Script / Resend / Brevo)</div>
        <div class="grid-2">
          <div class="field"><label>Google Apps Script Web App URL (/exec)</label><input id="sys-gas-url" class="input mono" value="${window.KinetixStorage.escapeHtml(s.email.gas_relay_url || '')}"></div>
          <div class="field"><label>GAS Relay Secret</label><input id="sys-gas-sec" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.email.gas_relay_secret || '')}"></div>
          <div class="field"><label>Resend API Key (dự phòng)</label><input id="sys-rs-key" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.email.resend_api_key || '')}"></div>
          <div class="field"><label>Resend From Email</label><input id="sys-rs-from" class="input" value="${window.KinetixStorage.escapeHtml(s.email.resend_from || '')}"></div>
        </div>
        <button class="btn btn-sm" onclick="window.KinetixAdmin.testEmail()">Gửi Email thử nghiệm tới Admin</button>
      </div>

      <div class="card">
        <div class="card-title">Telegram Báo động Admin & Tìm kiếm Trực tuyến (Live Web Search)</div>
        <div class="grid-2">
          <div class="field"><label>Admin Telegram Bot Token</label><input id="sys-tg-tok" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.telegram_admin.bot_token || '')}"></div>
          <div class="field"><label>Admin Telegram Chat ID</label><input id="sys-tg-cid" class="input mono" value="${window.KinetixStorage.escapeHtml(s.telegram_admin.chat_id || '')}"></div>
          <div class="field"><label>Công cụ Live Web Search</label>
            <select id="sys-search-prov" class="select">
              <option value="duckduckgo" ${s.search.provider === 'duckduckgo' ? 'selected' : ''}>DuckDuckGo (Miễn phí)</option>
              <option value="tavily" ${s.search.provider === 'tavily' ? 'selected' : ''}>Tavily API</option>
              <option value="brave" ${s.search.provider === 'brave' ? 'selected' : ''}>Brave Search API</option>
            </select>
          </div>
          <div class="field"><label>TwelveData API Key (tuỳ chọn cho XAUUSD/FX)</label><input id="sys-td-key" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.market.twelvedata_api_key || '')}"></div>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:24px;">
        <button class="btn btn-primary" onclick="window.KinetixAdmin.saveSystemSettings()">Lưu toàn bộ Cài đặt Hệ thống</button>
        <button class="btn" onclick="window.KinetixAdmin.exportBackup()">Tải Backup JSON</button>
      </div>
    `;
  }

  async function saveSystemSettings() {
    await window.KinetixStorage.api('/api/admin/settings', {
      method: 'PUT',
      body: {
        general: {
          app_name: document.getElementById('sys-app-name').value.trim() || 'Kinetix Terminal',
          announcement: document.getElementById('sys-ann').value.trim(),
          maintenance_mode: document.getElementById('sys-maint').checked,
          maintenance_message: document.getElementById('sys-maint-msg').value.trim()
        },
        oauth: {
          google_client_id: document.getElementById('sys-g-cid').value.trim(),
          google_client_secret: document.getElementById('sys-g-sec').value.trim()
        },
        email: {
          gas_relay_url: document.getElementById('sys-gas-url').value.trim(),
          gas_relay_secret: document.getElementById('sys-gas-sec').value.trim(),
          resend_api_key: document.getElementById('sys-rs-key').value.trim(),
          resend_from: document.getElementById('sys-rs-from').value.trim()
        },
        telegram_admin: {
          bot_token: document.getElementById('sys-tg-tok').value.trim(),
          chat_id: document.getElementById('sys-tg-cid').value.trim(),
          notify_security: true,
          notify_payment: true
        },
        search: {
          provider: document.getElementById('sys-search-prov').value
        },
        market: {
          twelvedata_api_key: document.getElementById('sys-td-key').value.trim()
        }
      }
    });
    window.KinetixApp.toast('Đã lưu toàn bộ cấu hình hệ thống!');
  }

  async function testEmail() {
    try {
      const res = await window.KinetixStorage.api('/api/admin/settings/test-email', { method: 'POST', body: {} });
      window.KinetixApp.toast(res.message);
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function exportBackup() {
    const data = await window.KinetixStorage.api('/api/admin/backup');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kinetix-backup-${Date.now()}.json`;
    a.click();
    window.KinetixApp.toast('Đã tải tệp sao lưu cấu hình JSON.');
  }

  function copyText(txt) {
    navigator.clipboard?.writeText(txt).then(() => window.KinetixApp.toast('Đã sao chép vào bộ nhớ tạm!')).catch(() => {});
  }

  return {
    open, close, switchTab, reloadCurrentTab, copyText,
    savePaymentSettings, testVietQr, savePromoAndTrial,
    applyFreePreset, openPlanEditor, uploadPlanBg, savePlanEditor, deletePlan,
    createVoucher, deleteVoucher,
    saveProvider, scanProviderModels, deleteProvider, saveModel, deleteModel,
    userAction, savePineMode, moderatePine, addMacroEvent, deleteMacroEvent,
    resolveSecurity, saveSystemSettings, testEmail, exportBackup
  };
})();
