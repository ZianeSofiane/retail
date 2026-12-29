# Local Kubernetes setup

These manifests are for a local Minikube lab, not production. They use local
images (`imagePullPolicy: Never`), a single unauthenticated MongoDB replica-set
member, and a single non-persistent Kafka broker. Build or load the frontend
and six `retail-*-service` images into Minikube before applying the manifests.
The ingress controller must be enabled and `retail.local` must resolve to it.

MongoDB keeps its existing PVC. Back up important data before changing an
existing deployment: starting MongoDB with `--replSet rs0` changes the server
configuration, and the initialization job does not reconfigure a previously
initialized replica set. This setup expects a standalone, unauthenticated
MongoDB or an existing `rs0` whose member is
`mongodb-0.mongodb.retail.svc.cluster.local:27017`. It does not configure
authentication, TLS, backups, or high availability.

Apply the files in order, and wait for the replica set before using checkout:

```sh
kubectl apply -f k8s/01-base.yaml
kubectl apply -f k8s/02-mongodb.yaml
kubectl apply -f k8s/02b-kafka.yaml
kubectl -n retail rollout status statefulset/mongodb
kubectl -n retail wait --for=condition=complete job/mongodb-replica-init --timeout=300s
kubectl apply -f k8s/03-services.yaml
```

If the initialization job fails, inspect it with
`kubectl -n retail logs job/mongodb-replica-init`. If the job has already
completed, applying it again does not rerun it; the replica-set configuration
is stored on the MongoDB PVC.

The Kubernetes MongoDB volume is separate from Docker Compose. To populate an
empty installation with demo products and stock, run these repeatable seeds:

```sh
kubectl -n retail exec -i mongodb-0 -- mongosh --quiet catalog < backend/catalog-service/seed-products.js
kubectl -n retail exec -i mongodb-0 -- mongosh --quiet catalog < backend/inventory-service/seed-stock.js
```

Existing product fields and stock are not overwritten. Every catalog product
must have an inventory record; otherwise the catalog API fails closed.

Pods do not automatically reload ConfigMap environment variables. After
updating `retail-config` on an existing installation, restart the application
deployments:

```sh
kubectl -n retail rollout restart deployment/frontend deployment/catalog-service deployment/inventory-service deployment/order-service deployment/payment-service deployment/notification-service deployment/analytics-service
kubectl -n retail rollout status deployment/catalog-service
kubectl -n retail rollout status deployment/inventory-service
curl -fsS http://retail.local/api/v1/inventory
curl -fsS http://retail.local/api/v1/products
```

The storefront polls for order status. Reservations require the replica set
and Kafka; a successful product request alone does not verify checkout. Do
not expose this configuration to untrusted networks.
