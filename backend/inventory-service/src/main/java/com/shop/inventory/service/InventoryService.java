package com.shop.inventory.service;

import com.mongodb.MongoException;
import com.shop.inventory.event.OrderCreated;
import com.shop.inventory.event.OrderItem;
import com.shop.inventory.event.StockRejected;
import com.shop.inventory.event.StockReserved;
import com.shop.inventory.producer.InventoryProducer;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@Slf4j
public class InventoryService {
    private final MongoTemplate mongo;
    private final TransactionTemplate transactions;
    private final InventoryProducer producer;

    public InventoryService(MongoTemplate mongo, TransactionTemplate transactions, InventoryProducer producer) {
        this.mongo = mongo;
        this.transactions = transactions;
        this.producer = producer;
    }

    @Document("stock")
    public record Stock(@Id String id, int available, int onHand) {}

    @Document("reservations")
    public record Reservation(@Id String orderId, String eventId, String customerId,
                              List<OrderItem> items, Map<String, Integer> quantities,
                              String state, String reason, Instant createdAt) {}

    public List<Stock> availableStock() {
        return mongo.findAll(Stock.class);
    }

    public void processOrderCreated(OrderCreated event) {
        Reservation reservation = inTransaction(() -> reserve(event));
        log.info("[orderId={}] [INVENTORY] Reservation state is {}", event.orderId(), reservation.state());
        if ("RESERVED".equals(reservation.state())) {
            producer.publishStockReserved(new StockReserved(reservation.eventId(), reservation.orderId(),
                    reservation.customerId(), reservation.items(), reservation.createdAt())).join();
        } else if ("REJECTED".equals(reservation.state())) {
            producer.publishStockRejected(new StockRejected(reservation.eventId(), reservation.orderId(),
                    reservation.customerId(), reservation.items(), reservation.reason(), reservation.createdAt())).join();
        }
    }

    private Reservation reserve(OrderCreated event) {
        Reservation existing = mongo.findById(event.orderId(), Reservation.class);
        if (existing != null) return existing;
        Map<String, Integer> quantities = new LinkedHashMap<>();
        String reason = null;
        if (event.items() == null || event.items().isEmpty()) {
            reason = "Aucun article dans la commande";
        } else {
            for (OrderItem item : event.items()) {
                if (item.productId() == null || item.productId().isBlank() || item.quantity() <= 0) {
                    reason = "Article ou quantité invalide";
                    break;
                }
                try {
                    quantities.merge(item.productId(), item.quantity(), Math::addExact);
                } catch (ArithmeticException ex) {
                    reason = "Quantité trop grande";
                    break;
                }
            }
        }
        if (reason == null) {
            for (var entry : quantities.entrySet()) {
                Stock stock = mongo.findById(entry.getKey(), Stock.class);
                if (stock == null || stock.available() < entry.getValue()) {
                    reason = "Stock insuffisant pour " + entry.getKey();
                    break;
                }
            }
        }
        if (reason == null) {
            for (var entry : quantities.entrySet()) {
                var result = mongo.updateFirst(Query.query(Criteria.where("_id").is(entry.getKey())
                                .and("available").gte(entry.getValue())),
                        new Update().inc("available", -entry.getValue()), Stock.class);
                if (result.getModifiedCount() != 1) {
                    throw new IllegalStateException("Stock changed during reservation");
                }
            }
        }
        Reservation reservation = new Reservation(event.orderId(), UUID.randomUUID().toString(),
                event.customerId(), event.items(), quantities, reason == null ? "RESERVED" : "REJECTED",
                reason, Instant.now());
        mongo.insert(reservation);
        return reservation;
    }

    public void finishPayment(String orderId, boolean paid) {
        boolean changed = inTransaction(() -> {
            Reservation reservation = mongo.findById(orderId, Reservation.class);
            if (reservation == null) {
                throw new IllegalStateException("Payment received without reservation: " + orderId);
            }
            if (!"RESERVED".equals(reservation.state())) {
                String expected = paid ? "CONFIRMED" : "RELEASED";
                if (!expected.equals(reservation.state())) {
                    throw new IllegalStateException("Conflicting payment outcome for order " + orderId);
                }
                return false;
            }
            for (var item : reservation.quantities().entrySet()) {
                Update update = new Update().inc(paid ? "onHand" : "available",
                        paid ? -item.getValue() : item.getValue());
                if (mongo.updateFirst(Query.query(Criteria.where("_id").is(item.getKey())), update, Stock.class)
                        .getModifiedCount() != 1) {
                    throw new IllegalStateException("Missing stock for " + item.getKey());
                }
            }
            mongo.updateFirst(Query.query(Criteria.where("_id").is(orderId).and("state").is("RESERVED")),
                    new Update().set("state", paid ? "CONFIRMED" : "RELEASED"), Reservation.class);
            return true;
        });
        if (changed) {
            log.info("[orderId={}] [INVENTORY] Reservation state changed to {}", orderId, paid ? "CONFIRMED" : "RELEASED");
        } else {
            log.info("[orderId={}] [INVENTORY] Duplicate payment outcome; reservation state unchanged", orderId);
        }
    }

    private <T> T inTransaction(Supplier<T> operation) {
        for (int attempt = 0; ; attempt++) {
            try {
                return transactions.execute(status -> operation.get());
            } catch (RuntimeException ex) {
                if (attempt >= 9 || !retryable(ex)) throw ex;
            }
        }
    }

    private boolean retryable(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof DuplicateKeyException) return true;
            if (cause instanceof MongoException mongoError
                    && mongoError.hasErrorLabel(MongoException.TRANSIENT_TRANSACTION_ERROR_LABEL)) return true;
        }
        return false;
    }
}
