package com.shop.inventory.consumer;

import com.shop.inventory.event.OrderCreated;
import com.shop.inventory.service.InventoryService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderCreatedConsumer {

    private final InventoryService inventoryService;

    @KafkaListener(
            topics = "${app.kafka.topics.orders-events}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onOrderCreated(
            @Payload OrderCreated event,
            @Header(KafkaHeaders.RECEIVED_PARTITION) int partition,
            @Header(KafkaHeaders.OFFSET) long offset
    ) {
        log.info(
                "OrderCreated reçu par inventory-service [orderId={}, partition={}, offset={}]",
                event.orderId(),
                partition,
                offset
        );
        inventoryService.processOrderCreated(event);
    }
}