package com.shop.notification.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record OrderCreated(
        String eventId,
        String orderId,
        String customerId,
        List<OrderItem> items,
        BigDecimal totalAmount,
        String currency,
        String status,
        Instant createdAt
) {}

