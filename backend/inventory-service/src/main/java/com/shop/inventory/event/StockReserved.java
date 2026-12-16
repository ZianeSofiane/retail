package com.shop.inventory.event;

import java.time.Instant;
import java.util.List;

public record StockReserved(
        String eventId,
        String orderId,
        String customerId,
        List<OrderItem> items,
        Instant reservedAt
) {}