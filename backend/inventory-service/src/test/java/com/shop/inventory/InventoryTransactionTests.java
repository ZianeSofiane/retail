package com.shop.inventory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import com.shop.inventory.event.OrderCreated;
import com.shop.inventory.event.OrderItem;
import com.shop.inventory.producer.InventoryProducer;
import com.shop.inventory.service.InventoryService;
import com.shop.inventory.service.InventoryService.Reservation;
import com.shop.inventory.service.InventoryService.Stock;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.mockito.Mockito;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.SimpleMongoClientDatabaseFactory;
import org.springframework.transaction.support.TransactionTemplate;

@EnabledIfEnvironmentVariable(named = "TEST_MONGODB_URI", matches = ".+")
class InventoryTransactionTests {
    private MongoClient client;
    private MongoTemplate mongo;
    private InventoryProducer producer;
    private InventoryService inventory;

    @BeforeEach
    void setUp() {
        client = MongoClients.create(System.getenv("TEST_MONGODB_URI"));
        var factory = new SimpleMongoClientDatabaseFactory(client, "inventory_test_" + UUID.randomUUID().toString().replace("-", ""));
        mongo = new MongoTemplate(factory);
        producer = Mockito.mock(InventoryProducer.class);
        when(producer.publishStockReserved(any())).thenReturn(CompletableFuture.completedFuture(null));
        when(producer.publishStockRejected(any())).thenReturn(CompletableFuture.completedFuture(null));
        inventory = new InventoryService(mongo, new TransactionTemplate(new MongoTransactionManager(factory)), producer);
        mongo.insert(new Stock("one", 1, 1));
        mongo.insert(new Stock("two", 3, 3));
    }

    @AfterEach
    void tearDown() {
        mongo.getDb().drop();
        client.close();
    }

    private OrderCreated order(String id, OrderItem... items) {
        return new OrderCreated("event-" + id, id, "test", List.of(items), BigDecimal.TEN, "EUR", "CREATED", Instant.now());
    }

    private OrderItem item(String id, int quantity) {
        return new OrderItem(id, id, quantity, BigDecimal.TEN);
    }

    @Test
    void reservesLastUnitOnlyOnceUnderConcurrency() throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> inventory.processOrderCreated(order("a", item("one", 1))));
            var second = executor.submit(() -> inventory.processOrderCreated(order("b", item("one", 1))));
            first.get();
            second.get();
        }
        assertEquals(0, mongo.findById("one", Stock.class).available());
        var states = List.of(mongo.findById("a", Reservation.class).state(), mongo.findById("b", Reservation.class).state());
        assertEquals(1, states.stream().filter("RESERVED"::equals).count());
        assertEquals(1, states.stream().filter("REJECTED"::equals).count());
    }

    @Test
    void rejectsWholeOrderAndAggregatesDuplicateLines() {
        inventory.processOrderCreated(order("a", item("two", 2), item("two", 2)));
        inventory.processOrderCreated(order("b", item("two", 1), item("missing", 1)));
        assertEquals(3, mongo.findById("two", Stock.class).available());
        assertEquals("REJECTED", mongo.findById("a", Reservation.class).state());
        assertEquals("REJECTED", mongo.findById("b", Reservation.class).state());
    }

    @Test
    void retriesPublicationWithoutReservingTwiceAndFinalizesOnce() {
        when(producer.publishStockReserved(any()))
                .thenReturn(CompletableFuture.failedFuture(new IllegalStateException("broker unavailable")))
                .thenReturn(CompletableFuture.completedFuture(null));
        var event = order("a", item("two", 2));
        assertThrows(RuntimeException.class, () -> inventory.processOrderCreated(event));
        inventory.processOrderCreated(event);
        inventory.finishPayment("a", true);
        inventory.finishPayment("a", true);
        inventory.processOrderCreated(event);
        assertEquals(new Stock("two", 1, 1), mongo.findById("two", Stock.class));
        assertThrows(IllegalStateException.class, () -> inventory.finishPayment("a", false));
    }

    @Test
    void releasesFailedPaymentOnlyOnce() {
        inventory.processOrderCreated(order("a", item("two", 2)));
        var logger = (Logger) LoggerFactory.getLogger(InventoryService.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            inventory.finishPayment("a", false);
            inventory.finishPayment("a", false);
            var messages = appender.list.stream().map(ILoggingEvent::getFormattedMessage).toList();
            assertEquals(1, messages.stream()
                    .filter("[orderId=a] [INVENTORY] Reservation state changed to RELEASED"::equals).count());
            assertEquals(1, messages.stream()
                    .filter("[orderId=a] [INVENTORY] Duplicate payment outcome; reservation state unchanged"::equals).count());
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
        assertEquals(new Stock("two", 3, 3), mongo.findById("two", Stock.class));
    }
}
