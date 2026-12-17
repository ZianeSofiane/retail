package com.shop.inventory.controller;

import com.shop.inventory.service.InventoryService;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/inventory")
public class StockController {
    private final InventoryService inventory;

    public StockController(InventoryService inventory) {
        this.inventory = inventory;
    }

    @GetMapping
    public Map<String, Integer> stock() {
        return inventory.availableStock().stream()
                .collect(Collectors.toMap(InventoryService.Stock::id, InventoryService.Stock::available));
    }
}
