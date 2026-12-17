package com.shop.catalog.controller;

import java.util.List;

import com.shop.catalog.repository.ProductRepository;
import com.shop.catalog.dto.ProductResponse;
import com.shop.catalog.service.InventoryClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {
    private final ProductRepository products;
    private final InventoryClient inventory;

    public ProductController(ProductRepository products, InventoryClient inventory) {
        this.products = products;
        this.inventory = inventory;
    }

    @GetMapping
    public List<ProductResponse> listProducts() {
        var stock = inventory.availableStock();
        return products.findAllByOrderBySortOrderAscIdAsc().stream().map(product -> {
            Integer available = stock.get(product.id());
            if (available == null || available < 0) {
                throw new IllegalStateException("Missing or invalid inventory for product " + product.id());
            }
            return new ProductResponse(product.id(), product.slug(), product.name(), product.description(),
                    product.category(), product.price(), product.pricing(), available, product.image(),
                    product.media(), product.translations(), product.sortOrder(), product.attributes());
        }).toList();
    }
}
