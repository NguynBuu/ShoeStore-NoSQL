package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.InventorySearchRequest;
import com.shoestore.backend.dto.response.InventoryRowResponse;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.service.InventoryService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/inventory")
public class AdminInventoryController {
	private final InventoryService inventory;

	public AdminInventoryController(InventoryService inventory) {
		this.inventory = inventory;
	}

	@GetMapping
	public PageResponse<InventoryRowResponse> list(@Valid @ModelAttribute InventorySearchRequest request) {
		return inventory.list(request);
	}
}
