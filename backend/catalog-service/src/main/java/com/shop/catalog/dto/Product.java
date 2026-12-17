package com.shop.catalog.dto;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("products")
public record Product(
        @Id String id,
        String slug,
        String name,
        String description,
        String category,
        BigDecimal price,
        Map<String, Object> pricing,
        String image,
        Map<String, Object> media,
        Map<String, Object> translations,
        int sortOrder,
        Map<String, Object> attributes
) {
}
