Avec plaisir \! On passe sur la documentation technique de la **variante Docker / Docker Compose** du projet retail, en gardant la même structure en 6 parties.

# **Documentation Technique : Stack Docker (Dockerfile backend, Dockerfile frontend, docker-compose.yml)**

## **1\. Rôle et contextualisation**

Ces trois fichiers définissent l'**alternative locale conteneurisée sans Kubernetes** du projet retail :

> * Dockerfile (backend) : build multi-stage Maven pour chacun des six microservices Spring Boot (Java 25).  
> * Dockerfile (frontend) : image Node 24 Alpine exécutant le serveur de développement Vite (5173).  
> * docker-compose.yml : orchestre MongoDB 8 en replica set (rs0), son initialisation, mongo-express, Apache Kafka 4.1.1 (KRaft) avec trois listeners, kafka-ui, et (sous le profil services) le frontend et les six microservices.

### **Écarts clés avec le setup Kubernetes (k8s/ \+ README.md)**

> * **Versions** : MongoDB 8 ici contre mongo:7 dans 02-mongodb.yaml ; Java 25 (eclipse-temurin:25) et Node 24 (node:24-alpine).  
> * **Outils d'observabilité locale** : mongo-express (8181) et kafka-ui (8090) sont inclus, absents des manifests Minikube.  
> * **Listeners Kafka** : Docker Compose sépare INTERNAL (9092), EXTERNAL (9192) et CONTROLLER (9193), alors que 02b-kafka.yaml utilise PLAINTEXT sur 9192 et CONTROLLER sur 9093\.  
> * **Volumes & profils** : mongo-data est un volume Docker distinct du PVC Kubernetes, et la couche applicative est masquée derrière profiles: \["services"\].

## **2\. Schéma explicatif : Réseaux, dépendances et ports**

`flowchart LR`  
    `subgraph HOST ["Hôte / Navigateur"]`  
        `UI_FE["frontend :5173"]`  
        `UI_ME["mongo-express :8181"]`  
        `UI_KU["kafka-ui :8090"]`  
        `CLI["Client Kafka externe :9192"]`  
        `DB_EXT["MongoDB :27017"]`  
    `end`

    `subgraph NET_DEF ["Réseau: default"]`  
        `MONGO["mongo (mongo:8 --replSet rs0)"]`  
        `MINIT["mongo-init (one-shot)"]`  
        `ME["mongo-express"]`  
        `FE["front (Vite dev)"]`  
        `CAT["catalog :8081"]`  
        `INV["inventory :8082"]`  
        `ORD["order :8083"]`  
        `PAY["payment :8084"]`  
        `NOT["notification :8085"]`  
        `ANA["analytics :8086"]`  
    `end`

    `subgraph NET_K ["Réseau: kafka-network"]`  
        `KAFKA["kafka (KRaft 4.1.1)\n9092 INTERNAL / 9192 EXT / 9193 CTRL"]`  
        `KU["kafka-ui"]`  
    `end`

    `UI_FE --> FE`  
    `UI_ME --> ME`  
    `UI_KU --> KU`  
    `CLI -->|"EXTERNAL :9192"| KAFKA`  
    `DB_EXT --> MONGO`

    `MINIT -->|"service_healthy"| MONGO`  
    `ME -->|"service_healthy"| MONGO`  
    `KU -->|"service_healthy"| KAFKA`

    `FE --> CAT & ORD & PAY`  
    `CAT & INV & ORD & PAY & NOT & ANA --> MONGO`  
    `CAT & INV & ORD & PAY & NOT & ANA -->|"INTERNAL :9092"| KAFKA`  
    `CAT -->|"APP_INVENTORY_BASE_URL"| INV`

## **3\. Analyse bloc par bloc**

### **Bloc 1 : Dockerfile (backend)**

> * **Stage 1 (build)** : eclipse-temurin:25-jdk, copie ./backend, lance ./mvnw \-B \-ntp \-pl "\${SERVICE}" \-am package \-DskipTests pour compiler le module cible et ses dépendances réacteur (-am).  
> * **Stage 2 (runtime)** : eclipse-temurin:25-jre, copie uniquement $SERVICE/target/${SERVICE}-0.0.1-SNAPSHOT.jar vers /app/app.jar, démarrage via java \-jar app.jar.

### **Bloc 2 : Dockerfile (frontend)**

> * Base node:24-alpine, installation déterministe avec npm ci, copie des sources, exposition 5173\.  
> * **Commande** : npm run dev \-- \--host 0.0.0.0 \--port 5173 \--strictPort (serveur de dev Vite, pas un build statique Nginx).

### **Bloc 3 : Infrastructure données & événements (docker-compose.yml)**

> * **mongo \+ mongo-init** : mongo:8 avec \--replSet rs0 \--bind\_ip\_all, volume mongo-data:/data/db, healthcheck mongosh. mongo-init attend service\_healthy, initialise rs0 avec l'hôte mongo:27017 si NotYetInitialized, puis attend isWritablePrimary.  
> * **mongo-express** : exposé sur 8181:8081, connecté à mongodb://mongo:27017/.  
> * **kafka \+ kafka-ui** : apache/kafka:4.1.1 en mode KRaft (KAFKA\_NODE\_ID: 1, broker,controller), quorum 1@kafka:9193, facteurs de réplication et min.isr à 1\. kafka-ui (8090:8080) pointe sur kafka:9092.

### **Bloc 4 : Services applicatifs (profiles: \["services"\])**

> * **frontend (front, 5173\)** : injecte VITE\_CATALOG\_TARGET, VITE\_ORDER\_TARGET, VITE\_PAYMENT\_TARGET ; depends\_on sur catalog-service, inventory-service, order-service, payment-service (sans condition service\_healthy).  
> * **Microservices Spring Boot (8081–8086)** : tous sur kafka:9092, avec bases MongoDB dédiées (catalog, inventory, orders, payments, notifications, analytics). inventory-service, order-service et payment-service ajoutent ?directConnection=true et attendent mongo-init (service\_completed\_successfully).

## **4\. Rappels théoriques Docker / Compose**

> * **Multi-stage build** : sépare l'outillage de compilation (JDK \+ Maven) de l'environnement d'exécution (JRE) pour réduire la taille et la surface d'attaque de l'image.  
> * **Profiles Compose** : profiles: \["services"\] exclut l'application d'un simple docker compose up \-d ; il faut activer \--profile services pour démarrer la stack complète.  
> * **Conditions depends\_on** : service\_healthy vérifie le healthcheck du conteneur ; service\_completed\_successfully attend la fin propre d'un conteneur *one-shot* (mongo-init).  
> * **Listeners Kafka (INTERNAL / EXTERNAL / CONTROLLER)** : évite les erreurs de routage quand les clients internes utilisent le nom DNS du réseau Docker et les clients hôtes utilisent localhost:9192.

## **5\. Points de vigilance et pièges courants**

> 1. **Incohérence de réseau sur frontend** : frontend ne liste pas explicitement networks: \[default, kafka-network\] (il reste sur default), mais ses depends\_on ciblent des services qui ont profiles: \["services"\] ; vérifiez la résolution des variables VITE\_\* côté navigateur (un navigateur hôte n'accède pas aux noms DNS internes Docker sauf via proxy/Vite).  
> 2. **depends\_on incomplet sur catalog-service, notification-service, analytics-service** : ils dépendent de mongo (service\_started par défaut) et non de mongo-init (service\_completed\_successfully), ce qui peut exposer un démarrage avant la fin de l'élection rs0.  
> 3. **Absence de volume sur kafka** : comme en Kubernetes, kafka n'a pas de volume nommé ; les messages sont perdus au recréage du conteneur.  
> 4. **Serveur vite dev en conteneur** : npm run dev est adapté au développement local, mais moins prévisible qu'un build statique servi par Nginx/CDN.  
> 5. **Différence de SPRING\_MONGODB\_URI** : inventory, order et payment ont ?directConnection=true, contrairement à catalog, notification et analytics.

### **Commandes Docker utiles**

`# Infra seule (Mongo + init + mongo-express + Kafka + kafka-ui)`  
`docker compose up -d`

`# Stack complète (infra + frontend + 6 microservices)`  
`docker compose --profile services up -d --build`

`# Vérifier l'état des conteneurs et des healthchecks`  
`docker compose --profile services ps`

`# Logs ciblés`  
`docker compose logs -f mongo-init kafka`

## **6\. Synthèse / Livrable prêt pour la documentation finale**

### **Chapitre 6 — Stack locale Docker & Compose (Dockerfile, docker-compose.yml)**

La variante Docker repose sur deux Dockerfile (build multi-stage Maven/Temurin 25 pour les six microservices Spring Boot et node:24-alpine en mode vite dev sur le port 5173 pour le frontend) et un docker-compose.yml regroupant l'infrastructure sous le réseau par défaut et la couche applicative sous le profil services. MongoDB 8 est initialisé en replica set rs0 via le service mongo-init avec volume persistant mongo-data, tandis que Kafka 4.1.1 (KRaft) isole le trafic interne (9092), externe (9192) et contrôleur (9193) sur kafka-network, complété par mongo-express (8181) et kafka-ui (8090).  
Si tu le souhaites, je peux compiler l'ensemble des chapitres (Kubernetes \+ Docker) dans un document structuré unique (ou un Google Doc si tu actives l'intégration Drive).

Parfait, nous démarrons cette documentation technique avec la fondation du cluster : le fichier **01-base.yaml**.

# **Documentation Technique : 01-base.yaml**

## **1\. Rôle et contextualisation**

Le fichier 01-base.yaml constitue la **couche d'infrastructure logique et de configuration transversale** du projet microservices retail déployé sur Minikube. Avant de pouvoir déployer les bases de données (MongoDB), le broker de messages (Kafka) ou les microservices applicatifs Spring Boot et React, le cluster a besoin de quatre piliers :

> 1. **Un espace d'isolation (Namespace)** : retail, qui regroupe et isole logiquement l'ensemble des ressources du projet.  
> 2. **Une source de configuration centralisée (ConfigMap)** : retail-config, qui injecte les paramètres non sensibles (profils Spring, adresses DNS internes, URLs inter-services).  
> 3. **Un coffre-fort basique pour les données sensibles (Secret)** : retail-secrets, qui regroupe les identifiants et clés cryptographiques (ici configuré pour le laboratoire local).  
> 4. **Un point d'entrée HTTP unique (Ingress)** : retail-ingress, qui expose les API REST et le frontend React vers l'extérieur via le nom de domaine local retail.local et le contrôleur ingress-nginx.

### **Interactions avec le reste du cluster**

> * **02-mongodb.yaml & 02b-kafka.yaml** : S'appuient sur le namespace retail et consomment potentiellement les variables d'initialisation (MONGO\_INITDB\_ROOT\_USERNAME, MONGO\_INITDB\_ROOT\_PASSWORD) définies dans retail-secrets.  
> * **03-services.yaml & retail-service.yaml** : Consomment retail-config et retail-secrets via envFrom ou valueFrom pour résoudre les adresses DNS (mongodb.retail.svc.cluster.local, kafka.retail.svc.cluster.local:9192) et communiquer entre microservices.

## **2\. Schéma explicatif : Flux réseau et dépendances**

Le diagramme ci-dessous illustre le routage HTTP entrant géré par retail-ingress ainsi que l'injection de la configuration au sein du namespace retail :  
`flowchart TB`  
    `Client["Navigateur / Postman\n(http://retail.local)"] --> Tunnel["minikube tunnel\n(macOS)"]`  
    `Tunnel --> Nginx["Contrôleur ingress-nginx\n(ingressClassName: nginx)"]`

    `subgraph NS ["Namespace: retail"]`  
        `direction TB`  
        `Ingress["Ingress: retail-ingress\n(Host: retail.local)"]`  
        `CM["ConfigMap: retail-config"]`  
        `SEC["Secret: retail-secrets"]`

        `Nginx --> Ingress`

        `Ingress -->|"/api/v1/products"| CAT["catalog-service:8081"]`  
        `Ingress -->|"/api/v1/inventory"| INV["inventory-service:8082"]`  
        `Ingress -->|"/api/v1/orders"| ORD["order-service:8083"]`  
        `Ingress -->|"/api/v1/payments"| PAY["payment-service:8084"]`  
        `Ingress -->|"/api/v1/notifications"| NOT["notification-service:8085"]`  
        `Ingress -->|"/api/v1/analytics"| ANA["analytics-service:8086"]`  
        `Ingress -->|"/"| FE["frontend:5173 (React/Vite)"]`

        `CM -.->|"envFrom / valueFrom"| CAT & INV & ORD & PAY & NOT & ANA`  
        `SEC -.->|"envFrom / valueFrom"| CAT & INV & ORD & PAY & NOT & ANA`  
    `end`

## **3\. Analyse bloc par bloc**

### **Bloc 1 : Le Namespace (retail)**

`apiVersion: v1`  
`kind: Namespace`  
`metadata:`  
  `name: retail`

> * **apiVersion: v1 / kind: Namespace** : Ressource fondamentale du noyau Kubernetes permettant de créer un cloisonnement virtuel.  
> * **metadata.name: retail** : Toutes les autres ressources du projet devront explicitement déclarer namespace: retail (ou être appliquées via kubectl apply \-n retail). Ce nom fait également partie intégrante du **FQDN** (Fully Qualified Domain Name) interne des services : \<service\>.retail.svc.cluster.local.

### **Bloc 2 : Le ConfigMap (retail-config)**

`apiVersion: v1`  
`kind: ConfigMap`  
`metadata:`  
  `name: retail-config`  
  `namespace: retail`  
`data:`  
  `SPRING_PROFILES_ACTIVE: "k8s-local"`  
  `MONGO_HOST: "mongodb.retail.svc.cluster.local"`  
  `MONGO_PORT: "27017"`  
  `MONGO_DB: "retail_db"`  
  `SPRING_KAFKA_BOOTSTRAP_SERVERS: "kafka.retail.svc.cluster.local:9192"`  
  `CATALOG_SERVICE_URL: "http://catalog-service:8081"`  
  `APP_INVENTORY_BASE_URL: "http://inventory-service:8082"`  
  `ORDER_SERVICE_URL: "http://order-service:8083"`  
  `PAYMENT_SERVICE_URL: "http://payment-service:8084"`  
  `NOTIFICATION_SERVICE_URL: "http://notification-service:8085"`  
  `ANALYTICS_SERVICE_URL: "http://analytics-service:8086"`

| Clé | Valeur | Rôle technique |
| :---- | :---- | :---- |
| SPRING\_PROFILES\_ACTIVE | "k8s-local" | Active le profil Spring Boot dédié à l'exécution en cluster Kubernetes local (surcharge application.yml). |
| MONGO\_HOST | "mongodb.retail.svc.cluster.local" | FQDN interne de MongoDB. Garantit la résolution DNS même si un pod est recréé ou déplacé. |
| MONGO\_PORT / MONGO\_DB | "27017" / "retail\_db" | Port TCP standard de MongoDB et nom de la base logique utilisée par les microservices. |
| SPRING\_KAFKA\_BOOTSTRAP\_SERVERS | "kafka.retail.svc.cluster.local:9192" | Adresse du broker Kafka (mode KRaft) sur le port interne 9192 pour la découverte initiale des métadonnées du cluster Kafka. |
| CATALOG\_SERVICE\_URL à ANALYTICS\_SERVICE\_URL | http\://\<service\>:\<port\> | URLs HTTP de communication synchrone inter-services (noms courts car tous les pods partagent le namespace retail). |
| APP\_INVENTORY\_BASE\_URL | "http\://inventory-service:8082" | Convention de nommage spécifique (APP\_...\_BASE\_URL) utilisée probablement par order-service (via Spring @Value ou @ConfigurationProperties) pour appeler inventory-service. |

### **Bloc 3 : Le Secret (retail-secrets)**

`apiVersion: v1`  
`kind: Secret`  
`metadata:`  
  `name: retail-secrets`  
  `namespace: retail`  
`type: Opaque`  
`stringData:`  
  `# Lab local Minikube uniquement : ne pas commit de vrais secrets`  
  `MONGO_INITDB_ROOT_USERNAME: ""`  
  `MONGO_INITDB_ROOT_PASSWORD: ""`  
  `JWT_SECRET: "local_dev_jwt_secret"`

> * **type: Opaque** : Type par défaut dans Kubernetes pour stocker des paires clé-valeur arbitraires.  
> * **stringData** : Champ de commodité en écriture seule. Il permet d'écrire des valeurs en clair dans le YAML ; Kubernetes se charge automatiquement de les encoder en **Base64** lorsqu'il stocke l'objet dans etcd (sous le champ data).  
> * **MONGO\_INITDB\_ROOT\_USERNAME / MONGO\_INITDB\_ROOT\_PASSWORD** : Laissés vides ("") pour le laboratoire local afin de désactiver l'authentification stricte sur MongoDB ou d'éviter des échecs de démarrage si les microservices ne passent pas encore d'identifiants dans l'URI MongoDB.  
> * **JWT\_SECRET** : Clé secrète symétrique utilisée pour signer et vérifier les jetons JWT (JSON Web Tokens) en développement local.

### **Bloc 4 : L'Ingress (retail-ingress)**

`apiVersion: networking.k8s.io/v1`  
`kind: Ingress`  
`metadata:`  
  `name: retail-ingress`  
  `namespace: retail`  
`spec:`  
  `ingressClassName: nginx`  
  `rules:`  
    `- host: retail.local`  
      `http:`  
        `paths: ...`

> * **apiVersion: networking.k8s.io/v1** : API stable de gestion du routage HTTP/HTTPS entrant dans Kubernetes.  
> * **ingressClassName: nginx** : Indique explicitement que c'est le contrôleur **ingress-nginx** (installé via minikube addons enable ingress) qui doit prendre en charge cette règle.  
> * **host: retail.local** : Routage basé sur l'en-tête HTTP Host. Toute requête adressée à retail.local sera filtrée par cet Ingress.  
> * **Table de routage (pathType: Prefix)** :  
  * /api/v1/products → catalog-service:8081  
  * /api/v1/inventory → inventory-service:8082  
  * /api/v1/orders → order-service:8083  
  * /api/v1/payments → payment-service:8084  
  * /api/v1/notifications → notification-service:8085  
  * /api/v1/analytics → analytics-service:8086  
  * / → frontend:5173 (route *catch-all* pour l'application React/Vite, placée en dernier).

## **4\. Rappels théoriques Kubernetes**

> * **Namespace** : Permet d'organiser un cluster en sous-clusters virtuels. Utile pour séparer les environnements (dev, staging, prod) ou les projets (retail).  
> * **ConfigMap vs Secret** : Un ConfigMap stocke de la configuration en clair (modifiable sans reconstruire l'image Docker). Un Secret stocke des données sensibles encodées en Base64 (**attention : Base64 n'est pas du chiffrement**, mais un simple encodage). En production, on chiffre les secrets dans etcd (KMS) ou on utilise un gestionnaire externe (Vault, External Secrets Operator).  
> * **Résolution DNS interne (CoreDNS)** : Dans Kubernetes, chaque Service obtient automatiquement une entrée DNS de la forme \<nom-du-service\>.\<namespace\>.svc.cluster.local. À l'intérieur d'un même namespace, le nom court (catalog-service) suffit, tandis que le FQDN (mongodb.retail.svc.cluster.local) est explicite et recommandé pour les composants d'infrastructure partagés.  
> * **pathType: Prefix sans annotation rewrite-target** : Dans cet Ingress, aucune annotation nginx.ingress.kubernetes.io/rewrite-target n'est définie. Cela signifie que **le chemin complet est transmis tel quel** au microservice backend. Par exemple, une requête sur \[http\://retail.local/api/v1/products/42\](http\://retail.local/api/v1/products/42) arrivera sur catalog-service:8081 avec le chemin /api/v1/products/42. C'est l'approche la plus propre lorsque les contrôleurs Spring Boot sont déjà annotés avec @RequestMapping("/api/v1/products").

## **5\. Points de vigilance et pièges courants**

### **Pièges fréquents sur Minikube / macOS**

> 1. **Résolution de retail.local et minikube tunnel** : Sans entrée 127.0.0.1 retail.local dans /etc/hosts sur macOS **et** sans un terminal actif exécutant minikube tunnel, les requêtes vers \[http\://retail.local\](http\://retail.local) échoueront (timeout ou NXDOMAIN).  
> 2. **Incohérence de nommage des variables d'environnement** : Notez que cinq services suivent le modèle \<NOM\>\_SERVICE\_URL, alors que l'inventaire utilise APP\_INVENTORY\_BASE\_URL. Vérifiez bien que les fichiers application.yml de chaque microservice Spring Boot correspondent exactement à ces clés.  
> 3. **Port Kafka non standard (9192)** : Le port par défaut de Kafka est 9092, mais le ConfigMap pointe ici vers 9192\. Il faudra s'assurer dans 02b-kafka.yaml que le listener interne est bien exposé sur 9192\.  
> 4. **Piège du localhost** : Ne jamais remplacer mongodb.retail.svc.cluster.local ou kafka.retail.svc.cluster.local par localhost. Dans un pod Kubernetes, localhost désigne le pod lui-même et non la base de données ou le broker.

### **Commandes kubectl utiles pour inspecter et débugger**

`# Appliquer le fichier de base`  
`kubectl apply -f k8s/01-base.yaml`

`# Vérifier la création du namespace et des objets de configuration`  
`kubectl get ns retail`  
`kubectl get configmap,secret,ingress -n retail`

`# Inspecter le détail du ConfigMap (valeurs en clair)`  
`kubectl describe configmap retail-config -n retail`

`# Vérifier que l'Ingress a bien obtenu une adresse IP (via ingress-nginx)`  
`kubectl get ingress retail-ingress -n retail -w`

`# Tester le routage HTTP sans modifier /etc/hosts (avec curl)`  
`curl -H "Host: retail.local" http://127.0.0.1/api/v1/products`

## **6\. Synthèse / Livrable prêt pour la documentation finale**

### **Chapitre 1 — Socle d'infrastructure Kubernetes (01-base.yaml)**

Le manifeste 01-base.yaml initialise l'environnement d'exécution logique du projet retail au sein du cluster Minikube. Il déclare quatre ressources fondamentales :

> * **Isolation (Namespace/retail)** : Regroupe l'ensemble des composants applicatifs et d'infrastructure du projet.  
> * **Configuration (ConfigMap/retail-config)** : Centralise le profil Spring (k8s-local), les FQDN internes de MongoDB (mongodb.retail.svc.cluster.local:27017, base retail\_db) et de Kafka (kafka.retail.svc.cluster.local:9192), ainsi que les URLs internes de communication HTTP inter-services.  
> * **Données sensibles (Secret/retail-secrets)** : Stocke de manière opaque les clés de configuration sensibles (identifiants MongoDB vides pour l'environnement de laboratoire local et secret de signature JWT\_SECRET).  
> * **Exposition HTTP (Ingress/retail-ingress)** : Configure le contrôleur ingress-nginx pour exposer l'application sur l'hôte retail.local avec un routage par préfixe (pathType: Prefix) sans réécriture d'URL, redirigeant /api/v1/\* vers les six microservices Spring Boot (ports 8081 à 8086\) et / vers le frontend React/Vite (port 5173).

Lorsque tu es prêt, colle le contenu du fichier suivant (**02-mongodb.yaml**) et nous rédigerons sa documentation complète avec le même niveau de détail \!

# **Documentation Technique : 02-mongodb.yaml**

## **1\. Rôle et contextualisation**

Le fichier 02-mongodb.yaml déploie la **couche de persistance NoSQL** du projet retail dans le namespace retail. Il ne se contente pas d'exécuter une instance MongoDB isolée : il met en place un **Replica Set à un nœud (rs0)** avec identité réseau stable, stockage persistant et initialisation automatisée.  
Il s'articule directement avec les autres manifests :

> * **01-base.yaml** : Fournit le namespace retail et le Secret retail-secrets (injecté via envFrom).  
> * **02b-kafka.yaml / microservices Spring Boot** : Consomment mongodb.retail.svc.cluster.local:27017. Le mode Replica Set est particulièrement important dans un écosystème événementiel (transactions multi-documents, *change streams*, connecteurs CDC / *outbox*).

## **2\. Schéma explicatif : Architecture, stockage et initialisation**

`flowchart TB`  
    `subgraph NS ["Namespace: retail"]`  
        `SVC["Headless Service: mongodb\n(clusterIP: None, port 27017)"]`  
        `STS["StatefulSet: mongodb\n(replicas: 1, image: mongo:7)"]`  
        `POD["Pod: mongodb-0\n(--replSet rs0 --bind_ip_all)"]`  
        `PVC["PVC: mongodb-data-mongodb-0\n(ReadWriteOnce, 5Gi)"]`  
        `JOB["Job: mongodb-replica-init\n(backoffLimit: 6)"]`  
    `end`

    `SVC -.->|"DNS stable: mongodb-0.mongodb.retail.svc.cluster.local"| POD`  
    `STS -->|"gère"| POD`  
    `POD -->|"monte /data/db"| PVC`  
    `JOB -->|"1. ping (directConnection=true)"| SVC`  
    `JOB -->|"2. rs.initiate(rs0)"| POD`  
    `JOB -->|"3. attend isWritablePrimary"| POD`

## **3\. Analyse bloc par bloc**

### **Bloc 1 : Headless Service (mongodb)**

`apiVersion: v1`  
`kind: Service`  
`metadata:`  
  `name: mongodb`  
  `namespace: retail`  
`spec:`  
  `clusterIP: None`  
  `selector:`  
    `app: mongodb`  
  `ports:`  
    `- port: 27017`  
      `targetPort: 27017`

> * **clusterIP: None** : Transforme le Service en *Headless Service*. Kubernetes ne crée pas d'IP virtuelle de load-balancing ; CoreDNS renvoie directement l'enregistrement A/SRV du pod (mongodb-0.mongodb.retail.svc.cluster.local).  
> * **selector: app: mongodb** : Cible le pod du StatefulSet.

### **Bloc 2 : StatefulSet (mongodb)**

`apiVersion: apps/v1`  
`kind: StatefulSet`  
`metadata:`  
  `name: mongodb`  
  `namespace: retail`  
`spec:`  
  `serviceName: mongodb`  
  `replicas: 1`  
`...`

> * **serviceName: mongodb** : Lie le StatefulSet au Headless Service pour garantir la stabilité DNS de mongodb-0.  
> * **image: mongo:7** et **args: \["--replSet", "rs0", "--bind\_ip\_all"\]** : Démarre MongoDB 7 en mode Replica Set nommé rs0 et autorise l'écoute sur toutes les interfaces réseau du pod.  
> * **envFrom: secretRef: retail-secrets** : Injecte les clés du Secret (MONGO\_INITDB\_ROOT\_USERNAME, MONGO\_INITDB\_ROOT\_PASSWORD, JWT\_SECRET) dans l'environnement du conteneur.  
> * **volumeMounts & volumeClaimTemplates** : Monte un volume persistant ReadWriteOnce de 5Gi sur /data/db. Kubernetes génère un PVC dédié (mongodb-data-mongodb-0) qui survit à la recréation du pod.  
> * **Ressources** : requests (200m CPU, 256Mi RAM) et limits (1000m CPU, 1Gi RAM).  
> * **Sondes (readinessProbe / livenessProbe)** : Exécutent mongosh \--quiet \--eval "db.runCommand({ ping: 1 })". La readiness démarre à 10s (période 10s), la liveness à 20s (période 20s).

### **Bloc 3 : Job d'initialisation (mongodb-replica-init)**

`apiVersion: batch/v1`  
`kind: Job`  
`metadata:`  
  `name: mongodb-replica-init`  
  `namespace: retail`  
`spec:`  
  `backoffLimit: 6`  
  `activeDeadlineSeconds: 300`  
`...`

Le conteneur init exécute un script bash \-ec en trois étapes :

> 1. **Attente de disponibilité** : Boucle until avec mongosh "mongodb://mongodb:27017/admin?directConnection=true" jusqu'à ce que db.adminCommand({ping: 1}).ok soit vrai.  
> 2. **Initialisation idempotente du Replica Set** : Appelle rs.status() ; si l'erreur est NotYetInitialized, lance rs.initiate({\_id:"rs0",members:\[{\_id:0,host:"mongodb-0.mongodb.retail.svc.cluster.local:27017"}\]}).  
> 3. **Attente du primaire** : Boucle jusqu'à ce que db.hello().isWritablePrimary soit vrai.  
> * **backoffLimit: 6 / activeDeadlineSeconds: 300 / restartPolicy: OnFailure** : Limite les tentatives et fixe un plafond global de 5 minutes pour éviter une boucle infinie.

## **4\. Rappels théoriques Kubernetes**

> * **StatefulSet vs Deployment** : Un Deployment traite les pods comme interchangeables (noms aléatoires, stockage partagé ou éphémère). Un StatefulSet attribue une identité ordinale stable (mongodb-0), un DNS prévisible et un PVC par réplica.  
> * **Headless Service** : Indispensable pour les clusters base de données où les nœuds doivent s'adresser individuellement (élection, réplication, découverte de membres).  
> * **PVC & ReadWriteOnce (RWO)** : Le volume peut être monté en lecture/écriture par un seul nœud à la fois ; suffisant pour replicas: 1 sur Minikube.  
> * **Job vs initContainer** : Un Job exécute une tâche ponctuelle de convergence au niveau du cluster (ici, initialiser le Replica Set une fois le StatefulSet démarré).

## **5\. Points de vigilance et pièges courants**

> 1. **Limite mémoire 1Gi et mongosh dans les sondes** : Lancer mongosh toutes les 10–20 secondes consomme du CPU/RAM ponctuel. Sur un cluster Minikube chargé, surveillez les OOMKilled ou les redémarrages de liveness.  
> 2. **Authentification désactivée en lab** : Tant que MONGO\_INITDB\_ROOT\_USERNAME et MONGO\_INITDB\_ROOT\_PASSWORD sont vides dans retail-secrets, l'accès reste ouvert dans le cluster ; ne réutilisez pas ce schéma tel quel en production.  
> 3. **Relancer le Job après un reset** : Comme mongodb-replica-init est un Job (pas un CronJob), un ré-application simple ne le relance pas s'il est déjà Complete ; il faut le supprimer puis réappliquer.  
> 4. **Cohérence du FQDN** : Le membre rs0 est enregistré sous mongodb-0.mongodb.retail.svc.cluster.local:27017 ; les drivers MongoDB (notamment Spring Data MongoDB) doivent pouvoir résoudre ce nom depuis l'intérieur du cluster.

### **Commandes kubectl utiles**

`kubectl apply -f k8s/02-mongodb.yaml`  
`kubectl get statefulset,pod,pvc,job -n retail -l app=mongodb`  
`kubectl logs job/mongodb-replica-init -n retail`  
`kubectl exec -n retail mongodb-0 -- mongosh --quiet --eval "rs.status().ok"`

## **6\. Synthèse / Livrable prêt pour la documentation finale**

### **Chapitre 2 — Persistance MongoDB en Replica Set (02-mongodb.yaml)**

Le manifeste déploie MongoDB 7 (mongo:7) sous forme de Replica Set mono-nœud (rs0) dans le namespace retail. Il combine un Headless Service (mongodb) pour la résolution DNS stable, un StatefulSet (mongodb-0) doté d'un PVC ReadWriteOnce de 5Gi monté sur /data/db et de sondes mongosh, ainsi qu'un Job idempotent (mongodb-replica-init) qui attend le ping, initialise rs0 sur mongodb-0.mongodb.retail.svc.cluster.local:27017 et vérifie l'élection du primaire inscriptible.  
Tu peux coller **02b-kafka.yaml** quand tu es prêt.

# **Documentation Technique : 02b-kafka.yaml**

## **1\. Rôle et contextualisation**

Le fichier 02b-kafka.yaml déploie le **bus événementiel asynchrone** du projet retail dans le namespace retail. Il repose sur Apache Kafka **4.1.1 en mode KRaft** (sans ZooKeeper), où un unique nœud (kafka-0) cumule les rôles de *broker* et de *controller*.  
Il s'intègre directement au reste de l'architecture :

> * **01-base.yaml** : Le ConfigMap retail-config définit SPRING\_KAFKA\_BOOTSTRAP\_SERVERS: "kafka.retail.svc.cluster.local:9192", ce qui correspond exactement au listener client exposé ici.  
> * **02-mongodb.yaml** : Suit le même motif de Headless Service \+ StatefulSet mono-réplica pour la couche de données.  
> * **Microservices Spring Boot** : Produisent et consomment des événements (commandes, paiements, stock, notifications, analytics) via Spring Kafka.

## **2\. Schéma explicatif : Listeners KRaft et résolution DNS**

`flowchart TB`  
    `subgraph NS ["Namespace: retail"]`  
        `SVC["Headless Service: kafka\n(clusterIP: None)"]`  
        `STS["StatefulSet: kafka\n(replicas: 1, apache/kafka:4.1.1)"]`  
        `POD["Pod: kafka-0\n(broker + controller KRaft)"]`

        `SVC -->|"client: 9192"| POD`  
        `SVC -->|"controller: 9093"| POD`  
        `STS -->|"gère"| POD`  
    `end`

    `MS["Microservices Spring Boot\n(SPRING_KAFKA_BOOTSTRAP_SERVERS)"] -->|"PLAINTEXT://kafka.retail.svc.cluster.local:9192"| SVC`  
    `POD -.->|"QUORUM_VOTERS: 1@localhost:9093"| POD`

## **3\. Analyse bloc par bloc**

### **Bloc 1 : Headless Service (kafka)**

`apiVersion: v1`  
`kind: Service`  
`metadata:`  
  `name: kafka`  
  `namespace: retail`  
`spec:`  
  `clusterIP: None`  
  `selector:`  
    `app: kafka`  
  `ports:`  
    `- name: client`  
      `port: 9192`  
      `targetPort: 9192`  
    `- name: controller`  
      `port: 9093`  
      `targetPort: 9093`

> * **clusterIP: None** : Désactive l'IP virtuelle de load-balancing et expose les enregistrements DNS du pod (kafka-0.kafka.retail.svc.cluster.local).  
> * **Ports nommés** : client (9192) pour les producteurs/consommateurs Kafka et controller (9093) pour le trafic de contrôle KRaft.

### **Bloc 2 : StatefulSet (kafka)**

`apiVersion: apps/v1`  
`kind: StatefulSet`  
`metadata:`  
  `name: kafka`  
  `namespace: retail`  
`spec:`  
  `serviceName: kafka`  
  `replicas: 1`  
`...`

> * **Image et ports** : apache/kafka:4.1.1 écoutant sur 9192 et 9093\.  
> * **Configuration KRaft (env)** :  
  * KAFKA\_NODE\_ID: "1" et KAFKA\_PROCESS\_ROLES: "broker,controller" : Nœud hybride mono-instance pour le lab local.  
  * KAFKA\_LISTENERS: "PLAINTEXT://0.0.0.0:9192,CONTROLLER://0.0.0.0:9093" : Lie les deux listeners sur toutes les interfaces du conteneur.  
  * KAFKA\_ADVERTISED\_LISTENERS: "PLAINTEXT://kafka.retail.svc.cluster.local:9192" : Adresse annoncée aux clients après la connexion initiale pour qu'ils puissent joindre le broker depuis le cluster.  
  * KAFKA\_CONTROLLER\_LISTENER\_NAMES: "CONTROLLER" et KAFKA\_LISTENER\_SECURITY\_PROTOCOL\_MAP: "CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT" : Associe les noms de listeners aux protocoles (sans TLS/SASL).  
  * KAFKA\_CONTROLLER\_QUORUM\_VOTERS: "1@localhost:9093" : Déclare le quorum KRaft local sur localhost:9093.  
> * **Facteurs de réplication mono-nœud** :  
  * KAFKA\_OFFSETS\_TOPIC\_REPLICATION\_FACTOR: "1"  
  * KAFKA\_TRANSACTION\_STATE\_LOG\_REPLICATION\_FACTOR: "1"  
  * KAFKA\_TRANSACTION\_STATE\_LOG\_MIN\_ISR: "1" Indispensables avec replicas: 1, sans quoi les topics internes (\_\_consumer\_offsets, transactions) échoueraient à l'initialisation.  
> * **Ressources** : requests (250m CPU, 512Mi RAM) et limits (1000m CPU, 1536Mi RAM).

## **4\. Rappels théoriques Kubernetes**

> * **Kafka KRaft vs ZooKeeper** : KRaft intègre la gestion des métadonnées directement dans Kafka via un quorum Raft, supprimant la dépendance à ZooKeeper.  
> * **listeners vs advertised.listeners** : listeners définit où le serveur écoute (souvent 0.0.0.0) ; advertised.listeners définit l'adresse routable renvoyée aux clients dans les métadonnées. Si elle est fausse, les clients échouent après le handshake initial.  
> * **Facteurs de réplication et min.insync.replicas** : Sur un cluster à 1 nœud, tout facteur supérieur à 1 empêche l'atteinte du quorum d'écriture.

## **5\. Points de vigilance et pièges courants**

> 1. **Absence de stockage persistant (PVC)** : Contrairement à 02-mongodb.yaml, ce manifeste ne déclare ni volumeMounts ni volumeClaimTemplates. À chaque redémarrage ou suppression du pod kafka-0, les topics, offsets et journaux d'événements sont perdus.  
> 2. **Absence de sondes (readinessProbe / livenessProbe)** : Aucune sonde n'est configurée ; Kubernetes peut donc envoyer du trafic vers kafka-0 avant la fin du démarrage KRaft, ou ne pas détecter un blocage applicatif.  
> 3. **Pression mémoire JVM** : Une limite de 1536Mi reste confortable pour un lab, mais surveillez les OOMKilled si vous ajoutez des topics volumineux ou de nombreux consommateurs Spring Boot.  
> 4. **Passage multi-nœuds** : KAFKA\_CONTROLLER\_QUORUM\_VOTERS: "1@localhost:9093" et les facteurs à 1 sont spécifiques au mode mono-nœud ; ils devront être revus pour un cluster résilient.

### **Commandes kubectl utiles**

`kubectl apply -f k8s/02b-kafka.yaml`  
`kubectl get statefulset,pod,svc -n retail -l app=kafka`  
`kubectl logs -n retail kafka-0 --tail=100`  
`kubectl describe pod kafka-0 -n retail`

## **6\. Synthèse / Livrable prêt pour la documentation finale**

### **Chapitre 2b — Bus événementiel Kafka en mode KRaft (02b-kafka.yaml)**

Le manifeste déploie Apache Kafka 4.1.1 en mode KRaft mono-nœud (broker,controller) dans le namespace retail via un Headless Service (kafka, ports 9192 et 9093\) et un StatefulSet (replicas: 1). Il expose le listener client sur kafka.retail.svc.cluster.local:9192 (aligné avec 01-base.yaml), fixe les facteurs de réplication des topics internes à 1, et réserve un PVC / des sondes de santé pour les évolutions futures.  
Tu peux coller **03-services.yaml** quand tu es prêt.

# **Documentation Technique : 03-services.yaml**

## **1\. Rôle et contextualisation**

Le fichier 03-services.yaml déploie l'**ensemble de la couche applicative** du projet retail dans le namespace retail : le frontend React/Vite (frontend) et les six microservices Spring Boot (catalog-service, inventory-service, order-service, payment-service, notification-service, analytics-service). Chaque composant est matérialisé par un couple Deployment (mono-réplica) et Service ClusterIP.  
Il s'intègre directement au reste de l'architecture :

> * **01-base.yaml** : retail-ingress route les requêtes HTTP vers ces sept Service (5173 et 8081 à 8086), tandis que retail-config et retail-secrets sont injectés dans les conteneurs.  
> * **02-mongodb.yaml** : Les six microservices Spring Boot déclarent SPRING\_MONGODB\_URI pointant vers mongodb:27017 avec une base dédiée par service (catalog, inventory, orders, payments, notifications, analytics).  
> * **02b-kafka.yaml** : Les microservices héritent de SPRING\_KAFKA\_BOOTSTRAP\_SERVERS via retail-config pour l'échange d'événements.

## **2\. Schéma explicatif : Couche applicative, bases dédiées et routage**

`flowchart TB`  
    `ING["Ingress: retail-ingress\n(retail.local)"]`

    `subgraph NS ["Namespace: retail"]`  
        `direction TB`  
        `FE_SVC["Service: frontend (5173)"] --> FE_DEP["Deployment: frontend\n(retail-frontend)"]`

        `CAT_SVC["Service: catalog-service (8081)"] --> CAT_DEP["Deployment: catalog-service"]`  
        `INV_SVC["Service: inventory-service (8082)"] --> INV_DEP["Deployment: inventory-service"]`  
        `ORD_SVC["Service: order-service (8083)"] --> ORD_DEP["Deployment: order-service"]`  
        `PAY_SVC["Service: payment-service (8084)"] --> PAY_DEP["Deployment: payment-service"]`  
        `NOT_SVC["Service: notification-service (8085)"] --> NOT_DEP["Deployment: notification-service"]`  
        `ANA_SVC["Service: analytics-service (8086)"] --> ANA_DEP["Deployment: analytics-service"]`

        `CM["ConfigMap: retail-config"] -.-> FE_DEP & CAT_DEP & INV_DEP & ORD_DEP & PAY_DEP & NOT_DEP & ANA_DEP`  
        `SEC["Secret: retail-secrets"] -.-> CAT_DEP & INV_DEP & ORD_DEP & PAY_DEP & NOT_DEP & ANA_DEP`  
    `end`

    `ING --> FE_SVC & CAT_SVC & INV_SVC & ORD_SVC & PAY_SVC & NOT_SVC & ANA_SVC`

    `CAT_DEP -->|"db: catalog"| MDB[("MongoDB: rs0\n(mongodb:27017)")]`  
    `INV_DEP -->|"db: inventory"| MDB`  
    `ORD_DEP -->|"db: orders"| MDB`  
    `PAY_DEP -->|"db: payments"| MDB`  
    `NOT_DEP -->|"db: notifications"| MDB`  
    `ANA_DEP -->|"db: analytics"| MDB`

## **3\. Analyse bloc par bloc**

### **Bloc 1 : Frontend React/Vite (frontend)**

`apiVersion: apps/v1`  
`kind: Deployment`  
`metadata:`  
  `name: frontend`  
  `namespace: retail`  
`...`

> * **image: retail-frontend** avec **imagePullPolicy: Never** : Utilise une image locale préchargée dans Minikube sans tentative de téléchargement depuis un registre distant.  
> * **replicas: 1** et **selector.matchLabels.app: frontend** : Un seul pod géré par le ReplicaSet associé.  
> * **envFrom: configMapRef: retail-config** : Injecte les variables de retail-config (note : le frontend ne reçoit pas retail-secrets).  
> * **Service frontend** : Expose le port 5173 (targetPort: 5173\) en ClusterIP (type par défaut).

### **Bloc 2 : Les 6 microservices Spring Boot**

Tous suivent le même modèle Deployment \+ Service, avec un port et une base MongoDB distincts :

| Service | Image locale | Port (containerPort / Service) | Base MongoDB (SPRING\_MONGODB\_URI) | Secrets injectés |
| :---- | :---- | :---- | :---- | :---- |
| catalog-service | retail-catalog-service | 8081 | mongodb://mongodb:27017/catalog?directConnection=true | retail-secrets |
| inventory-service | retail-inventory-service | 8082 | mongodb://mongodb:27017/inventory?directConnection=true | retail-secrets |
| order-service | retail-order-service | 8083 | mongodb://mongodb:27017/orders?directConnection=true | retail-secrets |
| payment-service | retail-payment-service | 8084 | mongodb://mongodb:27017/payments?directConnection=true | retail-secrets |
| notification-service | retail-notification-service | 8085 | mongodb://mongodb:27017/notifications?directConnection=true | retail-secrets |
| analytics-service | retail-analytics-service | 8086 | mongodb://mongodb:27017/analytics?directConnection=true | retail-secrets |

> * **imagePullPolicy: Never** : Indispensable pour les builds locaux Minikube, mais provoque un ErrImageNeverMatch / ImagePullBackOff si l'image n'a pas été chargée dans le démon du nœud.  
> * **env vs envFrom** : SPRING\_MONGODB\_URI est défini explicitement par service (isolation des bases au niveau URI), tandis que retail-config et retail-secrets fournissent les paramètres communs.

## **4\. Rappels théoriques Kubernetes**

> * **Deployment & ReplicaSet** : Le Deployment orchestre les mises à jour et maintient le nombre de réplicas souhaité via un ReplicaSet ; ici replicas: 1 limite la consommation sur Minikube.  
> * **Service ClusterIP** : Fournit une IP virtuelle stable et un équilibrage de charge interne vers les pods sélectionnés par labels.  
> * **imagePullPolicy: Never** : Empêche tout appel réseau au registre ; adapté au lab local, inadapté aux pipelines CI/CD multi-nœuds basés sur des tags immuables.  
> * **Database-per-service** : Séparer les bases (catalog, inventory, orders, payments, notifications, analytics) sur un même cluster MongoDB réduit le couplage logique entre services.

## **5\. Points de vigilance et pièges courants**

> 1. **directConnection=true sur un Replica Set** : Chaque microservice utilise mongodb://mongodb:27017/\<db\>?directConnection=true. Cela force une connexion directe sur l'hôte résolu par le service mongodb (sans découverte complète des membres du Replica Set) ; utile en lab, mais à surveiller en cas de bascule de primaire ou de montée en charge.  
> 2. **Absence de sondes et de limites de ressources** : Aucun resources (requests/limits) ni readinessProbe/livenessProbe n'est défini. Six JVM Spring Boot \+ Vite peuvent saturer la RAM de Minikube et provoquer des OOMKilled ou du trafic envoyé avant la fin du démarrage.  
> 3. **Images locales manquantes** : Avec imagePullPolicy: Never, un oubli de minikube image load ou de build dans le contexte Docker de Minikube bloque immédiatement le déploiement.  
> 4. **Redondance avec retail-config** : retail-config contient déjà MONGO\_HOST, MONGO\_PORT et MONGO\_DB, alors que les Deployment surchargent la connexion via SPRING\_MONGODB\_URI ; vérifiez la priorité de lecture côté Spring Boot pour éviter toute confusion.

### **Commandes kubectl utiles**

`kubectl apply -f k8s/03-services.yaml`  
`kubectl get deployments,pods,svc -n retail`  
`kubectl logs -n retail deployment/order-service --tail=100`  
`kubectl describe pod -n retail -l app=catalog-service`

## **6\. Synthèse / Livrable prêt pour la documentation finale**

### **Chapitre 3 — Déploiement des microservices et du frontend (03-services.yaml)**

Le manifeste 03-services.yaml déploie le frontend React/Vite (frontend, port 5173\) et six microservices Spring Boot (catalog-service, inventory-service, order-service, payment-service, notification-service, analytics-service, ports 8081 à 8086\) sous forme de Deployment (replicas: 1\) et de Service ClusterIP dans le namespace retail. Toutes les images utilisent imagePullPolicy: Never pour un fonctionnement local sur Minikube, consomment retail-config (et retail-secrets pour le backend), et isolent leurs données via SPRING\_MONGODB\_URI (directConnection=true) sur des bases dédiées.  
Tu peux coller le dernier fichier (**retail-service.yaml**) quand tu es prêt.

# **Documentation Technique : retail-service.yaml**

## **1\. Rôle et contextualisation**

Le fichier retail-service.yaml déclare un unique objet Kubernetes de type Service nommé retail-service, exposé en LoadBalancer sur le port TCP 80\.  
Dans l'ensemble des manifests fournis, c'est le fichier le plus atypique et le moins aligné avec la convention du reste du dépôt :

> * **Namespace absent** : Contrairement à 01-base.yaml (namespace: retail), 02-mongodb.yaml, 02b-kafka.yaml et 03-services.yaml, retail-service.yaml ne précise pas de namespace dans metadata ; il sera donc créé dans le namespace default lors d'un kubectl apply \-f.  
> * **Sélecteur orphelin (app: retail)** : Aucun Deployment ou StatefulSet des fichiers précédents ne porte le label app: retail (frontend, catalog-service, inventory-service, order-service, payment-service, notification-service, analytics-service, mongodb, kafka utilisent chacun leur propre label app: \<nom\>).  
> * **Chevauchement d'exposition avec retail-ingress** : L'accès HTTP externe du projet est déjà prévu via ingress-nginx, retail.local et minikube tunnel (01-base.yaml).

## **2\. Schéma explicatif : État réel vs câblage attendu**

flowchart LR  
    subgraph DEFAULT \["Namespace: default (par défaut)"\]  
        LB\["Service: retail-service\\n(type: LoadBalancer, TCP 80 \-\> 80)"\]  
        EP\_EMPTY\["Endpoints: \<aucun\>\\n(selector: app=retail)"\]  
        LB \-.-\>\|"aucun Pod correspondant"\| EP\_EMPTY  
    end

    subgraph RETAIL \["Namespace: retail"\]  
        ING\["Ingress: retail-ingress\\n(retail.local)"\]  
        SVCS\["Services: frontend, catalog,\\ninventory, order, payment,\\nnotification, analytics"\]  
        PODS\["Pods: app=frontend, app=catalog-service, ..."\]  
        ING \--\> SVCS \--\> PODS  
    end

## **3\. Analyse bloc par bloc**

apiVersion: v1  
kind: Service  
metadata:  
  name: retail-service  
spec:  
  type: LoadBalancer  
  selector:  
    app: retail  
  ports:  
    \- protocol: TCP  
      port: 80  
      targetPort: 80

> * **apiVersion: v1 / kind: Service** : Ressource réseau standard de Kubernetes.  
> * **metadata.name: retail-service** : Nom du service (sans namespace, donc ciblant default sauf surcharge CLI).  
> * **spec.type: LoadBalancer** : Demande l'allocation d'une adresse IP externe au fournisseur cloud/plateforme ; sur Minikube, cela s'appuie sur minikube tunnel.  
> * **spec.selector: app: retail** : Filtre les Pods éligibles aux Endpoints.  
> * **spec.ports** : Expose le port 80 (protocol: TCP) et redirige vers targetPort: 80 sur les Pods sélectionnés.

## **4\. Rappels théoriques Kubernetes**

> * **Namespace par défaut** : Quand metadata.namespace est omis dans un manifeste, kubectl utilise le contexte courant (souvent default).  
> * **Service LoadBalancer et Endpoints** : Un Service sans selector peut pointer vers des Endpoints manuels, mais un Service avec selector: app: retail ne crée des Endpoints que si des Pods portent exactement ce label dans le même namespace.  
> * **Ingress vs Service LoadBalancer** : L'Ingress mutualise un point d'entrée HTTP (routage par hôte et chemin), alors qu'un Service LoadBalancer expose un port TCP dédié (souvent utilisé pour le contrôleur d'Ingress lui-même plutôt que dupliqué par application).

## **5\. Points de vigilance et pièges courants**

> 1. **Endpoints vides (\<none\>)** : Avec selector: app: retail, le service n'enverra vers aucun Pod des manifests 02-mongodb.yaml, 02b-kafka.yaml ou 03-services.yaml.  
> 2. **Déploiement hors namespace retail** : Si vous vouliez cibler le projet, il faudrait vérifier le namespace (retail) et la cohérence des labels.  
> 3. **Conflit de port / tunnel sur macOS** : Multiplier les LoadBalancer sur le port 80 avec minikube tunnel complique le diagnostic réseau par rapport à l'Ingress unique.  
> 4. **Port targetPort: 80** : Aucun des conteneurs décrits dans 03-services.yaml n'écoute sur le port 80 (5173 pour le frontend, 8081–8086 pour les microservices).

### **Commandes kubectl utiles**

kubectl apply \-f k8s/retail-service.yaml  
kubectl get svc retail-service \-A  
kubectl get endpoints retail-service \-A  
kubectl describe svc retail-service

## **6\. Synthèse / Livrable prêt pour la documentation finale**

### **Chapitre 4 — Manifeste annexe d'exposition (retail-service.yaml)**

Le fichier retail-service.yaml définit un Service de type LoadBalancer (retail-service, port TCP 80 vers 80\) avec le sélecteur app: retail, sans déclaration explicite de namespace. En l'état des autres manifests (01-base.yaml à 03-services.yaml), il reste découplé du namespace retail, des labels des Pods déployés et des ports applicatifs (5173 et 8081–8086), l'exposition HTTP principale étant assurée par retail-ingress.  
Tous les fichiers k8s/ que tu as fournis ont maintenant leur documentation détaillée. Si tu le souhaites, je peux te proposer de tout compiler dans un **Google Doc sur ton Drive** (ou te fournir une compilation Markdown prête à copier-coller).

# **Documentation Technique : README.md (Guide d'exploitation & Runbook Kubernetes)**

## **1\. Rôle et contextualisation**

Le fichier README.md joue le rôle de **runbook opérationnel** pour déployer, initialiser, peupler et maintenir le cluster Minikube du projet retail. Il relie entre eux les manifests déjà documentés (01-base.yaml, 02-mongodb.yaml, 02b-kafka.yaml, 03-services.yaml) en précisant :

> * Les **prérequis** (images locales, contrôleur Ingress activé, résolution de retail.local).  
> * L'**ordre strict d'application** et les **conditions d'attente** avant d'exposer le parcours *checkout*.  
> * L'**alimentation initiale (seed)** des bases MongoDB Kubernetes (indépendamment de Docker Compose).  
> * La **procédure de rechargement** après modification du ConfigMap retail-config.  
> * Les **limites de sécurité** du laboratoire local (pas d'authentification, pas de TLS, pas de sauvegardes, pas de haute disponibilité).

## **2\. Schéma explicatif : Cycle de vie d'un déploiement complet**

`flowchart TB`  
    `A["Prérequis Minikube\n1. Charger frontend + 6 images retail-*-service\n2. Activer ingress-nginx & résoudre retail.local"] --> B["01-base.yaml\n(Namespace, ConfigMap, Secret, Ingress)"]`  
    `B --> C["02-mongodb.yaml\n(Headless Service, StatefulSet, Job rs0)"]`  
    `B --> D["02b-kafka.yaml\n(Headless Service, StatefulSet KRaft)"]`  
    `C --> E["rollout status statefulset/mongodb"]`  
    `E --> F["wait complete job/mongodb-replica-init (300s)"]`  
    `D --> G["03-services.yaml\n(frontend + 6 microservices)"]`  
    `F --> G`  
    `G --> H["Seed MongoDB (idempotent)\ncatalog + inventory"]`  
    `H --> I["Tests HTTP via http://retail.local\n/api/v1/inventory & /api/v1/products"]`  
    `I --> J["Mise à jour ConfigMap ?\nrollout restart des 7 Deployments"]`

## **3\. Analyse bloc par bloc**

### **Bloc 1 : Prérequis et périmètre du lab**

> * **Images locales (imagePullPolicy: Never)** : Il faut construire ou charger le frontend et les six images retail-\*-service dans Minikube avant d'appliquer les manifests.  
> * **Ingress & DNS** : Le contrôleur d'Ingress doit être activé et retail.local doit résoudre vers lui.  
> * **Rappel de sécurité** : Un seul membre MongoDB replica set sans authentification, un seul broker Kafka non persistant, sans TLS, sans sauvegardes ni haute disponibilité — strictement réservé à un lab local.

### **Bloc 2 : Contraintes de migration et persistance MongoDB**

> * MongoDB conserve son PVC existant (mongodb-data-mongodb-0).  
> * Démarrer MongoDB avec \--replSet rs0 modifie la configuration serveur, et le Job d'initialisation ne **reconfigure pas** un replica set déjà initialisé.  
> * Ce déploiement attend soit un MongoDB standalone sans authentification, soit un rs0 existant dont le membre est mongodb-0.mongodb.retail.svc.cluster.local:27017.

### **Bloc 3 : Séquence ordonnée de déploiement**

`kubectl apply -f k8s/01-base.yaml`  
`kubectl apply -f k8s/02-mongodb.yaml`  
`kubectl apply -f k8s/02b-kafka.yaml`  
`kubectl -n retail rollout status statefulset/mongodb`  
`kubectl -n retail wait --for=condition=complete job/mongodb-replica-init --timeout=300s`  
`kubectl apply -f k8s/03-services.yaml`

> * Remarque importante : **retail-service.yaml n'est pas inclus** dans la séquence officielle, confirmant son statut de fichier annexe non utilisé par le déploiement principal via retail-ingress.  
> * wait \--for=condition=complete job/mongodb-replica-init \--timeout=300s aligne le timeout client sur activeDeadlineSeconds: 300 du Job.

### **Bloc 4 : Peuplement des données de démonstration (*Seeding*)**

`kubectl -n retail exec -i mongodb-0 -- mongosh --quiet catalog < backend/catalog-service/seed-products.js`  
`kubectl -n retail exec -i mongodb-0 -- mongosh --quiet catalog < backend/inventory-service/seed-stock.js`

> * Le volume MongoDB Kubernetes est **séparé** de celui de Docker Compose.  
> * Les scripts sont **répétables** (les champs produits et stocks existants ne sont pas écrasés).  
> * **Règle métier critique** : Chaque produit du catalogue doit avoir un enregistrement d'inventaire correspondant, sinon l'API catalog-service échoue en mode *fail-closed*.  
> * **Détail technique notable** : La deuxième commande exécute seed-stock.js dans la base catalog (mongosh \--quiet catalog), alors que inventory-service utilise SPRING\_MONGODB\_URI pointant vers /inventory dans 03-services.yaml. Si seed-stock.js ne sélectionne pas explicitement la base cible (db.getSiblingDB(...)), il s'agit d'un point à vérifier lors des tests.

### **Bloc 5 : Rechargement du ConfigMap et vérification**

`kubectl -n retail rollout restart deployment/frontend deployment/catalog-service deployment/inventory-service deployment/order-service deployment/payment-service deployment/notification-service deployment/analytics-service`  
`kubectl -n retail rollout status deployment/catalog-service`  
`kubectl -n retail rollout status deployment/inventory-service`  
`curl -fsS http://retail.local/api/v1/inventory`  
`curl -fsS http://retail.local/api/v1/products`

> * Les variables d'environnement injectées depuis un ConfigMap (envFrom) ne sont **pas rechargées à chaud** dans les Pods existants : un rollout restart est obligatoire après toute modification de retail-config.  
> * Le storefront interroge régulièrement (*polling*) l'état des commandes. Les réservations nécessitent à la fois le **replica set MongoDB** et **Kafka** ; une réponse HTTP 200 sur /api/v1/products ne suffit donc pas à valider le flux *checkout*.

## **4\. Rappels théoriques Kubernetes**

> * **kubectl rollout status** : Surveille la convergence d'un Deployment ou d'un StatefulSet jusqu'à ce que la révision courante soit prête.  
> * **kubectl wait \--for=condition=complete** : Bloque l'exécution d'un script jusqu'à la réussite d'une ressource ponctuelle comme un Job.  
> * **kubectl rollout restart** : Met à jour une annotation sur le template de pod d'un Deployment, déclenchant un renouvellement propre des pods pour relire ConfigMap et Secret.

## **5\. Points de vigilance et pièges courants**

> 1. **Incohérence potentielle sur le seed d'inventaire** : Vérifiez que backend/inventory-service/seed-stock.js cible bien la base inventory (et non catalog).  
> 2. **Job déjà complété** : Réappliquer 02-mongodb.yaml ne relance pas mongodb-replica-init s'il est déjà Complete ; la configuration du replica set persiste sur le PVC.  
> 3. **Diagnostic du checkout** : Ne vous arrêtez pas aux tests curl sur /api/v1/products et /api/v1/inventory — vérifiez aussi rs.status() et les logs Kafka pour valider les réservations.  
> 4. **Exposition réseau** : Ne jamais exposer ce cluster de laboratoire sans authentification ni TLS sur un réseau non fiable.

## **6\. Synthèse / Livrable prêt pour la documentation finale**

### **Chapitre 5 — Guide d'exploitation et runbook Kubernetes (README.md)**

Le README.md formalise la séquence de déploiement sur Minikube (01-base.yaml → 02-mongodb.yaml → 02b-kafka.yaml → attente du StatefulSet et du Job mongodb-replica-init → 03-services.yaml), à l'exclusion de retail-service.yaml. Il documente l'exécution des scripts de seed idempotents (seed-products.js et seed-stock.js), la nécessité d'un rollout restart des sept Deployment après toute modification de retail-config, les tests de fumée curl via \[http\://retail.local\](http\://retail.local), ainsi que les prérequis et limites de sécurité du laboratoire local.  
Si tu veux, je peux maintenant **compiler l'ensemble de cette documentation** (les 6 chapitres : 01-base.yaml, 02-mongodb.yaml, 02b-kafka.yaml, 03-services.yaml, retail-service.yaml et README.md) dans un **Google Doc** propre sur ton Drive. Dis-moi simplement si tu veux que je le crée \!