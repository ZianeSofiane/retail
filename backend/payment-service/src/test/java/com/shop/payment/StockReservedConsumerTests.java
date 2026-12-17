package com.shop.payment;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.shop.payment.consumer.StockReservedConsumer;
import com.shop.payment.event.StockReserved;
import com.shop.payment.service.PaymentService;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import tools.jackson.databind.json.JsonMapper;

class StockReservedConsumerTests {

    private final PaymentService paymentService = Mockito.mock(PaymentService.class);
    private final StockReservedConsumer consumer = new StockReservedConsumer(paymentService);
    private final JsonMapper mapper = JsonMapper.builder().build();

    @Test
    void ignoresStockRejections() {
        var rejected = mapper.readTree("""
                {"orderId":"order-1","customerId":"customer-1","items":[],
                 "reason":"Stock insuffisant","rejectedAt":"2026-01-01T00:00:00Z"}
                """);

        consumer.onStockReserved(rejected, 0, 0);

        verify(paymentService, never()).processStockReserved(any());
    }

    @Test
    void processesStockReservations() {
        var reserved = mapper.readTree("""
                {"eventId":"event-1","orderId":"order-1","customerId":"customer-1",
                 "items":[],"reservedAt":"2026-01-01T00:00:00Z"}
                """);

        consumer.onStockReserved(reserved, 0, 0);

        verify(paymentService).processStockReserved(any(StockReserved.class));
    }
}
