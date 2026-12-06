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

/** Offset (minutes) of an IANA zone at a given instant, via Intl. */
const zoneOffset = (ms, timeZone) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  );
  return (Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - ms) / 60000;
};

/** "2026-11-19 10:05:12" in the phone's zone -> "2026-11-19T10:05:12+02:00". Anything else passes through. */
const toIso = (value, timeZone = 'UTC') => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value ?? '');
  if (!m) return value;
  try {
    const wall = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]);
    const offset = zoneOffset(wall - zoneOffset(wall, timeZone) * 60000, timeZone);
    const sign = offset < 0 ? '-' : '+';
    const abs = Math.abs(offset);
    return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
  } catch {
    return value; // unknown zone name
  }
};

/** SMS message -> Zap output: drop the nested phone object, add time zones to the *_at fields. */
const cleanSms = (message) => {
  if (!message) return null;
  const { phone, ...rest } = message;
  for (const key of Object.keys(rest)) if (key.endsWith('_at')) rest[key] = toIso(rest[key], rest.timezone || 'UTC');
  return rest;
};

const chatIdField = {
  key: 'to',
  label: 'Chat ID or Phone Number',
  required: true,
  helpText:
    'Phone number with country code, for example `201234567890`. You can also use a full chat ID such as `201234567890@c.us`, or a group ID ending in `@g.us`. Map the **Chat ID** from a **New WhatsApp Message** trigger to reply to the sender.',
};

module.exports = { BASE_URL, DOCS, apiUrl, requireInstanceType, toChatId, compact, toBool, toIso, cleanSms, chatIdField };
