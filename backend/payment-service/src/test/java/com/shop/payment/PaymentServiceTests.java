package com.shop.payment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import com.shop.payment.event.OrderItem;
import com.shop.payment.event.PaymentFailed;
import com.shop.payment.event.StockReserved;
import com.shop.payment.model.PaymentDocument;
import com.shop.payment.producer.PaymentProducer;
import com.shop.payment.service.PaymentService;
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
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.SimpleMongoClientDatabaseFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@EnabledIfEnvironmentVariable(named = "TEST_MONGODB_URI", matches = ".+")
class PaymentServiceTests {
    private MongoClient client;
    private MongoTemplate mongo;
    private PaymentProducer producer;
    private PaymentService service;

    @BeforeEach
    void setUp() {
        client = MongoClients.create(System.getenv("TEST_MONGODB_URI"));
        mongo = new MongoTemplate(new SimpleMongoClientDatabaseFactory(client,
                "payment_test_" + UUID.randomUUID().toString().replace("-", "")));
        producer = Mockito.mock(PaymentProducer.class);
        service = new PaymentService(mongo, producer);
    }

    @AfterEach
    void tearDown() {
        mongo.getDb().drop();
        client.close();
    }

    private StockReserved reservation() {
        return new StockReserved("event", "order", "customer",
                List.of(new OrderItem("product", "Ring", 2, new BigDecimal("10.50"))), Instant.now());
    }

    @Test
    void reservationCreatesPendingAndDuplicateDoesNotResetDecision() {
        service.processStockReserved(reservation());
        var pending = mongo.findById("order", PaymentDocument.class);
        assertEquals("PENDING", pending.status());
        assertEquals(0, pending.amount().compareTo(new BigDecimal("21.00")));
        assertEquals("EUR", pending.currency());
        verify(producer, never()).publishPaymentCompleted(any());
        verify(producer, never()).publishPaymentFailed(any());
        service.decide("order", "FAILED");
        service.processStockReserved(reservation());
        assertEquals("FAILED", mongo.findById("order", PaymentDocument.class).status());
    }

    @Test
    void retriesPublicationAndKeepsSameEvent() {
        service.processStockReserved(reservation());
        var payment = service.decide("order", "FAILED");
        when(producer.publishPaymentFailed(any()))
                .thenReturn(CompletableFuture.failedFuture(new IllegalStateException("broker unavailable")))
                .thenReturn(CompletableFuture.completedFuture(null));
        assertThrows(RuntimeException.class, () -> service.publishOutcome(payment));
        var saved = mongo.findById("order", PaymentDocument.class);
        assertFalse(saved.eventPublished());
        assertEquals(payment.eventId(), saved.eventId());
        service.publishOutcome(saved);
        var sent = ArgumentCaptor.forClass(PaymentFailed.class);
        verify(producer, Mockito.times(2)).publishPaymentFailed(sent.capture());
        assertEquals(saved.eventId(), sent.getValue().eventId());
        assertEquals("order", sent.getValue().orderId());
        assertTrue(mongo.findById("order", PaymentDocument.class).eventPublished());
        assertEquals(payment.eventId(), service.decide("order", "FAILED").eventId());
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> service.decide("order", "COMPLETED")).getStatusCode());
        assertEquals(HttpStatus.NOT_FOUND, assertThrows(ResponseStatusException.class,
                () -> service.decide("missing", "FAILED")).getStatusCode());
    }

    @Test
    void onlyOneConcurrentDecisionWins() throws Exception {
        service.processStockReserved(reservation());
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> tryDecision("COMPLETED"));
            var second = executor.submit(() -> tryDecision("FAILED"));
            assertEquals(1, (first.get() ? 1 : 0) + (second.get() ? 1 : 0));
        }
    }

    @Test
    void invalidAmountWaitsForDecisionAndCanBeCancelled() {
        service.processStockReserved(new StockReserved("event", "free-order", "customer",
                List.of(new OrderItem("product", "Ring", 1, BigDecimal.ZERO)), Instant.now()));
        assertEquals("PENDING", mongo.findById("free-order", PaymentDocument.class).status());
        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, assertThrows(ResponseStatusException.class,
                () -> service.decide("free-order", "COMPLETED")).getStatusCode());
        assertEquals("FAILED", service.decide("free-order", "FAILED").status());
    }

    private boolean tryDecision(String status) {
        try {
            service.decide("order", status);
            return true;
        } catch (ResponseStatusException ex) {
            assertEquals(HttpStatus.CONFLICT, ex.getStatusCode());
            return false;
        }
    }
}
