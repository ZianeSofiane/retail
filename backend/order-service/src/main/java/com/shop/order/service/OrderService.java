package com.shop.order.service;

import com.shop.order.dto.CreateOrderRequest;
import com.shop.order.event.OrderCreated;
import com.shop.order.event.OrderItem;
import com.shop.order.model.OrderDocument;
import com.shop.order.model.OrderDocument.OrderItemDocument;
import com.shop.order.producer.OrderProducer;
import com.shop.order.repository.OrderRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class OrderService {

    private static final String DEFAULT_CURRENCY = "EUR";
    private static final String INITIAL_STATUS = "CREATED";

    private final OrderRepository orderRepository;
    private final OrderProducer orderProducer;

    public OrderDocument createOrder(CreateOrderRequest request) {
        List<OrderItemDocument> itemDocs = request.items().stream()
                .map(item -> new OrderItemDocument(
                        item.productId(),
                        item.productName(),
                        item.quantity(),
                        item.unitPrice()
                ))
                .toList();

        BigDecimal totalAmount = itemDocs.stream()
                .map(item -> item.unitPrice().multiply(BigDecimal.valueOf(item.quantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        OrderDocument savedOrder = orderRepository.save(new OrderDocument(
                null,
                request.customerId(),
                itemDocs,
                totalAmount,
                DEFAULT_CURRENCY,
                INITIAL_STATUS,
                Instant.now()
        ));

        List<OrderItem> eventItems = savedOrder.items().stream()
                .map(item -> new OrderItem(
                        item.productId(),
                        item.productName(),
                        item.quantity(),
                        item.unitPrice()
                ))
                .toList();

        OrderCreated event = new OrderCreated(
                UUID.randomUUID().toString(),
                savedOrder.id(),
                savedOrder.customerId(),
                eventItems,
                savedOrder.totalAmount(),
                savedOrder.currency(),
                savedOrder.status(),
                savedOrder.createdAt()
        );

        orderProducer.publishOrderCreated(event);

        return savedOrder;
    }
}