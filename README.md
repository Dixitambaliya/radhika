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

Create a `.env.local` file in the project root (see [`.env.example`](file:///C:/p1/radhika/.env.example)):

```env
# Authentication (Required)
JWT_SECRET=your_jwt_secret_here
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123

# Database (Optional - falls back to local SQLite radhika.db if DB_HOST is omitted)
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=radhika
# DB_PATH=./radhika.db

# ImageKit (Required for product image uploads)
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
