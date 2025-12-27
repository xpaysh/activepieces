# Bundles Feature Implementation

This document describes the bundles feature implementation in the Activepieces XPay payment-received trigger.

## Overview

The payment-received trigger now supports enabling bundles for checkouts. When enabled, customers can purchase prepaid run bundles at discounted rates instead of paying per-run.

## Changes

### payment-received.ts

Added new property `enableBundles` to the trigger properties:

```typescript
enableBundles: Property.Checkbox({
  displayName: 'Enable Bundles',
  description: 'Allow customers to purchase run bundles at discounted rates. Configure bundle tiers in the xpay dashboard (app.xpay.sh).',
  required: false,
  defaultValue: false,
}),
```

Location: After `testMode` property (~line 130)

### Webhook Registration

The `enableBundles` value is included in the webhook registration request:

```typescript
const result = await client.registerWebhook({
  config: {
    product_name: productName,
    description,
    price,
    currency,
    network,
    recipient_wallet: recipientWallet,
    fields: [],
    redirect_url: redirectUrl,
    callback_url: webhookUrl,
    test_mode: testMode,
    bundles_enabled: enableBundles ?? false,  // NEW
  },
});
```

Location: In the `onEnable` method

### client.ts

Updated the `RegisterWebhookRequest` interface:

```typescript
export interface RegisterWebhookRequest {
  config: {
    product_name: string;
    description?: string;
    price: number;
    currency: string;
    network: string;
    recipient_wallet: string;
    fields: Array<{...}>;
    redirect_url?: string;
    callback_url: string;
    test_mode: boolean;
    bundles_enabled?: boolean;  // NEW
  };
}
```

## Usage

1. Add the XPay Payment Received trigger to your flow
2. Configure the checkout settings (product name, price, etc.)
3. Enable "Enable Bundles" checkbox if you want to offer bundle pricing
4. Publish the flow
5. Configure bundle tiers in the xpay dashboard (app.xpay.sh)

## Bundle Flow

When bundles are enabled:

1. Customers see a toggle to switch between "Single Run" and "Bundle" mode
2. Bundle mode shows available tiers with pricing
3. Customer purchases a bundle and receives an API token
4. Customer uses the API token to consume runs without additional payment
5. Each run consumption triggers the Activepieces flow as normal

## Backend Integration

The `bundles_enabled` flag is sent to:
- `POST /v1/webhooks/register` - Initial checkout registration

The backend handles:
- Storing the bundles_enabled flag in the checkout record
- Returning bundle tiers via `GET /v1/checkouts/{id}`
- Processing bundle purchases and run consumption

## Configuration

Bundle tiers are configured in the xpay-app dashboard:
- Navigate to Pay-to-Run > Your Checkout > Configure Bundles
- Enable bundles toggle
- Add preset tiers or create custom tiers
- Save changes

## File Changes

```
src/lib/triggers/payment-received.ts
├── Added enableBundles property definition
└── Include bundles_enabled in onEnable registration

src/lib/common/client.ts
└── Added bundles_enabled to RegisterWebhookRequest interface
```

## Testing

1. Create a new flow with XPay Payment Received trigger
2. Enable the "Enable Bundles" checkbox
3. Publish the flow
4. Go to xpay-app dashboard and configure bundle tiers
5. Test the checkout URL with bundle purchase

## Version

This feature is available in the latest version of the xpay Activepieces piece.
