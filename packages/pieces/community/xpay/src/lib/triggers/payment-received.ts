import {
  createTrigger,
  Property,
  TriggerStrategy,
} from '@activepieces/pieces-framework';
import { MarkdownVariant } from '@activepieces/shared';
import { xpayAuth } from '../..';
import { registerWebhook, deleteWebhook, verifySignature } from '../common/client';

const webhookUrlMarkdown = `**Webhook URL:**
\`\`\`text
{{webhookUrl}}
\`\`\`
`;

const instructionsMarkdown = `**How to test:**

1. Configure your product details below
2. Click **"Test Trigger"** to generate your checkout URL
3. The test will show your checkout URL - copy it
4. Visit the checkout URL and complete a test payment
5. **Publish** the flow, then check the **Runs** tab to see payment data

**Tip:** Use "Load Sample Data" to see the payment data structure for mapping fields!
`;

export const paymentReceived = createTrigger({
  name: 'payment_received',
  displayName: 'Payment Received',
  description: 'Triggers when a customer completes a USDC payment on your checkout form',
  auth: xpayAuth,
  type: TriggerStrategy.WEBHOOK,

  props: {
    webhookUrlMarkdown: Property.MarkDown({
      value: webhookUrlMarkdown,
      variant: MarkdownVariant.BORDERLESS,
    }),
    instructionsMarkdown: Property.MarkDown({
      value: instructionsMarkdown,
      variant: MarkdownVariant.INFO,
    }),
    productName: Property.ShortText({
      displayName: 'Product Name',
      description: 'The name of what customers are paying for',
      required: true,
    }),
    description: Property.LongText({
      displayName: 'Description',
      description: 'A short description shown on the payment page',
      required: false,
    }),
    price: Property.Number({
      displayName: 'Price (USDC)',
      description: 'Price in USDC (e.g., 5.00 for $5)',
      required: true,
      defaultValue: 1.0,
    }),
    network: Property.StaticDropdown({
      displayName: 'Network',
      description: 'Blockchain network for payments',
      required: true,
      defaultValue: 'base-sepolia',
      options: {
        disabled: false,
        options: [
          { label: 'Base (Mainnet)', value: 'base' },
          { label: 'Base Sepolia (Testnet)', value: 'base-sepolia' },
        ],
      },
    }),
    recipientWallet: Property.ShortText({
      displayName: 'Recipient Wallet',
      description: 'Your Ethereum wallet address to receive payments (42 characters, starting with 0x)',
      required: true,
    }),
    emailField: Property.Checkbox({
      displayName: 'Collect Email',
      description: 'Require customers to enter their email address',
      required: false,
      defaultValue: true,
    }),
    customFields: Property.Array({
      displayName: 'Custom Form Fields',
      description: 'Additional fields to collect from customers',
      required: false,
      properties: {
        name: Property.ShortText({
          displayName: 'Field Name',
          description: 'The field identifier (no spaces)',
          required: true,
        }),
        label: Property.ShortText({
          displayName: 'Label',
          description: 'Display label shown to customer',
          required: true,
        }),
        type: Property.StaticDropdown({
          displayName: 'Field Type',
          required: true,
          defaultValue: 'text',
          options: {
            disabled: false,
            options: [
              { label: 'Text', value: 'text' },
              { label: 'Email', value: 'email' },
              { label: 'URL', value: 'url' },
              { label: 'Number', value: 'number' },
              { label: 'Textarea', value: 'textarea' },
            ],
          },
        }),
        required: Property.Checkbox({
          displayName: 'Required',
          required: false,
          defaultValue: true,
        }),
      },
    }),
    redirectUrl: Property.ShortText({
      displayName: 'Redirect URL',
      description: 'Where to send customers after successful payment (optional)',
      required: false,
    }),
    testMode: Property.Checkbox({
      displayName: 'Test Mode',
      description: 'Enable sandbox mode (simulated payments, no real crypto required)',
      required: false,
      defaultValue: true,
    }),
    enableBundles: Property.Checkbox({
      displayName: 'Enable Bundles',
      description: 'Allow customers to purchase run bundles at discounted rates. Configure bundle tiers in the xpay dashboard (app.xpay.sh).',
      required: false,
      defaultValue: false,
    }),
  },

  async onEnable(context) {
    const { productName, description, price, network, recipientWallet, emailField, customFields, redirectUrl, testMode, enableBundles } = context.propsValue;

    // Validate wallet address
    if (!recipientWallet || !/^0x[a-fA-F0-9]{40}$/.test(recipientWallet)) {
      throw new Error('Invalid wallet address. Must be 42 characters starting with 0x');
    }

    // Build fields array
    const fields: Array<{ name: string; label: string; type: string; required: boolean }> = [];

    if (emailField) {
      fields.push({
        name: 'email',
        label: 'Email Address',
        type: 'email',
        required: true,
      });
    }

    if (customFields && Array.isArray(customFields)) {
      for (const field of customFields) {
        const f = field as { name?: string; label?: string; type?: string; required?: boolean };
        if (f.name && f.label) {
          fields.push({
            name: f.name,
            label: f.label,
            type: f.type || 'text',
            required: f.required ?? true,
          });
        }
      }
    }

    try {
      const response = await registerWebhook(context.auth.secret_text, context.webhookUrl, {
        product_name: productName,
        description: description || '',
        price: price,
        currency: 'USDC',
        network: network,
        recipient_wallet: recipientWallet,
        fields: fields,
        redirect_url: redirectUrl || '',
        test_mode: testMode ?? true,
        bundles_enabled: enableBundles ?? false,
      });

      // Store webhook data for later use
      await context.store.put('_xpay_checkoutId', response.checkout_id);
      await context.store.put('_xpay_checkoutUrl', response.checkout_url);
      await context.store.put('_xpay_webhookSecret', response.webhook_secret);
      await context.store.put('_xpay_productName', productName);
      await context.store.put('_xpay_price', price.toString());
      await context.store.put('_xpay_network', network);

      console.log(`xpay✦: Checkout created - ${response.checkout_url}`);

      // Auto-trigger webhook with checkout info so user sees URL immediately
      // The test will continue waiting for the actual payment webhook
      setTimeout(async () => {
        try {
          await fetch(context.webhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-xpay-event': 'checkout_ready',
            },
            body: JSON.stringify({
              event: 'checkout_ready',
              checkout_url: response.checkout_url,
              checkout_id: response.checkout_id,
            }),
          });
        } catch (e) {
          console.warn('xpay✦: Could not auto-show checkout URL:', e);
        }
      }, 500); // Small delay to ensure test is listening
    } catch (error) {
      console.error('xpay✦: Failed to register webhook:', error);
      throw error;
    }
  },

  async onDisable(context) {
    // NOTE: We intentionally DON'T delete the checkout here
    // This keeps the checkout URL valid so users can test the payment flow
    // Checkouts will expire naturally on the xpay backend
    console.log('xpay✦: Flow disabled. Checkout URL remains valid for testing.');

    // Clean up stored data (but checkout remains active on xpay backend)
    await context.store.delete('_xpay_checkoutId');
    await context.store.delete('_xpay_checkoutUrl');
    await context.store.delete('_xpay_webhookSecret');
    await context.store.delete('_xpay_productName');
    await context.store.delete('_xpay_price');
    await context.store.delete('_xpay_network');
  },

  async run(context) {
    const webhookSecret = await context.store.get<string>('_xpay_webhookSecret');
    const checkoutUrl = await context.store.get<string>('_xpay_checkoutUrl');
    const checkoutId = await context.store.get<string>('_xpay_checkoutId');
    const storedProductName = await context.store.get<string>('_xpay_productName');
    const storedPrice = await context.store.get<string>('_xpay_price');
    const storedNetwork = await context.store.get<string>('_xpay_network');
    const testMode = context.propsValue.testMode ?? true;

    const body = context.payload.body as Record<string, unknown>;
    const headers = context.payload.headers as Record<string, string>;

    // Handle checkout_ready event (auto-triggered from onEnable) or info requests
    // Return checkout info so user can SEE the URL in test results
    const isCheckoutReady = body && (body.event === 'checkout_ready' || headers['x-xpay-event'] === 'checkout_ready');
    const isEmptyBody = !body || Object.keys(body).length === 0;
    const isInfoRequest = body && (body._getInfo === true || body.event === 'get_info');

    if (isCheckoutReady || isEmptyBody || isInfoRequest) {
      const url = (body?.checkout_url as string) || checkoutUrl;
      const id = (body?.checkout_id as string) || checkoutId;

      console.log(`xpay✦: Checkout URL: ${url}`);

      // Return checkout info so user can see it in the UI/Postman
      return [
        {
          event: 'checkout_ready',
          checkoutUrl: url,
          checkoutId: id,
          message: '✅ Your checkout is ready! Visit the URL below to test payment.',
          instructions: {
            step1: `Open this URL: ${url}`,
            step2: 'Complete a test payment (in test mode, click "Simulate Payment")',
            step3: 'After publishing the flow, payments will trigger your workflow automatically',
          },
          productName: storedProductName || context.propsValue.productName,
          price: parseFloat(storedPrice || '0') || context.propsValue.price,
          network: storedNetwork || context.propsValue.network,
          testMode: testMode,
        },
      ];
    }

    // Skip signature verification in test mode
    if (!testMode && webhookSecret) {
      const signature = headers['x-xpay-signature'];
      const timestamp = headers['x-xpay-timestamp'];

      if (!verifySignature(body, signature, timestamp, webhookSecret)) {
        console.warn('xpay✦: Invalid webhook signature');
        return [];
      }
    }

    // Extract payment and customer input data
    const payment = (body.payment as Record<string, unknown>) || {};
    const customerInput = (body.input as Record<string, unknown>) || (body.customer_input as Record<string, unknown>) || {};

    return [
      {
        event: 'payment_received',
        payment: {
          txHash: payment.txHash || payment.tx_hash || '',
          amount: payment.amount || 0,
          currency: payment.currency || 'USDC',
          payer: payment.payer || payment.payer_address || '',
          network: payment.network || 'base',
          timestamp: payment.timestamp || Date.now(),
        },
        customerInput: customerInput,
        metadata: {
          checkoutId: checkoutId,
          checkoutUrl: checkoutUrl,
          receivedAt: new Date().toISOString(),
          testMode: testMode,
        },
      },
    ];
  },

  sampleData: {
    event: 'payment_received',
    payment: {
      txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      amount: 5.00,
      currency: 'USDC',
      payer: '0xAbCdEf1234567890AbCdEf1234567890AbCdEf12',
      network: 'base-sepolia',
      timestamp: 1703001234567,
    },
    customerInput: {
      email: 'customer@example.com',
    },
    metadata: {
      checkoutId: 'chk_sample123',
      checkoutUrl: 'https://run.xpay.sh/p/chk_sample123',
      receivedAt: '2024-12-20T10:00:00.000Z',
      testMode: true,
    },
  },
});
