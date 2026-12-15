const fs = require('fs');
const jwt = require('jsonwebtoken');

function loadServiceAccount(config) {
  const { serviceAccountJsonRaw, serviceAccountJsonPath } = config.googleWallet;

  if (serviceAccountJsonRaw) {
    try {
      return JSON.parse(serviceAccountJsonRaw);
    } catch {
      return null;
    }
  }

  if (serviceAccountJsonPath && fs.existsSync(serviceAccountJsonPath)) {
    try {
      return JSON.parse(fs.readFileSync(serviceAccountJsonPath, 'utf8'));
    } catch {
      return null;
    }
  }

  return null;
}

function isGoogleWalletConfigured(config) {
  if (!config.googleWallet.issuerId) return false;
  const sa = loadServiceAccount(config);
  return Boolean(sa && sa.client_email && sa.private_key);
}

/**
 * Generates an official "Add to Google Wallet" signed JWT URL.
 */
function createGoogleWalletSaveUrl({ memberId, name, phone }, config) {
  const sa = loadServiceAccount(config);
  const issuerId = config.googleWallet.issuerId;

  if (!issuerId || !sa || !sa.client_email || !sa.private_key) {
    throw new Error('إعدادات Google Wallet غير مكتملة (Issuer ID أو Service Account JSON مفقود).');
  }

  const classId = `${issuerId}.${config.googleWallet.classSuffix}`;
  const sanitizedMember = String(memberId).replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectId = `${issuerId}.${sanitizedMember}`;

  const genericClass = {
    id: classId,
    classTemplateInfo: {
      cardTemplateOverride: {
        cardRowTemplateInfos: [
          {
            twoItems: {
              startItem: {
                firstValue: {
                  fields: [{ fieldPath: "object.textModulesData['phone']" }]
                }
              },
              endItem: {
                firstValue: {
                  fields: [{ fieldPath: "object.textModulesData['memberId']" }]
                }
              }
            }
          }
        ]
      }
    }
  };

  const genericObject = {
    id: objectId,
    classId,
    state: 'ACTIVE',
    hexBackgroundColor: config.shop.bgColor,
    cardTitle: {
      defaultValue: {
        language: 'ar',
        value: config.shop.name
      }
    },
    subheader: {
      defaultValue: {
        language: 'ar',
        value: config.shop.subtitle
      }
    },
    header: {
      defaultValue: {
        language: 'ar',
        value: name
      }
    },
    barcode: {
      type: 'QR_CODE',
      value: memberId,
      alternateText: memberId
    },
    textModulesData: [
      {
        id: 'phone',
        header: 'رقم الهاتف',
        body: phone
      },
      {
        id: 'memberId',
        header: 'رقم العضوية',
        body: memberId
      },
      {
        id: 'offer',
        header: 'المزايا',
        body: config.shop.offerText
      }
    ]
  };

  const claims = {
    iss: sa.client_email,
    aud: 'google',
    origins: [config.baseUrl],
    typ: 'savetowallet',
    payload: {
      genericClasses: [genericClass],
      genericObjects: [genericObject]
    }
  };

  const token = jwt.sign(claims, sa.private_key, { algorithm: 'RS256' });
  return `https://pay.google.com/gp/v/save/${token}`;
}

module.exports = {
  isGoogleWalletConfigured,
  createGoogleWalletSaveUrl
};
