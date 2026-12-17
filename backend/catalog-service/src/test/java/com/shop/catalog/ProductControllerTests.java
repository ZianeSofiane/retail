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
        var product = new Product("bague", "bague", null, null, "Bagues", null,
                Map.of("amount", 38.5, "currency", "EUR"), null,
                Map.of("thumbnail", "bague.jpg", "gallery", List.of("bague.jpg")),
                Map.of("fr", Map.of("name", "Bague", "description", "Bijou")), 0, attributes);
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenReturn(List.of(product));
        when(inventory.availableStock()).thenReturn(Map.of("bague", 0));

        var response = controller.listProducts().getFirst();
        assertEquals("bague", response._id());
        assertEquals(product.pricing(), response.pricing());
        assertEquals(product.media(), response.media());
        assertEquals(product.translations(), response.translations());
        assertEquals(0, response.stock());
        assertEquals(attributes, response.attributes());
    }

    @Test
    void propagatesDatabaseErrors() {
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenThrow(new IllegalStateException("database unavailable"));

        assertThrows(IllegalStateException.class, controller::listProducts);
    }

    @Test
    void failsClosedWhenProductStockIsMissing() {
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenReturn(List.of(
                new Product("bague", null, "Bague", null, "Bagues", BigDecimal.TEN, null, "bague.jpg", null, null, 0, null)));
        when(inventory.availableStock()).thenReturn(Map.of());
        assertThrows(IllegalStateException.class, controller::listProducts);
    }

    @Test
    void allowsProductsWithoutAttributes() {
        var product = new Product("bague", null, "Bague", null, "Bagues", BigDecimal.TEN, null, "bague.jpg", null, null, 0, null);
        when(repository.findAllByOrderBySortOrderAscIdAsc()).thenReturn(List.of(product));
        when(inventory.availableStock()).thenReturn(Map.of("bague", 1));
        assertEquals(null, controller.listProducts().getFirst().attributes());
    }
}
