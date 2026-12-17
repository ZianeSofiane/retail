package com.shop.payment.service;

import com.shop.payment.event.OrderItem;
import com.shop.payment.event.PaymentCompleted;
import com.shop.payment.event.PaymentFailed;
import com.shop.payment.event.StockReserved;
import com.shop.payment.producer.PaymentProducer;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentProducer paymentProducer;
    private static final String DEFAULT_CURRENCY = "EUR";

    public void processStockReserved(StockReserved event) {
        BigDecimal amount = calculateTotal(event);

        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            PaymentFailed failed = new PaymentFailed(
                    UUID.randomUUID().toString(),
                    event.orderId(),
                    event.customerId(),
                    amount,
                    "Montant invalide pour le paiement",
                    Instant.now()
            );
            log.warn("Paiement refusé [orderId={}, amount={}]", event.orderId(), amount);
            paymentProducer.publishPaymentFailed(failed).join();
            return;
        }

        // Simulation d'un paiement accepté (à remplacer plus tard par un provider/gateway)
        PaymentCompleted completed = new PaymentCompleted(
                UUID.randomUUID().toString(),
                event.orderId(),
                "pay-" + event.orderId(),
                event.customerId(),
                amount,
                DEFAULT_CURRENCY,
                Instant.now()
        );
        log.info(
                "Paiement validé [orderId={}, paymentId={}, amount={} {}]",
                completed.orderId(),
                completed.paymentId(),
                completed.amount(),
                completed.currency()
        );
        paymentProducer.publishPaymentCompleted(completed).join();
    }

    private BigDecimal calculateTotal(StockReserved event) {
        if (event.items() == null) {
            return BigDecimal.ZERO;
        }
        return event.items().stream()
                .map(item -> item.unitPrice().multiply(BigDecimal.valueOf(item.quantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}