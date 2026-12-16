package com.shop.payment.event;

import java.math.BigDecimal;
import java.time.Instant;

public record PaymentCompleted(
        String eventId,
        String orderId,
        String paymentId,
        String customerId,
        BigDecimal amount,
        String currency,
        Instant paidAt
) {}
