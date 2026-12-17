package com.shop.order;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.mongodb.client.result.UpdateResult;
import com.shop.order.model.OrderDocument;
import com.shop.order.producer.OrderProducer;
import com.shop.order.repository.OrderRepository;
import com.shop.order.service.OrderService;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

class OrderLoggingTests {
    @Test
    void logsOnlyAppliedTransitionsAsStateChanges() {
        var mongo = mock(MongoTemplate.class);
        var service = new OrderService(mock(OrderRepository.class), mock(OrderProducer.class), mongo);
        when(mongo.updateFirst(any(Query.class), any(Update.class), eq(OrderDocument.class)))
                .thenReturn(UpdateResult.acknowledged(1, 1L, null))
                .thenReturn(UpdateResult.acknowledged(0, 0L, null));
        var logger = (Logger) LoggerFactory.getLogger(OrderService.class);
        var appender = new ListAppender<ILoggingEvent>();
        appender.start();
        logger.addAppender(appender);
        try {
            service.markPaymentFailed("order-123", "failed");
            service.markPaid("order-123", "payment-123");
            var messages = appender.list.stream().map(ILoggingEvent::getFormattedMessage).toList();
            assertTrue(messages.contains("[orderId=order-123] [ORDER] Order state changed to PAYMENT_FAILED"));
            assertTrue(messages.contains("[orderId=order-123] [ORDER] Order state unchanged; transition to PAID not applied"));
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }
    }
}
