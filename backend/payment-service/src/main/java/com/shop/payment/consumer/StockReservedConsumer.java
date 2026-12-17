package com.shop.payment.consumer;

import com.shop.payment.event.StockReserved;
import com.shop.payment.service.PaymentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.messaging.handler.annotation.Header;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Slf4j
@Component
@RequiredArgsConstructor
public class StockReservedConsumer {

    private final PaymentService paymentService;
    private final JsonMapper jsonMapper = JsonMapper.builder().build();

    @KafkaListener(
            topics = "${app.kafka.topics.inventory-events}",
            groupId = "${spring.kafka.consumer.group-id}"
    )
    public void onStockReserved(
            @Payload JsonNode payload,
            @Header(KafkaHeaders.RECEIVED_PARTITION) int partition,
            @Header(KafkaHeaders.OFFSET) long offset
    ) {
        if (!payload.hasNonNull("reservedAt")) {
            if (!payload.hasNonNull("reason")) {
                log.warn("[orderId={}] [PAYMENT] Unrecognized inventory event, payment ignored: {}",
                        payload.path("orderId").asString("unknown"), payload);
            } else {
                log.info("[orderId={}] [PAYMENT] Received StockRejected; payment not created",
                        payload.path("orderId").asString("unknown"));
            }
            return;
        }
        StockReserved event = jsonMapper.treeToValue(payload, StockReserved.class);
        log.info(
                "[orderId={}] [PAYMENT] Received StockReserved partition={} offset={}",
                event.orderId(),
                partition,
                offset
        );
        paymentService.processStockReserved(event);
    }
}
