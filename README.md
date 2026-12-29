# Thehrav: furniture store with GST billing

A full-stack e-commerce and billing system. Customers browse by room, order with cash on delivery and get a PDF invoice. Admins manage products, orders, invoices and cash.

**Stack:** Node.js, Express, PostgreSQL, vanilla JavaScript, HTML and CSS. No build step.

## Screenshots

![Home page with a product card open over the living room photo](docs/screenshots/home.jpg)

| Shop | Checkout with GST |
|---|---|
| ![Shop page with room filters](docs/screenshots/shop.jpg) | ![Checkout showing IGST for another state](docs/screenshots/checkout.jpg) |

| Admin overview | Automatic PDF invoice |
|---|---|
| ![Admin panel with cash, GST and order totals](docs/screenshots/admin.jpg) | ![GST invoice](docs/screenshots/invoice.png) |

| Terrace | Phone |
|---|---|
| ![Terrace photo with the cane chair selected](docs/screenshots/terrace.jpg) | <img src="docs/screenshots/phone.jpg" alt="Home page on a phone" width="260"> |

## Run it

You need Node.js 22.9 or newer, and PostgreSQL (or Docker).

```bash
npm install
cp .env.example .env        # then set DATABASE_URL and ADMIN_PASSWORD
docker compose up -d        # only if you have no PostgreSQL of your own
npm run db:setup            # tables, admin login and starter products
npm start                   # http://localhost:3000
```

If you use your own PostgreSQL, create an empty database called `thehrav` first.

## Put it online with Render

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/DEEPESHPATEL12/thehrav-furniture-store)

1. Create a free PostgreSQL database at [neon.com](https://neon.com) and copy its connection string.
2. Press the button above. Render asks for two values:
   - `DATABASE_URL`: the connection string, including `?sslmode=require` at the end.
   - `ADMIN_PASSWORD`: a strong password, because the site is public.
3. When it finishes, sign in as `admin@thehrav.example`.

The tables and starter products are added on the first start. On Render's free plan the site sleeps after 15 minutes without visitors and takes about a minute to wake.

## Tests

The tests wipe the database they use, so give them their own. Add `TEST_DATABASE_URL` to `.env`, then run `npm test`.

## How billing works

- **Money is whole paise.** No floating-point amounts are stored.
- **Prices include GST.** The tax is worked back out per line. Orders within the seller's state show CGST and SGST; other states show IGST.
- **The server sets the price.** The browser sends only product ids and quantities, plus the total it showed. If a price has changed, the order is refused with a clear message.
- **No overselling or double orders.** Checkout locks the product rows, and each checkout has a unique key, so a double click creates one order.
- **Invoice numbers have no gaps.** They run in sequence per financial year (`TH/26-27/00001`) and are created in the same database transaction as the order.
- **The cash ledger is append-only.** A database trigger blocks edits and deletes. Mistakes are corrected with a refund.
- **Billing checks.** The admin panel runs five checks across orders, invoices and transactions and lists anything that disagrees.

## API

| Area | Endpoints |
|---|---|
| Account | `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me` |
| Shop | `GET /api/products`, `GET /api/products/:slug`, `GET /api/states`, `POST /api/cart/quote` |
| Orders | `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:no`, `POST /api/orders/:no/cancel`, `GET /api/orders/:no/invoice.pdf` |
| Admin | `GET /api/admin/summary`, `/orders`, `/invoices`, `/transactions`, `/integrity`, `/products`, `POST /api/admin/products`, `PUT /api/admin/products/:id`, `POST /api/admin/orders/:no/status`, `POST /api/admin/orders/:no/payment` |

## Before any real use

This is a portfolio project. HSN codes and GST rates are demo values, refunds do not produce a GST credit note, and invoices are marked as demos until `SELLER_GSTIN` is set.
