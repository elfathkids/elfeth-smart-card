const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

const { createApp } = require('../src/server');
const { validateRegistration, normalizePhone } = require('../src/utils/validation');

function createTestConfig(tmpDir, overrides = {}) {
  return {
    port: 0,
    baseUrl: 'http://127.0.0.1:3000',
    shop: {
      name: 'متجر التجربة',
      subtitle: 'بطاقة ولاء',
      offerText: 'خصم 10% للزبائن المسجلين',
      phone: '+213550112233',
      whatsapp: '213550112233',
      address: 'الجزائر',
      website: 'https://example.com',
      bgColor: '#0F172A',
      accentColor: '#10B981'
    },
    sheets: {
      webhookUrl: '',
      secret: ''
    },
    appleWallet: {
      passTypeIdentifier: '',
      teamIdentifier: '',
      organizationName: 'متجر التجربة',
      wwdrPath: '',
      signerCertPath: '',
      signerKeyPath: '',
      signerKeyPassphrase: undefined
    },
    googleWallet: {
      issuerId: '',
      classSuffix: 'loyalty_vip_card',
      serviceAccountJsonPath: '',
      serviceAccountJsonRaw: ''
    },
    dataDir: tmpDir,
    ...overrides
  };
}

function startServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

test('normalizePhone and validateRegistration handle Arabic numerals and 00 prefix', () => {
  assert.equal(normalizePhone('٠٥٥٠ ١٢ ٣٤ ٥٦'), '0550123456');
  assert.equal(normalizePhone('00213 550 12 34 56'), '+213550123456');

  const badName = validateRegistration({ name: 'أ', phone: '0550123456' });
  assert.equal(badName.valid, false);

  const badPhone = validateRegistration({ name: 'كريم بن علي', phone: '1234' });
  assert.equal(badPhone.valid, false);

  const ok = validateRegistration({ name: '  كريم   بن علي ', phone: '0550 12 34 56' });
  assert.equal(ok.valid, true);
  assert.equal(ok.name, 'كريم بن علي');
  assert.equal(ok.phone, '0550123456');
});

test('Core pages, registration, deduplication, vCard, and QR endpoints work end-to-end', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loyalty-test-'));
  const app = createApp(createTestConfig(tmpDir));
  const { server, url } = await startServer(app);

  try {
    // 1. HTML pages & manifest
    const homeRes = await fetch(`${url}/`);
    assert.equal(homeRes.status, 200);
    assert.match(await homeRes.text(), /registerForm/);

    const studioRes = await fetch(`${url}/studio`);
    assert.equal(studioRes.status, 200);
    assert.match(await studioRes.text(), /استوديو بطاقة لاكاس/);

    const manifestRes = await fetch(`${url}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.name, 'متجر التجربة');

    const logoRes = await fetch(`${url}/logo-elfeth.png`);
    assert.equal(logoRes.status, 200);
    const logoBuf = Buffer.from(await logoRes.arrayBuffer());
    assert.equal(logoBuf.subarray(0, 4).toString('hex'), '89504e47');

    // 2. Invalid registration rejected with 400
    const invalidRes = await fetch(`${url}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'أ', phone: '123' })
    });
    assert.equal(invalidRes.status, 400);

    // 3. Valid registration stored locally
    const regRes = await fetch(`${url}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'
      },
      body: JSON.stringify({ name: 'ياسين مرابط', phone: '0661 22 33 44' })
    });
    assert.equal(regRes.status, 200);
    const regData = await regRes.json();
    assert.equal(regData.ok, true);
    assert.equal(regData.existing, false);
    assert.equal(regData.member.phone, '0661223344');
    assert.match(regData.member.memberId, /^VIP-[A-F0-9]{6}$/);

    // 4. Duplicate registration returns existing=true with same memberId
    const dupRes = await fetch(`${url}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'ياسين مرابط', phone: '0661223344' })
    });
    const dupData = await dupRes.json();
    assert.equal(dupData.ok, true);
    assert.equal(dupData.existing, true);
    assert.equal(dupData.member.memberId, regData.member.memberId);

    // 5. vCard download
    const vcardRes = await fetch(`${url}/api/vcard`);
    assert.equal(vcardRes.status, 200);
    const vcardText = await vcardRes.text();
    assert.match(vcardText, /BEGIN:VCARD/);
    assert.match(vcardText, /FN:متجر التجربة/);
    assert.match(vcardText, /TEL;TYPE=CELL,VOICE:\+213550112233/);

    // 6. QR SVG & PNG generation
    const qrSvgRes = await fetch(`${url}/api/qr?text=https://example.com&format=svg`);
    assert.equal(qrSvgRes.status, 200);
    assert.match(await qrSvgRes.text(), /<svg/);

    const qrPngRes = await fetch(`${url}/api/qr?text=https://example.com&format=png`);
    assert.equal(qrPngRes.status, 200);
    const pngBuf = Buffer.from(await qrPngRes.arrayBuffer());
    assert.equal(pngBuf.subarray(0, 4).toString('hex'), '89504e47');

    // 7. Unconfigured wallets return 503 with structured code
    const apple503 = await fetch(`${url}/api/wallet/apple?name=Test&phone=0550123456`);
    assert.equal(apple503.status, 503);

    const google503 = await fetch(`${url}/api/wallet/google?name=Test&phone=0550123456`);
    assert.equal(google503.status, 503);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Google Sheets webhook integration and Google Wallet JWT signing work when configured', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loyalty-gw-'));
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });

  let receivedSheetPayload = null;
  const mockSheetsServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      receivedSheetPayload = JSON.parse(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        existing: false,
        memberId: receivedSheetPayload.memberId,
        name: receivedSheetPayload.name,
        phone: receivedSheetPayload.phone
      }));
    });
  });

  await new Promise((resolve) => mockSheetsServer.listen(0, '127.0.0.1', resolve));
  const sheetsPort = mockSheetsServer.address().port;

  const saJson = JSON.stringify({
    client_email: 'wallet-test@example.iam.gserviceaccount.com',
    private_key: privateKey
  });

  const config = createTestConfig(tmpDir, {
    sheets: {
      webhookUrl: `http://127.0.0.1:${sheetsPort}/exec`,
      secret: 'my-secret'
    },
    googleWallet: {
      issuerId: '3388000000012345678',
      classSuffix: 'loyalty_vip_card',
      serviceAccountJsonPath: '',
      serviceAccountJsonRaw: saJson
    }
  });

  const app = createApp(config);
  const { server, url } = await startServer(app);

  try {
    // 1. Registration forwards to Google Sheets webhook
    const regRes = await fetch(`${url}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'سارة بوزيد', phone: '0770998877' })
    });
    assert.equal(regRes.status, 200);
    const regData = await regRes.json();
    assert.equal(regData.syncedToSheets, true);
    assert.equal(regData.actions.googleWalletReady, true);
    assert.equal(receivedSheetPayload.name, 'سارة بوزيد');
    assert.equal(receivedSheetPayload.phone, '0770998877');
    assert.equal(receivedSheetPayload.secret, 'my-secret');

    // 2. Google Wallet endpoint generates a valid signed JWT Save URL
    const gwRes = await fetch(
      `${url}/api/wallet/google?memberId=${encodeURIComponent(regData.member.memberId)}&name=${encodeURIComponent('سارة بوزيد')}&phone=0770998877&format=json`
    );
    assert.equal(gwRes.status, 200);
    const gwData = await gwRes.json();
    assert.equal(gwData.ok, true);
    assert.ok(gwData.saveUrl.startsWith('https://pay.google.com/gp/v/save/'));

    const token = gwData.saveUrl.replace('https://pay.google.com/gp/v/save/', '');
    const decoded = jwt.verify(token, publicKey, { algorithms: ['RS256'] });
    assert.equal(decoded.typ, 'savetowallet');
    assert.equal(decoded.aud, 'google');
    assert.equal(decoded.payload.genericObjects[0].header.defaultValue.value, 'سارة بوزيد');
    assert.equal(decoded.payload.genericObjects[0].barcode.value, regData.member.memberId);
  } finally {
    server.close();
    mockSheetsServer.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
