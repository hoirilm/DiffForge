import type { FileContent, FolderSource } from '../types/diff';

function textFile(text: string): FileContent {
  return {
    isBinary: false,
    text,
    size: new TextEncoder().encode(text).byteLength,
    lastModified: Date.now(),
  };
}

/**
 * Built-in multi-level demo project so users can explore recursive folder diff & Git-style merge immediately.
 */
export function createDemoWorkspaces(): {
  current: FolderSource;
  incoming: FolderSource;
} {
  const currentFiles = new Map<string, FileContent>([
    [
      'package.json',
      textFile(`{
  "name": "checkout-service",
  "version": "1.4.0",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "test": "vitest run"
  },
  "dependencies": {
    "express": "^4.19.2",
    "zod": "^3.23.0"
  }
}
`),
    ],
    [
      'README.md',
      textFile(`# Checkout Service

Handles cart totals, discounts, and payment intents.

## Running Locally
\`\`\`bash
npm install
npm run dev
\`\`\`
`),
    ],
    [
      'src/index.ts',
      textFile(`import express from 'express';
import { calculateOrderTotal } from './services/pricing';
import { logger } from './utils/logger';

const app = express();
app.use(express.json());

app.post('/api/checkout', (req, res) => {
  const { items, couponCode } = req.body;
  const total = calculateOrderTotal(items, couponCode);
  logger.info('Checkout calculated', { total });
  res.json({ total, currency: 'IDR' });
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => {
  logger.info(\`Server running on port \${PORT}\`);
});
`),
    ],
    [
      'src/services/pricing.ts',
      textFile(`export interface CartItem {
  sku: string;
  price: number;
  qty: number;
}

const COUPON_DISCOUNTS: Record<string, number> = {
  WELCOME10: 0.1,
  VIP20: 0.2,
};

export function calculateOrderTotal(
  items: CartItem[],
  couponCode?: string
): number {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountRate = couponCode ? COUPON_DISCOUNTS[couponCode] ?? 0 : 0;
  const discounted = subtotal * (1 - discountRate);
  const tax = Math.round(discounted * 0.11);
  return Math.round(discounted + tax);
}
`),
    ],
    [
      'src/utils/logger.ts',
      textFile(`export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log('[INFO]', message, meta ?? '');
  },
  error(message: string, err?: unknown) {
    console.error('[ERROR]', message, err ?? '');
  },
};
`),
    ],
    [
      'src/utils/legacyTax.ts',
      textFile(`// Deprecated legacy PPN helper (only in Current)
export function computeLegacyTax(amount: number): number {
  return Math.floor(amount * 0.1);
}
`),
    ],
    [
      'config/env.example',
      textFile(`PORT=3000
LOG_LEVEL=info
CURRENCY=IDR
`),
    ],
  ]);

  const incomingFiles = new Map<string, FileContent>([
    [
      'package.json',
      textFile(`{
  "name": "checkout-service",
  "version": "1.5.0",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc --noEmit && esbuild src/index.ts --bundle --platform=node --outfile=dist/index.js",
    "test": "vitest run",
    "lint": "eslint src"
  },
  "dependencies": {
    "express": "^4.21.0",
    "pino": "^9.5.0",
    "zod": "^3.23.8"
  }
}
`),
    ],
    [
      'README.md',
      textFile(`# Checkout Service

Handles cart totals, discounts, and payment intents.

## Running Locally
\`\`\`bash
npm install
npm run dev
\`\`\`
`),
    ],
    [
      'src/index.ts',
      textFile(`import express from 'express';
import { calculateOrderTotal } from './services/pricing';
import { validateCheckoutPayload } from './middleware/validate';
import { logger } from './utils/logger';

const app = express();
app.use(express.json());

app.post('/api/checkout', validateCheckoutPayload, (req, res) => {
  const { items, couponCode, currency = 'IDR' } = req.body;
  const summary = calculateOrderTotal(items, couponCode);
  logger.info('Checkout calculated', { summary, currency });
  res.json({ ...summary, currency });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

const PORT = Number(process.env.PORT ?? 4000);
app.listen(PORT, () => {
  logger.info(\`Checkout service listening on http://localhost:\${PORT}\`);
});
`),
    ],
    [
      'src/services/pricing.ts',
      textFile(`export interface CartItem {
  sku: string;
  price: number;
  qty: number;
}

export interface OrderSummary {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

const COUPON_DISCOUNTS: Record<string, number> = {
  WELCOME10: 0.1,
  VIP20: 0.2,
  FLASH25: 0.25,
};

export function calculateOrderTotal(
  items: CartItem[],
  couponCode?: string
): OrderSummary {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const normalizedCode = couponCode?.trim().toUpperCase();
  const discountRate = normalizedCode ? COUPON_DISCOUNTS[normalizedCode] ?? 0 : 0;
  const discount = Math.round(subtotal * discountRate);
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * 0.12);

  return {
    subtotal,
    discount,
    tax,
    total: taxable + tax,
  };
}
`),
    ],
    [
      'src/utils/logger.ts',
      textFile(`export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(JSON.stringify({ level: 'info', ts: Date.now(), message, ...meta }));
  },
  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(JSON.stringify({ level: 'warn', ts: Date.now(), message, ...meta }));
  },
  error(message: string, err?: unknown) {
    console.error(JSON.stringify({ level: 'error', ts: Date.now(), message, err }));
  },
};
`),
    ],
    [
      'src/middleware/validate.ts',
      textFile(`import type { Request, Response, NextFunction } from 'express';

export function validateCheckoutPayload(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const { items } = req.body ?? {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Cart items must be a non-empty array' });
  }
  return next();
}
`),
    ],
    [
      'config/env.example',
      textFile(`PORT=4000
LOG_LEVEL=debug
CURRENCY=IDR
TAX_RATE=0.12
`),
    ],
  ]);

  return {
    current: {
      name: 'checkout-v1.4 (Current)',
      kind: 'folder',
      mode: 'demo',
      files: currentFiles,
      writable: false,
    },
    incoming: {
      name: 'checkout-v1.5 (Incoming)',
      kind: 'folder',
      mode: 'demo',
      files: incomingFiles,
      writable: false,
    },
  };
}

/**
 * Built-in single-file demo pair for File-to-File comparison mode.
 */
export function createDemoSingleFiles(): {
  current: FolderSource;
  incoming: FolderSource;
} {
  const { current, incoming } = createDemoWorkspaces();
  const curContent = current.files.get('src/services/pricing.ts')!;
  const incContent = incoming.files.get('src/services/pricing.ts')!;

  return {
    current: {
      name: 'pricing.ts',
      kind: 'file',
      mode: 'demo',
      files: new Map([['pricing.ts', curContent]]),
      writable: false,
    },
    incoming: {
      name: 'pricing.v2.ts',
      kind: 'file',
      mode: 'demo',
      files: new Map([['pricing.v2.ts', incContent]]),
      writable: false,
    },
  };
}
