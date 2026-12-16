package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.UserStatusRequest;
import com.shoestore.backend.dto.response.AdminUsersResponse;
import com.shoestore.backend.dto.response.PublicUserResponse;
import com.shoestore.backend.enums.UserStatus;
import com.shoestore.backend.service.UserService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {
	private final UserService users;

	public AdminUserController(UserService users) {
		this.users = users;
	}

	@GetMapping
	public AdminUsersResponse list(@RequestParam(required = false) String q, @RequestParam(required = false) UserStatus status,
			@RequestParam(required = false) Integer page, @RequestParam(required = false) Integer size) {
		return users.listCustomers(q, status, page, size);
	}

	@GetMapping("/{id}")
	public AdminUsersResponse.Detail detail(@PathVariable String id) {
		return users.customerDetail(id);
	}

	@PatchMapping("/{id}/status")
	public PublicUserResponse status(@PathVariable String id, @Valid @RequestBody UserStatusRequest request) {
		return users.setCustomerStatus(id, request.status());
	}
}
