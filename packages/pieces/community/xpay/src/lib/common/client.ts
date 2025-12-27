import * as crypto from 'crypto';

const API_BASE = 'https://cja09z457f.execute-api.us-east-1.amazonaws.com/dev';

export interface RegisterWebhookRequest {
  callback_url: string;
  config: {
    product_name: string;
    description?: string;
    price: number;
    currency: string;
    network: string;
    recipient_wallet: string;
    fields: Array<{
      name: string;
      label: string;
      type: string;
      required: boolean;
    }>;
    redirect_url?: string;
    test_mode: boolean;
    bundles_enabled?: boolean;
  };
}

export interface RegisterWebhookResponse {
  checkout_id: string;
  checkout_url: string;
  webhook_secret: string;
}

export async function registerWebhook(
  apiKey: string,
  webhookUrl: string,
  config: RegisterWebhookRequest['config']
): Promise<RegisterWebhookResponse> {
  const response = await fetch(`${API_BASE}/v1/webhooks/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      callback_url: webhookUrl,
      config,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Failed to register webhook: ${error}`);
  }

  return response.json();
}

export async function deleteWebhook(
  apiKey: string,
  checkoutId: string
): Promise<void> {
  const response = await fetch(`${API_BASE}/v1/webhooks/${checkoutId}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
    },
  });

  if (!response.ok) {
    console.warn(`Failed to delete webhook: ${response.statusText}`);
  }
}

export function verifySignature(
  body: unknown,
  signature: string | undefined,
  timestamp: string | undefined,
  secret: string
): boolean {
  if (!signature || !timestamp) {
    return false;
  }

  const payload = `${timestamp}.${JSON.stringify(body)}`;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  const signatureValue = signature.replace('sha256=', '');

  if (signatureValue !== expectedSignature) {
    return false;
  }

  // Check timestamp is recent (within 5 minutes)
  const timestampNum = parseInt(timestamp, 10);
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestampNum) > 300) {
    return false;
  }

  return true;
}
