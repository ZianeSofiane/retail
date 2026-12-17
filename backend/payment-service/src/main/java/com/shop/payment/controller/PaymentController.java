package com.shop.payment.controller;

import com.shop.payment.model.PaymentDocument;
import com.shop.payment.service.PaymentService;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/payments")
@CrossOrigin(origins = "http://localhost:5173")
public class PaymentController {
    private final PaymentService payments;

    public PaymentController(PaymentService payments) {
        this.payments = payments;
    }

    @PostMapping("/{orderId}/confirm")
    public PaymentDocument confirm(@PathVariable String orderId) {
        return payments.decide(orderId, "COMPLETED");
    }

    @PostMapping("/{orderId}/fail")
    public PaymentDocument fail(@PathVariable String orderId) {
        return payments.decide(orderId, "FAILED");
    }
}
