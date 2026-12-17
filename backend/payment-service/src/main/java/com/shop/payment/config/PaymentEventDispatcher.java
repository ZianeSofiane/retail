package com.shop.payment.config;

import com.shop.payment.model.PaymentDocument;
import com.shop.payment.service.PaymentService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class PaymentEventDispatcher {
    private static final Logger log = LoggerFactory.getLogger(PaymentEventDispatcher.class);
    private final MongoTemplate mongo;
    private final PaymentService payments;

    public PaymentEventDispatcher(MongoTemplate mongo, PaymentService payments) {
        this.mongo = mongo;
        this.payments = payments;
    }

    @Scheduled(fixedDelay = 2000)
    public void publish() {
        var query = Query.query(Criteria.where("eventPublished").is(false)
                .and("status").in("COMPLETED", "FAILED")).limit(100);
        for (PaymentDocument payment : mongo.find(query, PaymentDocument.class)) {
            try {
                payments.publishOutcome(payment);
            } catch (RuntimeException ex) {
                log.error("[orderId={}] [PAYMENT] Payment event publication failed; will retry", payment.orderId(), ex);
            }
        }
    }
}
