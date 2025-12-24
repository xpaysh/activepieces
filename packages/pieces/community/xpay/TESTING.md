# Testing Guide for xpay Piece

This guide covers how to test the xpay piece locally before submitting a pull request.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Environment Setup](#environment-setup)
- [Running Activepieces Locally](#running-activepieces-locally)
- [Testing the Payment Received Trigger](#testing-the-payment-received-trigger)
- [Webhook Testing](#webhook-testing)
- [Test Scenarios](#test-scenarios)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Software

| Software | Version | Purpose |
|----------|---------|---------|
| Node.js | >= 20.x | Runtime |
| pnpm | >= 9.x | Package manager |
| Docker | Latest | Database & Redis |
| Git | Latest | Version control |

### Required Accounts

- **xpay Account**: Get your API key from [app.xpay.sh](https://app.xpay.sh)
- **Ethereum Wallet**: Any wallet address (e.g., MetaMask) to receive test payments
- **Base Sepolia Testnet**: For test mode payments

### Getting Test USDC (Sepolia)

For testing on Base Sepolia testnet:
1. Get Sepolia ETH from [Coinbase Faucet](https://faucet.coinbase.com/)
2. Bridge to Base Sepolia or use [Base Sepolia Faucet](https://www.alchemy.com/faucets/base-sepolia)

---

## Environment Setup

### 1. Clone and Install

```bash
# Clone the fork
git clone https://github.com/xpaysh/activepieces.git
cd activepieces

# Checkout the feature branch
git checkout feat/xpay-piece

# Install dependencies
pnpm install
```

### 2. Configure Environment

Create the environment file for the API server:

```bash
cp packages/server/api/.env.example packages/server/api/.env
```

Edit `packages/server/api/.env` and add:

```env
# Enable the xpay piece in development
AP_DEV_PIECES=xpay

# Required configuration
AP_ENCRYPTION_KEY=your-32-character-encryption-key
AP_JWT_SECRET=your-jwt-secret-key
AP_WEBHOOK_SECRET=your-webhook-secret

# Database (Docker will handle this)
AP_POSTGRES_DATABASE=activepieces
AP_POSTGRES_HOST=localhost
AP_POSTGRES_PORT=5432
AP_POSTGRES_USERNAME=postgres
AP_POSTGRES_PASSWORD=postgres

# Redis
AP_REDIS_HOST=localhost
AP_REDIS_PORT=6379
```

### 3. Start Infrastructure

```bash
# Start PostgreSQL and Redis
docker-compose -f docker-compose.dev.yml up -d
```

---

## Running Activepieces Locally

### Start the Development Server

```bash
# From the repository root
pnpm dev
```

This starts:
- **Frontend**: http://localhost:4200
- **Backend API**: http://localhost:3000

### Verify the Piece is Loaded

1. Open http://localhost:4200
2. Create a new flow
3. Search for "xpay" in the trigger selection
4. You should see **"Payment Received"** trigger

---

## Testing the Payment Received Trigger

### Test Case 1: Basic Trigger Configuration

**Objective**: Verify the trigger can be configured with valid inputs.

**Steps**:
1. Create a new flow
2. Add the "Payment Received" trigger from xpay
3. Configure with:
   - **API Key**: Your xpay API key
   - **Product Name**: "Test Product"
   - **Price**: 1.00
   - **Network**: Base Sepolia (Testnet)
   - **Recipient Wallet**: Your Ethereum address (0x...)
   - **Test Mode**: Enabled

**Expected Result**: Configuration saves without errors.

### Test Case 2: Webhook Registration (onEnable)

**Objective**: Verify webhook registers with xpay backend when flow is enabled.

**Steps**:
1. Complete Test Case 1 configuration
2. Enable the flow (toggle switch)
3. Check the flow run logs

**Expected Result**:
- No errors in console
- Checkout URL is generated
- Flow shows as "Enabled"

**Verification**:
```bash
# Check your xpay dashboard for the registered webhook
# Or check the backend logs
curl -X GET "https://cja09z457f.execute-api.us-east-1.amazonaws.com/dev/v1/checkouts" \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### Test Case 3: Receiving a Payment Webhook

**Objective**: Verify the trigger processes incoming payment webhooks.

**Steps**:
1. Enable a configured flow
2. Copy the checkout URL from the flow
3. Open the checkout URL in a browser
4. Complete a test payment (test mode simulates this)
5. Check the flow execution

**Expected Result**:
- Flow triggers with payment data
- Output includes `payment`, `customerInput`, and `metadata` objects

### Test Case 4: Webhook Cleanup (onDisable)

**Objective**: Verify webhook is deleted when flow is disabled.

**Steps**:
1. Disable an enabled flow
2. Check the xpay dashboard

**Expected Result**: Webhook/checkout is removed from xpay backend.

---

## Webhook Testing

### Using the Test Webhook Script

For rapid iteration without real payments, use a mock webhook:

```bash
# Get the webhook URL from your flow
WEBHOOK_URL="https://your-activepieces-instance/api/v1/webhooks/..."

# Send a test payload
curl -X POST "$WEBHOOK_URL" \
  -H "Content-Type: application/json" \
  -H "x-xpay-signature: sha256=test" \
  -H "x-xpay-timestamp: $(date +%s)" \
  -d '{
    "payment": {
      "tx_hash": "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
      "payer_address": "0x742d35Cc6634C0532925a3b844Bc9e7595f8fE00",
      "amount": 5.00,
      "currency": "USDC",
      "network": "base-sepolia",
      "timestamp": 1703001234567
    },
    "input": {
      "email": "test@example.com"
    },
    "metadata": {
      "checkout_id": "chk_test123",
      "test_mode": true
    }
  }'
```

### Testing Signature Verification

For production mode (test_mode: false), verify the signature check:

```javascript
// Generate a valid signature for testing
const crypto = require('crypto');

const secret = 'your-webhook-secret';
const timestamp = Math.floor(Date.now() / 1000).toString();
const body = JSON.stringify({ payment: { amount: 5.00 } });
const payload = `${timestamp}.${body}`;
const signature = 'sha256=' + crypto
  .createHmac('sha256', secret)
  .update(payload)
  .digest('hex');

console.log('Timestamp:', timestamp);
console.log('Signature:', signature);
```

---

## Test Scenarios

### Scenario Matrix

| Scenario | Test Mode | Network | Expected Behavior |
|----------|-----------|---------|-------------------|
| Happy path | On | base-sepolia | Trigger fires, no signature check |
| Production mode | Off | base | Trigger fires with valid signature |
| Invalid signature | Off | base | Trigger rejects, returns empty |
| Invalid wallet | - | - | Error on enable |
| Missing API key | - | - | Auth error |
| Custom fields | On | base-sepolia | Fields appear in customerInput |

### Edge Cases to Test

1. **Empty custom fields array**: Should work without errors
2. **Very long product name**: Should truncate or handle gracefully
3. **Zero price**: Should be rejected or handled
4. **Invalid wallet address**: Should show validation error
5. **Network mismatch**: Webhook from wrong network should be handled
6. **Replay attack**: Old timestamp should be rejected (production mode)

---

## Troubleshooting

### Common Issues

#### "Piece not found" in UI

**Cause**: The piece isn't being loaded in development mode.

**Solution**:
```bash
# Verify AP_DEV_PIECES is set
grep AP_DEV_PIECES packages/server/api/.env

# Should output: AP_DEV_PIECES=xpay
```

#### "Failed to register webhook"

**Cause**: API key is invalid or backend is unreachable.

**Solution**:
1. Verify your API key at [app.xpay.sh](https://app.xpay.sh)
2. Check network connectivity to the backend
3. Check browser console for detailed error

#### "Invalid wallet address" error

**Cause**: Wallet address doesn't match expected format.

**Solution**: Ensure address is:
- 42 characters long
- Starts with `0x`
- Contains only hexadecimal characters (0-9, a-f, A-F)

#### Webhook not triggering

**Cause**: Various possible causes.

**Checklist**:
1. Is the flow enabled?
2. Is the webhook URL accessible from the internet?
3. Is the checkout URL correct?
4. Check xpay backend logs for delivery attempts

### Debug Logging

Enable verbose logging for debugging:

```bash
# In packages/server/api/.env
AP_LOG_LEVEL=debug
```

Check logs for xpay-specific entries:
```bash
# Look for xpay logs
grep -i xpay packages/server/api/logs/*.log
```

---

## Running Automated Tests

### Lint Check

```bash
# From repository root
npx nx lint pieces-xpay
```

### Type Check

```bash
# Verify TypeScript compilation
npx nx build pieces-xpay
```

### Unit Tests (if applicable)

```bash
# Run piece-specific tests
npx nx test pieces-xpay
```

---

## Pre-PR Checklist

Before submitting a pull request, verify:

- [ ] All test scenarios pass
- [ ] `npx nx lint pieces-xpay` shows no errors
- [ ] `npx nx build pieces-xpay` compiles successfully
- [ ] Piece appears correctly in local Activepieces UI
- [ ] Webhook registration works with valid API key
- [ ] Webhook triggers flow execution
- [ ] Webhook cleanup works on flow disable
- [ ] README.md is accurate and complete
- [ ] No sensitive data (API keys, secrets) in code

---

## Contributing

Found an issue during testing? Please:

1. Check existing [GitHub Issues](https://github.com/activepieces/activepieces/issues)
2. Create a new issue with:
   - Steps to reproduce
   - Expected vs actual behavior
   - Environment details (OS, Node version, etc.)
   - Relevant logs

---

## Resources

- [Activepieces Documentation](https://www.activepieces.com/docs)
- [Building Pieces Guide](https://www.activepieces.com/docs/developers/building-pieces/overview)
- [xpay Documentation](https://docs.xpay.sh)
- [xpay Dashboard](https://app.xpay.sh)
