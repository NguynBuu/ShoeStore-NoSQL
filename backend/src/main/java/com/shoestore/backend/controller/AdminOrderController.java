package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.OrderSearchRequest;
import com.shoestore.backend.dto.request.UpdateOrderStatusRequest;
import com.shoestore.backend.dto.response.AdminOrderResponse;
import com.shoestore.backend.dto.response.OrderPageResponse;
import com.shoestore.backend.service.OrderManagementService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/orders")
public class AdminOrderController {
	private final OrderManagementService orders;

	public AdminOrderController(OrderManagementService orders) {
		this.orders = orders;
	}

	@GetMapping
	public OrderPageResponse<AdminOrderResponse> list(@ModelAttribute OrderSearchRequest search) {
		return orders.adminOrders(search);
	}

	@GetMapping("/{id}")
	public AdminOrderResponse detail(@PathVariable String id) {
		return orders.adminOrder(id);
	}

	@PatchMapping("/{id}/status")
	public AdminOrderResponse changeStatus(@PathVariable String id, @Valid @RequestBody UpdateOrderStatusRequest request) {
		return orders.changeStatus(id, request);
	}
}
