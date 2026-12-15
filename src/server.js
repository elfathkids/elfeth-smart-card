require('dotenv').config();
const path = require('path');
const express = require('express');
const QRCode = require('qrcode');

const { getConfig } = require('./config');
const { validateRegistration, generateMemberId, detectDevice } = require('./utils/validation');
const { registerCustomer, readLocalCustomers } = require('./services/sheets');
const { buildShopVCard } = require('./services/vcard');
const { isGoogleWalletConfigured, createGoogleWalletSaveUrl } = require('./services/googleWallet');
const { isAppleWalletConfigured, createAppleWalletPassBuffer } = require('./services/appleWallet');

function createApp(customConfig) {
  const config = customConfig || getConfig();
  const app = express();

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false }));

  const publicDir = path.resolve(process.cwd(), 'public');
  app.use(express.static(publicDir));

  app.get('/studio', (_req, res) => {
    res.sendFile(path.join(publicDir, 'studio.html'));
  });

  app.get('/manifest.webmanifest', (_req, res) => {
    res.type('application/manifest+json');
    res.json({
      name: config.shop.name,
      short_name: config.shop.name.slice(0, 12),
      description: config.shop.offerText,
      start_url: '/',
      display: 'standalone',
      dir: 'rtl',
      lang: 'ar',
      background_color: config.shop.bgColor,
      theme_color: config.shop.bgColor,
      icons: [
        { src: '/logo-elfeth.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        { src: '/api/icon.svg?size=192', sizes: '192x192', type: 'image/svg+xml' }
      ]
    });
  });

  app.get('/api/icon.svg', (req, res) => {
    const size = Math.min(512, Math.max(48, Number(req.query.size) || 192));
    const initial = (config.shop.name || 'V').trim().charAt(0);
    res.type('image/svg+xml').send(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
        `<rect width="100" height="100" rx="22" fill="${config.shop.bgColor}"/>` +
        `<circle cx="50" cy="50" r="34" fill="${config.shop.accentColor}" opacity="0.18"/>` +
        `<text x="50" y="61" text-anchor="middle" font-size="42" font-family="sans-serif" font-weight="bold" fill="#FFFFFF">${initial}</text>` +
        `</svg>`
    );
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      ok: true,
      shop: config.shop,
      capabilities: {
        sheetsReady: Boolean(config.sheets.webhookUrl),
        appleWalletReady: isAppleWalletConfigured(config),
        googleWalletReady: isGoogleWalletConfigured(config)
      }
    });
  });

  app.post('/api/register', async (req, res) => {
    try {
      const check = validateRegistration({
        name: req.body?.name,
        phone: req.body?.phone
      });

      if (!check.valid) {
        return res.status(400).json({ ok: false, error: check.error });
      }

      const memberId = generateMemberId(check.phone);
      const device = detectDevice(req.headers['user-agent']);
      const source = String(req.body?.source || req.query?.src || 'cashier').slice(0, 40);

      const saved = await registerCustomer(
        {
          name: check.name,
          phone: check.phone,
          memberId,
          device,
          source
        },
        config
      );

      const query = new URLSearchParams({
        memberId: saved.memberId,
        name: saved.name,
        phone: saved.phone
      }).toString();

      res.json({
        ok: true,
        existing: saved.existing,
        syncedToSheets: saved.syncedToSheets,
        member: {
          memberId: saved.memberId,
          name: saved.name,
          phone: saved.phone
        },
        actions: {
          appleWalletReady: isAppleWalletConfigured(config),
          googleWalletReady: isGoogleWalletConfigured(config),
          appleWalletUrl: `/api/wallet/apple?${query}`,
          googleWalletUrl: `/api/wallet/google?${query}`,
          vcardUrl: '/api/vcard'
        }
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: 'حدث خطأ أثناء حفظ البيانات. يرجى المحاولة مجدداً.',
        details: err.message
      });
    }
  });

  app.get('/api/wallet/apple', async (req, res) => {
    try {
      const check = validateRegistration({
        name: req.query?.name,
        phone: req.query?.phone
      });
      if (!check.valid) {
        return res.status(400).json({ ok: false, error: check.error });
      }

      const memberId = String(req.query?.memberId || generateMemberId(check.phone)).trim();
      if (!isAppleWalletConfigured(config)) {
        return res.status(503).json({
          ok: false,
          code: 'APPLE_WALLET_NOT_CONFIGURED',
          error: 'محفظة Apple Wallet تتطلب إضافة شهادات Apple Developer في الخادم (.env).'
        });
      }

      const buffer = await createAppleWalletPassBuffer(
        { memberId, name: check.name, phone: check.phone },
        config
      );

      res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
      res.setHeader('Content-Disposition', `attachment; filename="${memberId}.pkpass"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/wallet/google', (req, res) => {
    try {
      const check = validateRegistration({
        name: req.query?.name,
        phone: req.query?.phone
      });
      if (!check.valid) {
        return res.status(400).json({ ok: false, error: check.error });
      }

      const memberId = String(req.query?.memberId || generateMemberId(check.phone)).trim();
      if (!isGoogleWalletConfigured(config)) {
        return res.status(503).json({
          ok: false,
          code: 'GOOGLE_WALLET_NOT_CONFIGURED',
          error: 'محفظة Google Wallet تتطلب إضافة Issuer ID و Service Account JSON في الخادم (.env).'
        });
      }

      const saveUrl = createGoogleWalletSaveUrl(
        { memberId, name: check.name, phone: check.phone },
        config
      );

      if (req.query.format === 'json') {
        return res.json({ ok: true, saveUrl });
      }
      return res.redirect(saveUrl);
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/vcard', (_req, res) => {
    const vcf = buildShopVCard(config.shop);
    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="shop-contact.vcf"');
    res.send(vcf);
  });

  app.get('/api/qr', async (req, res) => {
    try {
      const text = String(req.query.text || `${config.baseUrl}/?src=cashier`).slice(0, 500);
      const format = req.query.format === 'png' ? 'png' : 'svg';
      const dark = String(req.query.dark || '#0F172A');
      const light = String(req.query.light || '#FFFFFF');

      if (format === 'png') {
        const png = await QRCode.toBuffer(text, {
          width: 600,
          margin: 2,
          color: { dark, light }
        });
        return res.type('image/png').send(png);
      }

      const svg = await QRCode.toString(text, {
        type: 'svg',
        margin: 1,
        color: { dark, light }
      });
      return res.type('image/svg+xml').send(svg);
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  app.get('/api/customers', (_req, res) => {
    const local = readLocalCustomers(config.dataDir);
    res.json({
      ok: true,
      mode: config.sheets.webhookUrl ? 'google-sheets' : 'local-json',
      localCount: local.length,
      customers: local
    });
  });

  return app;
}

if (require.main === module) {
  const config = getConfig();
  const app = createApp(config);
  app.listen(config.port, () => {
    console.log(`Smart Loyalty Card server running at http://localhost:${config.port}`);
    console.log(`Cashier Card & QR/NFC Studio: http://localhost:${config.port}/studio`);
  });
}

module.exports = { createApp };
