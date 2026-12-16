package com.shop.payment.event;

import java.math.BigDecimal;
import java.time.Instant;

public record PaymentFailed(
        String eventId,
        String orderId,
        String customerId,
        BigDecimal amount,
        String reason,
        Instant failedAt
) {}
