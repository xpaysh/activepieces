import {
  createTrigger,
  Property,
  TriggerStrategy,
} from '@activepieces/pieces-framework';
import { MarkdownVariant } from '@activepieces/shared';
import { xpayAuth } from '../..';
import { registerWebhook, deleteWebhook, verifySignature } from '../common/client';

const infoMarkdown = `**How it works:**

1. Configure your product details below
2. Enable this trigger to generate a payment form URL
3. Share the form URL with customers
4. When they pay in USDC, this workflow triggers with the payment data

The checkout URL will be shown in the flow runs after activation.
`;

export const paymentReceived = createTrigger({
  name: 'payment_received',
  displayName: 'Payment Received',
  description: 'Triggers when a customer completes a USDC payment on your checkout form',
  auth: xpayAuth,
  type: TriggerStrategy.WEBHOOK,

  props: {
    infoMarkdown: Property.MarkDown({
      value: infoMarkdown,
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
  },

  async onEnable(context) {
    const { productName, description, price, network, recipientWallet, emailField, customFields, redirectUrl, testMode } = context.propsValue;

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
      });

      // Store webhook data
      await context.store.put('_xpay_checkoutId', response.checkout_id);
      await context.store.put('_xpay_checkoutUrl', response.checkout_url);
      await context.store.put('_xpay_webhookSecret', response.webhook_secret);

      console.log(`xpay: Checkout created - ${response.checkout_url}`);
    } catch (error) {
      console.error('xpay: Failed to register webhook:', error);
      throw error;
    }
  },

  async onDisable(context) {
    const checkoutId = await context.store.get<string>('_xpay_checkoutId');

    if (checkoutId) {
      try {
        await deleteWebhook(context.auth.secret_text, checkoutId);
      } catch (error) {
        console.warn('xpay: Failed to delete webhook:', error);
      }
    }

    // Clean up stored data
    await context.store.delete('_xpay_checkoutId');
    await context.store.delete('_xpay_checkoutUrl');
    await context.store.delete('_xpay_webhookSecret');
  },

  async run(context) {
    const webhookSecret = await context.store.get<string>('_xpay_webhookSecret');
    const checkoutUrl = await context.store.get<string>('_xpay_checkoutUrl');
    const testMode = context.propsValue.testMode ?? true;

    const body = context.payload.body as Record<string, unknown>;
    const headers = context.payload.headers as Record<string, string>;

    // Skip signature verification in test mode
    if (!testMode && webhookSecret) {
      const signature = headers['x-xpay-signature'];
      const timestamp = headers['x-xpay-timestamp'];

      if (!verifySignature(body, signature, timestamp, webhookSecret)) {
        console.warn('xpay: Invalid webhook signature');
        return [];
      }
    }

    // Extract payment and customer input data
    const payment = (body.payment as Record<string, unknown>) || {};
    const customerInput = (body.input as Record<string, unknown>) || (body.customer_input as Record<string, unknown>) || {};

    return [
      {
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
          checkoutId: await context.store.get<string>('_xpay_checkoutId'),
          checkoutUrl: checkoutUrl,
          receivedAt: new Date().toISOString(),
          testMode: testMode,
        },
      },
    ];
  },

  sampleData: {
    payment: {
      txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      amount: 5.0,
      currency: 'USDC',
      payer: '0x742d35Cc6634C0532925a3b844Bc9e7595f8fE00',
      network: 'base',
      timestamp: 1703001234567,
    },
    customerInput: {
      email: 'customer@example.com',
    },
    metadata: {
      checkoutId: 'chk_abc123',
      checkoutUrl: 'https://run.xpay.sh/p/chk_abc123',
      receivedAt: '2024-12-20T10:00:00.000Z',
      testMode: false,
    },
  },
});
