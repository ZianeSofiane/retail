package com.shop.order.config;

import com.shop.order.model.OrderDocument;
import com.shop.order.service.OrderService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class OrderEventDispatcher {
    private static final Logger log = LoggerFactory.getLogger(OrderEventDispatcher.class);
    private final MongoTemplate mongo;
    private final OrderService orders;

    public OrderEventDispatcher(MongoTemplate mongo, OrderService orders) {
        this.mongo = mongo;
        this.orders = orders;
    }

    @Scheduled(fixedDelay = 2000)
    public void publish() {
        var pending = mongo.find(Query.query(Criteria.where("eventPublished").is(false)).limit(100),
                OrderDocument.class);
        for (OrderDocument order : pending) {
            try {
                orders.publishPendingOrder(order);
            } catch (RuntimeException ex) {
                log.error("[orderId={}] [ORDER] Order event publication failed; will retry", order.id(), ex);
            }
        }
    }
}
