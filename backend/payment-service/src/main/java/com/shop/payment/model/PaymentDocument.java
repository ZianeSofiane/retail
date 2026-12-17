package com.shop.payment.model;

import java.math.BigDecimal;
import java.time.Instant;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("payments")
public record PaymentDocument(
        @Id String orderId,
        String customerId,
        BigDecimal amount,
        String currency,
        String status,
        String eventId,
        Instant decidedAt,
        boolean eventPublished
) {}
