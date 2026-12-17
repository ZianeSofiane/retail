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
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.web.server.ResponseStatusException;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrderService {

    private static final String DEFAULT_CURRENCY = "EUR";
    private static final String INITIAL_STATUS = "CREATED";

    private final OrderRepository orderRepository;
    private final OrderProducer orderProducer;
    private final MongoTemplate mongo;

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
                Instant.now(),
                false
        ));

        log.info("[orderId={}] [ORDER] Order state changed to CREATED", savedOrder.id());
        return savedOrder;
    }

    public void publishPendingOrder(OrderDocument savedOrder) {
        List<OrderItem> eventItems = savedOrder.items().stream()
                .map(item -> new OrderItem(
                        item.productId(),
                        item.productName(),
                        item.quantity(),
                        item.unitPrice()
                ))
                .toList();

        OrderCreated event = new OrderCreated(
                savedOrder.id(),
                savedOrder.id(),
                savedOrder.customerId(),
                eventItems,
                savedOrder.totalAmount(),
                savedOrder.currency(),
                INITIAL_STATUS,
                savedOrder.createdAt()
        );

        orderProducer.publishOrderCreated(event).join();
        mongo.updateFirst(Query.query(Criteria.where("_id").is(savedOrder.id())),
                new Update().set("eventPublished", true), OrderDocument.class);
    }

    public OrderDocument getOrderById(String id) {
        return orderRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Commande introuvable : " + id
                ));
    }

    public void markStockReserved(String orderId) {
        transition(orderId, "STOCK_RESERVED", "CREATED");
    }

    public void markStockRejected(String orderId, String reason) {
        transition(orderId, "CANCELLED", "CREATED");
    }

    public void markPaid(String orderId, String paymentId) {
        transition(orderId, "PAID", "CREATED", "STOCK_RESERVED");
    }

    public void markPaymentFailed(String orderId, String reason) {
        transition(orderId, "PAYMENT_FAILED", "CREATED", "STOCK_RESERVED");
    }

    private void transition(String orderId, String target, String... from) {
        var result = mongo.updateFirst(Query.query(Criteria.where("_id").is(orderId).and("status").in((Object[]) from)),
                new Update().set("status", target), OrderDocument.class);
        if (result.getModifiedCount() > 0) {
            log.info("[orderId={}] [ORDER] Order state changed to {}", orderId, target);
        } else {
            log.info("[orderId={}] [ORDER] Order state unchanged; transition to {} not applied", orderId, target);
        }
    }
}