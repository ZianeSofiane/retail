package com.shop.order.event;

import java.time.Instant;

public record StockReserved(
        String eventId,
        String orderId,
        String customerId,
        Instant reservedAt
) {}
