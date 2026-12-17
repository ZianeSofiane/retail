package com.shop.payment.service;

import com.shop.payment.event.PaymentCompleted;
import com.shop.payment.event.PaymentFailed;
import com.shop.payment.event.StockReserved;
import com.shop.payment.model.PaymentDocument;
import com.shop.payment.producer.PaymentProducer;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {
    private final MongoTemplate mongo;
    private final PaymentProducer paymentProducer;

    public void processStockReserved(StockReserved event) {
        BigDecimal amount = event.items().stream()
                .map(item -> item.unitPrice().multiply(BigDecimal.valueOf(item.quantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        Update insert = new Update()
                .setOnInsert("customerId", event.customerId())
                .setOnInsert("amount", amount)
                .setOnInsert("currency", "EUR")
                .setOnInsert("status", "PENDING")
                .setOnInsert("eventPublished", false);
        var result = mongo.upsert(Query.query(Criteria.where("_id").is(event.orderId())), insert, PaymentDocument.class);
        if (result.getUpsertedId() != null) {
            log.info("[orderId={}] [PAYMENT] Payment state changed to PENDING", event.orderId());
        }
    }

    public PaymentDocument decide(String orderId, String status) {
        var update = new Update().set("status", status)
                .set("eventId", UUID.randomUUID().toString())
                .set("decidedAt", Instant.now())
                .set("eventPublished", false);
        Criteria criteria = Criteria.where("_id").is(orderId).and("status").is("PENDING");
        if ("COMPLETED".equals(status)) criteria.and("amount").gt(BigDecimal.ZERO);
        PaymentDocument payment = mongo.findAndModify(
                Query.query(criteria),
                update, FindAndModifyOptions.options().returnNew(true), PaymentDocument.class);
        if (payment != null) {
            log.info("[orderId={}] [PAYMENT] Payment state changed to {}", orderId, status);
            return payment;
        }
        payment = mongo.findById(orderId, PaymentDocument.class);
        if (payment == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Paiement pas encore disponible");
        if ("PENDING".equals(payment.status()) && "COMPLETED".equals(status) && payment.amount().signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Montant invalide : annulez le paiement");
        }
        if (!status.equals(payment.status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Paiement déjà traité : " + payment.status());
        }
        return payment;
    }

    public void publishOutcome(PaymentDocument payment) {
        if ("COMPLETED".equals(payment.status())) {
            paymentProducer.publishPaymentCompleted(new PaymentCompleted(
                    payment.eventId(), payment.orderId(), "pay-" + payment.orderId(), payment.customerId(),
                    payment.amount(), payment.currency(), payment.decidedAt())).join();
        } else if ("FAILED".equals(payment.status())) {
            paymentProducer.publishPaymentFailed(new PaymentFailed(
                    payment.eventId(), payment.orderId(), payment.customerId(), payment.amount(),
                    "Paiement refusé ou annulé", payment.decidedAt())).join();
        } else {
            throw new IllegalStateException("Unknown payment outcome: " + payment.status());
        }
        mongo.updateFirst(Query.query(Criteria.where("_id").is(payment.orderId())
                        .and("eventId").is(payment.eventId())),
                new Update().set("eventPublished", true), PaymentDocument.class);
    }
}
