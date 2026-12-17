package com.shop.catalog.service;

import java.time.Duration;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class InventoryClient {
    private final RestClient client;

    public InventoryClient(@Value("${app.inventory.base-url:http://localhost:8082}") String baseUrl) {
        var factory = new JdkClientHttpRequestFactory();
        factory.setReadTimeout(Duration.ofSeconds(5));
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(factory).build();
    }

    public Map<String, Integer> availableStock() {
        Map<String, Integer> stock = client.get().uri("/api/v1/inventory").retrieve()
                .body(new ParameterizedTypeReference<>() {});
        if (stock == null) throw new IllegalStateException("Inventory returned no stock");
        return stock;
    }
}
