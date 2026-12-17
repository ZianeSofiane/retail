package com.shop.catalog.dto;

import java.math.BigDecimal;
import java.util.Map;

public record ProductResponse(
        String _id,
        String slug,
        String name,
        String description,
        String category,
        BigDecimal price,
        Map<String, Object> pricing,
        int stock,
        String image,
        Map<String, Object> media,
        Map<String, Object> translations,
        int sortOrder,
        Map<String, Object> attributes
) {}
