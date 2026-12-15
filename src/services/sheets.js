const fs = require('fs');
const path = require('path');

/**
 * Saves customer locally as backup/local mode, and forwards to Google Sheets Web App when configured.
 */
async function registerCustomer({ name, phone, memberId, device, source }, config) {
  const record = {
    createdAt: new Date().toISOString(),
    memberId,
    name,
    phone,
    device: device || 'unknown',
    source: source || 'cashier'
  };

  if (config.sheets.webhookUrl) {
    const response = await fetch(config.sheets.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...record,
        secret: config.sheets.secret || undefined
      }),
      redirect: 'follow'
    });

    if (!response.ok) {
      throw new Error(`Google Sheets webhook responded with HTTP ${response.status}`);
    }

    const result = await response.json();
    if (!result.ok) {
      throw new Error(result.error || 'فشل الحفظ في Google Sheets');
    }

    return {
      syncedToSheets: true,
      existing: Boolean(result.existing),
      memberId: result.memberId || memberId,
      name: result.name || name,
      phone: result.phone || phone
    };
  }

  // Local JSON fallback when Google Sheets URL is not yet configured
  const localResult = saveLocally(record, config.dataDir);
  return {
    syncedToSheets: false,
    ...localResult
  };
}

function getCustomersFile(dataDir) {
  return path.join(dataDir, 'customers.json');
}

function readLocalCustomers(dataDir) {
  const filePath = getCustomersFile(dataDir);
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocally(record, dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const filePath = getCustomersFile(dataDir);
  const customers = readLocalCustomers(dataDir);

  const existing = customers.find((c) => c.phone === record.phone);
  if (existing) {
    return {
      existing: true,
      memberId: existing.memberId,
      name: existing.name,
      phone: existing.phone
    };
  }

  customers.push(record);
  fs.writeFileSync(filePath, JSON.stringify(customers, null, 2), 'utf8');

  return {
    existing: false,
    memberId: record.memberId,
    name: record.name,
    phone: record.phone
  };
}

module.exports = {
  registerCustomer,
  readLocalCustomers
};
