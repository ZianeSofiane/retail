package com.shop.catalog.dto;

import java.math.BigDecimal;
import java.util.Map;

public record ProductResponse(
        String id,
        String name,
        String category,
        BigDecimal price,
        int stock,
        String image,
        int sortOrder,
        Map<String, Object> attributes
) {}
