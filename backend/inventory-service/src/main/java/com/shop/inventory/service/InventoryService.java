package com.shop.inventory.service;

import com.shop.inventory.event.OrderCreated;
import com.shop.inventory.event.OrderItem;
import com.shop.inventory.event.StockRejected;
import com.shop.inventory.event.StockReserved;
import com.shop.inventory.producer.InventoryProducer;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class InventoryService {

    private final InventoryProducer inventoryProducer;

    // Stock initial simulé en mémoire (à remplacer par une base dédiée quand tu voudras persister)
    private final Map<String, Integer> stockByProduct = new ConcurrentHashMap<>(Map.of(
            "prod-bague-nymphea", 20
    ));
    private final int defaultStock = 50;

    public void processOrderCreated(OrderCreated event) {
        if (event.items() == null || event.items().isEmpty()) {
            publishRejected(event, "Aucun article dans la commande");
            return;
        }

        for (OrderItem item : event.items()) {
            if (item.quantity() <= 0) {
                publishRejected(event, "Quantité invalide pour " + item.productId());
                return;
            }
            int available = stockByProduct.getOrDefault(item.productId(), defaultStock);
            if (available < item.quantity()) {
                publishRejected(
                        event,
                        "Stock insuffisant pour " + item.productId()
                                + " (disponible=" + available + ", demandé=" + item.quantity() + ")"
                );
                return;
            }
        }

        // Décrémentation atomique simple sur les produits vérifiés
        for (OrderItem item : event.items()) {
            stockByProduct.compute(item.productId(), (k, v) -> {
                int current = (v == null) ? defaultStock : v;
                return current - item.quantity();
            });
        }

        StockReserved reserved = new StockReserved(
                UUID.randomUUID().toString(),
                event.orderId(),
                event.customerId(),
                event.items(),
                Instant.now()
        );
        log.info("Stock réservé [orderId={}, eventId={}]", reserved.orderId(), reserved.eventId());
        inventoryProducer.publishStockReserved(reserved);
    }

    private void publishRejected(OrderCreated event, String reason) {
        StockRejected rejected = new StockRejected(
                UUID.randomUUID().toString(),
                event.orderId(),
                event.customerId(),
                event.items(),
                reason,
                Instant.now()
        );
        log.warn("Stock refusé [orderId={}, reason={}]", rejected.orderId(), reason);
        inventoryProducer.publishStockRejected(rejected);
    }
}
