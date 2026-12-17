const crypto = require('node:crypto');
const { apiUrl, requireInstanceType, cleanSms } = require('./lib');

const subscribe = (type, event) => async (z, bundle) => {
  requireInstanceType(z, bundle, type);
  const response = await z.request({
    url: apiUrl(bundle, type, 'webhooks'),
    method: 'POST',
    json: {
      name: `Zapier: ${bundle.meta?.zap?.name || bundle.meta?.zap?.id || event}`.slice(0, 100),
      url: bundle.targetUrl,
      events: [event],
      // Required by nothing, but the dashboard flags webhooks without one; Zapier's target URL is already secret.
      authorization_secret: crypto.randomBytes(32).toString('hex'),
    },
  });
  return response.data.data; // { id, name, url, events, ... }
};

const unsubscribe = (type) => async (z, bundle) => {
  const response = await z.request({
    url: apiUrl(bundle, type, `webhooks/${encodeURIComponent(bundle.subscribeData.id)}`),
    method: 'DELETE',
    skipThrowForStatus: true,
  });
  // Already deleted in the dashboard: nothing left to clean up.
  if (response.status !== 404) response.throwForStatus();
  return {};
};

// ---------- New WhatsApp Message ----------

/** message.any body -> flat, mappable fields. Skips messages you sent yourself so a reply Zap doesn't answer itself. */
const toWhatsAppMessage = (body) => {
  const payload = body?.data?.payload;
  if (!payload || payload.fromMe === true) return null;
  const { _data, ...rest } = payload;
  return {
    ...rest,
    body: payload.body ?? '', // media and voice messages can arrive without a body
    chat_id: payload.from,
    phone_number: String(payload.from ?? '').split('@')[0],
    sender_name: _data?.pushName ?? '',
    is_group: String(payload.from ?? '').endsWith('@g.us'),
    instance_id: body.data.instanceId ?? body.instanceId,
  };
};

const WHATSAPP_SAMPLE = {
  id: 'false_201234567890@c.us_3EB0C4F2A1B9D8E7F6A5',
  timestamp: 1764438000,
  from: '201234567890@c.us',
  fromMe: false,
  body: 'Hi, is my order ready?',
  hasMedia: false,
  media: null,
  ack: 1,
  ackName: 'SERVER',
  replyTo: null,
  chat_id: '201234567890@c.us',
  phone_number: '201234567890',
  sender_name: 'Mona',
  is_group: false,
  instance_id: '9f8b7c6d-1111-4a2b-8c3d-4e5f6a7b8c9d',
};

const newWhatsAppMessage = {
  key: 'new_whatsapp_message',
  noun: 'Message',
  display: {
    label: 'New WhatsApp Message',
    description: 'Triggers when your WhatsApp number receives a new message in a private or group chat.',
  },
  operation: {
    type: 'hook',
    inputFields: [],
    performSubscribe: subscribe('whatsapp', 'message.any'),
    performUnsubscribe: unsubscribe('whatsapp'),
    perform: (z, bundle) => {
      const message = toWhatsAppMessage(bundle.cleanedRequest);
      return message ? [message] : [];
    },
    // ponytail: the API has no "list WhatsApp messages" endpoint, so Zap setup shows this sample instead of real data.
    performList: () => [WHATSAPP_SAMPLE],
    sample: WHATSAPP_SAMPLE,
    outputFields: [
      { key: 'id', label: 'Message ID' },
      { key: 'body', label: 'Message Text' },
      { key: 'chat_id', label: 'Chat ID' },
      { key: 'phone_number', label: 'Phone Number' },
      { key: 'sender_name', label: 'Sender Name' },
      { key: 'is_group', label: 'Is Group Message', type: 'boolean' },
      { key: 'hasMedia', label: 'Has Media', type: 'boolean' },
      { key: 'media__url', label: 'Media URL' },
      { key: 'media__mimetype', label: 'Media MIME Type' },
      { key: 'timestamp', label: 'Timestamp (Unix)', type: 'integer' },
      { key: 'replyTo', label: 'Reply To Message ID' },
    ],
  },
};

// ---------- New SMS ----------

const SMS_SAMPLE = {
  id: '9f8b7c6d-6666-4a2b-8c3d-4e5f6a7b8c9d',
  phone_id: '9f8b7c6d-1111-4a2b-8c3d-4e5f6a7b8c9d',
  message_thread_id: '9f8b7c6d-8888-4a2b-8c3d-4e5f6a7b8c9d',
  from_phone_number: '+12025550188',
  to_phone_number: '+12025550101',
  content: 'Can I move my appointment to Friday?',
  tags: [],
  received_at: '2026-11-19T10:05:12+00:00',
  timezone: 'UTC',
  sim: 'SIM1',
  status: 'received',
  type: 'received_from_mobile',
  created_at: '2026-11-19T10:05:13+00:00',
};

const newSms = {
  key: 'new_sms',
  noun: 'SMS',
  display: {
    label: 'New SMS',
    description: 'Triggers when the Android phone linked to your SMS instance receives a text message.',
  },
  operation: {
    type: 'hook',
    inputFields: [],
    performSubscribe: subscribe('sms', 'message.phone.received'),
    performUnsubscribe: unsubscribe('sms'),
    perform: (z, bundle) => {
      const body = bundle.cleanedRequest;
      if (body?.event !== 'message.phone.received') return [];
      const sms = cleanSms(body.data);
      return sms ? [sms] : [];
    },
    performList: async (z, bundle) => {
      requireInstanceType(z, bundle, 'sms');
      const response = await z.request({
        url: apiUrl(bundle, 'sms', 'messages'),
        params: { 'filter[status]': 'received', per_page: 3 },
      });
      return (response.data.data ?? []).map(cleanSms);
    },
    sample: SMS_SAMPLE,
    outputFields: [
      { key: 'id', label: 'Message ID' },
      { key: 'content', label: 'Message Text' },
      { key: 'from_phone_number', label: 'From' },
      { key: 'to_phone_number', label: 'To' },
      { key: 'received_at', label: 'Received At', type: 'datetime' },
      { key: 'sim', label: 'SIM' },
      { key: 'tags', label: 'Tags', list: true },
      { key: 'message_thread_id', label: 'Thread ID' },
    ],
  },
};

module.exports = [newWhatsAppMessage, newSms];
