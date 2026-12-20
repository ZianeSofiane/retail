# Retail

A learning project for retail microservices: a React frontend and six independent
Java 25 / Spring Boot services in a Maven multi-module backend.

| Service | Responsibility (planned) | Local port | MongoDB database |
| --- | --- | --- | --- |
| `catalog-service` | Products, categories and prices | 8081 | `catalog` |
| `inventory-service` | Stock and reservations | 8082 | `inventory` |
| `order-service` | Orders and checkout orchestration | 8083 | `orders` |
| `payment-service` | Payment processing and simulation | 8084 | `payments` |
| `notification-service` | Transactional notifications and SSE | 8085 | `notifications` |
| `analytics-service` | Event-based reporting | 8086 | `analytics` |

The catalog service exposes `GET /api/v1/products` with product details from
MongoDB and available quantities from inventory. Product documents use `_id`,
`slug`, `category`, `pricing` (`amount`, `currency`), `media` (`thumbnail`,
`gallery`), localized `translations` (`fr`, `en`, and other language codes),
and flexible `attributes`. The response adds `stock` from inventory; it is not
stored in the catalog database. Inventory exposes
`GET /api/v1/inventory`. The other services are still under development.
Each service owns its database; other services should communicate through APIs
or events instead of accessing it directly. The shared MongoDB instance is for
local development, not a shared application database.

The seeds contain sample names, prices and initial stock, not verified retail
data. Stock is stored only in inventory; the `stock` field returned by the
catalog API is the current available quantity from inventory, not a catalog
database field. An order reserves all its
items atomically, is rejected if stock is insufficient, and either confirms
the deduction on payment success or releases it on payment failure. Available
stock excludes outstanding reservations; adding to the cart does not reserve
it. The catalog and storefront fail closed if inventory cannot be read, and
the storefront refreshes every five seconds. Stock can still change between
refresh and checkout, so the order's final status is authoritative.
The storefront offers a French/English language switch and optional
shape, pattern and in-stock filters. Product names and descriptions fall back
to French and then legacy flat fields when a translation is missing. Shape is
shown for earrings; pattern choices come from matching catalog products.
Products may omit the `attributes` object or either attribute. Demo attributes
are illustrative and stored in `catalog.products.attributes`.

The cart is held in browser memory. Checkout sends an order to the order
service using an explicit customer ID. A dialog appears while the order is sent
and stock is reserved; the customer can continue in the background while
tracking continues. Once reserved, the dialog offers payment choices.
After checkout, the tracking card polls the order
service for the latest order's current status every five seconds while the
page remains open; it stops at a final status and does not display event history
or persist across reloads. The simulated payment dialog offers Pay or Cancel.
A decision is saved to `payments.payments`; an outbox
dispatcher retries publication until Kafka acknowledges it. Repeating the same
decision is safe; an opposite decision returns HTTP 409. Order tracking and
stock release are asynchronous. Payment is simulated. Authentication, server-side price validation, checkout
idempotency keys, reservation expiry and recovery after lost Kafka data are
not implemented. An order can be saved even if the request fails, so check the
order service before retrying. Abandoning or reloading the page can leave a
reservation pending because tracking is in-memory and reservations do not
expire. This is not a production-ready checkout.
The storefront uses Tailwind CSS and supports light and dark themes. It starts
with the system preference and saves the selected theme in local storage.

## Run locally

Prerequisites: Docker and Docker Compose. To run services outside Docker, also
install a JDK that supports Java 25. Running the frontend outside Docker
requires Node.js.

Stop any previously running application services before the initial cutover.
Start MongoDB as a single-node replica set and initialize it, then start Kafka
and Mongo Express:

```sh
docker compose up -d mongo mongo-init
docker compose up -d kafka kafka-ui mongo-express
```

This recreates the MongoDB container if it was previously standalone, but
preserves the `mongo-data` volume. Back up important data first. Wait until
`mongo-init` has completed successfully before starting the applications.
Local MongoDB clients use `directConnection=true` because the replica-set
hostname is reachable inside Docker but not necessarily on the host.

Seed the catalog and inventory before starting the services (both commands are
safe to repeat; existing product fields and inventory are not overwritten):

```sh
docker compose exec -T mongo mongosh --quiet catalog < backend/catalog-service/seed-products.js
docker compose exec -T mongo mongosh --quiet catalog < backend/inventory-service/seed-stock.js
```

MongoDB stores products in collections rather than SQL tables. The seed targets
only the local Compose MongoDB instance; it is not run automatically on startup.
The inventory seed supplies quantities for the demo products only and never
changes existing inventory. It does not reconcile older orders. Create an
inventory record with appropriate quantities for each additional catalog
product before making it available.
The catalog seed inserts nested demo documents without changing existing
products. To add document fields and demo translations to legacy products,
run the repeatable migration:

```sh
docker compose exec -T mongo mongosh --quiet catalog --file /dev/stdin < backend/catalog-service/migrate-product-documents.js
```

The migration preserves existing fields (including legacy fields) and existing
nested values, and does not change inventory. The API accepts legacy flat
products during migration. Media filenames must exist in the frontend assets.
Checkout currently supports EUR only; products in other currencies cannot be
ordered until the order and payment services support them.

For an existing installation with the old `catalog.products.stock` field,
first ensure every affected product has a valid inventory record. Then remove
the obsolete fields with:

```sh
docker compose exec -T mongo mongosh --quiet --file /dev/stdin < backend/catalog-service/remove-legacy-stock.js
```

The migration stops if any affected product has no inventory record; it
never changes inventory quantities. Restart catalog-service after upgrading.

The reservation flow uses new Kafka topics (`orders.reservations.v1`,
`inventory.reservations.v1`, `payment.reservations.v1`) so it does not replay
historical orders. New orders are saved with a pending event and retried until
Kafka acknowledges publication. Inventory records reservations transactionally
and republishes the same result when delivery is retried. Consumer retries can
block a partition until the underlying problem is resolved; inspect service logs.
Kafka and lifecycle log messages use `[orderId=<id>] [ORDER|INVENTORY|PAYMENT]`
to make it easier to follow an order across services. Duplicate or rejected
transitions are logged as unchanged rather than as successful state changes.

If you already ran the previous scaffold, Compose will recreate Kafka to apply
its new listeners. Kafka data was not persisted in that setup and will be lost
when the container is recreated. The new setup also does not persist Kafka data.

Run any backend service from a separate terminal, for example:

```sh
cd backend
./mvnw -pl catalog-service spring-boot:run
```

Run `inventory-service`, `order-service`, and `payment-service` in separate
terminals for checkout; start them before placing orders. Use the other module
names in the table to run additional services. Alternatively,
build and run the frontend and all six services in Docker alongside the infrastructure:

```sh
docker compose --profile services up --build -d
```

The Dockerized storefront is available at http://localhost:5173. It runs the
Vite development server and proxies API requests to the Compose service names.
Source files are included in the image; rebuild the frontend after changes with
`docker compose --profile services up -d --build frontend`.

Do not run the same service or frontend both locally and in Docker: their ports conflict.
Each service exposes `/actuator/health` on its listed port, for example
http://localhost:8081/actuator/health. MongoDB uses host port 27017, Kafka
uses 9192, and Mongo Express uses 8181. Kafka also has a separate listener at
`kafka:9092` for services on the Compose network.

Alternatively, start the frontend locally in a separate terminal:

```sh
cd frontend
npm install
npm run dev
```

The Vite development and preview servers proxy `/api/v1/products` to
`http://localhost:8081`, `/api/v1/orders` to `http://localhost:8083`, and
`/api/v1/payments` to `http://localhost:8084`.
Set `VITE_CATALOG_TARGET`, `VITE_ORDER_TARGET`, or `VITE_PAYMENT_TARGET` before starting Vite to use
different service origins. In a separate production deployment, configure the
web server or gateway to proxy these paths to their services. Product
images remain frontend assets; the database stores their filenames, which must
match files under `frontend/src/assets/storefront/`.

The catalog calls inventory at `http://localhost:8082` by default; override
`APP_INVENTORY_BASE_URL` when running services on different hosts. Docker
Compose supplies the container address automatically.

The existing isolated topic `payment.reservations.v1` carries both
`PaymentCompleted` and `PaymentFailed`. `POST /api/v1/payments/{orderId}/confirm`
or `/fail` records the decision; a 404 may mean the payment consumer has not
created the pending payment yet, so retry. Once an outcome is recorded, it
cannot be reversed. Payment endpoints permit CORS from `http://localhost:5173`.

Run backend tests from `backend/` with `./mvnw test`. Stop the Compose services
with `docker compose --profile services down`; MongoDB data remains in its
named volume.

To run the inventory transaction tests, provide a MongoDB replica set through
`TEST_MONGODB_URI`, for example
`TEST_MONGODB_URI='mongodb://localhost:27017/?directConnection=true' ./mvnw -pl inventory-service -Dtest=InventoryTransactionTests test`
from `backend/`. The tests create and delete their own randomly named test
databases.

This is a development-only scaffold: the service endpoints are public,
MongoDB and Kafka have no authentication, and Mongo Express uses default
credentials. Do not expose these services to untrusted networks.
