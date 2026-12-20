package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.CatalogStatusRequest;
import com.shoestore.backend.dto.request.ProductRequest;
import com.shoestore.backend.dto.request.StockUpdateRequest;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.dto.response.ProductDetailResponse.ProductData;
import com.shoestore.backend.dto.response.VariantResponse;
import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.service.InventoryService;
import com.shoestore.backend.service.ProductService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/products")
public class AdminProductController {
	private final ProductService products;
	private final InventoryService inventory;

	public AdminProductController(ProductService products, InventoryService inventory) {
		this.products = products;
		this.inventory = inventory;
	}

	@GetMapping
	public PageResponse<ProductData> list(@RequestParam(required = false) String q,
			@RequestParam(required = false) String categoryId, @RequestParam(required = false) String brand,
			@RequestParam(required = false) CatalogStatus status, @RequestParam(required = false) Integer page,
			@RequestParam(required = false) Integer size) {
		return products.listAdmin(q, categoryId, brand, status, page, size);
	}

	@GetMapping("/{id}")
	public ProductData detail(@PathVariable String id) {
		return products.getAdmin(id);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public ProductData create(@Valid @RequestBody ProductRequest request) {
		return products.create(request);
	}

	@PutMapping("/{id}")
	public ProductData update(@PathVariable String id, @Valid @RequestBody ProductRequest request) {
		return products.update(id, request);
	}

	@PatchMapping("/{id}/status")
	public ProductData status(@PathVariable String id, @Valid @RequestBody CatalogStatusRequest request) {
		return request.status().active() ? products.activate(id) : products.discontinue(id);
	}

	@PatchMapping("/{id}/variants/{sku}/stock")
	public VariantResponse stock(@PathVariable String id, @PathVariable String sku,
			@Valid @RequestBody StockUpdateRequest request) {
		return inventory.updateStock(id, sku, request);
	}
}
