package com.shop.payment.producer;

import com.shop.payment.event.PaymentCompleted;
import com.shop.payment.event.PaymentFailed;
import java.util.concurrent.CompletableFuture;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.kafka.support.SendResult;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentProducer {

    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${app.kafka.topics.payment-events}")
    private String paymentEventsTopic;

    public CompletableFuture<SendResult<String, Object>> publishPaymentCompleted(PaymentCompleted event) {
        return send(event.orderId(), "PaymentCompleted", event);
    }

    public CompletableFuture<SendResult<String, Object>> publishPaymentFailed(PaymentFailed event) {
        return send(event.orderId(), "PaymentFailed", event);
    }

    private CompletableFuture<SendResult<String, Object>> send(
            String orderId,
            String eventType,
            Object payload
    ) {
        var message = MessageBuilder.withPayload(payload)
                .setHeader(KafkaHeaders.TOPIC, paymentEventsTopic)
                .setHeader(KafkaHeaders.KEY, orderId)
                .setHeader("eventType", eventType)
                .build();

        return kafkaTemplate.send(message)
                .whenComplete((result, ex) -> {
                    if (ex != null) {
                        log.error("[orderId={}] [PAYMENT] Failed to publish {}", orderId, eventType, ex);
                        return;
                    }
                    var meta = result.getRecordMetadata();
                    log.info(
                            "[orderId={}] [PAYMENT] Published {} topic={} partition={} offset={}",
                            orderId,
                            eventType,
                            meta.topic(),
                            meta.partition(),
                            meta.offset()
                    );
                });
    }
}
