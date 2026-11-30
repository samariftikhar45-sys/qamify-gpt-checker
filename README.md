# Qamify GPT Checker

A powerful desktop tool for managing and verifying ChatGPT accounts in bulk.

## Features

- **Check Plan** — Verify account subscription plan, days remaining, and usage
- **Change 2FA** — Update TOTP/2FA secrets in bulk
- **Change 2FA (Team)** — Team-based 2FA management
- **Get Token** — Retrieve access tokens for accounts
- **Logout All** — Sign out all sessions
- **Get 2FA** — Extract current 2FA codes
- **Credential Converter** — Convert credentials from any separator format to `email|password|2fa`
- **Excel Export** — Download results as .xlsx with Email, Password, 2FA columns
- **Telegram Notifications** — Get notified via Telegram bot (with ISP-bypass relay support)
- **History and Logs** — Full audit trail of all operations

## Requirements

- Windows 10/11 (64-bit)
- No additional installation required - all dependencies bundled

## Installation

Download the latest QamifyGPTChecker_Setup_vX.X.X.exe from Releases and run it.

## Credential Format

Accounts should be in email|password|2fa_secret format, one per line:

    user@example.com|mypassword|TOTP2FASECRETBASE32

Use the built-in Converter tab to convert from other formats automatically.

## Telegram Relay (for Pakistan / blocked regions)

If Telegram is blocked by your ISP, deploy the included telegram-relay.js as a Cloudflare Worker (free):

1. Go to dash.cloudflare.com > Workers & Pages > Create
2. Paste contents of telegram-relay.js > Deploy
3. Copy your *.workers.dev URL
4. In the app: Settings > Telegram > Relay URL > paste URL > Save > Test

## License

Private / Internal use only. All rights reserved by Qamify.
