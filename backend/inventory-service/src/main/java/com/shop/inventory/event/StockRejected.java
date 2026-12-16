package com.shop.inventory.event;

import java.time.Instant;
import java.util.List;

public record StockRejected(
        String eventId,
        String orderId,
        String customerId,
        List<OrderItem> items,
        String reason,
        Instant rejectedAt
) {}
