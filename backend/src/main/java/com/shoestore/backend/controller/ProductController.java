package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.ProductSearchRequest;
import com.shoestore.backend.dto.response.*;
import com.shoestore.backend.service.ProductService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class ProductController {
	private final ProductService products;

	public ProductController(ProductService products) {
		this.products = products;
	}

	@GetMapping("/products")
	public PageResponse<ProductCardResponse> list(@Valid @ModelAttribute ProductSearchRequest request) {
		return products.listPublic(request);
	}

	@GetMapping("/products/{id}")
	public ProductDetailResponse detail(@PathVariable String id) {
		return products.detail(id);
	}

	@GetMapping("/products/{id}/related")
	public List<ProductCardResponse> related(@PathVariable String id, @RequestParam(required = false) Integer limit) {
		return products.related(id, limit);
	}

	@GetMapping({"/products/filter-options", "/products/facets"})
	public FilterOptionsResponse filters(@RequestParam(required = false) String categoryId) {
		return products.filterOptions(categoryId);
	}

	@GetMapping("/home")
	public HomeResponse home() {
		return products.home();
	}

	@GetMapping("/products/new-arrivals")
	public List<ProductCardResponse> newArrivals(@RequestParam(required = false) Integer limit) {
		return products.newArrivals(limit);
	}

	@GetMapping("/products/featured")
	public List<ProductCardResponse> featured(@RequestParam(required = false) Integer limit) {
		return products.featured(limit);
	}

	@GetMapping("/products/best-sellers")
	public List<ProductCardResponse> bestSellers(@RequestParam(required = false) Integer limit) {
		return products.bestSellers(limit);
	}
}
