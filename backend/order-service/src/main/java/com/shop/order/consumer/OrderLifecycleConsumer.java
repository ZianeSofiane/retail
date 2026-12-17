package com.shop.order.consumer;

import com.shop.order.event.PaymentCompleted;
import com.shop.order.event.PaymentFailed;
import com.shop.order.event.StockRejected;
import com.shop.order.event.StockReserved;
import com.shop.order.service.OrderService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderLifecycleConsumer {

    private final OrderService orderService;
    private final JsonMapper jsonMapper = JsonMapper.builder().build();

    @KafkaListener(
            topics = "${app.kafka.topics.inventory-events}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onInventoryEvent(JsonNode payload) {
        if (payload.hasNonNull("reservedAt")) {
            StockReserved event = jsonMapper.treeToValue(payload, StockReserved.class);
            log.info("[orderId={}] [ORDER] Received StockReserved", event.orderId());
            orderService.markStockReserved(event.orderId());
        } else if (payload.hasNonNull("reason")) {
            StockRejected event = jsonMapper.treeToValue(payload, StockRejected.class);
            log.info("[orderId={}] [ORDER] Received StockRejected", event.orderId());
            orderService.markStockRejected(event.orderId(), event.reason());
        } else {
            log.warn("[orderId={}] [ORDER] Unrecognized inventory event: {}", payload.path("orderId").asString("unknown"), payload);
        }
    }

    @KafkaListener(
            topics = "${app.kafka.topics.payment-events}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onPaymentEvent(JsonNode payload) {
        if (payload.hasNonNull("paymentId")) {
            PaymentCompleted event = jsonMapper.treeToValue(payload, PaymentCompleted.class);
            log.info("[orderId={}] [ORDER] Received PaymentCompleted", event.orderId());
            orderService.markPaid(event.orderId(), event.paymentId());
        } else if (payload.hasNonNull("reason")) {
            PaymentFailed event = jsonMapper.treeToValue(payload, PaymentFailed.class);
            log.info("[orderId={}] [ORDER] Received PaymentFailed", event.orderId());
            orderService.markPaymentFailed(event.orderId(), event.reason());
        } else {
            log.warn("[orderId={}] [ORDER] Unrecognized payment event: {}", payload.path("orderId").asString("unknown"), payload);
        }
    }
}
