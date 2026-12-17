package com.shop.catalog.dto;

import java.math.BigDecimal;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("products")
public record Product(
        @Id String id,
        String name,
        String category,
        BigDecimal price,
        String image,
        int sortOrder
) {
}
