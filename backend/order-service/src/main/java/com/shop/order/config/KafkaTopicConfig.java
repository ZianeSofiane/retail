package com.shop.order.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
public class KafkaTopicConfig {

    @Value("${app.kafka.topics.orders-events}")
    private String ordersEventsTopic;

    @Bean
    public NewTopic ordersTopic() {
        return TopicBuilder.name(ordersEventsTopic)
                .partitions(3)
                .replicas(1)
                .build();
    }
}

