# xpay Piece

Accept USDC payments before running your Activepieces workflows.

## Features

- **Payment Trigger**: Start workflows only after customers complete a USDC payment
- **Customizable Checkout**: Configure product name, price, and collect customer information
- **Multi-Network Support**: Accept payments on Base Mainnet or Base Sepolia (testnet)
- **Signature Verification**: Secure webhook delivery with HMAC-SHA256 signatures
- **Test Mode**: Simulate payments without real crypto for development

## Usage

1. Add the "Payment Received" trigger to your flow
2. Configure your product details (name, price, wallet address)
3. Enable the flow to generate your checkout URL
4. Share the checkout URL with customers
5. When they pay, your workflow triggers with payment data

## Authentication

Get your API key from the xpay dashboard: https://app.xpay.sh

## Links

- [xpay Website](https://xpay.sh)
- [xpay Dashboard](https://app.xpay.sh)
- [Documentation](https://docs.xpay.sh)
