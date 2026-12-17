const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const nock = require('nock');
const zapier = require('zapier-platform-core');
const App = require('../index');

const appTester = zapier.createAppTester(App);
const ID = 'inst-1';
const API = 'https://app.hypersender.com';
const wa = { instance_type: 'whatsapp', instance_id: ID, api_key: 'secret' };
const sms = { instance_type: 'sms', instance_id: ID, api_key: 'secret' };
const queued = { queued: true, message: 'Processing your request...', queued_request_uuid: 'q-1' };

beforeEach(() => nock.disableNetConnect());
afterEach(() => {
  assert.ok(nock.isDone(), `pending mocks: ${nock.pendingMocks()}`);
  nock.cleanAll();
});

test('auth test calls the WhatsApp endpoint with a bearer token', async () => {
  nock(API, { reqheaders: { authorization: 'Bearer secret' } })
    .get(`/api/whatsapp/v2/${ID}/contacts/get-lids-count`)
    .reply(200, { count: 3 });
  await appTester(App.authentication.test, { authData: wa });
});

test('auth test calls the SMS endpoint for SMS instances', async () => {
  nock(API).get(`/api/sms/v1/${ID}/messages`).query({ per_page: 1 }).reply(200, { data: [] });
  await appTester(App.authentication.test, { authData: sms });
});

test('auth test turns 401 into a clear error', async () => {
  nock(API).get(`/api/whatsapp/v2/${ID}/contacts/get-lids-count`).reply(401, { message: 'Unauthenticated.' });
  await assert.rejects(appTester(App.authentication.test, { authData: wa }), /rejected the API key/);
});

test('send WhatsApp message normalises the phone number', async () => {
  nock(API)
    .post(`/api/whatsapp/v2/${ID}/send-text-safe`, { chatId: '201234567890@c.us', text: 'Hi', link_preview: false })
    .reply(200, queued);
  const result = await appTester(App.creates.send_whatsapp_text.operation.perform, {
    authData: wa,
    inputData: { to: '+20 123 456 7890', text: 'Hi', link_preview: 'false', reply_to: '' },
  });
  assert.equal(result.queued_request_uuid, 'q-1');
});

test('send WhatsApp message refuses an SMS connection', async () => {
  await assert.rejects(
    appTester(App.creates.send_whatsapp_text.operation.perform, { authData: sms, inputData: { to: '1', text: 'x' } }),
    /needs a Hypersender WhatsApp instance/,
  );
});

test('send WhatsApp file picks send-image or send-file', async () => {
  const body = { chatId: '120363@g.us', url: 'https://example.com/a.png', caption: 'Look' };
  nock(API).post(`/api/whatsapp/v2/${ID}/send-image`, body).reply(200, queued);
  nock(API).post(`/api/whatsapp/v2/${ID}/send-file`, body).reply(200, queued);
  const inputData = { to: '120363@g.us', url: body.url, caption: 'Look' };
  await appTester(App.creates.send_whatsapp_file.operation.perform, { authData: wa, inputData: { ...inputData, kind: 'image' } });
  await appTester(App.creates.send_whatsapp_file.operation.perform, { authData: wa, inputData: { ...inputData, kind: 'file' } });
});

test('send SMS posts the body and drops the phone object', async () => {
  nock(API)
    .post(`/api/sms/v1/${ID}/send-message`, { to: '+12025550147', content: 'Hello', request_id: 'r-1' })
    .reply(201, { message: 'ok', data: { id: 'm-1', status: 'pending', phone: { id: 'p' } } });
  const result = await appTester(App.creates.send_sms.operation.perform, {
    authData: sms,
    inputData: { to: '+12025550147', content: 'Hello', dedupe_key: 'r-1' },
  });
  assert.deepEqual(result, { id: 'm-1', status: 'pending' });
});

test('send SMS surfaces API validation errors', async () => {
  nock(API).post(`/api/sms/v1/${ID}/send-message`).reply(422, { message: 'The to field format is invalid.' });
  await assert.rejects(
    appTester(App.creates.send_sms.operation.perform, { authData: sms, inputData: { to: 'x', content: 'y' } }),
    /422: The to field format is invalid/,
  );
});

test('send OTP returns the code data', async () => {
  nock(API)
    .post(`/api/otp/v2/${ID}/request-code`, { chatId: '201234567890@c.us', length: 4, useLetter: false, useNumber: true, allCapital: false })
    .reply(201, { success: true, data: { uuid: 'o-1', code: '1234' } });
  const result = await appTester(App.creates.send_otp.operation.perform, {
    authData: wa,
    inputData: { to: '201234567890', length: 4, useLetter: 'false' },
  });
  assert.equal(result.code, '1234');
});

test('WhatsApp trigger subscribes to message.any and unsubscribes by id', async () => {
  nock(API)
    .post(`/api/whatsapp/v2/${ID}/webhooks`, (b) => b.url === 'https://hooks.zapier.com/x' && b.events[0] === 'message.any' && b.authorization_secret.length === 64)
    .reply(201, { data: { id: 42 } });
  nock(API).delete(`/api/whatsapp/v2/${ID}/webhooks/42`).reply(200, {});
  const op = App.triggers.new_whatsapp_message.operation;
  const sub = await appTester(op.performSubscribe, { authData: wa, targetUrl: 'https://hooks.zapier.com/x' });
  assert.equal(sub.id, 42);
  await appTester(op.performUnsubscribe, { authData: wa, subscribeData: sub });
});

test('unsubscribe ignores a webhook already deleted in the dashboard', async () => {
  nock(API).delete(`/api/sms/v1/${ID}/webhooks/7`).reply(404, { message: 'Not found' });
  await appTester(App.triggers.new_sms.operation.performUnsubscribe, { authData: sms, subscribeData: { id: 7 } });
});

test('WhatsApp trigger flattens incoming messages and skips your own', async () => {
  const perform = App.triggers.new_whatsapp_message.operation.perform;
  const hook = (fromMe) => ({
    event: 'message.any',
    data: { instanceId: ID, payload: { id: 'w-1', from: '201234567890@c.us', fromMe, body: 'Hi', _data: { pushName: 'Mona' } } },
  });
  const [msg] = await appTester(perform, { authData: wa, cleanedRequest: hook(false) });
  assert.deepEqual(
    { id: msg.id, phone: msg.phone_number, name: msg.sender_name, group: msg.is_group, raw: '_data' in msg },
    { id: 'w-1', phone: '201234567890', name: 'Mona', group: false, raw: false },
  );
  assert.deepEqual(await appTester(perform, { authData: wa, cleanedRequest: hook(true) }), []);
  const media = hook(false);
  delete media.data.payload.body;
  const [voice] = await appTester(perform, { authData: wa, cleanedRequest: media });
  assert.equal(voice.body, '');
});

test('SMS trigger passes received messages and lists recent ones', async () => {
  const op = App.triggers.new_sms.operation;
  const [sms1] = await appTester(op.perform, {
    authData: sms,
    cleanedRequest: { event: 'message.phone.received', data: { id: 's-1', content: 'Yo', phone: {} } },
  });
  assert.deepEqual(sms1, { id: 's-1', content: 'Yo' });

  nock(API)
    .get(`/api/sms/v1/${ID}/messages`)
    .query({ 'filter[status]': 'received', per_page: 3 })
    .reply(200, { data: [{ id: 's-2', phone: {} }] });
  assert.deepEqual(await appTester(op.performList, { authData: sms }), [{ id: 's-2' }]);
});

test('SMS timestamps get the phone time zone', () => {
  const { toIso } = require('../lib');
  assert.equal(toIso('2026-11-19 10:05:12', 'UTC'), '2026-11-19T10:05:12+00:00');
  assert.equal(toIso('2026-07-01 09:00:00', 'Africa/Cairo'), '2026-07-01T09:00:00+03:00');
  assert.equal(toIso('2026-01-15 09:00:00', 'America/New_York'), '2026-01-15T09:00:00-05:00');
  assert.equal(toIso('2026-11-19T10:05:12+00:00', 'UTC'), '2026-11-19T10:05:12+00:00');
  assert.equal(toIso(null), null);
});
