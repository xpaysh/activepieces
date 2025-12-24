import { createPiece, PieceAuth } from '@activepieces/pieces-framework';
import { PieceCategory } from '@activepieces/shared';
import { paymentReceived } from './lib/triggers/payment-received';

export const xpayAuth = PieceAuth.SecretText({
  displayName: 'API Key',
  description: 'Your xpay API key from the dashboard (https://app.xpay.sh)',
  required: true,
});

export const xpay = createPiece({
  displayName: 'xpay',
  description: 'Accept USDC payments before running workflows. Monetize your automations with crypto.',
  auth: xpayAuth,
  minimumSupportedRelease: '0.52.0',
  logoUrl: 'https://cdn.activepieces.com/pieces/xpay.svg',
  categories: [PieceCategory.PAYMENT_PROCESSING],
  authors: ['xpaysh'],
  actions: [],
  triggers: [paymentReceived],
});
