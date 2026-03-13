# Radhika Stock Manager

Modern full-stack stock management app with Next.js, MySQL, ImageKit, and HeroUI.

## Authentication

- Admin login issues a JWT bearer token from `POST /api/auth/login`
- The client stores the token in `localStorage` and sends it in the `Authorization` header
- `POST /api/auth/logout` clears the current client session so the user must log in again on that device
- Client auth state is derived directly from the stored JWT payload; there is no separate session endpoint

## Pages

- `/products/new` add product model details and upload multiple images
- `/inventory` filter/search products by model/quantity, caliber, and in-stock status

## Product Fields

- `modelNo`
- `quantity`
- `description`
- `color`
- `caliber`
- `inStock`
- multiple images

## APIs

- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/products`
- `POST /api/products`
- `GET /api/products/:id`
- `PUT /api/products/:id`
- `DELETE /api/products/:id`
- `POST /api/products/:id/images`
- `DELETE /api/product-images/:imageId`

## Environment

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=radhika

IMAGEKIT_PUBLIC_KEY=...
IMAGEKIT_PRIVATE_KEY=...
IMAGEKIT_URL_ENDPOINT=...
NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY=...
NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT=...
```

## Run

```bash
npm install
npm run dev
```
