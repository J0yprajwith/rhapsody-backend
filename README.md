# Rhapsody API

The backend of [Rhapsody](https://github.com/J0yprajwith/rhapsody-frontend), an online store for
groceries and daily essentials. Express, TypeScript, MongoDB, Stripe, Firebase and Cloudinary.

## Run it

You need Node 22 and a MongoDB database. A free [MongoDB Atlas](https://www.mongodb.com/atlas)
cluster works.

```sh
npm install
cp .env.example .env     # then fill it in
npm run seed             # 29 sample products and the coupon WELCOME100
npm run dev              # http://localhost:4000
```

Sign in to the store once, then make yourself an admin:

```sh
npm run make-admin -- you@example.com
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the API and restarts on every change |
| `npm run build`, `npm start` | Builds to `dist` and runs it |
| `npm test` | Runs the tests against a throwaway MongoDB |
| `npm run typecheck` | Checks the types |

The tests download MongoDB the first time. To use one you already have, set `TEST_MONGO_URI`.

## How a purchase works

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant S as Stripe
  B->>A: product ids, quantities, coupon, address
  A->>A: price the cart from the database
  A->>S: create a payment for that amount
  A-->>B: client secret
  B->>S: pay by card
  par whichever arrives first
    B->>A: payment id
  and
    S->>A: webhook
  end
  A->>S: did it succeed, and for the right amount?
  A->>A: in one transaction: order, stock, coupon
```

- **The browser never sends a price.** Totals come from the database, in `services/pricing.ts`.
- **One payment makes one order**, even if the browser and the webhook arrive together. A unique
  index on the payment id guarantees it.
- **Stock cannot go below zero.** If the last item sells while someone is paying, their order is
  rolled back and the payment refunded.
- **Cancelling** an order before it ships puts the stock back and refunds the payment.

## Who can do what

Requests carry a Firebase ID token in the `Authorization` header. The API checks Google's signature
and takes the user from the token, never from the request. Roles live in the database.

| Address, under `/api/v1` | Who |
| --- | --- |
| `GET /product/latest`, `/product/categories`, `/product/all`, `/product/:id` | Anyone |
| `POST /payment/quote` | Anyone |
| `POST /user/new` | Anyone with a valid token |
| `POST /payment/create`, `POST /order/new`, `GET /order/my` | Signed-in shoppers |
| `GET /order/:id`, `POST /order/:id/cancel` | The shopper who placed it, and admins |
| `POST /payment/webhook` | Stripe, checked by signature |
| Everything else | Admins |

`GET /health` answers 200 when the database is connected and 503 when it is not.

## Deploy

Build command `npm install && npm run build`, start command `npm start`. Set the variables from
`.env.example`, with `FRONTEND_URL` as the address of the live store.
