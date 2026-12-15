const inputShop = document.getElementById('inputShop');
const inputHeadline = document.getElementById('inputHeadline');
const inputOffer = document.getElementById('inputOffer');
const inputUrl = document.getElementById('inputUrl');
const inputFormat = document.getElementById('inputFormat');
const inputTheme = document.getElementById('inputTheme');

const printCard = document.getElementById('printCard');
const previewShop = document.getElementById('previewShop');
const previewHeadline = document.getElementById('previewHeadline');
const previewOffer = document.getElementById('previewOffer');
const previewQr = document.getElementById('previewQr');
const downloadQrBtn = document.getElementById('downloadQrBtn');
const copyUrlBtn = document.getElementById('copyUrlBtn');
const printBtn = document.getElementById('printBtn');
const guideUrl = document.getElementById('guideUrl');

const statusSheets = document.getElementById('statusSheets');
const statusApple = document.getElementById('statusApple');
const statusGoogle = document.getElementById('statusGoogle');

function setStatusBadge(el, ok, okText, warnText) {
  el.textContent = ok ? `✅ ${okText}` : `⚠️ ${warnText}`;
  el.className = ok ? 'badge-ok' : 'badge-warn';
}

function updatePreview() {
  const url = inputUrl.value.trim() || `${window.location.origin}/?src=cashier`;
  previewShop.textContent = inputShop.value.trim() || 'الفتح - El feth';
  previewHeadline.textContent = inputHeadline.value.trim() || 'امسح الكود أو مرّر هاتفك';
  previewOffer.textContent = inputOffer.value.trim() || '';
  guideUrl.textContent = url;

  const isCompact = inputFormat.value === 'compact';
  const theme = inputTheme.value;
  printCard.className = `print-card ${theme}${isCompact ? ' compact' : ''}`;

  const qrDark = theme === 'theme-elfeth' ? '#0F172A' : '#0F172A';
  const qrSvgUrl = `/api/qr?text=${encodeURIComponent(url)}&format=svg&dark=${encodeURIComponent(qrDark)}`;
  const qrPngUrl = `/api/qr?text=${encodeURIComponent(url)}&format=png&dark=${encodeURIComponent(qrDark)}`;
  previewQr.src = qrSvgUrl;
  downloadQrBtn.href = qrPngUrl;
}

async function initStudio() {
  inputUrl.value = `${window.location.origin}/?src=cashier`;

  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    if (data.ok) {
      inputShop.value = data.shop.name;
      inputOffer.value = data.shop.offerText;

      const c = data.capabilities;
      setStatusBadge(statusSheets, c.sheetsReady, 'متصل بـ Google Sheets', 'حفظ محلي (أضف رابط Apps Script)');
      setStatusBadge(statusApple, c.appleWalletReady, 'مفعّل (.pkpass)', 'يتطلب شهادات Apple Developer');
      setStatusBadge(statusGoogle, c.googleWalletReady, 'مفعّل (JWT)', 'يتطلب Issuer ID و Service Account');
    }
  } catch {
    // Ignore fetch errors
  }

  updatePreview();
}

[inputShop, inputHeadline, inputOffer, inputUrl].forEach((node) => {
  node.addEventListener('input', updatePreview);
});
[inputFormat, inputTheme].forEach((node) => {
  node.addEventListener('change', updatePreview);
});

printBtn.addEventListener('click', () => window.print());

copyUrlBtn.addEventListener('click', async () => {
  const url = inputUrl.value.trim();
  try {
    await navigator.clipboard.writeText(url);
    const old = copyUrlBtn.textContent;
    copyUrlBtn.textContent = '✅ تم نسخ الرابط!';
    setTimeout(() => {
      copyUrlBtn.textContent = old;
    }, 1800);
  } catch {
    alert(url);
  }
});

initStudio();
