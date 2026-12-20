package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.CatalogStatusRequest;
import com.shoestore.backend.dto.request.CategoryRequest;
import com.shoestore.backend.dto.response.CategoryResponse;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.enums.CatalogStatus;
import com.shoestore.backend.service.CategoryService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/categories")
public class AdminCategoryController {
	private final CategoryService categories;

	public AdminCategoryController(CategoryService categories) {
		this.categories = categories;
	}

	@GetMapping
	public PageResponse<CategoryResponse> list(@RequestParam(required = false) String q,
			@RequestParam(required = false) CatalogStatus status, @RequestParam(required = false) Integer page,
			@RequestParam(required = false) Integer size) {
		return categories.listAdmin(q, status, page, size);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public CategoryResponse create(@Valid @RequestBody CategoryRequest request) {
		return categories.create(request);
	}

	@PutMapping("/{id}")
	public CategoryResponse update(@PathVariable String id, @Valid @RequestBody CategoryRequest request) {
		return categories.update(id, request);
	}

	@PatchMapping("/{id}/status")
	public CategoryResponse status(@PathVariable String id, @Valid @RequestBody CatalogStatusRequest request) {
		return request.status().active() ? categories.activate(id) : categories.hide(id);
	}
}
