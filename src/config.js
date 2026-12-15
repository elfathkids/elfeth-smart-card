const path = require('path');

function getConfig() {
  const port = Number(process.env.PORT || 3000);
  const baseUrl = (process.env.BASE_URL || `http://localhost:${port}`).replace(/\/+$/, '');

  return {
    port,
    baseUrl,
    shop: {
      name: process.env.SHOP_NAME || 'الفتح - El feth',
      subtitle: process.env.SHOP_SUBTITLE || 'بطاقة الزبائن المميزين',
      offerText: process.env.SHOP_OFFER_TEXT || 'أولوية العروض الحصرية + كل جديد مباشرة',
      phone: process.env.SHOP_PHONE || '+213550000000',
      whatsapp: (process.env.SHOP_WHATSAPP || '213550000000').replace(/[^\d]/g, ''),
      address: process.env.SHOP_ADDRESS || 'الجزائر',
      website: process.env.SHOP_WEBSITE || baseUrl,
      bgColor: process.env.CARD_BG_COLOR || '#0F172A',
      accentColor: process.env.CARD_ACCENT_COLOR || '#F58A00'
    },
    sheets: {
      webhookUrl: (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim(),
      secret: process.env.GOOGLE_SHEETS_SECRET || ''
    },
    appleWallet: {
      passTypeIdentifier: (process.env.APPLE_PASS_TYPE_ID || '').trim(),
      teamIdentifier: (process.env.APPLE_TEAM_ID || '').trim(),
      organizationName: (process.env.APPLE_ORG_NAME || process.env.SHOP_NAME || 'الفتح - El feth').trim(),
      wwdrPath: resolveMaybe(process.env.APPLE_WWDR_CERT_PATH || 'certs/wwdr.pem'),
      signerCertPath: resolveMaybe(process.env.APPLE_SIGNER_CERT_PATH || 'certs/signerCert.pem'),
      signerKeyPath: resolveMaybe(process.env.APPLE_SIGNER_KEY_PATH || 'certs/signerKey.pem'),
      signerKeyPassphrase: process.env.APPLE_SIGNER_KEY_PASSPHRASE || undefined
    },
    googleWallet: {
      issuerId: (process.env.GOOGLE_WALLET_ISSUER_ID || '').trim(),
      classSuffix: (process.env.GOOGLE_WALLET_CLASS_ID || 'loyalty_vip_card').trim(),
      serviceAccountJsonPath: resolveMaybe(process.env.GOOGLE_WALLET_SA_JSON_PATH || 'certs/google-wallet-sa.json'),
      serviceAccountJsonRaw: (process.env.GOOGLE_WALLET_SA_JSON || '').trim()
    },
    dataDir: path.resolve(process.cwd(), 'data')
  };
}

function resolveMaybe(relOrAbs) {
  if (!relOrAbs) return '';
  return path.isAbsolute(relOrAbs) ? relOrAbs : path.resolve(process.cwd(), relOrAbs);
}

module.exports = { getConfig };
