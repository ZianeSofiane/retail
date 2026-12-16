package com.shop.order.controller;

import com.shop.order.dto.CreateOrderRequest;
import com.shop.order.model.OrderDocument;
import com.shop.order.repository.OrderRepository;
import com.shop.order.service.OrderService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;
    private final OrderRepository orderRepository;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderDocument createOrder(@RequestBody CreateOrderRequest request) {
        return orderService.createOrder(request);
    }

    @GetMapping("/{id}")
    public OrderDocument getOrderById(@PathVariable String id) {
        return orderService.getOrderById(id);
    }

}