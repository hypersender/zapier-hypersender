const { DOCS, apiUrl, requireInstanceType, toChatId, compact, toBool, chatIdField } = require('./lib');

const INSTANCE = '9f8b7c6d-1111-4a2b-8c3d-4e5f6a7b8c9d';
const QUEUED_SAMPLE = {
  queued: true,
  message: 'Processing your request...',
  queued_request_uuid: 'a0816120-7e37-4e8b-8cf3-92deb2cdc133',
  queued_request_link: `https://app.hypersender.com/api/whatsapp/v2/${INSTANCE}/queued-requests/a0816120-7e37-4e8b-8cf3-92deb2cdc133`,
};
const QUEUED_OUTPUT = [
  { key: 'queued', label: 'Queued', type: 'boolean' },
  { key: 'message', label: 'Message' },
  { key: 'queued_request_uuid', label: 'Queued Request ID' },
  { key: 'queued_request_link', label: 'Queued Request Link' },
];

const post = async (z, bundle, service, path, json) => {
  const response = await z.request({ url: apiUrl(bundle, service, path), method: 'POST', json });
  return response.data;
};

const sendWhatsAppText = {
  key: 'send_whatsapp_text',
  noun: 'Message',
  display: {
    label: 'Send WhatsApp Message',
    description: 'Sends a WhatsApp text message from your own number, with a typing indicator and a short human-like delay first.',
  },
  operation: {
    inputFields: [
      chatIdField,
      {
        key: 'text',
        label: 'Message',
        required: true,
        type: 'text',
        helpText: 'The message text. WhatsApp formatting such as `*bold*` and `_italic_` works.',
      },
      {
        key: 'reply_to',
        label: 'Reply To Message ID',
        helpText: 'Optional. ID of a message to quote, for example the **Message ID** from a **New WhatsApp Message** trigger.',
      },
      {
        key: 'link_preview',
        label: 'Link Preview',
        type: 'boolean',
        default: 'true',
        helpText: 'Show a preview for the first link in the text.',
      },
    ],
    perform: (z, bundle) => {
      requireInstanceType(z, bundle, 'whatsapp');
      const { to, text, reply_to, link_preview } = bundle.inputData;
      return post(z, bundle, 'whatsapp', 'send-text-safe', compact({ chatId: toChatId(to), text, reply_to, link_preview: toBool(link_preview) }));
    },
    sample: QUEUED_SAMPLE,
    outputFields: QUEUED_OUTPUT,
  },
};

const sendWhatsAppFile = {
  key: 'send_whatsapp_file',
  noun: 'File',
  display: {
    label: 'Send WhatsApp File or Image',
    description: 'Sends an image, or any document such as a PDF, to a WhatsApp chat.',
  },
  operation: {
    inputFields: [
      chatIdField,
      {
        key: 'kind',
        label: 'Send As',
        required: true,
        choices: { image: 'Image (shown inline)', file: 'File (sent as a document)' },
        default: 'file',
        helpText: 'Images show in the chat. Files arrive as a download, like an attachment.',
      },
      {
        key: 'url',
        label: 'File',
        required: true,
        type: 'file',
        helpText: `A file from an earlier step, or a public URL that Hypersender can download without signing in. Supported types include png, jpg, gif, pdf, docx, xlsx, mp3, mp4 and zip. [Docs](${DOCS}/whatsapp/send-messages/send-file)`,
      },
      { key: 'caption', label: 'Caption', type: 'text', helpText: 'Optional text shown under the file.' },
      { key: 'filename', label: 'File Name', helpText: 'Optional. The name the recipient sees, for example `invoice.pdf`.' },
      { key: 'mimetype', label: 'MIME Type', helpText: 'Optional, for example `application/pdf`. Hypersender detects it when empty.' },
    ],
    perform: (z, bundle) => {
      requireInstanceType(z, bundle, 'whatsapp');
      const { to, kind, url, caption, filename, mimetype } = bundle.inputData;
      const path = kind === 'image' ? 'send-image' : 'send-file';
      return post(z, bundle, 'whatsapp', path, compact({ chatId: toChatId(to), url, caption, filename, mimetype }));
    },
    sample: QUEUED_SAMPLE,
    outputFields: QUEUED_OUTPUT,
  },
};

const SMS_SAMPLE = {
  id: '9f8b7c6d-3333-4a2b-8c3d-4e5f6a7b8c9d',
  request_id: 'order-1042',
  message_thread_id: '9f8b7c6d-4444-4a2b-8c3d-4e5f6a7b8c9d',
  phone_id: INSTANCE,
  from_phone_number: '+12025550101',
  to_phone_number: '+12025550147',
  content: 'Your order 1042 has shipped.',
  status: 'pending',
  type: 'sent_to_mobile',
  sim: 'SIM1',
  schedule_send_at: null,
  max_send_attempts: 3,
  message_expiration_seconds: 600,
  timezone: 'UTC',
  created_at: '2026-11-19 10:00:00',
};

const sendSms = {
  key: 'send_sms',
  noun: 'SMS',
  display: {
    label: 'Send SMS',
    description: 'Sends an SMS from the SIM card in the Android phone linked to your Hypersender SMS instance.',
  },
  operation: {
    inputFields: [
      {
        key: 'to',
        label: 'To',
        required: true,
        helpText: 'Recipient phone number in international format, for example `+12025550147`.',
      },
      {
        key: 'content',
        label: 'Message',
        required: true,
        type: 'text',
        helpText: 'Up to 1,600 characters. Longer text goes out as a multipart SMS.',
      },
      {
        key: 'schedule_send_at',
        label: 'Send At',
        helpText: "Optional. Send later, in the phone's time zone, as `YYYY-MM-DD HH:MM:SS`.",
      },
      {
        key: 'dedupe_key',
        label: 'Request ID',
        helpText: 'Optional. Your own ID for this message. If the Zap retries with the same ID, text and number, the SMS is not sent twice.',
      },
    ],
    perform: async (z, bundle) => {
      requireInstanceType(z, bundle, 'sms');
      const { to, content, schedule_send_at, dedupe_key } = bundle.inputData;
      const body = await post(z, bundle, 'sms', 'send-message', compact({ to, content, schedule_send_at, request_id: dedupe_key }));
      // The phone object is noise in a Zap; keep the message itself.
      const { phone, ...message } = body.data ?? body;
      return message;
    },
    sample: SMS_SAMPLE,
    outputFields: [
      { key: 'id', label: 'Message ID' },
      { key: 'status', label: 'Status' },
      { key: 'to_phone_number', label: 'To' },
      { key: 'from_phone_number', label: 'From' },
      { key: 'content', label: 'Message' },
      { key: 'message_thread_id', label: 'Thread ID' },
      { key: 'schedule_send_at', label: 'Send At' },
    ],
  },
};

const sendOtp = {
  key: 'send_otp',
  noun: 'OTP Code',
  display: {
    label: 'Send OTP Code',
    description: 'Generates a one-time code and sends it over WhatsApp or SMS, depending on the connected instance.',
  },
  operation: {
    inputFields: [
      {
        ...chatIdField,
        helpText:
          'Phone number with country code, for example `201234567890`. On a WhatsApp instance you can also use a chat ID such as `201234567890@c.us`.',
      },
      { key: 'name', label: 'App Name', helpText: 'Optional. Your app or company name, shown in the message.' },
      { key: 'length', label: 'Code Length', type: 'integer', default: '6', helpText: 'Number of characters in the code.' },
      {
        key: 'expires',
        label: 'Expires After (Seconds)',
        type: 'integer',
        default: '300',
        helpText: 'How long the code stays valid. Hypersender uses 1800 (30 minutes) when empty.',
      },
      { key: 'useLetter', label: 'Use Letters', type: 'boolean', default: 'false', helpText: 'Let the code contain letters as well as digits.' },
    ],
    perform: async (z, bundle) => {
      const { to, name, length, expires, useLetter } = bundle.inputData;
      const chatId = bundle.authData.instance_type === 'sms' ? String(to).trim() : toChatId(to);
      // The API requires useNumber and allCapital even though the docs list defaults for them.
      const options = { useLetter: toBool(useLetter) ?? false, useNumber: true, allCapital: false };
      const body = await post(z, bundle, 'otp', 'request-code', compact({ chatId, name, length, expires, ...options }));
      return body.data ?? body;
    },
    sample: {
      uuid: 'a0b5df6a-b491-4190-80a5-38d85a2a4836',
      chat_id: '201234567890@c.us',
      phone_number: '201234567890',
      code: '439713',
      status: 'pending',
      otp_type: 'code',
      expires_at: '2026-11-29T18:09:38+00:00',
      created_at: '2026-11-29T17:39:38+00:00',
    },
    outputFields: [
      { key: 'uuid', label: 'OTP ID' },
      { key: 'code', label: 'Code' },
      { key: 'chat_id', label: 'Chat ID' },
      { key: 'phone_number', label: 'Phone Number' },
      { key: 'status', label: 'Status' },
      { key: 'expires_at', label: 'Expires At', type: 'datetime' },
    ],
  },
};

module.exports = [sendWhatsAppText, sendWhatsAppFile, sendSms, sendOtp];
