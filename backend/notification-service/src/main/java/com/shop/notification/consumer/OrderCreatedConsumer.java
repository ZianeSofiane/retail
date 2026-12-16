package com.shop.notification.consumer;

import com.shop.notification.event.OrderCreated;
import com.shop.notification.service.NotificationService;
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

    private final NotificationService notificationService;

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
                "Événement OrderCreated reçu [orderId={}, partition={}, offset={}]",
                event.orderId(),
                partition,
                offset
        );
        notificationService.sendOrderCreatedNotification(event);
    }
}

