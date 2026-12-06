const { version } = require('./package.json');
const { version: platformVersion } = require('zapier-platform-core');
const { BASE_URL } = require('./lib');
const creates = require('./creates');
const triggers = require('./triggers');

const authentication = {
  type: 'custom',
  fields: [
    {
      key: 'instance_type',
      label: 'Instance Type',
      required: true,
      choices: { whatsapp: 'WhatsApp (also used for OTP)', sms: 'SMS' },
      default: 'whatsapp',
      helpText:
        'Each Hypersender instance is one WhatsApp number or one Android phone for SMS. To use both in Zapier, connect each instance separately. [Docs](https://docs.hypersender.com/v2/hypersender/overview/whatsapp/whatsapp-otp-guide)',
    },
    {
      key: 'instance_id',
      label: 'Instance ID',
      required: true,
      helpText:
        "Copy it from the instance's page in the [Hypersender dashboard](https://app.hypersender.com). It looks like `9f8b7c6d-1111-4a2b-8c3d-4e5f6a7b8c9d`.",
    },
    {
      key: 'api_key',
      label: 'API Key',
      required: true,
      type: 'password',
      helpText:
        "The instance's access token. It is shown once when you create the instance; use **Regenerate Access Token** on the instance page to get a new one. [Docs](https://docs.hypersender.com/v2/api-reference/whatsapp/whatsapp-api-introduction)",
    },
  ],
  // Cheapest read that the instance's token can do: one SMS message, or the WhatsApp LID count.
  test: async (z, bundle) => {
    const id = encodeURIComponent(bundle.authData.instance_id);
    const url =
      bundle.authData.instance_type === 'sms'
        ? `${BASE_URL}/sms/v1/${id}/messages?per_page=1`
        : `${BASE_URL}/whatsapp/v2/${id}/contacts/get-lids-count`;
    const response = await z.request({ url });
    return response.data;
  },
  connectionLabel: (z, bundle) =>
    `${bundle.authData.instance_type === 'sms' ? 'SMS' : 'WhatsApp'} instance ${String(bundle.authData.instance_id).slice(0, 8)}`,
};

const addAuth = (request, z, bundle) => {
  if (bundle.authData.api_key) request.headers.Authorization = `Bearer ${bundle.authData.api_key}`;
  request.headers.Accept = 'application/json';
  return request;
};

const handleErrors = (response, z) => {
  if (response.status < 400 || response.skipThrowForStatus) return response;
  let message = response.content;
  try {
    message = response.json?.message || message;
  } catch {}
  if (response.status === 401 || response.status === 403) {
    throw new z.errors.Error(
      `Hypersender rejected the API key or Instance ID (${response.status}). Check both on the instance page in the dashboard.`,
      'AuthenticationError',
      response.status,
    );
  }
  throw new z.errors.Error(`Hypersender returned ${response.status}: ${message}`, 'ApiError', response.status);
};

module.exports = {
  version,
  platformVersion,
  authentication,
  flags: { cleanInputData: false },
  beforeRequest: [addAuth],
  afterResponse: [handleErrors],
  triggers: Object.fromEntries(triggers.map((t) => [t.key, t])),
  creates: Object.fromEntries(creates.map((c) => [c.key, c])),
};
