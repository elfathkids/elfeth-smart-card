const STORAGE_KEY = 'smart_loyalty_member_v1';

const state = {
  config: null,
  member: null,
  actions: null,
  deferredInstallPrompt: null,
  os: detectClientOS()
};

function detectClientOS() {
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

const el = {
  shopName: document.getElementById('shopName'),
  shopSubtitle: document.getElementById('shopSubtitle'),
  offerText: document.getElementById('offerText'),
  registerView: document.getElementById('registerView'),
  cardView: document.getElementById('cardView'),
  registerForm: document.getElementById('registerForm'),
  customerName: document.getElementById('customerName'),
  customerPhone: document.getElementById('customerPhone'),
  submitBtn: document.getElementById('submitBtn'),
  errorBox: document.getElementById('errorBox'),
  welcomeStatus: document.getElementById('welcomeStatus'),
  cardShopName: document.getElementById('cardShopName'),
  cardShopSub: document.getElementById('cardShopSub'),
  cardMemberName: document.getElementById('cardMemberName'),
  cardMemberPhone: document.getElementById('cardMemberPhone'),
  cardMemberId: document.getElementById('cardMemberId'),
  memberQrImg: document.getElementById('memberQrImg'),
  walletPrimaryBtn: document.getElementById('walletPrimaryBtn'),
  walletBtnIcon: document.getElementById('walletBtnIcon'),
  walletBtnText: document.getElementById('walletBtnText'),
  installPwaBtn: document.getElementById('installPwaBtn'),
  whatsappBtn: document.getElementById('whatsappBtn'),
  walletNotice: document.getElementById('walletNotice'),
  resetBtn: document.getElementById('resetBtn'),
  walletModal: document.getElementById('walletModal'),
  walletModalTitle: document.getElementById('walletModalTitle'),
  walletModalBody: document.getElementById('walletModalBody'),
  walletModalSteps: document.getElementById('walletModalSteps'),
  modalCloseBtn: document.getElementById('modalCloseBtn')
};

// التقاط حدث تثبيت PWA على أندرويد Chrome
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  state.deferredInstallPrompt = event;
  if (!el.cardView.classList.contains('hidden')) {
    el.installPwaBtn.classList.remove('hidden');
  }
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

async function init() {
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    if (data.ok) {
      state.config = data;
      applyShopBranding(data.shop);
    }
  } catch {
    // Keep default labels if offline
  }

  const saved = loadSavedMember();
  if (saved) {
    renderCardView(saved.member, saved.actions, true);
  }
}

function applyShopBranding(shop) {
  document.title = `${shop.name} | البطاقة الذكية`;
  el.shopName.textContent = shop.name;
  el.shopSubtitle.textContent = shop.subtitle;
  el.offerText.textContent = shop.offerText;
  el.cardShopName.textContent = shop.name;
  el.cardShopSub.textContent = shop.subtitle;

  if (shop.whatsapp) {
    const msg = encodeURIComponent(`مرحباً ${shop.name}، قمت بتفعيل بطاقتي الذكية.`);
    el.whatsappBtn.href = `https://wa.me/${shop.whatsapp}?text=${msg}`;
    el.whatsappBtn.classList.remove('hidden');
  }
}

function showError(msg) {
  el.errorBox.textContent = msg;
  el.errorBox.classList.add('show');
}

function clearError() {
  el.errorBox.textContent = '';
  el.errorBox.classList.remove('show');
}

el.registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  const name = el.customerName.value.trim();
  const phone = el.customerPhone.value.trim();

  if (name.length < 2) {
    showError('يرجى كتابة الاسم الكامل.');
    el.customerName.focus();
    return;
  }
  if (phone.replace(/\D/g, '').length < 8) {
    showError('يرجى إدخال رقم هاتف صحيح.');
    el.customerPhone.focus();
    return;
  }

  el.submitBtn.disabled = true;
  const originalText = el.submitBtn.innerHTML;
  el.submitBtn.innerHTML = '<span>جاري تجهيز بطاقتك...</span>';

  try {
    const params = new URLSearchParams(window.location.search);
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        phone,
        source: params.get('src') || 'cashier'
      })
    });

    const data = await res.json();
    if (!res.ok || !data.ok) {
      showError(data.error || 'تعذر التسجيل حالياً، حاول مرة أخرى.');
      return;
    }

    saveMember(data.member, data.actions);
    renderCardView(data.member, data.actions, data.existing);
  } catch {
    showError('تعذر الاتصال بالخادم. تأكد من الإنترنت وحاول مجدداً.');
  } finally {
    el.submitBtn.disabled = false;
    el.submitBtn.innerHTML = originalText;
  }
});

function renderCardView(member, actions, isExisting) {
  state.member = member;
  state.actions = actions;

  el.registerView.classList.add('hidden');
  el.cardView.classList.remove('hidden');

  el.welcomeStatus.textContent = isExisting
    ? '👋 أهلاً بعودتك! هذه بطاقتك المسجلة'
    : '✅ تم تسجيلك بنجاح! هذه بطاقتك الرقمية';

  el.cardMemberName.textContent = member.name;
  el.cardMemberPhone.textContent = member.phone;
  el.cardMemberId.textContent = member.memberId;
  el.memberQrImg.src = `/api/qr?text=${encodeURIComponent(member.memberId)}&format=svg`;

  configureWalletButton();
}

function configureWalletButton() {
  const caps = state.config?.capabilities || {};
  el.walletNotice.classList.remove('show');

  if (state.os === 'ios') {
    el.walletBtnIcon.textContent = '🍎';
    el.walletBtnText.textContent = 'أضف إلى Apple Wallet';
    el.walletPrimaryBtn.onclick = () => handleAppleWallet(caps.appleWalletReady);
  } else if (state.os === 'android') {
    el.walletBtnIcon.textContent = '🤖';
    el.walletBtnText.textContent = 'أضف إلى Google Wallet';
    el.walletPrimaryBtn.onclick = () => handleGoogleWallet(caps.googleWalletReady);
  } else {
    el.walletBtnIcon.textContent = '🪪';
    el.walletBtnText.textContent = caps.googleWalletReady
      ? 'أضف إلى Google Wallet'
      : 'تثبيت / حفظ البطاقة على الهاتف';
    el.walletPrimaryBtn.onclick = () => {
      if (caps.googleWalletReady) {
        window.location.href = state.actions.googleWalletUrl;
      } else if (caps.appleWalletReady) {
        window.location.href = state.actions.appleWalletUrl;
      } else {
        openWalletModal({
          title: '🪪 حفظ البطاقة على الهاتف',
          body: 'لإضافة البطاقة إلى محفظة الهاتف أو الشاشة الرئيسية، افتح هذا الرابط من هاتفك الآيفون أو الأندرويد، أو احفظ جهة اتصال المحل الآن.',
          stepsHtml: null
        });
      }
    };
  }

  if (state.deferredInstallPrompt) {
    el.installPwaBtn.classList.remove('hidden');
  } else if (state.os === 'ios' || state.os === 'android') {
    el.installPwaBtn.classList.remove('hidden');
  }
}

async function handleAppleWallet(isReady) {
  if (isReady && state.actions?.appleWalletUrl) {
    const oldText = el.walletBtnText.textContent;
    el.walletPrimaryBtn.disabled = true;
    el.walletBtnText.textContent = 'جاري تحضير بطاقة Apple Wallet...';
    try {
      const check = await fetch(state.actions.appleWalletUrl, { method: 'HEAD' }).catch(() => null);
      if (check && check.ok) {
        window.location.href = state.actions.appleWalletUrl;
        return;
      }
      window.location.href = state.actions.appleWalletUrl;
    } finally {
      el.walletPrimaryBtn.disabled = false;
      el.walletBtnText.textContent = oldText;
    }
    return;
  }

  openWalletModal({
    title: '🍎 إضافة البطاقة على الآيفون',
    body: 'ميزة Apple Wallet الرسمية (.pkpass) غير مفعّلة بعد على الخادم (تتطلب شهادة مطور Apple Developer). يمكنك إضافة بطاقة الفتح لشاشة الآيفون الرئيسية مباشرة في خطوتين لتفتح بضغطة واحدة:',
    stepsHtml:
      '1️⃣ اضغط على زر <strong>المشاركة (⬆️)</strong> أسفل متصفح Safari.<br>' +
      '2️⃣ اختر <strong>إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong> ثم اضغط <strong>إضافة</strong>.'
  });
}

function handleGoogleWallet(isReady) {
  if (isReady && state.actions?.googleWalletUrl) {
    window.location.href = state.actions.googleWalletUrl;
    return;
  }
  if (state.deferredInstallPrompt) {
    triggerPwaInstall();
    return;
  }
  openWalletModal({
    title: '🤖 إضافة البطاقة على الأندرويد',
    body: 'ميزة Google Wallet الرسمية غير مفعّلة بعد على الخادم (تتطلب Issuer ID و Service Account). يمكنك تثبيت بطاقة الفتح مباشرة على شاشة هاتفك:',
    stepsHtml:
      '1️⃣ افتح قائمة المتصفح <strong>(⋮)</strong> أعلى الشاشة.<br>' +
      '2️⃣ اختر <strong>تثبيت التطبيق</strong> أو <strong>الإضافة إلى الشاشة الرئيسية</strong>.'
  });
}

function openWalletModal({ title, body, stepsHtml }) {
  el.walletModalTitle.textContent = title;
  el.walletModalBody.textContent = body;
  if (stepsHtml) {
    el.walletModalSteps.innerHTML = stepsHtml;
    el.walletModalSteps.classList.remove('hidden');
  } else {
    el.walletModalSteps.classList.add('hidden');
  }
  el.walletModal.classList.remove('hidden');
  showWalletFallbackNotice(body);
}

function closeWalletModal() {
  el.walletModal.classList.add('hidden');
}

el.modalCloseBtn.addEventListener('click', closeWalletModal);
el.walletModal.addEventListener('click', (e) => {
  if (e.target === el.walletModal) closeWalletModal();
});

function showWalletFallbackNotice(text) {
  el.walletNotice.textContent = text;
  el.walletNotice.classList.add('show');
}

async function triggerPwaInstall() {
  if (!state.deferredInstallPrompt) {
    handleAppleWallet(false);
    return;
  }
  state.deferredInstallPrompt.prompt();
  await state.deferredInstallPrompt.userChoice;
  state.deferredInstallPrompt = null;
  el.installPwaBtn.classList.add('hidden');
}

el.installPwaBtn.addEventListener('click', () => {
  if (state.deferredInstallPrompt) {
    triggerPwaInstall();
  } else if (state.os === 'ios') {
    handleAppleWallet(false);
  } else {
    handleGoogleWallet(false);
  }
});

el.resetBtn.addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  state.member = null;
  state.actions = null;
  el.registerForm.reset();
  el.cardView.classList.add('hidden');
  el.registerView.classList.remove('hidden');
});

function saveMember(member, actions) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ member, actions }));
  } catch {
    // Ignore storage quota issues
  }
}

function loadSavedMember() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

init();
