const BASE_URL = 'https://app.hypersender.com/api';
const DOCS = 'https://docs.hypersender.com/v2/api-reference';

const SERVICES = { whatsapp: 'whatsapp/v2', sms: 'sms/v1', otp: 'otp/v2' };

/** https://app.hypersender.com/api/whatsapp/v2/{instance}/send-text-safe */
const apiUrl = (bundle, service, path) =>
  `${BASE_URL}/${SERVICES[service]}/${encodeURIComponent(bundle.authData.instance_id)}/${path}`;

/** WhatsApp actions need a WhatsApp connection and SMS actions an SMS one: each token belongs to one instance. */
const requireInstanceType = (z, bundle, type) => {
  if (bundle.authData.instance_type !== type) {
    const name = type === 'sms' ? 'SMS' : 'WhatsApp';
    throw new z.errors.Error(
      `This step needs a Hypersender ${name} instance. Connect one with its own Instance ID and API key.`,
      'InvalidInstanceType',
      400,
    );
  }
};

/** 201234567890 or +20 123 456 7890 -> 201234567890@c.us. IDs that already have an @ (groups, LIDs) pass through. */
const toChatId = (value) => {
  const v = String(value ?? '').trim();
  return v.includes('@') ? v : `${v.replace(/\D/g, '')}@c.us`;
};

/** Drop empty optional fields so the API applies its own defaults. */
/** Zapier may hand booleans over as "true"/"false" strings. */
const toBool = (v) => (v === undefined || v === null || v === '' ? undefined : String(v) !== 'false');

const compact = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));

const chatIdField = {
  key: 'to',
  label: 'Chat ID or Phone Number',
  required: true,
  helpText:
    'Phone number with country code, for example `201234567890`. You can also use a full chat ID such as `201234567890@c.us`, or a group ID ending in `@g.us`. Map the **Chat ID** from a **New WhatsApp Message** trigger to reply to the sender.',
};

module.exports = { BASE_URL, DOCS, apiUrl, requireInstanceType, toChatId, compact, toBool, chatIdField };
