package com.shop.catalog;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import com.shop.catalog.controller.ProductController;
import com.shop.catalog.dto.Product;
import com.shop.catalog.dto.ProductResponse;
import com.shop.catalog.repository.ProductRepository;
import com.shop.catalog.service.InventoryClient;
import org.junit.jupiter.api.Test;

class ProductControllerTests {
    private final ProductRepository repository = mock(ProductRepository.class);
    private final InventoryClient inventory = mock(InventoryClient.class);
    private final ProductController controller = new ProductController(repository, inventory);

    @Test
    void returnsProductsFromRepositoryInCatalogOrder() {
        var attributes = Map.<String, Object>of("pattern", "water lily", "custom", "handmade");
        var product = new Product("bague", "Bague", "Bagues", new BigDecimal("38.50"), "bague.jpg", 0, attributes);
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenReturn(List.of(product));
        when(inventory.availableStock()).thenReturn(Map.of("bague", 0));

        assertEquals(List.of(new ProductResponse("bague", "Bague", "Bagues", new BigDecimal("38.50"), 0, "bague.jpg", 0, attributes)), controller.listProducts());
    }

    @Test
    void propagatesDatabaseErrors() {
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenThrow(new IllegalStateException("database unavailable"));

        assertThrows(IllegalStateException.class, controller::listProducts);
    }

    @Test
    void failsClosedWhenProductStockIsMissing() {
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenReturn(List.of(
                new Product("bague", "Bague", "Bagues", BigDecimal.TEN, "bague.jpg", 0, null)));
        when(inventory.availableStock()).thenReturn(Map.of());
        assertThrows(IllegalStateException.class, controller::listProducts);
    }

    @Test
    void allowsProductsWithoutAttributes() {
        var product = new Product("bague", "Bague", "Bagues", BigDecimal.TEN, "bague.jpg", 0, null);
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenReturn(List.of(product));
        when(inventory.availableStock()).thenReturn(Map.of("bague", 1));
        assertEquals(null, controller.listProducts().getFirst().attributes());
    }
}
