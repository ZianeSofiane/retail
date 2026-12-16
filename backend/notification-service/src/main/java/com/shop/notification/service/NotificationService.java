package com.shop.notification.service;

import com.shop.notification.event.OrderCreated;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
public class NotificationService {

    public void sendOrderCreatedNotification(OrderCreated event) {
        log.info(
                "Notification envoyée [eventId={}, orderId={}, customerId={}, total={} {}, articles={}]",
                event.eventId(),
                event.orderId(),
                event.customerId(),
                event.totalAmount(),
                event.currency(),
                event.items() != null ? event.items().size() : 0
        );
    }
}

