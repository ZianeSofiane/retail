package com.shop.order.dto;

import java.util.List;

public record CreateOrderRequest(
        String customerId,
        List<OrderItemRequest> items
) {}

