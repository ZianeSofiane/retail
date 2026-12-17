package com.shop.catalog.repository;

import java.util.List;

import com.shop.catalog.dto.Product;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ProductRepository extends MongoRepository<Product, String> {
    List<Product> findAllByOrderBySortOrderAscIdAsc();
}
