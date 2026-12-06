# Publishing Hypersender on Zapier

The code is done: `npm test` and `npm run validate` pass with 0 errors and 0 publishing tasks. What's left needs a person with a Zapier account.

Run every command from this folder. `npm run zapier -- <command>` runs the Zapier CLI (`zapier-platform-cli` 19.3.0, pinned). It is kept out of `node_modules` on purpose: with it installed locally, `build` and `push` fail on macOS with "EMFILE: too many open files".

## 1. Create the Zapier developer account

1. Sign up at https://developer.zapier.com with a **@hypersender.com** address (info@hypersender.com works). Zapier only publishes an integration if an admin's email matches the app's domain.
2. Create a deploy key at https://developer.zapier.com/partner-settings/deploy-keys.
3. Log in the CLI:

```bash
npm run zapier -- login
```

## 2. Register the integration

```bash
npm run zapier -- register "Hypersender" --desc "Hypersender is a WhatsApp and SMS API that sends messages from your own WhatsApp number and Android phone, with OTP codes and webhooks." --url "https://hypersender.com" --audience global --role employee --category phone --no-subscribe
```

This writes `.zapierapprc` (git-ignored). Then, in the Platform UI (developer.zapier.com → Hypersender → gear icon):

- Upload the logo: `assets/logo-512.png` (transparent PNG, 512×512, Zapier's minimum).
- Check that intended audience, role and category are set.
- Team: add info@hypersender.com as admin and assign the primary contact roles.

## 3. Push

```bash
npm test && npm run validate && npm run zapier -- push
```

Each push uploads the version in `package.json` (1.0.0). Bump it for later changes.

## 4. Test it with real Zaps (required for review)

Zapier wants **every trigger and action used in a Classic Zap that is turned on and has at least one successful run**. Don't delete these Zaps; reviewers may ask for them.

Connect two accounts: a WhatsApp instance and an SMS instance (each connection is one instance: Instance Type, Instance ID, API key).

| Zap | Trigger | Action |
|---|---|---|
| 1 | Hypersender: New WhatsApp Message | Hypersender: Send WhatsApp Message (reply to the Chat ID) |
| 2 | Hypersender: New SMS | Hypersender: Send SMS (reply to From) |
| 3 | Schedule by Zapier | Hypersender: Send WhatsApp File or Image (try both "Image" and "File") |
| 4 | Schedule by Zapier | Hypersender: Send OTP Code |

Each REST-hook trigger creates a webhook on the instance (named `Zapier: <zap name>`) when the Zap turns on and deletes it when the Zap turns off. Webhooks count toward the plan's webhook limit, so the test plan needs room for two.

## 5. Invite at least 2 more users (required)

Zapier's server check S001 blocks submission until **at least 3 different Zapier users have a live Zap** using Hypersender. You count as one. Invite two more people (teammates or friendly customers), and have each connect an instance and turn on any Zap that uses Hypersender.

```bash
npm run zapier -- users:add someone@example.com 1.0.0
```

Or share the invite link from `npm run zapier -- users:links`.

## 6. Submit for review

Before you click **Submit for Review** in the Platform UI, check Zapier's requirements (https://docs.zapier.com/integrations/publish/integration-publishing-requirements):

- [ ] **Test account:** a non-expiring Hypersender account for **integration-testing@zapier.com**, with a WhatsApp instance and an SMS instance they can use. Put its details in the submission form.
- [ ] **Admin with a matching domain:** at least one admin team member with an @hypersender.com email.
- [ ] **Live test Zaps:** step 4 done, every Zap on, every step with a successful run (editor tests don't count; each action needs a real task).
- [ ] **3 users with live Zaps** (check S001, see step 5).
- [ ] `npm run validate` shows 0 publishing tasks.
- [ ] **Logo:** transparent PNG, at least 512×512 (`assets/logo-512.png`).
- [ ] **Name:** "Hypersender", exactly as branded. No "app" or "integration" suffix, no ".com".
- [ ] **Short description:** under 140 characters, starts with "Hypersender is a…", no links, no mention of Zapier or other apps (copy below).
- [ ] **Homepage:** https://hypersender.com (the marketing site, not the dashboard login).
- [ ] **Public app:** no invite-only or beta sign-up, and public API docs (docs.hypersender.com).
- [ ] **English only** in all labels, help text and errors (already done).

Zapier replies within about a week. Once approved, the integration is listed with a **Beta** tag for 90 days, then goes public. You can leave beta early: the next business day after one Zapier sign-up arrives through an embedded Zapier element (for example a Zap template embed on hypersender.com).

> **Review risk:** requirement 1.3 says apps must follow third-party terms, and Zapier may ask for proof of permission from those third parties. Hypersender's WhatsApp side links a number by QR code, which is not Meta's official Business API. A reviewer may ask about it. If they push back, the SMS and OTP parts still stand on their own.

## Listing copy

**Name:** Hypersender

**Category:** Phone & SMS (`phone`). Its parent is Communication.

**Short description (135 characters):**
Hypersender is a WhatsApp and SMS API that sends messages from your own WhatsApp number and Android phone, with OTP codes and webhooks.

**Long description** (for the directory page, the branding form and hypersender.com):
Hypersender lets you send WhatsApp messages from your own number and SMS from the SIM in your own Android phone, through one API. You link a WhatsApp number by scanning a QR code, or install the Hypersender app on an Android phone for SMS. With Zapier you can send a WhatsApp text, image or file when something happens in another app, text customers from your phone number, and send one-time codes over WhatsApp or SMS. Incoming WhatsApp messages and SMS can start a Zap, so you can log them in a spreadsheet, create a support ticket, or reply automatically.

**Triggers:** New WhatsApp Message, New SMS
**Actions:** Send WhatsApp Message, Send WhatsApp File or Image, Send SMS, Send OTP Code

## After it's live

- Point `/uses/zapier-whatsapp-integration` on hypersender.com to the Zapier app page instead of the webhook workaround.
- Add Zap templates (Zapier's own beta checklist recommends them).
