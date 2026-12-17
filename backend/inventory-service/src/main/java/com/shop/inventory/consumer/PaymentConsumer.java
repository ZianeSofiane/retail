package com.shop.inventory.consumer;

import com.shop.inventory.service.InventoryService;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

@Component
public class PaymentConsumer {
    private final InventoryService inventory;

    public PaymentConsumer(InventoryService inventory) {
        this.inventory = inventory;
    }

    @KafkaListener(topics = "${app.kafka.topics.payment-events}", groupId = "${spring.kafka.consumer.group-id}",
            properties = {"spring.json.value.default.type=tools.jackson.databind.JsonNode"})
    public void onPayment(JsonNode payload) {
        if (!payload.hasNonNull("orderId")) throw new IllegalArgumentException("Payment event missing orderId");
        if (payload.hasNonNull("paidAt")) {
            inventory.finishPayment(payload.get("orderId").asString(), true);
        } else if (payload.hasNonNull("failedAt")) {
            inventory.finishPayment(payload.get("orderId").asString(), false);
        } else {
            throw new IllegalArgumentException("Unknown payment event: " + payload);
        }
    }
}
