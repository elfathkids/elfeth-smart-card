const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { PKPass } = require('passkit-generator');

function isAppleWalletConfigured(config) {
  const aw = config.appleWallet;
  return Boolean(
    aw.passTypeIdentifier &&
      aw.teamIdentifier &&
      aw.wwdrPath &&
      aw.signerCertPath &&
      aw.signerKeyPath &&
      fs.existsSync(aw.wwdrPath) &&
      fs.existsSync(aw.signerCertPath) &&
      fs.existsSync(aw.signerKeyPath)
  );
}

/**
 * Generates a minimal valid solid-color RGBA PNG buffer (used as fallback icon/logo when custom PNGs are absent).
 */
function createSolidPng(width, height, hexColor) {
  const cleanHex = String(hexColor || '#10B981').replace('#', '');
  const r = parseInt(cleanHex.slice(0, 2), 16) || 16;
  const g = parseInt(cleanHex.slice(2, 4), 16) || 185;
  const b = parseInt(cleanHex.slice(4, 6), 16) || 129;

  const rowSize = 1 + width * 4;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function loadAssetOrFallback(filename, width, height, hexColor) {
  const customPath = path.resolve(process.cwd(), 'assets', filename);
  if (fs.existsSync(customPath)) {
    return fs.readFileSync(customPath);
  }
  return createSolidPng(width, height, hexColor);
}

/**
 * Generates a signed Apple Wallet .pkpass Buffer.
 */
async function createAppleWalletPassBuffer({ memberId, name, phone }, config) {
  if (!isAppleWalletConfigured(config)) {
    throw new Error('إعدادات Apple Wallet غير مكتملة (شهادات Apple Developer .pem مفقودة).');
  }

  const aw = config.appleWallet;
  const certificates = {
    wwdr: fs.readFileSync(aw.wwdrPath),
    signerCert: fs.readFileSync(aw.signerCertPath),
    signerKey: fs.readFileSync(aw.signerKeyPath),
    ...(aw.signerKeyPassphrase ? { signerKeyPassphrase: aw.signerKeyPassphrase } : {})
  };

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: aw.passTypeIdentifier,
    teamIdentifier: aw.teamIdentifier,
    organizationName: aw.organizationName,
    serialNumber: memberId,
    description: `${config.shop.name} - ${config.shop.subtitle}`,
    logoText: config.shop.name,
    backgroundColor: config.shop.bgColor,
    foregroundColor: '#FFFFFF',
    labelColor: config.shop.accentColor
  };

  const buffers = {
    'pass.json': Buffer.from(JSON.stringify(passJson)),
    'icon.png': loadAssetOrFallback('icon.png', 29, 29, config.shop.accentColor),
    'icon@2x.png': loadAssetOrFallback('icon@2x.png', 58, 58, config.shop.accentColor),
    'logo.png': loadAssetOrFallback('logo.png', 50, 50, config.shop.accentColor),
    'logo@2x.png': loadAssetOrFallback('logo@2x.png', 100, 100, config.shop.accentColor)
  };

  const pass = new PKPass(buffers, certificates);
  pass.type = 'storeCard';

  pass.primaryFields.push({
    key: 'memberName',
    label: 'الزبون',
    value: name
  });

  pass.secondaryFields.push(
    {
      key: 'phone',
      label: 'رقم الهاتف',
      value: phone
    },
    {
      key: 'memberId',
      label: 'رقم البطاقة',
      value: memberId
    }
  );

  pass.auxiliaryFields.push({
    key: 'offer',
    label: 'المزايا والعروض',
    value: config.shop.offerText
  });

  pass.backFields.push(
    {
      key: 'shopPhone',
      label: 'هاتف المحل',
      value: config.shop.phone
    },
    {
      key: 'shopAddress',
      label: 'العنوان',
      value: config.shop.address
    }
  );

  pass.setBarcodes({
    format: 'PKBarcodeFormatQR',
    message: memberId,
    messageEncoding: 'iso-8859-1',
    altText: memberId
  });

  return pass.getAsBuffer();
}

module.exports = {
  isAppleWalletConfigured,
  createAppleWalletPassBuffer
};
