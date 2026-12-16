package com.shop.order.event;

import java.time.Instant;

public record StockRejected(
        String eventId,
        String orderId,
        String customerId,
        String reason,
        Instant rejectedAt
) {}
