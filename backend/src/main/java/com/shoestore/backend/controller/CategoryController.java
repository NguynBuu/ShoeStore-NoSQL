package com.shoestore.backend.controller;

import com.shoestore.backend.dto.response.CategoryResponse;
import com.shoestore.backend.service.CategoryService;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/categories")
public class CategoryController {
	private final CategoryService categories;

	public CategoryController(CategoryService categories) {
		this.categories = categories;
	}

	@GetMapping
	public List<CategoryResponse> list() {
		return categories.listPublic();
	}

	@GetMapping("/{id}")
	public CategoryResponse detail(@PathVariable String id) {
		return categories.getPublic(id);
	}
}
