package com.shoestore.backend.service;

import com.shoestore.backend.document.Cart;
import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.CartItem;
import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.dto.request.AddCartItemRequest;
import com.shoestore.backend.dto.request.UpdateCartItemRequest;
import com.shoestore.backend.dto.response.CartItemIssueResponse;
import com.shoestore.backend.dto.response.CartItemIssueResponse.Type;
import com.shoestore.backend.dto.response.CartItemResponse;
import com.shoestore.backend.dto.response.CartResponse;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.repository.CartRepository;
import com.shoestore.backend.repository.CategoryRepository;
import com.shoestore.backend.repository.ProductRepository;
import jakarta.validation.Validator;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

@Service
public class CartService {
	private static final int WRITE_ATTEMPTS = 5;
	private final CartRepository carts;
	private final ProductRepository products;
	private final CategoryRepository categories;
	private final MongoTemplate mongo;
	private final Validator validator;
	private final CatalogImages images;

	CartService(CartRepository carts, ProductRepository products, CategoryRepository categories,
			MongoTemplate mongo, Validator validator, CatalogImages images) {
		this.carts = carts;
		this.products = products;
		this.categories = categories;
		this.mongo = mongo;
		this.validator = validator;
		this.images = images;
	}

	public CartResponse get(ObjectId userId) {
		return view(carts.findByUserId(userId).orElse(null));
	}

	public CartResponse add(ObjectId userId, AddCartItemRequest request) {
		CatalogRules.validate(validator, request);
		ObjectId productId = CatalogRules.id(request.productId(), "productId");
		String sku = sku(request.sku());
		for (int attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
			Cart cart = carts.findByUserId(userId).orElse(null);
			CartItem existing = findLine(cart, productId, sku);
			long quantity = request.quantity() + (existing == null ? 0L : existing.getQuantity());
			ProductVariant variant = requireAvailable(productId, sku, quantity);

			if (cart == null) {
				Cart created = new Cart();
				// Deterministic ID serializes first inserts even before the userId index is installed.
				created.setId(userId);
				created.setUserId(userId);
				created.setItems(List.of(item(productId, variant.getSku(), (int) quantity)));
				created.setUpdatedAt(nextRevision(null));
				try {
					insert(created);
				} catch (DuplicateKeyException ex) {
					continue;
				}
				return view(created);
			}

			Query query = revision(cart, userId);
			Update update;
			if (existing == null) {
				update = new Update().push("items", storedLine(item(productId, variant.getSku(), (int) quantity)));
			} else {
				matchLine(query, existing);
				update = new Update().inc("items.$.quantity", request.quantity());
			}
			Cart updated = apply(query, update, cart);
			if (updated != null) return view(updated);
		}
		throw cartChanged();
	}

	public CartResponse updateQuantity(ObjectId userId, String id, String rawSku, UpdateCartItemRequest request) {
		CatalogRules.validate(validator, request);
		ObjectId productId = CatalogRules.id(id, "productId");
		String sku = sku(rawSku);
		Cart cart = carts.findByUserId(userId).orElse(null);
		CartItem line = findLine(cart, productId, sku);
		if (line == null) throw new ResourceNotFoundException("Không tìm thấy dòng sản phẩm trong giỏ hàng.");
		int quantity = request.quantity();
		if (quantity == line.getQuantity()) return view(cart);
		if (quantity > line.getQuantity()) requireAvailable(productId, sku, quantity);

		Query query = revision(cart, userId);
		matchLine(query, line);
		Cart updated = apply(query, Update.update("items.$.quantity", quantity), cart);
		if (updated == null) throw cartChanged();
		return view(updated);
	}

	public void remove(ObjectId userId, String id, String rawSku) {
		ObjectId productId = CatalogRules.id(id, "productId");
		String sku = sku(rawSku);
		for (int attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
			Cart cart = carts.findByUserId(userId).orElse(null);
			CartItem line = findLine(cart, productId, sku);
			if (line == null) return;

			Document selector = new Document("productId", productId).append("sku", line.getSku());
			Update update = new Update().pull("items", selector).set("updatedAt", nextRevision(cart.getUpdatedAt()));
			if (mongo.updateFirst(revision(cart, userId), update, Cart.class).getMatchedCount() != 0) return;
		}
		throw cartChanged();
	}

	private CartResponse view(Cart cart) {
		if (cart == null || cart.getItems().isEmpty()) {
			return new CartResponse(List.of(), 0, 0, 0, 0, false, false);
		}
		return view(cart, loadProducts(cart));
	}

	Map<ObjectId, Product> loadProducts(Cart cart) {
		List<ObjectId> ids = cart.getItems().stream().map(CartItem::getProductId).distinct().toList();
		return products.findAllById(ids).stream()
				.collect(Collectors.toMap(Product::getId, Function.identity()));
	}

	CartResponse view(Cart cart, Map<ObjectId, Product> byProduct) {
		List<ObjectId> categoryIds = byProduct.values().stream().map(Product::getCategoryId).distinct().toList();
		Map<ObjectId, Category> byCategory = categoryIds.isEmpty() ? Map.of()
				: categories.findAllById(categoryIds).stream()
						.collect(Collectors.toMap(Category::getId, Function.identity()));

		List<CartItemResponse> rows = new ArrayList<>();
		long subtotal = 0;
		long totalQuantity = 0;
		boolean hasIssues = false;
		for (CartItem item : cart.getItems()) {
			Product product = byProduct.get(item.getProductId());
			Category category = product == null ? null : byCategory.get(product.getCategoryId());
			ProductVariant variant = findVariant(product, CatalogRules.sku(item.getSku()));
			CartItemIssueResponse issue = availability(product, category, variant, item.getQuantity());
			long price = product == null ? 0 : product.getPrice();
			Long totalPrice = lineTotal(price, item.getQuantity());
			if (issue == null && (totalPrice == null || totalPrice > Long.MAX_VALUE - OrderPricing.SHIPPING_FEE - subtotal)) {
				issue = issue(Type.AMOUNT_OVERFLOW, "Giá trị dòng vượt giới hạn tính tiền. Vui lòng giảm số lượng.");
			}
			if (issue == null) subtotal += totalPrice;
			else hasIssues = true;
			totalQuantity += item.getQuantity();
			rows.add(response(item, product, variant, price, totalPrice, issue));
		}
		long shippingFee = rows.stream().anyMatch(row -> row.issue() == null) ? OrderPricing.SHIPPING_FEE : 0;
		return new CartResponse(List.copyOf(rows), subtotal, shippingFee, subtotal + shippingFee,
				totalQuantity, hasIssues, !hasIssues);
	}

	private CartItemResponse response(CartItem item, Product product, ProductVariant variant, long price,
			Long totalPrice, CartItemIssueResponse issue) {
		return new CartItemResponse(item.getProductId().toHexString(), item.getSku(), item.getQuantity(),
				product == null ? "Sản phẩm không xác định" : product.getName(),
				product == null ? "" : product.getBrand(),
				this.images.resolve(product == null ? null : product.getImages()).getFirst(),
				variant == null ? null : variant.getSize(), variant == null ? null : variant.getColor(),
				price, variant == null ? 0 : variant.getStock(), totalPrice, issue);
	}

	private Long lineTotal(long price, int quantity) {
		try {
			return OrderPricing.lineTotal(price, quantity);
		} catch (ArithmeticException ex) {
			return null;
		}
	}

	private ProductVariant requireAvailable(ObjectId id, String sku, long quantity) {
		Product product = products.findById(id)
				.orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sản phẩm."));
		Category category = categories.findById(product.getCategoryId()).orElse(null);
		ProductVariant variant = findVariant(product, sku);
		CartItemIssueResponse issue = availability(product, category, variant, quantity);
		if (issue != null) {
			String code = issue.type() == Type.OUT_OF_STOCK ? Type.INSUFFICIENT_STOCK.name() : issue.type().name();
			throw new ConflictException(code, issue.message());
		}
		return variant;
	}

	private CartItemIssueResponse availability(Product product, Category category, ProductVariant variant, long quantity) {
		if (product == null) return issue(Type.PRODUCT_NOT_FOUND, "Sản phẩm không còn tồn tại.");
		if (!Boolean.TRUE.equals(product.getStatus())) {
			return issue(Type.PRODUCT_INACTIVE, "Sản phẩm đã ngừng kinh doanh.");
		}
		if (category == null || !Boolean.TRUE.equals(category.getStatus())) {
			return issue(Type.CATEGORY_INACTIVE, "Danh mục của sản phẩm không còn hoạt động.");
		}
		if (variant == null || !Boolean.TRUE.equals(variant.getStatus())) {
			return issue(Type.VARIANT_UNAVAILABLE, "Biến thể không tồn tại hoặc đã ngừng bán.");
		}
		if (variant.getStock() <= 0) return issue(Type.OUT_OF_STOCK, "Biến thể đã hết hàng.");
		if (quantity > variant.getStock()) {
			return issue(Type.INSUFFICIENT_STOCK, "Chỉ còn " + variant.getStock() + " sản phẩm cho biến thể này.");
		}
		return null;
	}

	private CartItemIssueResponse issue(Type type, String message) {
		return new CartItemIssueResponse(type, message);
	}

	static ProductVariant findVariant(Product product, String sku) {
		if (product == null) return null;
		return product.getVariants().stream().filter(v -> CatalogRules.sku(v.getSku()).equals(sku)).findFirst().orElse(null);
	}

	private CartItem findLine(Cart cart, ObjectId id, String sku) {
		if (cart == null) return null;
		return cart.getItems().stream().filter(item -> item.getProductId().equals(id)
				&& CatalogRules.sku(item.getSku()).equals(sku)).findFirst().orElse(null);
	}

	private CartItem item(ObjectId id, String sku, int quantity) {
		CartItem item = new CartItem();
		item.setProductId(id);
		item.setSku(sku);
		item.setQuantity(quantity);
		return item;
	}

	private void insert(Cart cart) {
		// Write the agreed BSON shape without Spring Data type metadata.
		Document document = new Document("_id", cart.getId()).append("userId", cart.getUserId())
				.append("items", cart.getItems().stream().map(this::storedLine).toList())
				.append("updatedAt", Date.from(cart.getUpdatedAt()));
		mongo.execute(Cart.class, collection -> collection.insertOne(document));
	}

	private Document storedLine(CartItem item) {
		return new Document("productId", item.getProductId()).append("sku", item.getSku())
				.append("quantity", item.getQuantity());
	}

	private String sku(String value) {
		String normalized = CatalogRules.sku(value);
		if (normalized.isEmpty() || value.length() > 80) {
			throw new BadRequestException("sku", "Vui lòng cung cấp SKU tối đa 80 ký tự.");
		}
		return normalized;
	}

	private Query revision(Cart cart, ObjectId userId) {
		return Query.query(Criteria.where("_id").is(cart.getId())
				.and("userId").is(userId).and("updatedAt").is(cart.getUpdatedAt()));
	}

	void clearConfirmed(Cart cart, ObjectId userId) {
		Query query = revision(cart, userId);
		query.addCriteria(Criteria.where("items").is(cart.getItems().stream().map(this::storedLine).toList()));
		Update update = new Update().set("items", List.of()).set("updatedAt", nextRevision(cart.getUpdatedAt()));
		if (mongo.updateFirst(query, update, Cart.class).getMatchedCount() != 1) throw cartChanged();
	}

	private void matchLine(Query query, CartItem line) {
		query.addCriteria(Criteria.where("items").elemMatch(
				Criteria.where("productId").is(line.getProductId()).and("sku").is(line.getSku())));
	}

	private Cart apply(Query query, Update update, Cart cart) {
		return mongo.findAndModify(query, update.set("updatedAt", nextRevision(cart.getUpdatedAt())),
				FindAndModifyOptions.options().returnNew(true), Cart.class);
	}

	private Instant nextRevision(Instant previous) {
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		return previous == null || now.isAfter(previous) ? now : previous.plusMillis(1);
	}

	private ConflictException cartChanged() {
		return new ConflictException("CART_CHANGED", "Giỏ hàng vừa thay đổi. Vui lòng tải lại.");
	}
}
