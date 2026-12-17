package com.shop.inventory.producer;

import com.shop.inventory.event.StockRejected;
import com.shop.inventory.event.StockReserved;
import java.util.concurrent.CompletableFuture;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.kafka.support.SendResult;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class InventoryProducer {

    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${app.kafka.topics.inventory-events}")
    private String inventoryEventsTopic;

    public CompletableFuture<SendResult<String, Object>> publishStockReserved(StockReserved event) {
        return send(event.orderId(), "StockReserved", event);
    }

    public CompletableFuture<SendResult<String, Object>> publishStockRejected(StockRejected event) {
        return send(event.orderId(), "StockRejected", event);
    }

    private CompletableFuture<SendResult<String, Object>> send(
            String orderId,
            String eventType,
            Object payload
    ) {
        var message = MessageBuilder.withPayload(payload)
                .setHeader(KafkaHeaders.TOPIC, inventoryEventsTopic)
                .setHeader(KafkaHeaders.KEY, orderId)
                .setHeader("eventType", eventType)
                .build();

        return kafkaTemplate.send(message)
                .whenComplete((result, ex) -> {
                    if (ex != null) {
                        log.error("[orderId={}] [INVENTORY] Failed to publish {}", orderId, eventType, ex);
                        return;
                    }
                    var meta = result.getRecordMetadata();
                    log.info(
                            "[orderId={}] [INVENTORY] Published {} topic={} partition={} offset={}",
                            orderId,
                            eventType,
                            meta.topic(),
                            meta.partition(),
                            meta.offset()
                    );
                });
    }
}
