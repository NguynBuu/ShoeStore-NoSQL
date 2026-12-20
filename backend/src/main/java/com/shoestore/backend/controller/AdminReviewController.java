package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.ReviewSearchRequest;
import com.shoestore.backend.dto.request.ReviewStatusRequest;
import com.shoestore.backend.dto.response.AdminReviewsResponse;
import com.shoestore.backend.dto.response.ReviewResponse;
import com.shoestore.backend.service.ReviewService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/reviews")
public class AdminReviewController {
	private final ReviewService reviews;

	public AdminReviewController(ReviewService reviews) {
		this.reviews = reviews;
	}

	@GetMapping
	public AdminReviewsResponse list(@Valid @ModelAttribute ReviewSearchRequest request) {
		return reviews.adminReviews(request);
	}

	@PatchMapping("/{id}/status")
	public ReviewResponse moderate(@PathVariable String id, @Valid @RequestBody ReviewStatusRequest request) {
		return reviews.moderate(id, request);
	}
}
