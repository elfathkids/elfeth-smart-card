/**
 * Generates a UTF-8 vCard 3.0 contact file (.vcf) for the shop
 * so customers on iPhone and Android can save the shop's contact in one tap.
 */
function buildShopVCard(shop) {
  const safe = (v) => String(v || '').replace(/\r?\n/g, ' ').replace(/;/g, '\\;');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${safe(shop.name)}`,
    `ORG:${safe(shop.name)}`,
    `TITLE:${safe(shop.subtitle)}`,
    `TEL;TYPE=CELL,VOICE:${safe(shop.phone)}`,
    shop.address ? `ADR;TYPE=WORK:;;${safe(shop.address)};;;;` : null,
    shop.website ? `URL:${safe(shop.website)}` : null,
    `NOTE:${safe(shop.offerText)}`,
    'END:VCARD'
  ].filter(Boolean);

  return lines.join('\r\n') + '\r\n';
}

module.exports = { buildShopVCard };
