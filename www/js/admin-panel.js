/**
 * Kinetix Super Admin Panel v3 (9 Full Dynamic Tabs)
 * - Full Dynamic Promo / Event Banner Editor (Cyber Monday, colors, BG image, countdown, Inbox pushes)
 * - Full Dynamic Plan & Feature Comparison Table Editor (every TradingView comparison metric + custom prices & savings)
 * - Exact VietQR (SePay / Casso) Configuration Card
 * - Multi-Provider API Key Pool + /models Scanner, Users 9 Actions, Pine & Macro, AI Security Firewall, System & Backend URL
 */
window.KinetixAdmin = (function () {
  const TABS = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'payment', label: 'Thanh toán & Sự kiện' },
    { id: 'plans', label: 'Gói & So sánh' },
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

  function open() {
    const modal = document.getElementById('admin-modal');
    if (!modal) return;
    modal.classList.add('open');
    renderTabsBar();
    loadTab(activeTab);
  }

  function close() {
    document.getElementById('admin-modal')?.classList.remove('open');
    if (window.KinetixApp) {
      window.KinetixApp.refreshPublicAndAccount();
    }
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

  // TAB 1: OVERVIEW + 1-CLICK SYSTEM HEALTH CHECK
  async function renderOverview(body) {
    const [data, hcRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/overview'),
      window.KinetixStorage.api('/api/admin/health-check').catch(() => ({ checks: [] }))
    ]);
    const s = data.stats || {};
    const checks = hcRes.checks || [];
    body.innerHTML = `
      <div class="card">
        <div class="card-title">
          <span>Chẩn đoán Hệ thống (System Health Check)</span>
          <button class="btn btn-sm btn-primary" onclick="window.KinetixAdmin.reloadCurrentTab()">Kiểm tra lại</button>
        </div>
        ${checks.map(c => `
          <div class="hc-row">
            <div style="min-width:0;">
              <div style="font-size:13.5px;font-weight:600;">${window.KinetixStorage.escapeHtml(c.name)}</div>
              <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">${window.KinetixStorage.escapeHtml(c.detail)}</div>
            </div>
            <span class="hc-pill hc-${c.status}">${c.status === 'ok' ? 'HOẠT ĐỘNG' : c.status === 'warn' ? 'CẦN XEM' : 'LỖI'}</span>
          </div>
        `).join('') || '<div style="font-size:12px;color:var(--text-muted);">Không lấy được dữ liệu chẩn đoán.</div>'}
      </div>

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
        <div class="field"><label>Webhook URL (Thanh toán tự động 24/24)</label><div style="display:flex;gap:8px;"><input class="input mono" readonly value="${data.webhook_url_sepay}"><button class="btn" onclick="window.KinetixAdmin.copyText('${data.webhook_url_sepay}')">Copy URL</button></div></div>
        <div class="field"><label>Google OAuth Authorized Redirect URI</label><div style="display:flex;gap:8px;"><input class="input mono" readonly value="${data.oauth_redirect_uri}"><button class="btn" onclick="window.KinetixAdmin.copyText('${data.oauth_redirect_uri}')">Copy URL</button></div></div>
      </div>
    `;
  }

  // TAB 2: VIETQR (SEPAY/CASSO) + DYNAMIC EVENT PROMO (CYBER MONDAY...) + TRIAL
  async function renderPaymentTab(body) {
    const [res, plansRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/settings'),
      window.KinetixStorage.api('/api/admin/plans')
    ]);
    const p = res.settings.payment || {};
    const pr = res.settings.promo || {};
    const tr = res.settings.trial || {};
    const plans = plansRes.plans || [];
    const inboxLines = (pr.inbox_messages || []).map(m => `${m.title || ''}|${m.body || ''}`).join('\n');

    body.innerHTML = `
      <div class="card">
        <div class="card-title">Cấu hình Thanh toán tự động 24/24 (Cổng đối soát SePay / Casso)</div>
        <div class="grid-2">
          <div class="field">
            <label>Mã Ngân hàng</label>
            <select id="adm-bank-code" class="select">
              <option value="">-- Chọn ngân hàng --</option>
              ${VN_BANKS.map(([code, name]) => `<option value="${code}" ${p.bank_code === code ? 'selected' : ''}>${name}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Số tài khoản</label><input id="adm-acc-no" class="input mono" value="${window.KinetixStorage.escapeHtml(p.account_no || '')}" placeholder="Nhập số tài khoản ngân hàng"></div>
          <div class="field"><label>Chủ tài khoản (Không dấu)</label><input id="adm-acc-name" class="input" value="${window.KinetixStorage.escapeHtml(p.account_name || '')}" placeholder="VD: NGUYEN LUONG BANG"></div>
          <div class="field"><label>Webhook Secret (SePay/Casso)</label><input id="adm-wh-secret" type="password" class="input" value="${window.KinetixStorage.escapeHtml(p.webhook_secret || '')}" placeholder="Nhập API Key / Secret webhook"></div>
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
          <input id="adm-sandbox" type="checkbox" class="ios-switch" ${p.sandbox_mode ? 'checked' : ''}>
        </div>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixAdmin.savePaymentSettings()">Lưu cấu hình Thanh toán</button>
          <button class="btn" onclick="window.KinetixAdmin.testVietQr()">Test tạo mã QR 24/24 (10,000đ)</button>
        </div>
        <div id="adm-test-qr-box" style="margin-top:12px;"></div>
      </div>

      <div class="card">
        <div class="card-title">Quảng cáo Sự kiện & Banner Trang Gói (Cyber Monday / Black Friday / Tết...)</div>
        <input type="hidden" id="adm-promo-bg-mid" value="${window.KinetixStorage.escapeHtml(pr.banner_bg_media_id || '')}">
        <div class="switch-row"><span>Hiển thị Banner Sự kiện trong Menu & Màn Nâng cấp</span><input id="adm-promo-on" type="checkbox" class="ios-switch" ${pr.enabled ? 'checked' : ''}></div>
        <div class="grid-2" style="margin-top:10px;">
          <div class="field"><label>Tên Sự kiện (VD: Cyber Monday, Black Friday, Siêu Sale Tết)</label><input id="adm-promo-title" class="input" value="${window.KinetixStorage.escapeHtml(pr.title || 'Cyber Monday')}"></div>
          <div class="field"><label>Nhãn giảm giá nổi bật (VD: Lên tới 70%)</label><input id="adm-promo-badge" class="input" value="${window.KinetixStorage.escapeHtml(pr.badge_text || 'Lên tới 70%')}"></div>
          <div class="field"><label>Chữ trên nút Banner (VD: Khám phá các ưu đãi)</label><input id="adm-promo-cta" class="input" value="${window.KinetixStorage.escapeHtml(pr.cta_text || 'Khám phá các ưu đãi')}"></div>
          <div class="field"><label>Ngày giờ kết thúc đếm ngược (ISO UTC, VD: 2026-12-31T16:59:59Z)</label><input id="adm-promo-end" class="input mono" value="${window.KinetixStorage.escapeHtml(pr.end_iso || '')}" placeholder="2026-12-31T16:59:59Z"></div>
          <div class="field"><label>Màu chữ/hiệu ứng chính (Sắc sỡ)</label><input id="adm-promo-c1" type="color" class="input" style="height:40px;padding:4px;" value="${pr.theme_accent || '#00E5FF'}"></div>
          <div class="field"><label>Màu nền pha phụ (Mesh Gradient)</label><input id="adm-promo-c2" type="color" class="input" style="height:40px;padding:4px;" value="${pr.theme_secondary || '#10B981'}"></div>
          <div class="field"><label>Giảm giá tự động khi mua gói (%)</label><input id="adm-promo-disc" type="number" class="input" value="${pr.plan_discount_percent || 0}"></div>
          <div class="field"><label>Thưởng thêm khi nạp ví (%)</label><input id="adm-promo-bonus" type="number" class="input" value="${pr.wallet_bonus_percent || 0}"></div>
        </div>
        <div class="field"><label>Mô tả phụ sự kiện</label><input id="adm-promo-sub" class="input" value="${window.KinetixStorage.escapeHtml(pr.subtitle || '')}"></div>
        <div class="field">
          <label>Ảnh nền Banner Sự kiện & Đầu trang Nâng cấp (Upload WebP <=180KB HOẶC dán URL ngoài)</label>
          <div style="display:flex;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <input type="file" id="adm-promo-bg-file" accept="image/*" class="hidden" onchange="window.KinetixAdmin.uploadPromoBg(this)">
            <button class="btn btn-sm" onclick="document.getElementById('adm-promo-bg-file').click()">Upload ảnh nền WebP</button>
            <span id="adm-promo-bg-st" style="font-size:11px;color:var(--text-secondary);align-self:center;">${pr.banner_bg_media_id ? 'Media ID: ' + pr.banner_bg_media_id : 'Dùng Mesh Gradient mặc định'}</span>
          </div>
          <input id="adm-promo-bg-url" class="input" value="${window.KinetixStorage.escapeHtml(pr.banner_bg_url || '')}" placeholder="Hoặc dán URL ảnh nền ngoài (https://...)">
        </div>
        <div class="field">
          <label>Tin nhắn Hộp thư đến ưu đãi (mỗi dòng: Tiêu đề|Nội dung — hiện khi user bấm biểu tượng Chuông)</label>
          <textarea id="adm-promo-inbox" class="textarea">${window.KinetixStorage.escapeHtml(inboxLines)}</textarea>
        </div>
        <div class="grid-2">
          <div class="field"><label>Trần cộng dồn khuyến mãi + voucher (%)</label><input id="adm-promo-cap" type="number" class="input" value="${pr.max_stack_percent || 70}"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Tặng Dùng thử (Trial) Tự động cho Tài khoản mới</div>
        <div class="switch-row"><span>Tự động tặng Trial khi đăng ký mới</span><input id="adm-trial-on" type="checkbox" class="ios-switch" ${tr.enabled ? 'checked' : ''}></div>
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
        <button class="btn btn-primary" onclick="window.KinetixAdmin.savePromoAndTrial()">Lưu Sự kiện, Banner & Trial</button>
      </div>
    `;
  }

  async function uploadPromoBg(inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const comp = await window.KinetixStorage.compressImageSafe(file, 180000, 1200);
      const up = await window.KinetixStorage.api('/api/media/upload', {
        method: 'POST',
        body: { purpose: 'banner', data_base64: comp.data_base64, mime_type: comp.mime_type, contrast_text: comp.contrast_text }
      });
      document.getElementById('adm-promo-bg-mid').value = up.id;
      document.getElementById('adm-promo-bg-st').textContent = `Đã lưu ảnh nền (${Math.round((up.size_bytes || 0) / 1024)}KB)`;
      window.KinetixApp.toast('Upload ảnh nền sự kiện thành công!');
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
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
    const inboxRaw = document.getElementById('adm-promo-inbox')?.value || '';
    const inbox_messages = inboxRaw.split(/\r?\n/).filter(Boolean).map((line, i) => {
      const [title, ...rest] = line.split('|');
      return { id: `inb_${i}`, title: (title || '').trim(), body: rest.join('|').trim(), time: 'Mới' };
    });

    await window.KinetixStorage.api('/api/admin/settings', {
      method: 'PUT',
      body: {
        promo: {
          enabled: document.getElementById('adm-promo-on').checked,
          title: document.getElementById('adm-promo-title').value.trim() || 'Cyber Monday',
          subtitle: document.getElementById('adm-promo-sub').value.trim(),
          cta_text: document.getElementById('adm-promo-cta').value.trim() || 'Khám phá các ưu đãi',
          badge_text: document.getElementById('adm-promo-badge').value.trim() || 'Lên tới 70%',
          theme_accent: document.getElementById('adm-promo-c1').value || '#00E5FF',
          theme_secondary: document.getElementById('adm-promo-c2').value || '#10B981',
          banner_bg_media_id: document.getElementById('adm-promo-bg-mid').value || '',
          banner_bg_url: document.getElementById('adm-promo-bg-url').value.trim(),
          end_iso: document.getElementById('adm-promo-end').value.trim(),
          max_stack_percent: Number(document.getElementById('adm-promo-cap').value || 70),
          plan_discount_percent: Number(document.getElementById('adm-promo-disc').value || 0),
          wallet_bonus_percent: Number(document.getElementById('adm-promo-bonus').value || 0),
          inbox_messages
        },
        trial: {
          enabled: document.getElementById('adm-trial-on').checked,
          target_plan_id: document.getElementById('adm-trial-plan').value,
          days: Number(document.getElementById('adm-trial-days').value || 3),
          bonus_tokens: Number(document.getElementById('adm-trial-tokens').value || 50000)
        }
      }
    });
    window.KinetixApp.toast('Đã lưu Sự kiện, Banner & cấu hình Trial!');
  }

  // TAB 3: DYNAMIC PLANS & FULL TRADINGVIEW COMPARISON MATRIX EDITOR
  async function renderPlansTab(body) {
    const [plansRes, modelsRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/plans'),
      window.KinetixStorage.api('/api/admin/models')
    ]);
    const plans = plansRes.plans || [];
    window._admPlans = plans;
    window._admModels = modelsRes.models || [];

    body.innerHTML = `
      <div class="card">
        <div class="card-title">Thiết lập nhanh cho Gói Thường & Tạo Gói Động</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="window.KinetixAdmin.applyFreePreset('open_5a')">Preset 5A: Mở rộng</button>
          <button class="btn btn-bear" onclick="window.KinetixAdmin.applyFreePreset('strict_5c')">Preset 5C: Khóa chặt</button>
          <button class="btn btn-bull" onclick="window.KinetixAdmin.seedTradingViewPlans()">+ Nạp bộ 4 gói chuẩn TradingView</button>
          <button class="btn" onclick="window.KinetixAdmin.openPlanEditor(null)">+ Tạo Gói mới tùy chỉnh</button>
          <button class="btn btn-sm" onclick="window.KinetixAdmin.close();window.KinetixApp.openPricingModal()">Xem trước Trang So sánh Gói</button>
        </div>
      </div>

      <div class="grid-2">
        ${plans.map(p => {
          const bg = p.bg_media_id ? `${window.KinetixStorage.getApiBase()}/api/media/${p.bg_media_id}` : (p.bg_image_url || '');
          const f = p.features || {};
          return `
            <div class="plan-card" style="${bg ? `background-image:url('${bg}')` : ''};border-color:${p.accent_color || 'var(--border-strong)'}">
              ${bg ? '<div class="plan-card-scrim"></div>' : ''}
              <div class="plan-card-inner">
                <div class="card-title">
                  <span>${window.KinetixStorage.escapeHtml(p.name)} <small class="mono">(Rank ${p.rank})</small></span>
                  <div style="display:flex;gap:6px;">
                    <button class="btn btn-sm" onclick="window.KinetixAdmin.openPlanEditor('${p.id}')">Sửa & So sánh</button>
                    ${!p.is_default ? `<button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.deletePlan('${p.id}')">Xóa</button>` : ''}
                  </div>
                </div>
                <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">${window.KinetixStorage.escapeHtml(p.description || '')} ${p.badge_text ? `· Badge: <strong>${window.KinetixStorage.escapeHtml(p.badge_text)}</strong>` : ''}</div>
                <div style="font-size:12px;line-height:1.6;">
                  Biểu đồ/tab: <strong>${f.charts_per_tab ?? 1}</strong> ·
                  Chỉ báo: <strong>${f.max_indicators ?? 3}</strong> ·
                  Lịch sử: <strong>${f.historical_bars ?? '5K'}</strong> ·
                  AI: <strong>${f.allow_ai ? `${f.daily_ai_limit}/ngày` : 'Tắt'}</strong> ·
                  Sentinel: <strong>${f.allow_sentinel ? 'Bật' : 'Tắt'}</strong>
                </div>
                <div class="mono" style="margin-top:8px;font-size:12px;color:var(--promo-cyan);">
                  ${(p.prices || []).map(pr => `${pr.label}: ${Number(pr.price_vnd).toLocaleString()}đ`).join(' | ') || (p.is_default ? 'Gói cơ bản (mặc định)' : 'Chưa đặt giá')}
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

  async function seedTradingViewPlans() {
    try {
      const res = await window.KinetixStorage.api('/api/admin/plans/seed-tv-presets', { method: 'POST', body: {} });
      window.KinetixApp.toast(res.message || 'Đã nạp bộ 4 gói chuẩn TradingView!');
      loadTab('plans');
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  function openPlanEditor(planId) {
    const plan = (window._admPlans || []).find(p => p.id === planId) || {
      id: '', slug: '', name: '', description: '', badge_text: 'Giảm 40%', rank: 1, accent_color: '#18D8F8',
      bg_media_id: '', bg_image_url: '',
      prices: [
        { label: 'Hàng tháng', days: 30, price_vnd: 299000 },
        { label: 'Hàng năm', days: 365, price_vnd: 2152000, original_price_vnd: 3588000 }
      ],
      features: {
        charts_per_tab: 8, saved_layouts: '∞', historical_bars: '20K', parallel_connections: 50,
        max_indicators: 25, max_alerts: 400, technical_alerts: 400, watchlist_alerts: 2,
        multiple_watchlists: '∞', max_devices: 5, daily_ai_limit: 200, allowed_models: ['*'],
        allow_replay: true, allow_paper_trading: true, allow_ai: true, allow_ai_indicator_gen: true,
        allow_sentinel: true, allow_pinescript: true, allow_pine_publish: true, allow_nfp_analyzer: true,
        allow_news: true, allow_training_profiles: true, allow_journal: true, allow_telegram_alerts: true,
        no_ads: true, volume_profile: true, custom_timeframes: true, second_intervals: true,
        range_bars: true, data_export: true, non_standard_charts: true, multi_condition_alerts: true,
        auto_chart_patterns: true, unlimited_alerts: true, priority_support: true
      }
    };
    const f = plan.features || {};
    const prices = plan.prices || [];
    const mCycle = prices.find(p => p.days >= 25 && p.days <= 35) || prices[0];
    const monthlyPrice = Number(mCycle?.price_vnd || 299000);
    const qCycle = prices.find(p => p.days >= 80 && p.days <= 100);
    const hCycle = prices.find(p => p.days >= 170 && p.days <= 190);
    const yCycle = prices.find(p => p.days >= 350);

    const calcPct = (cyc, months) => {
      if (!cyc || !monthlyPrice) return 0;
      const base = monthlyPrice * months;
      if (base <= 0) return 0;
      return Math.max(0, Math.min(95, Math.round((1 - Number(cyc.price_vnd) / base) * 100)));
    };

    const pct3m = qCycle ? calcPct(qCycle, 3) : 10;
    const pct6m = hCycle ? calcPct(hCycle, 6) : 20;
    const pct12m = yCycle ? calcPct(yCycle, 12) : 40;

    const allModels = window._admModels || [];
    const allowedArr = Array.isArray(f.allowed_models) ? f.allowed_models : [];
    const allowAllModels = allowedArr.includes('*');

    const valueRows = window.KinetixUI.COMPARISON_ROWS.filter(r => r.type === 'value');
    const boolRows = window.KinetixUI.COMPARISON_ROWS.filter(r => r.type === 'bool');

    window.KinetixApp.openSheet(plan.id ? `Chỉnh sửa Gói: ${plan.name}` : 'Tạo Gói Mới & Bảng So Sánh', `
      <input type="hidden" id="pe-id" value="${plan.id || ''}">
      <input type="hidden" id="pe-bg-media-id" value="${plan.bg_media_id || ''}">
      <div class="grid-2">
        <div class="field"><label>Tên gói (VD: Essential, Plus, Premium, Ultimate)</label><input id="pe-name" class="input" value="${window.KinetixStorage.escapeHtml(plan.name)}"></div>
        <div class="field"><label>Hạng gói (Rank — chống hạ cấp ngược)</label><input id="pe-rank" type="number" class="input" value="${plan.rank}" ${plan.id === 'free' ? 'disabled' : ''}></div>
        <div class="field"><label>Nhãn ưu đãi gói (VD: Giảm 40%, Lên tới 70%)</label><input id="pe-badge" class="input" value="${window.KinetixStorage.escapeHtml(plan.badge_text || '')}"></div>
        <div class="field"><label>Màu sắc chủ đạo của Gói</label><input id="pe-accent" type="color" class="input" style="height:42px;padding:4px;" value="${plan.accent_color || '#18D8F8'}"></div>
      </div>
      <div class="field"><label>Mô tả ngắn</label><input id="pe-desc" class="input" value="${window.KinetixStorage.escapeHtml(plan.description || '')}"></div>

      <div class="card" style="padding:12px;">
        <div style="font-size:12px;font-weight:600;margin-bottom:8px;">Ảnh nền Premium cho Gói (Upload WebP <=180KB HOẶC dán URL ngoài)</div>
        <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <input type="file" id="pe-bg-file" accept="image/*" class="hidden" onchange="window.KinetixAdmin.uploadPlanBg(this)">
          <button class="btn btn-sm" onclick="document.getElementById('pe-bg-file').click()">Upload ảnh nén WebP</button>
          <span id="pe-bg-status" style="font-size:11px;color:var(--text-secondary);align-self:center;">${plan.bg_media_id ? 'Media ID: ' + plan.bg_media_id : 'Chưa upload'}</span>
        </div>
        <input id="pe-bg-url" class="input" value="${window.KinetixStorage.escapeHtml(plan.bg_image_url || '')}" placeholder="Hoặc dán URL ảnh nền ngoài (https://...)">
      </div>

      ${plan.id !== 'free' ? `
        <div class="card" style="padding:14px;">
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;color:var(--promo-cyan);">Tự động tính Giá Bán & Chiết khấu Chu kỳ</div>
          <div class="field">
            <label>Giá bán 1 tháng (VND) — Chỉ cần nhập ô này, mọi chu kỳ khác tự tính!</label>
            <input id="pe-price-1m" type="number" step="1000" min="10000" class="input mono" value="${monthlyPrice}" oninput="window.KinetixAdmin.updateAutoPricePreview()">
          </div>
          <div class="grid-3">
            <div class="field">
              <label style="display:flex;align-items:center;gap:6px;"><input id="pe-en-3m" type="checkbox" ${qCycle ? 'checked' : ''} onchange="window.KinetixAdmin.updateAutoPricePreview()"> Gói 3 tháng (-%)</label>
              <input id="pe-pct-3m" type="number" min="0" max="90" class="input mono" value="${pct3m}" oninput="window.KinetixAdmin.updateAutoPricePreview()">
            </div>
            <div class="field">
              <label style="display:flex;align-items:center;gap:6px;"><input id="pe-en-6m" type="checkbox" ${hCycle ? 'checked' : ''} onchange="window.KinetixAdmin.updateAutoPricePreview()"> Gói 6 tháng (-%)</label>
              <input id="pe-pct-6m" type="number" min="0" max="90" class="input mono" value="${pct6m}" oninput="window.KinetixAdmin.updateAutoPricePreview()">
            </div>
            <div class="field">
              <label style="display:flex;align-items:center;gap:6px;"><input id="pe-en-12m" type="checkbox" ${yCycle || !prices.length ? 'checked' : ''} onchange="window.KinetixAdmin.updateAutoPricePreview()"> Gói 1 năm (-%)</label>
              <input id="pe-pct-12m" type="number" min="0" max="95" class="input mono" value="${pct12m}" oninput="window.KinetixAdmin.updateAutoPricePreview()">
            </div>
          </div>
          <div id="pe-auto-price-preview" class="auto-price-preview mono"></div>
        </div>` : ''}

      <div class="card" style="padding:12px;">
        <div style="font-size:12.5px;font-weight:600;margin-bottom:8px;color:var(--promo-cyan);">1. Quyền sử dụng Model AI (Tích chọn 1 chạm — ẩn hoàn toàn model không chọn)</div>
        <div class="switch-row">
          <span><strong>Cho phép tất cả Model đang bật (*)</strong></span>
          <input id="pe-all-models" type="checkbox" class="ios-switch" ${allowAllModels ? 'checked' : ''} onchange="document.getElementById('pe-model-checklist').classList.toggle('hidden', this.checked)">
        </div>
        <div id="pe-model-checklist" class="${allowAllModels ? 'hidden' : ''}" style="margin-top:6px;">
          ${allModels.length ? allModels.map(m => `
            <div class="switch-row">
              <span style="font-size:12.5px;">${window.KinetixStorage.escapeHtml(m.display_name)} <small class="mono" style="color:var(--text-muted);">(${window.KinetixStorage.escapeHtml(m.model_id)})</small></span>
              <input type="checkbox" class="ios-switch" data-pe-mdl="${m.id}" ${allowedArr.includes(m.id) || allowedArr.includes(m.model_id) ? 'checked' : ''}>
            </div>
          `).join('') : '<div style="font-size:12px;color:var(--text-muted);padding:6px 0;">Chưa có Model nào trong tab API & Model.</div>'}
        </div>
      </div>

      <div class="card" style="padding:12px;">
        <div style="font-size:12.5px;font-weight:600;margin-bottom:8px;color:var(--promo-cyan);">2. Chỉ số Định lượng trên Bảng So Sánh (Số hoặc 5K, 20K, ∞)</div>
        <div class="grid-2">
          ${valueRows.map(r => `
            <div class="field">
              <label>${window.KinetixStorage.escapeHtml(r.label)}</label>
              <input class="input mono" data-pf-val="${r.key}" value="${window.KinetixStorage.escapeHtml(f[r.key] ?? r.defaultFree)}">
            </div>
          `).join('')}
          <div class="field"><label>Số thiết bị tối đa</label><input id="pe-max-dev" type="number" class="input mono" value="${f.max_devices ?? 2}"></div>
        </div>
      </div>

      <div class="card" style="padding:12px;">
        <div style="font-size:12.5px;font-weight:600;margin-bottom:6px;color:var(--promo-cyan);">3. Công tắc Tính năng Bật/Tắt (Đồng bộ Bảng So Sánh & Quyền thật)</div>
        ${boolRows.map(r => `
          <div class="switch-row">
            <span style="font-size:13px;">${window.KinetixStorage.escapeHtml(r.label)}</span>
            <input type="checkbox" class="ios-switch" data-pf-bool="${r.key}" ${f[r.key] ? 'checked' : ''}>
          </div>
        `).join('')}
        <div class="switch-row"><span style="font-size:13px;">Paper Trading & Tính Lot % Risk</span><input type="checkbox" class="ios-switch" data-pf-bool="allow_paper_trading" ${f.allow_paper_trading !== false ? 'checked' : ''}></div>
        <div class="switch-row"><span style="font-size:13px;">Đăng chia sẻ Pine Script cộng đồng</span><input type="checkbox" class="ios-switch" data-pf-bool="allow_pine_publish" ${f.allow_pine_publish ? 'checked' : ''}></div>
        <div class="switch-row"><span style="font-size:13px;">Nhật ký giao dịch chụp chart</span><input type="checkbox" class="ios-switch" data-pf-bool="allow_journal" ${f.allow_journal !== false ? 'checked' : ''}></div>
      </div>

      <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixAdmin.savePlanEditor()">Lưu Gói & Cập nhật Bảng So Sánh</button>
    `, true);

    if (plan.id !== 'free') updateAutoPricePreview();
  }

  function computePricesFromEditor() {
    const p1m = Math.max(10000, Math.round(Number(document.getElementById('pe-price-1m')?.value || 0)));
    const out = [{ label: 'Hàng tháng', days: 30, price_vnd: p1m }];
    const addCycle = (enId, pctId, label, months, days) => {
      if (!document.getElementById(enId)?.checked) return;
      const pct = Math.max(0, Math.min(95, Number(document.getElementById(pctId)?.value || 0)));
      const orig = p1m * months;
      const sale = Math.max(10000, Math.round((orig * (100 - pct)) / 100 / 1000) * 1000);
      out.push({ label, days, price_vnd: sale, original_price_vnd: orig > sale ? orig : undefined, discount_pct: pct });
    };
    addCycle('pe-en-3m', 'pe-pct-3m', '3 Tháng', 3, 90);
    addCycle('pe-en-6m', 'pe-pct-6m', '6 Tháng', 6, 180);
    addCycle('pe-en-12m', 'pe-pct-12m', 'Hàng năm (12 Tháng)', 12, 365);
    return out;
  }

  function updateAutoPricePreview() {
    const box = document.getElementById('pe-auto-price-preview');
    if (!box) return;
    const list = computePricesFromEditor();
    box.innerHTML = list.map(c => {
      const months = c.days >= 350 ? 12 : c.days >= 170 ? 6 : c.days >= 80 ? 3 : 1;
      const perM = Math.round(c.price_vnd / months);
      const save = c.original_price_vnd ? (c.original_price_vnd - c.price_vnd) : 0;
      return `<div>• <strong>${c.label}:</strong> <span style="color:var(--bull);">${c.price_vnd.toLocaleString()}đ</span>${c.original_price_vnd ? ` <span style="text-decoration:line-through;opacity:0.6;">${c.original_price_vnd.toLocaleString()}đ</span> (Giảm ${c.discount_pct}%, tiết kiệm ${save.toLocaleString()}đ ≈ ${perM.toLocaleString()}đ/tháng)` : ''}</div>`;
    }).join('');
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
    const features = { allow_news: true };

    document.querySelectorAll('[data-pf-bool]').forEach(el => {
      features[el.dataset.pfBool] = el.checked;
    });
    document.querySelectorAll('[data-pf-val]').forEach(el => {
      const k = el.dataset.pfVal;
      const v = el.value.trim();
      features[k] = /^\d+$/.test(v) ? Number(v) : v;
    });
    features.max_devices = Number(document.getElementById('pe-max-dev').value || 2);

    if (document.getElementById('pe-all-models')?.checked) {
      features.allowed_models = ['*'];
    } else {
      const picked = [];
      document.querySelectorAll('[data-pe-mdl]').forEach(el => {
        if (el.checked) picked.push(el.dataset.peMdl);
      });
      features.allowed_models = picked;
    }

    const prices = id === 'free' ? [] : computePricesFromEditor();

    await window.KinetixStorage.api('/api/admin/plans', {
      method: 'POST',
      body: {
        id,
        name,
        rank: id === 'free' ? 0 : Number(document.getElementById('pe-rank').value || 1),
        badge_text: document.getElementById('pe-badge').value.trim(),
        accent_color: document.getElementById('pe-accent').value || '#18D8F8',
        description: document.getElementById('pe-desc').value.trim(),
        bg_media_id: document.getElementById('pe-bg-media-id').value || null,
        bg_image_url: document.getElementById('pe-bg-url').value.trim() || null,
        prices,
        features
      }
    });
    window.KinetixApp.closeSheet();
    window.KinetixApp.toast('Đã lưu gói dịch vụ & tự động cập nhật giá!');
    loadTab('plans');
  }

  async function deletePlan(id) {
    const dlg = await window.KinetixApp.showDialog({ title: 'Xóa gói dịch vụ', message: 'Bạn có chắc muốn xóa gói dịch vụ này khỏi hệ thống?', confirmText: 'Xóa gói', danger: true });
    if (!dlg || !dlg.confirmed) return;
    await window.KinetixStorage.api(`/api/admin/plans/${id}`, { method: 'DELETE' });
    loadTab('plans');
  }

  // TAB 4: VOUCHERS (Fixed ReferenceError + Full Gift Plan support!)
  async function renderVouchersTab(body) {
    const [res, pRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/vouchers'),
      window.KinetixStorage.api('/api/admin/plans')
    ]);
    const list = res.vouchers || [];
    const paidPlans = (pRes.plans || []).filter(p => !p.is_default);

    body.innerHTML = `
      <div class="card">
        <div class="card-title">Tạo Key Quà Tặng / Mã Giảm Giá</div>
        <div class="grid-3">
          <div class="field"><label>Mã Code</label><input id="vc-code" class="input mono" placeholder="VD: CYBER2026"></div>
          <div class="field"><label>Loại mã</label>
            <select id="vc-type" class="select" onchange="document.getElementById('vc-plan-row').classList.toggle('hidden', this.value !== 'gift_plan')">
              <option value="percent">Giảm % đơn hàng</option>
              <option value="fixed_vnd">Giảm tiền VND</option>
              <option value="gift_tokens">Tặng AI Tokens</option>
              <option value="gift_plan">Tặng ngày Gói dịch vụ</option>
            </select>
          </div>
          <div class="field"><label>Giá trị (% / VND / Tokens)</label><input id="vc-val" type="number" class="input mono" value="20"></div>
        </div>
        <div id="vc-plan-row" class="grid-2 hidden">
          <div class="field"><label>Gói quà tặng</label>
            <select id="vc-plan-id" class="select">
              ${paidPlans.map(p => `<option value="${p.id}">${window.KinetixStorage.escapeHtml(p.name)}</option>`).join('') || '<option value="">Chưa có gói trả phí</option>'}
            </select>
          </div>
          <div class="field"><label>Số ngày tặng</label><input id="vc-gift-days" type="number" class="input mono" value="7"></div>
        </div>
        <div class="field" style="max-width:220px;"><label>Số lượt dùng tối đa</label><input id="vc-max" type="number" class="input mono" value="100"></div>
        <button class="btn btn-primary" onclick="window.KinetixAdmin.createVoucher()">Tạo mã mới</button>
      </div>

      <div class="card">
        <div class="card-title">Danh sách Mã & Key đang hoạt động (${list.length})</div>
        <table class="data-table">
          <thead><tr><th>Mã</th><th>Loại</th><th>Giá trị</th><th>Lượt dùng</th><th></th></tr></thead>
          <tbody>
            ${list.map(v => `<tr>
              <td class="mono"><strong>${window.KinetixStorage.escapeHtml(v.code)}</strong></td>
              <td>${window.KinetixStorage.escapeHtml(v.voucher_type)}${v.target_plan_id ? ` (${v.target_plan_id} · ${v.gift_days}d)` : ''}</td>
              <td class="mono">${Number(v.value).toLocaleString()}</td>
              <td class="mono">${v.used_count}/${v.max_uses}</td>
              <td><button class="btn btn-sm btn-ghost" onclick="window.KinetixAdmin.deleteVoucher('${v.id}')">Xóa</button></td>
            </tr>`).join('') || '<tr><td colspan="5" style="color:var(--text-secondary);">Chưa có mã khuyến mãi nào.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  }

  async function createVoucher() {
    const vType = document.getElementById('vc-type').value;
    await window.KinetixStorage.api('/api/admin/vouchers', {
      method: 'POST',
      body: {
        code: document.getElementById('vc-code').value.trim().toUpperCase(),
        voucher_type: vType,
        value: Number(document.getElementById('vc-val').value || 10),
        target_plan_id: vType === 'gift_plan' ? (document.getElementById('vc-plan-id')?.value || null) : null,
        gift_days: vType === 'gift_plan' ? Number(document.getElementById('vc-gift-days')?.value || 7) : 0,
        max_uses: Number(document.getElementById('vc-max')?.value || 100)
      }
    });
    window.KinetixApp.toast('Đã tạo mã khuyến mãi thành công.');
    loadTab('vouchers');
  }

  async function deleteVoucher(id) {
    await window.KinetixStorage.api(`/api/admin/vouchers/${id}`, { method: 'DELETE' });
    loadTab('vouchers');
  }

  // TAB 5: API PROVIDERS, MODELS & MULTI-MODEL AI ENSEMBLE (2-N MODELS)
  async function renderModelsTab(body) {
    const [pRes, mRes, sRes] = await Promise.all([
      window.KinetixStorage.api('/api/admin/providers'),
      window.KinetixStorage.api('/api/admin/models'),
      window.KinetixStorage.api('/api/admin/settings')
    ]);
    const providers = pRes.providers || [];
    const models = mRes.models || [];
    const ensIds = Array.isArray(sRes.settings?.ai_ensemble?.model_ids) ? sRes.settings.ai_ensemble.model_ids : [];
    const quickCfg = sRes.settings?.ai_quick_models || { sol_model: 'gpt-6.2-sol', astra_model: 'gpt-6.2-astra' };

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
          <div class="field"><label>Hệ số nhân Token (VD: 1.0, 2.5)</label><input id="am-mult" type="number" step="0.1" class="input" value="1.0"></div>
        </div>
        <div class="switch-row" style="margin-bottom:10px;">
          <span>Hỗ trợ Suy luận chuyên sâu (Thinking / Reasoning)</span>
          <input id="am-reason" type="checkbox" class="ios-switch" checked>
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

      <div class="card">
        <div class="card-title">Hội đồng AI Phân tích Đồng hồ Kỹ thuật (Chọn 2–N Model)</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px;">
          Khi người dùng bấm <strong>Phân tích AI</strong> ở mục Kỹ thuật, hệ thống chạy song song tất cả các Model bạn chọn bên dưới rồi <strong>tổng toàn bộ % chia trung bình</strong> để quay kim đồng hồ.
        </p>
        ${models.length ? models.map(m => `
          <div class="switch-row">
            <div><strong>${window.KinetixStorage.escapeHtml(m.display_name)}</strong> <small class="mono" style="color:var(--text-muted);">${window.KinetixStorage.escapeHtml(m.model_id)}</small></div>
            <input type="checkbox" class="ios-switch" data-ens-model="${m.id}" ${ensIds.includes(m.id) ? 'checked' : ''}>
          </div>
        `).join('') : '<p style="font-size:12px;color:var(--text-muted);">Hãy thêm tối thiểu 2 Model ở bảng trên trước.</p>'}
        <button class="btn btn-primary" style="margin-top:12px;" onclick="window.KinetixAdmin.saveEnsembleModels()">Lưu Hội đồng AI (2–N Model)</button>
      </div>

      <div class="card">
        <div class="card-title">Định tuyến Model cho các Nút Phân tích nhanh AI (Sol / Astra)</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px;">
          Khi người dùng bấm các nút <strong>Hỏi Quant AI</strong> (từ Tin tức, Biểu đồ, NFP/Macro, Viết chỉ báo, Sentinel), hệ thống tự dùng đúng 2 model này.
        </p>
        <div class="grid-2">
          <div class="field">
            <label>Model Phân tích nhanh (Mặc định: GPT 6.2 Sol)</label>
            <input id="adm-qm-sol" class="input mono" value="${window.KinetixStorage.escapeHtml(quickCfg.sol_model || 'gpt-6.2-sol')}" placeholder="gpt-6.2-sol">
          </div>
          <div class="field">
            <label>Model Phân tích chuyên sâu / NFP / Chỉ báo (Mặc định: GPT 6.2 Astra)</label>
            <input id="adm-qm-astra" class="input mono" value="${window.KinetixStorage.escapeHtml(quickCfg.astra_model || 'gpt-6.2-astra')}" placeholder="gpt-6.2-astra">
          </div>
        </div>
        <button class="btn btn-primary" onclick="window.KinetixAdmin.saveQuickAnalysisModels()">Lưu cấu hình Sol / Astra</button>
      </div>
    `;
  }

  async function saveQuickAnalysisModels() {
    const sol_model = document.getElementById('adm-qm-sol')?.value.trim() || 'gpt-6.2-sol';
    const astra_model = document.getElementById('adm-qm-astra')?.value.trim() || 'gpt-6.2-astra';
    await window.KinetixStorage.api('/api/admin/settings', {
      method: 'PUT',
      body: { ai_quick_models: { sol_model, astra_model } }
    });
    window.KinetixApp.toast(`Đã lưu định tuyến AI nhanh: ${sol_model} / ${astra_model}`);
  }

  async function saveEnsembleModels() {
    const picked = [];
    document.querySelectorAll('[data-ens-model]').forEach(el => {
      if (el.checked) picked.push(el.dataset.ensModel);
    });
    if (picked.length < 2) {
      return window.KinetixApp.toast('Vui lòng chọn ít nhất 2 Model để chạy Hội đồng AI chia trung bình %!');
    }
    await window.KinetixStorage.api('/api/admin/settings', {
      method: 'PUT',
      body: { ai_ensemble: { enabled: true, model_ids: picked } }
    });
    window.KinetixApp.toast(`Đã lưu Hội đồng AI gồm ${picked.length} Model!`);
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
        token_multiplier: Number(document.getElementById('am-mult').value || 1),
        supports_reasoning: Boolean(document.getElementById('am-reason')?.checked)
      }
    });
    window.KinetixApp.toast('Đã thêm Model AI.');
    loadTab('models');
  }

  async function deleteModel(id) {
    await window.KinetixStorage.api(`/api/admin/models/${id}`, { method: 'DELETE' });
    loadTab('models');
  }

  // TAB 6: USERS (Search + 9 Complete Admin Actions via Liquid Glass Dialog)
  let userSearchQuery = '';
  async function renderUsersTab(body) {
    const [res, pRes] = await Promise.all([
      window.KinetixStorage.api(`/api/admin/users?q=${encodeURIComponent(userSearchQuery)}`),
      window.KinetixStorage.api('/api/admin/plans')
    ]);
    const users = res.users || [];
    window._admUserPlans = pRes.plans || [];

    body.innerHTML = `
      <div class="card">
        <div class="card-title">Quản lý Người dùng (${users.length})</div>
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <input id="adm-user-search" class="input" value="${window.KinetixStorage.escapeHtml(userSearchQuery)}" placeholder="Tìm theo email hoặc tên người dùng...">
          <button class="btn btn-primary" onclick="window.KinetixAdmin.searchUsers()">Tìm</button>
        </div>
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
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'add_wallet')">+ Ví</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'add_tokens')">+ Token</button>
                <button class="btn btn-sm btn-primary" onclick="window.KinetixAdmin.userAction('${u.id}', 'assign_plan')">Gán gói</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'set_password')">Đổi MK</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'reset_daily_limit')">Reset lượt</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'reset_devices')">Reset máy</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'toggle_ai_ban')">${u.ai_banned ? 'Mở AI' : 'Cấm AI'}</button>
                <button class="btn btn-sm" onclick="window.KinetixAdmin.userAction('${u.id}', 'set_role', '${u.role}')">Quyền</button>
                <button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.userAction('${u.id}', 'toggle_ban')">${u.is_banned ? 'Mở khóa' : 'Khóa TK'}</button>
              </div>
            </div>
          </div>
        `).join('') || '<p style="color:var(--text-secondary);">Không tìm thấy tài khoản nào.</p>'}
      </div>
    `;
    window.KinetixStorage.attachTelexGuard(document.getElementById('adm-user-search'), () => searchUsers());
  }

  function searchUsers() {
    userSearchQuery = document.getElementById('adm-user-search')?.value.trim() || '';
    loadTab('users');
  }

  async function userAction(userId, action, currentRole = 'user') {
    let body = { action };
    if (action === 'add_wallet') {
      const d = await window.KinetixApp.showDialog({ title: 'Điều chỉnh Số dư Ví', message: 'Nhập số tiền VND muốn cộng (nhập số âm để trừ):', inputDefault: '50000', inputType: 'number', confirmText: 'Cập nhật Ví' });
      if (!d || !d.confirmed) return;
      body.amount = Number(d.value);
    } else if (action === 'add_tokens') {
      const d = await window.KinetixApp.showDialog({ title: 'Điều chỉnh AI Tokens', message: 'Nhập số lượng Token muốn cộng/trừ:', inputDefault: '100000', inputType: 'number', confirmText: 'Cập nhật Token' });
      if (!d || !d.confirmed) return;
      body.amount = Number(d.value);
    } else if (action === 'set_password') {
      const d = await window.KinetixApp.showDialog({ title: 'Đặt lại Mật khẩu User', message: 'Nhập mật khẩu mới (tối thiểu 6 ký tự):', inputDefault: '', inputType: 'password', confirmText: 'Lưu mật khẩu' });
      if (!d || !d.confirmed || !d.value) return;
      body.new_password = d.value;
    } else if (action === 'assign_plan') {
      const plans = window._admUserPlans || [];
      window.KinetixApp.openSheet('Gán Gói Trực tiếp cho User', `
        <div class="field"><label>Chọn Gói</label>
          <select id="ap-assign-plan" class="select">${plans.map(p => `<option value="${p.id}">${window.KinetixStorage.escapeHtml(p.name)} (Rank ${p.rank})</option>`).join('')}</select>
        </div>
        <div class="field"><label>Thời hạn (Số ngày)</label><input id="ap-assign-days" type="number" class="input mono" value="30"></div>
        <button class="btn btn-primary" style="width:100%;" onclick="window.KinetixAdmin.confirmAssignPlan('${userId}')">Xác nhận Gán gói</button>
      `);
      return;
    } else if (action === 'set_role') {
      const nextRole = currentRole === 'admin' ? 'user' : 'admin';
      const d = await window.KinetixApp.showDialog({ title: 'Thay đổi Vai trò', message: `Chuyển tài khoản này sang quyền "${nextRole}"?`, confirmText: 'Xác nhận' });
      if (!d || !d.confirmed) return;
      body.role = nextRole;
    }
    await window.KinetixStorage.api(`/api/admin/users/${userId}/action`, { method: 'POST', body });
    window.KinetixApp.toast('Đã cập nhật tài khoản người dùng.');
    loadTab('users');
  }

  async function confirmAssignPlan(userId) {
    const plan_id = document.getElementById('ap-assign-plan')?.value || 'free';
    const days = Number(document.getElementById('ap-assign-days')?.value || 30);
    await window.KinetixStorage.api(`/api/admin/users/${userId}/action`, { method: 'POST', body: { action: 'assign_plan', plan_id, days } });
    window.KinetixApp.closeSheet();
    window.KinetixApp.toast('Đã gán gói dịch vụ thành công!');
    loadTab('users');
  }

  // TAB 7: PINE & MACRO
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
            <div><strong>${window.KinetixStorage.escapeHtml(s.title)}</strong> <small class="mono">(${s.visibility})</small><div style="font-size:11px;color:var(--text-secondary);">Tác giả: ${window.KinetixStorage.escapeHtml(s.author_name)}</div></div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-bull" onclick="window.KinetixAdmin.moderatePine('${s.id}', 'approve')">Duyệt</button>
              <button class="btn btn-sm btn-bear" onclick="window.KinetixAdmin.moderatePine('${s.id}', 'reject')">Từ chối</button>
            </div>
          </div>
        `).join('') || '<p style="color:var(--text-secondary);">Không có Pine Script nào chờ duyệt.</p>'}
      </div>

      <div class="card">
        <div class="card-title">Nạp Kho Lịch sử Nến MT5 Chung (Dùng chung cho Toàn bộ User)</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px;">
          Import file CSV/JSON xuất từ MetaTrader 5 lên Cloudflare D1 để mở rộng lịch sử M1/M5/M15 cho mọi người dùng & bộ phân tích NFP.
        </p>
        <div class="grid-3">
          <div class="field"><label>Mã tài sản</label><input id="adm-mt5-sym" class="input mono" value="XAUUSD"></div>
          <div class="field"><label>Khung thời gian</label>
            <select id="adm-mt5-tf" class="select">
              <option value="1m">1m</option><option value="5m">5m</option><option value="15m" selected>15m</option><option value="1h">1h</option><option value="4h">4h</option><option value="1d">1d</option>
            </select>
          </div>
          <div class="field"><label>Tệp CSV/JSON MT5</label><input id="adm-mt5-file" type="file" accept=".csv,.json,.txt" class="input" onchange="window.KinetixAdmin.uploadSharedMt5(this)"></div>
        </div>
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
      body: { event_code: document.getElementById('me-code').value.trim(), title: document.getElementById('me-title').value.trim(), event_time: ts }
    });
    loadTab('content');
  }

  async function uploadSharedMt5(inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;
    const sym = document.getElementById('adm-mt5-sym')?.value.trim().toUpperCase() || 'XAUUSD';
    const tf = document.getElementById('adm-mt5-tf')?.value || '15m';
    try {
      window.KinetixApp.toast(`Đang đọc & nạp dữ liệu ${sym} (${tf}) lên D1...`);
      const candles = await window.KinetixDatafeed.parseMt5FileRaw(file);
      const res = await window.KinetixStorage.api('/api/admin/market/import-candles', {
        method: 'POST',
        body: { symbol: sym, tf, candles: candles.slice(-5000) }
      });
      window.KinetixApp.toast(res.message);
    } catch (err) {
      window.KinetixApp.toast(err.message);
    }
  }

  async function deleteMacroEvent(id) {
    await window.KinetixStorage.api(`/api/admin/macro-events/${id}`, { method: 'DELETE' });
    loadTab('content');
  }

  // TAB 8: AI SECURITY FIREWALL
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

  // TAB 9: SYSTEM, ANNOUNCEMENT ENGINE, EMAIL OTP SWITCH, APK DOWNLOAD, OAUTH GUARD & BACKEND URL
  async function renderSystemTab(body) {
    const res = await window.KinetixStorage.api('/api/admin/settings');
    const s = res.settings;
    const g = s.general || {};
    const currentApiUrl = window.KinetixStorage.getApiBase();
    const oauthClientId = s.oauth?.google_client_id || '';
    const badClientIdWarn = oauthClientId.startsWith('GOCSPX-')
      ? '<div style="margin-bottom:10px;padding:10px 12px;border-radius:12px;background:var(--bear-soft);border:1px solid var(--bear);color:#FCA5A5;font-size:12.5px;"><strong>Cảnh báo cấu hình:</strong> Bạn đang dán chuỗi <code>GOCSPX-...</code> (là Client Secret) vào ô <strong>Google Client ID</strong>! Client ID đúng phải có đuôi <code>.apps.googleusercontent.com</code>.</div>'
      : '';

    body.innerHTML = `
      <div class="card">
        <div class="card-title">Máy chủ Backend (Chỉ hiện đối với Admin)</div>
        <div style="display:flex;gap:8px;">
          <input id="sys-backend-url" class="input mono" value="${window.KinetixStorage.escapeHtml(currentApiUrl)}" placeholder="https://bangchart.nlbo010708.workers.dev">
          <button class="btn btn-primary" onclick="window.KinetixAdmin.saveAdminBackendUrl()">Lưu URL</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Thanh Thông báo Toàn App (Liquid Glass Nổi bật)</div>
        <div class="field"><label>Nội dung thông báo (để trống = ẩn hoàn toàn)</label><input id="sys-ann" class="input" value="${window.KinetixStorage.escapeHtml(g.announcement || '')}" placeholder="VD: Bảo trì nâng cấp cổng Google 10 phút hoặc Sự kiện giảm giá mới..."></div>
        <div class="grid-2">
          <div class="field"><label>Kiểu hiển thị</label>
            <select id="sys-ann-mode" class="select">
              <option value="banner" ${g.announcement_mode === 'banner' ? 'selected' : ''}>Thanh kính nổi Liquid Glass (Dưới Top Bar)</option>
              <option value="marquee" ${g.announcement_mode === 'marquee' ? 'selected' : ''}>Dải chạy chữ Marquee liên tục</option>
              <option value="modal" ${g.announcement_mode === 'modal' ? 'selected' : ''}>Popup nổi bật giữa màn hình + Thanh nổi</option>
            </select>
          </div>
          <div class="field"><label>Mức độ & Màu sắc nổi bật</label>
            <select id="sys-ann-level" class="select">
              <option value="info" ${g.announcement_level === 'info' ? 'selected' : ''}>Tin mới (Xanh dương)</option>
              <option value="warning" ${g.announcement_level === 'warning' ? 'selected' : ''}>Cảnh báo (Vàng cam)</option>
              <option value="danger" ${g.announcement_level === 'danger' ? 'selected' : ''}>Khẩn cấp / Sự cố (Đỏ nổi bật)</option>
              <option value="promo" ${g.announcement_level === 'promo' ? 'selected' : ''}>Ưu đãi / Sự kiện (Cực quang Cyan)</option>
            </select>
          </div>
          <div class="field"><label>Chữ nút hành động tùy chọn (VD: Xem ngay)</label><input id="sys-ann-cta" class="input" value="${window.KinetixStorage.escapeHtml(g.announcement_cta_text || '')}" placeholder="Để trống nếu không cần nút"></div>
          <div class="field"><label>Hành động khi bấm nút</label>
            <select id="sys-ann-act" class="select">
              <option value="none" ${g.announcement_cta_action === 'none' ? 'selected' : ''}>Không có</option>
              <option value="pricing" ${g.announcement_cta_action === 'pricing' ? 'selected' : ''}>Mở Trang Nâng cấp Gói</option>
              <option value="download" ${g.announcement_cta_action === 'download' ? 'selected' : ''}>Mở mục Tải App</option>
              <option value="url" ${g.announcement_cta_action === 'url' ? 'selected' : ''}>Mở đường dẫn ngoài</option>
            </select>
          </div>
        </div>
        <div class="field"><label>URL đích (nếu chọn Mở đường dẫn ngoài)</label><input id="sys-ann-url" class="input mono" value="${window.KinetixStorage.escapeHtml(g.announcement_cta_url || '')}" placeholder="https://..."></div>
      </div>

      <div class="card">
        <div class="card-title">Mục Tải Ứng Dụng (Android APK) hiển thị trong Menu</div>
        <div class="grid-2">
          <div class="field"><label>Link tải trực tiếp file .APK (GitHub Releases...)</label><input id="sys-apk-url" class="input mono" value="${window.KinetixStorage.escapeHtml(g.apk_download_url || '')}" placeholder="https://github.com/.../releases/latest/download/app.apk"></div>
          <div class="field"><label>Phiên bản APK hiển thị</label><input id="sys-apk-ver" class="input mono" value="${window.KinetixStorage.escapeHtml(g.apk_version || '0.0.7')}"></div>
        </div>
        <div class="field"><label>Ghi chú phiên bản (Changelog)</label><input id="sys-apk-note" class="input" value="${window.KinetixStorage.escapeHtml(g.apk_changelog || '')}"></div>
      </div>

      <div class="card">
        <div class="card-title">Thương hiệu, Xác thực Đăng ký & Bảo trì</div>
        <div class="field"><label>Tên Ứng dụng</label><input id="sys-app-name" class="input" value="${window.KinetixStorage.escapeHtml(g.app_name || '')}"></div>
        <div class="switch-row">
          <span>Bắt buộc gửi mã OTP xác thực Email khi đăng ký thường (mỗi 5 phút/lần)</span>
          <input id="sys-req-otp" type="checkbox" class="ios-switch" ${g.require_email_verification !== false ? 'checked' : ''}>
        </div>
        <div class="switch-row"><span>Bật Chế độ Bảo trì (Chặn user thường, Admin vẫn vào bình thường)</span><input id="sys-maint" type="checkbox" class="ios-switch" ${g.maintenance_mode ? 'checked' : ''}></div>
        <div class="field" style="margin-top:8px;"><label>Tin nhắn bảo trì</label><input id="sys-maint-msg" class="input" value="${window.KinetixStorage.escapeHtml(g.maintenance_message || '')}"></div>
      </div>

      <div class="card">
        <div class="card-title">Google OAuth 2.0 (Web & Android APK)</div>
        ${badClientIdWarn}
        <div class="grid-2">
          <div class="field"><label>Google Client ID (đuôi .apps.googleusercontent.com)</label><input id="sys-g-cid" class="input mono" value="${window.KinetixStorage.escapeHtml(oauthClientId)}" placeholder="xxxx.apps.googleusercontent.com"></div>
          <div class="field"><label>Google Client Secret (bắt đầu bằng GOCSPX-...)</label><input id="sys-g-sec" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.oauth.google_client_secret || '')}" placeholder="GOCSPX-..."></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Trạm Gửi Email Miễn phí (Google Apps Script / Resend)</div>
        <div class="grid-2">
          <div class="field"><label>Google Apps Script Web App URL (/exec)</label><input id="sys-gas-url" class="input mono" value="${window.KinetixStorage.escapeHtml(s.email.gas_relay_url || '')}"></div>
          <div class="field"><label>GAS Relay Secret</label><input id="sys-gas-sec" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.email.gas_relay_secret || '')}"></div>
          <div class="field"><label>Resend API Key (dự phòng)</label><input id="sys-rs-key" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.email.resend_api_key || '')}"></div>
          <div class="field"><label>Resend From Email</label><input id="sys-rs-from" class="input" value="${window.KinetixStorage.escapeHtml(s.email.resend_from || '')}"></div>
        </div>
        <button class="btn btn-sm" onclick="window.KinetixAdmin.testEmail()">Gửi Email thử nghiệm tới Admin</button>
      </div>

      <div class="card">
        <div class="card-title">Telegram Báo động Admin & Live Web Search</div>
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
          <div class="field"><label>OANDA API Key (kéo 5.000 nến M1/M5 Vàng & FX)</label><input id="sys-oa-key" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.market.oanda_api_key || '')}"></div>
          <div class="field"><label>Môi trường OANDA</label>
            <select id="sys-oa-env" class="select">
              <option value="practice" ${(s.market.oanda_env || 'practice') === 'practice' ? 'selected' : ''}>Practice (Demo miễn phí)</option>
              <option value="live" ${s.market.oanda_env === 'live' ? 'selected' : ''}>Live</option>
            </select>
          </div>
          <div class="field"><label>Finnhub API Key (tuỳ chọn cổ phiếu Mỹ)</label><input id="sys-fh-key" type="password" class="input mono" value="${window.KinetixStorage.escapeHtml(s.market.finnhub_api_key || '')}"></div>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:24px;">
        <button class="btn btn-primary" onclick="window.KinetixAdmin.saveSystemSettings()">Lưu toàn bộ Cài đặt Hệ thống</button>
        <button class="btn" onclick="window.KinetixAdmin.exportBackup()">Tải Backup JSON</button>
        <input type="file" id="adm-restore-file" accept=".json" class="hidden" onchange="window.KinetixAdmin.restoreBackup(this)">
        <button class="btn" onclick="document.getElementById('adm-restore-file').click()">Khôi phục Backup JSON</button>
        <button class="btn" onclick="window.KinetixAdmin.openPasswordResetsAudit()">Nhật ký Quên MK</button>
      </div>
    `;
  }

  function saveAdminBackendUrl() {
    const val = document.getElementById('sys-backend-url')?.value.trim();
    window.KinetixStorage.setApiBase(val);
    window.KinetixApp.toast('Đã cập nhật địa chỉ Máy chủ Backend!');
  }

  async function saveSystemSettings() {
    const gCid = document.getElementById('sys-g-cid').value.trim();
    const gSec = document.getElementById('sys-g-sec').value.trim();
    if (gCid && gCid.startsWith('GOCSPX-')) {
      return window.KinetixApp.toast('Lỗi: Bạn đang dán nhầm Client Secret (GOCSPX-...) vào ô Google Client ID! Hãy kiểm tra lại trên Google Cloud Console.');
    }
    if (gSec && gSec.endsWith('.apps.googleusercontent.com')) {
      return window.KinetixApp.toast('Lỗi: Bạn đang dán nhầm Client ID vào ô Google Client Secret!');
    }

    await window.KinetixStorage.api('/api/admin/settings', {
      method: 'PUT',
      body: {
        general: {
          app_name: document.getElementById('sys-app-name').value.trim() || 'Kinetix Bang',
          announcement: document.getElementById('sys-ann').value.trim(),
          announcement_mode: document.getElementById('sys-ann-mode').value,
          announcement_level: document.getElementById('sys-ann-level').value,
          announcement_cta_text: document.getElementById('sys-ann-cta').value.trim(),
          announcement_cta_action: document.getElementById('sys-ann-act').value,
          announcement_cta_url: document.getElementById('sys-ann-url').value.trim(),
          require_email_verification: document.getElementById('sys-req-otp').checked,
          apk_download_url: document.getElementById('sys-apk-url').value.trim(),
          apk_version: document.getElementById('sys-apk-ver').value.trim() || '0.0.7',
          apk_changelog: document.getElementById('sys-apk-note').value.trim(),
          maintenance_mode: document.getElementById('sys-maint').checked,
          maintenance_message: document.getElementById('sys-maint-msg').value.trim()
        },
        oauth: {
          google_client_id: gCid,
          google_client_secret: gSec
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
        search: { provider: document.getElementById('sys-search-prov').value },
        market: {
          twelvedata_api_key: document.getElementById('sys-td-key').value.trim(),
          oanda_api_key: document.getElementById('sys-oa-key')?.value.trim() || '',
          oanda_env: document.getElementById('sys-oa-env')?.value || 'practice',
          finnhub_api_key: document.getElementById('sys-fh-key')?.value.trim() || ''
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

  async function restoreBackup(inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const dlg = await window.KinetixApp.showDialog({
        title: 'Khôi phục Cấu hình Sao lưu',
        message: 'Thao tác này sẽ ghi đè cấu hình & danh sách gói hiện tại bằng tệp JSON bạn chọn. Tiếp tục?',
        confirmText: 'Khôi phục ngay',
        danger: true
      });
      if (!dlg || !dlg.confirmed) return;
      const res = await window.KinetixStorage.api('/api/admin/restore', { method: 'POST', body: parsed });
      window.KinetixApp.toast(res.message || 'Khôi phục thành công!');
      reloadCurrentTab();
    } catch (err) {
      window.KinetixApp.toast('Tệp JSON sao lưu không hợp lệ: ' + err.message);
    }
  }

  async function openPasswordResetsAudit() {
    try {
      const res = await window.KinetixStorage.api('/api/admin/password-resets');
      const rows = res.resets || [];
      window.KinetixApp.openSheet(`Nhật ký Yêu cầu Quên Mật khẩu (${rows.length})`, `
        <table class="data-table">
          <thead><tr><th>Email</th><th>OTP</th><th>Trạng thái</th><th>Thời gian</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td>${window.KinetixStorage.escapeHtml(r.email)}</td>
              <td class="mono">${r.otp_code}</td>
              <td>${r.used ? 'Đã dùng' : (r.expires_at < Date.now() ? 'Hết hạn' : 'Còn hạn')}</td>
              <td class="mono" style="font-size:11px;">${new Date(r.created_at).toLocaleString('vi-VN')}</td>
            </tr>`).join('') || '<tr><td colspan="4" style="color:var(--text-secondary);">Chưa có yêu cầu đặt lại mật khẩu nào.</td></tr>'}
          </tbody>
        </table>
      `, true);
    } catch (err) { window.KinetixApp.toast(err.message); }
  }

  function copyText(txt) {
    navigator.clipboard?.writeText(txt).then(() => window.KinetixApp.toast('Đã sao chép vào bộ nhớ tạm!')).catch(() => {});
  }

  return {
    open, close, switchTab, reloadCurrentTab, copyText,
    savePaymentSettings, testVietQr, uploadPromoBg, savePromoAndTrial,
    applyFreePreset, seedTradingViewPlans, openPlanEditor, updateAutoPricePreview, uploadPlanBg, savePlanEditor, deletePlan,
    createVoucher, deleteVoucher,
    saveProvider, scanProviderModels, deleteProvider, saveModel, deleteModel, saveEnsembleModels, saveQuickAnalysisModels,
    searchUsers, userAction, confirmAssignPlan, uploadSharedMt5, savePineMode, moderatePine, addMacroEvent, deleteMacroEvent,
    resolveSecurity, saveAdminBackendUrl, saveSystemSettings, testEmail, exportBackup, restoreBackup, openPasswordResetsAudit
  };
})();
