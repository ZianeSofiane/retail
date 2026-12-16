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
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Slf4j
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

    public OrderDocument getOrderById(String id) {
        return orderRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Commande introuvable : " + id
                ));
    }

    public void markStockReserved(String orderId) {
        orderRepository.findById(orderId).ifPresent(order -> {
            orderRepository.save(order.withStatus("STOCK_RESERVED"));
            log.info("Commande [orderId={}] passée au statut STOCK_RESERVED", orderId);
        });
    }

    public void markStockRejected(String orderId, String reason) {
        orderRepository.findById(orderId).ifPresent(order -> {
            orderRepository.save(order.withStatus("CANCELLED"));
            log.warn("Commande [orderId={}] annulée (stock refusé: {})", orderId, reason);
        });
    }

    public void markPaid(String orderId, String paymentId) {
        orderRepository.findById(orderId).ifPresent(order -> {
            orderRepository.save(order.withStatus("PAID"));
            log.info("Commande [orderId={}] passée au statut PAID [paymentId={}]", orderId, paymentId);
        });
    }

    public void markPaymentFailed(String orderId, String reason) {
        orderRepository.findById(orderId).ifPresent(order -> {
            orderRepository.save(order.withStatus("PAYMENT_FAILED"));
            log.warn("Commande [orderId={}] en échec paiement: {}", orderId, reason);
        });
    }

}