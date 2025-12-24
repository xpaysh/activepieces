# xpay Piece for Activepieces

[![Activepieces](https://img.shields.io/badge/Activepieces-Community%20Piece-blue)](https://www.activepieces.com)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org/)

Accept USDC payments before running your Activepieces workflows. Monetize your automations with crypto.

## Overview

The xpay piece enables **Pay-to-Run** functionality for Activepieces workflows. When a customer pays via your checkout page, xpay fires a webhook that triggers your workflow with the payment data and any custom form inputs.

```
Customer visits checkout URL
         ↓
Completes USDC payment
         ↓
xpay sends webhook to Activepieces
         ↓
Your workflow runs with payment data
```

## Features

| Feature | Description |
|---------|-------------|
| **Payment Trigger** | Start workflows only after customers complete a USDC payment |
| **Customizable Checkout** | Configure product name, price, description, and collect customer information |
| **Custom Form Fields** | Add text, email, URL, number, or textarea fields to collect from customers |
| **Multi-Network Support** | Accept payments on Base Mainnet or Base Sepolia (testnet) |
| **Signature Verification** | Secure webhook delivery with HMAC-SHA256 signatures |
| **Test Mode** | Simulate payments without real crypto for development |

## Installation

This piece is available in the Activepieces community pieces library. No manual installation required.

If running Activepieces locally in development mode:

```bash
# Add to your .env file
AP_DEV_PIECES=xpay
```

## Usage

### Quick Start

1. **Add the trigger**: Create a new flow and select "Payment Received" from xpay
2. **Configure authentication**: Enter your xpay API key
3. **Set up your product**:
   - Product Name: What customers are paying for
   - Price: Amount in USDC
   - Network: Base (mainnet) or Base Sepolia (testnet)
   - Recipient Wallet: Your Ethereum address (0x...)
4. **Enable the flow**: This registers the webhook and generates your checkout URL
5. **Share the checkout URL**: Send to customers to collect payments
6. **Build your workflow**: Add actions that run after payment is received

### Trigger Output

When a payment is received, the trigger outputs:

```json
{
  "payment": {
    "txHash": "0x1234...abcd",
    "amount": 5.00,
    "currency": "USDC",
    "payer": "0xabc...123",
    "network": "base",
    "timestamp": 1703001234567
  },
  "customerInput": {
    "email": "customer@example.com",
    "customField1": "value1"
  },
  "metadata": {
    "checkoutId": "chk_abc123",
    "checkoutUrl": "https://run.xpay.sh/p/chk_abc123",
    "receivedAt": "2024-12-20T10:00:00.000Z",
    "testMode": false
  }
}
```

### Configuration Options

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `productName` | string | Yes | Name displayed on checkout page |
| `description` | string | No | Product description |
| `price` | number | Yes | Price in USDC |
| `network` | dropdown | Yes | `base` or `base-sepolia` |
| `recipientWallet` | string | Yes | Ethereum address (0x...) |
| `emailField` | boolean | No | Collect customer email (default: true) |
| `customFields` | array | No | Additional form fields |
| `redirectUrl` | string | No | URL to redirect after payment |
| `testMode` | boolean | No | Enable sandbox mode (default: true) |

### Custom Form Fields

Add custom fields to collect additional information:

```json
{
  "name": "twitter_handle",
  "label": "Twitter Username",
  "type": "text",
  "required": true
}
```

Available field types: `text`, `email`, `url`, `number`, `textarea`

## Authentication

Get your API key from the xpay dashboard:

1. Sign up at [app.xpay.sh](https://app.xpay.sh)
2. Navigate to Settings > API Keys
3. Copy your API key
4. Paste into the Activepieces connection setup

## Security

### Webhook Signature Verification

In production mode (test_mode: false), all webhooks are verified using HMAC-SHA256 signatures:

- **Header**: `x-xpay-signature` - SHA256 signature of the payload
- **Header**: `x-xpay-timestamp` - Unix timestamp of the request
- **Payload**: `{timestamp}.{body}` signed with your webhook secret

Requests with invalid signatures or timestamps older than 5 minutes are rejected.

### Best Practices

- Keep your API key secure and never commit it to version control
- Use test mode during development
- Verify the recipient wallet address is correct before enabling mainnet payments
- Monitor your xpay dashboard for payment activity

## Development

### Prerequisites

- Node.js >= 20.x
- pnpm >= 9.x
- Docker (for local Activepieces instance)

### Local Development

```bash
# Clone the repository
git clone https://github.com/xpaysh/activepieces.git
cd activepieces

# Install dependencies
pnpm install

# Set up environment
echo "AP_DEV_PIECES=xpay" >> packages/server/api/.env

# Start development server
pnpm dev
```

### Testing

See [TESTING.md](./TESTING.md) for comprehensive testing instructions.

```bash
# Lint check
npx nx lint pieces-xpay

# Build
npx nx build pieces-xpay
```

## API Reference

### Backend Endpoints

The piece communicates with the xpay backend:

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/v1/webhooks/register` | POST | Register a new webhook/checkout |
| `/v1/webhooks/{id}` | DELETE | Delete a webhook/checkout |

### Webhook Payload

Incoming webhook payloads follow this structure:

```typescript
interface WebhookPayload {
  payment: {
    tx_hash: string;
    payer_address: string;
    amount: number;
    currency: 'USDC';
    network: 'base' | 'base-sepolia';
    timestamp: number;
  };
  input: Record<string, unknown>;
  metadata: {
    checkout_id: string;
    test_mode: boolean;
  };
}
```

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Piece not appearing | Ensure `AP_DEV_PIECES=xpay` is set and restart the server |
| "Invalid wallet address" | Verify address is 42 characters, starts with `0x` |
| Webhook not triggering | Check flow is enabled and checkout URL is accessible |
| "Failed to register webhook" | Verify API key is correct |

### Getting Help

- [xpay Documentation](https://docs.xpay.sh)
- [Activepieces Discord](https://discord.gg/activepieces)
- [GitHub Issues](https://github.com/activepieces/activepieces/issues)

## Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/my-feature`
3. Make your changes
4. Run tests: `npx nx lint pieces-xpay && npx nx build pieces-xpay`
5. Commit with conventional commits: `git commit -m "feat(xpay): add new feature"`
6. Push and create a pull request

### Code Style

- Follow the existing Activepieces code style
- Use TypeScript strict mode
- Add JSDoc comments for public APIs
- Update documentation for user-facing changes

## License

This piece is part of Activepieces and is licensed under the [MIT License](https://opensource.org/licenses/MIT).

## Links

- [xpay Website](https://xpay.sh)
- [xpay Dashboard](https://app.xpay.sh)
- [xpay Documentation](https://docs.xpay.sh)
- [Activepieces](https://www.activepieces.com)
- [Activepieces Documentation](https://www.activepieces.com/docs)

---

Built with :zap: by [xpay](https://xpay.sh)
