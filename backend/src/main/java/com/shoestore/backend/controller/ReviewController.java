package com.shoestore.backend.controller;

import com.shoestore.backend.dto.request.CreateReviewRequest;
import com.shoestore.backend.dto.request.UpdateReviewRequest;
import com.shoestore.backend.dto.response.ProductReviewsResponse;
import com.shoestore.backend.dto.response.ReviewEligibilityResponse;
import com.shoestore.backend.dto.response.ReviewResponse;
import com.shoestore.backend.service.ReviewService;
import jakarta.validation.Valid;
import org.bson.types.ObjectId;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class ReviewController {
	private final ReviewService reviews;

	public ReviewController(ReviewService reviews) {
		this.reviews = reviews;
	}

	@GetMapping("/products/{id}/reviews")
	public ProductReviewsResponse productReviews(@PathVariable String id, @AuthenticationPrincipal Jwt jwt,
			@RequestParam(required = false) Integer rating, @RequestParam(required = false) Integer page,
			@RequestParam(required = false) Integer size) {
		return reviews.productReviews(id, jwt == null ? null : new ObjectId(jwt.getSubject()), rating, page, size);
	}

	@GetMapping("/products/{id}/reviews/me")
	public ReviewEligibilityResponse eligibility(@PathVariable String id, @AuthenticationPrincipal Jwt jwt) {
		return reviews.eligibility(id, new ObjectId(jwt.getSubject()));
	}

	@PostMapping("/reviews")
	@ResponseStatus(HttpStatus.CREATED)
	public ReviewResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateReviewRequest request) {
		return reviews.create(new ObjectId(jwt.getSubject()), request);
	}

	@PutMapping("/reviews/{id}")
	public ReviewResponse edit(@PathVariable String id, @AuthenticationPrincipal Jwt jwt,
			@Valid @RequestBody UpdateReviewRequest request) {
		return reviews.edit(new ObjectId(jwt.getSubject()), id, request);
	}

	@DeleteMapping("/reviews/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable String id, @AuthenticationPrincipal Jwt jwt) {
		reviews.delete(new ObjectId(jwt.getSubject()), id);
	}
}
