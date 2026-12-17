package com.shop.order.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "orders")
public record OrderDocument(
        @Id String id,
        String customerId,
        List<OrderItemDocument> items,
        BigDecimal totalAmount,
        String currency,
        String status,
        Instant createdAt,
        boolean eventPublished
) {

    public OrderDocument withStatus(String newStatus) {
        return new OrderDocument(
                this.id,
                this.customerId,
                this.items,
                this.totalAmount,
                this.currency,
                newStatus,
                this.createdAt,
                this.eventPublished
        );
    }

    public record OrderItemDocument(
            String productId,
            String productName,
            int quantity,
            BigDecimal unitPrice
    ) {}
}
