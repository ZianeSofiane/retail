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

These are application skeletons: business APIs, inter-service communication,
authentication, and Kafka producers and consumers are not implemented yet.
Each service owns its database; other services should communicate through APIs
or events instead of accessing it directly. The shared MongoDB instance is for
local development, not a shared application database.

The frontend storefront uses sample products, stock, cart contents and order
tracking. Its cart is held in browser memory; checkout and live tracking are
not connected to the backend.
The storefront uses Tailwind CSS and supports light and dark themes. It starts
with the system preference and saves the selected theme in local storage.

## Run locally

Prerequisites: Docker and Docker Compose. To run services outside Docker, also
install a JDK that supports Java 25. The frontend additionally requires Node.js.

Start MongoDB, Kafka and Mongo Express:

```sh
docker compose up -d
```

If you already ran the previous scaffold, Compose will recreate Kafka to apply
its new listeners. Kafka data was not persisted in that setup and will be lost
when the container is recreated. The new setup also does not persist Kafka data.

Run any backend service from a separate terminal, for example:

```sh
cd backend
./mvnw -pl catalog-service spring-boot:run
```

Use the other module names in the table to run additional services. Alternatively,
build and run all six services in Docker alongside the infrastructure:

```sh
docker compose --profile services up --build -d
```

Do not run the same service both locally and in Docker: their ports conflict.
Each service exposes `/actuator/health` on its listed port, for example
http://localhost:8081/actuator/health. MongoDB uses host port 27017, Kafka
uses 9192, and Mongo Express uses 8181. Kafka also has a separate listener at
`kafka:9092` for services on the Compose network.

Start the frontend in a separate terminal:

```sh
cd frontend
npm install
npm run dev
```

Run backend tests from `backend/` with `./mvnw test`. Stop the Compose services
with `docker compose --profile services down`; MongoDB data remains in its
named volume.

This is a development-only scaffold: the service endpoints are public,
MongoDB and Kafka have no authentication, and Mongo Express uses default
credentials. Do not expose these services to untrusted networks.
