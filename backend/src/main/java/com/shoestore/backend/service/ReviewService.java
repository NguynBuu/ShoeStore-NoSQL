package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Review;
import com.shoestore.backend.document.embedded.OrderItem;
import com.shoestore.backend.dto.request.CreateReviewRequest;
import com.shoestore.backend.dto.request.ReviewSearchRequest;
import com.shoestore.backend.dto.request.ReviewStatusRequest;
import com.shoestore.backend.dto.request.UpdateReviewRequest;
import com.shoestore.backend.dto.response.AdminReviewsResponse;
import com.shoestore.backend.dto.response.OrderReviewState;
import com.shoestore.backend.dto.response.ProductReviewsResponse;
import com.shoestore.backend.dto.response.ReviewEligibilityResponse;
import com.shoestore.backend.dto.response.ReviewEligibilityResponse.OrderEligibility;
import com.shoestore.backend.dto.response.ReviewResponse;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.ReviewStatus;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.repository.OrderRepository;
import com.shoestore.backend.repository.ProductRepository;
import com.shoestore.backend.repository.ReviewRepository;
import jakarta.validation.Validator;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.bson.types.ObjectId;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

@Service
public class ReviewService {
	private final ReviewRepository reviews;
	private final OrderRepository orders;
	private final ProductRepository products;
	private final ProductService catalog;
	private final ReviewQueries queries;
	private final Validator validator;

	ReviewService(ReviewRepository reviews, OrderRepository orders, ProductRepository products,
			ProductService catalog, ReviewQueries queries, Validator validator) {
		this.reviews = reviews;
		this.orders = orders;
		this.products = products;
		this.catalog = catalog;
		this.queries = queries;
		this.validator = validator;
	}

	public ProductReviewsResponse productReviews(String id, ObjectId viewer, Integer rating, Integer page, Integer size) {
		ObjectId productId = catalog.requireVisibleProduct(id).getId();
		return queries.publicPage(productId, viewer, rating, page, size);
	}

	public ReviewEligibilityResponse eligibility(String id, ObjectId customer) {
		ObjectId product = CatalogRules.id(id, "id");
		requireProduct(product);
		var purchases = queries.completedOrders(customer, product);
		var mine = reviews.findByUserIdAndProductIdOrderByCreatedAtDescIdDesc(customer, product);
		Map<ObjectId, Review> byOrder = new LinkedHashMap<>();
		mine.forEach(review -> byOrder.putIfAbsent(review.getOrderId(), review));
		var all = purchases.stream().map(order -> {
			var review = byOrder.get(order.getId());
			return new OrderEligibility(order.getId().toHexString(), order.getOrderCode(), order.getCompletedAt(),
					review == null ? null : review.getId().toHexString(), review == null ? null : review.getStatus(),
					review == null);
		}).toList();
		return new ReviewEligibilityResponse(!all.isEmpty() || queries.hasPurchased(customer, product), all,
				all.stream().filter(OrderEligibility::canReview).toList(),
				mine.stream().filter(review -> review.getStatus() != ReviewStatus.DELETED).map(ReviewQueries::response).toList());
	}

	Map<String, OrderReviewState> orderMetadata(Order order) {
		var ids = order.getItems().stream().map(OrderItem::getProductId).distinct().toList();
		boolean completed = order.getStatus() == OrderStatus.COMPLETED;
		Map<ObjectId, Review> byProduct = new LinkedHashMap<>();
		if (completed && !ids.isEmpty()) {
			reviews.findByUserIdAndOrderIdAndProductIdIn(order.getUserId(), order.getId(), ids)
					.forEach(review -> byProduct.putIfAbsent(review.getProductId(), review));
		}
		Set<ObjectId> existing = completed ? queries.existingProducts(ids) : Set.of();
		Map<String, OrderReviewState> metadata = new LinkedHashMap<>();
		for (ObjectId id : ids) {
			Review review = byProduct.get(id);
			metadata.put(id.toHexString(), review == null
					? new OrderReviewState(null, null, null, existing.contains(id))
					: new OrderReviewState(review.getId().toHexString(), review.getStatus(),
							review.getStatus() == ReviewStatus.DELETED ? null : review.getRating(), false));
		}
		return metadata;
	}

	public ReviewResponse create(ObjectId customer, CreateReviewRequest request) {
		CatalogRules.validate(validator, request);
		String comment = normalizedComment(request.comment());
		ObjectId productId = CatalogRules.id(request.productId(), "productId");
		ObjectId orderId = CatalogRules.id(request.orderId(), "orderId");
		requireProduct(productId);
		Order order = orders.findByIdAndUserId(orderId, customer)
				.orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy đơn hàng."));
		if (order.getStatus() != OrderStatus.COMPLETED
				|| order.getItems().stream().noneMatch(item -> productId.equals(item.getProductId()))) {
			throw new ConflictException("REVIEW_NOT_ELIGIBLE", "Bạn chỉ có thể đánh giá sản phẩm đã mua trong đơn hoàn thành.");
		}
		if (reviews.existsByUserIdAndProductIdAndOrderId(customer, productId, orderId)) throw alreadyExists();
		queries.requireCreationIndex();
		Review created = new Review();
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		created.setId(new ObjectId());
		created.setUserId(customer);
		created.setProductId(productId);
		created.setOrderId(orderId);
		created.setComment(comment);
		created.setRating(request.rating());
		created.setStatus(ReviewStatus.VISIBLE);
		created.setCreatedAt(now);
		created.setUpdatedAt(now);
		try {
			queries.insert(created);
		} catch (DuplicateKeyException ex) {
			throw alreadyExists();
		}
		return ReviewQueries.response(created);
	}

	public ReviewResponse edit(ObjectId customer, String id, UpdateReviewRequest request) {
		CatalogRules.validate(validator, request);
		String comment = normalizedComment(request.comment());
		Review current = owned(customer, CatalogRules.id(id, "id"));
		requireActive(current);
		return ReviewQueries.response(update(current, new Update().set("rating", request.rating()).set("comment", comment)));
	}

	public void delete(ObjectId customer, String id) {
		ObjectId reviewId = CatalogRules.id(id, "id");
		for (int attempt = 0; attempt < 3; attempt++) {
			Review current = owned(customer, reviewId);
			if (current.getStatus() == ReviewStatus.DELETED
					|| queries.update(current, Update.update("status", ReviewStatus.DELETED)) != null) return;
		}
		throw changed();
	}

	public AdminReviewsResponse adminReviews(ReviewSearchRequest request) {
		CatalogRules.validate(validator, request);
		return queries.adminPage(request);
	}

	public ReviewResponse moderate(String id, ReviewStatusRequest request) {
		CatalogRules.validate(validator, request);
		ReviewStatus next = switch (request.status()) {
			case "VISIBLE" -> ReviewStatus.VISIBLE;
			case "HIDDEN" -> ReviewStatus.HIDDEN;
			default -> throw new BadRequestException("status", "Chỉ có thể chọn VISIBLE hoặc HIDDEN.");
		};
		Review current = reviews.findById(CatalogRules.id(id, "id")).orElseThrow(this::notFound);
		requireActive(current);
		if (current.getStatus() == next) return ReviewQueries.response(current);
		return ReviewQueries.response(update(current, Update.update("status", next)));
	}

	static String normalizedComment(String input) {
		String comment = input.replaceAll("(?U)^\\s+|\\s+$", "");
		if (comment.length() < 10) {
			throw new BadRequestException("comment", "Nội dung đánh giá cần ít nhất 10 ký tự.");
		}
		return comment;
	}

	private void requireProduct(ObjectId id) {
		if (!products.existsById(id)) throw new ResourceNotFoundException("Không tìm thấy sản phẩm.");
	}

	private Review owned(ObjectId customer, ObjectId id) {
		return reviews.findByIdAndUserId(id, customer).orElseThrow(this::notFound);
	}

	private void requireActive(Review review) {
		if (review.getStatus() == ReviewStatus.DELETED) {
			throw new ConflictException("REVIEW_DELETED", "Đánh giá này đã bị xóa.");
		}
	}

	private Review update(Review existing, Update changes) {
		Review updated = queries.update(existing, changes);
		if (updated == null) throw changed();
		return updated;
	}

	private ResourceNotFoundException notFound() {
		return new ResourceNotFoundException("Không tìm thấy đánh giá.");
	}

	private ConflictException alreadyExists() {
		return new ConflictException("REVIEW_ALREADY_EXISTS", "Bạn đã đánh giá sản phẩm này cho đơn hàng này.");
	}

	private ConflictException changed() {
		return new ConflictException("REVIEW_CHANGED", "Đánh giá vừa thay đổi. Vui lòng tải lại trước khi thử lại.");
	}
}
