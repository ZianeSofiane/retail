package com.shop.order.producer;

import java.util.concurrent.CompletableFuture;

import com.shop.order.event.OrderCreated;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class OrderProducer {
    private final KafkaTemplate<String, OrderCreated> kafkaTemplate;

    @Value("${app.kafka.topics.orders-events}")
    private String ordersEventsTopic;

    public CompletableFuture<SendResult<String, OrderCreated>> publishOrderCreated(
            OrderCreated event
    ) {
        log.info("[orderId={}] [ORDER] Publishing OrderCreated to topic={}", event.orderId(), ordersEventsTopic);

        return kafkaTemplate.send(ordersEventsTopic, event.orderId(), event)
                .whenComplete((result, ex) -> {
                    if (ex != null) {
                        log.error("[orderId={}] [ORDER] Failed to publish OrderCreated", event.orderId(), ex);
                        return;
                    }
                    var metadata = result.getRecordMetadata();
                    log.info(
                            "[orderId={}] [ORDER] Published OrderCreated topic={} partition={} offset={}",
                            event.orderId(),
                            metadata.topic(),
                            metadata.partition(),
                            metadata.offset()
                    );
                });
    }
}
