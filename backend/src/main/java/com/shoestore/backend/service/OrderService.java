package com.shoestore.backend.service;

import com.mongodb.MongoException;
import com.mongodb.MongoSocketException;
import com.mongodb.MongoTimeoutException;
import com.shoestore.backend.document.Cart;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.OrderItem;
import com.shoestore.backend.dto.request.CheckoutRequest;
import com.shoestore.backend.dto.response.CartItemResponse;
import com.shoestore.backend.dto.response.OrderItemResponse;
import com.shoestore.backend.dto.response.OrderResponse;
import com.shoestore.backend.dto.response.ShippingAddressResponse;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.repository.CartRepository;
import com.shoestore.backend.service.CheckoutConfirmation.LineKey;
import jakarta.validation.Validator;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;
import org.bson.types.ObjectId;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class OrderService {
	private static final Pattern KEY = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._:-]{0,127}");
	private static final int TRANSACTION_ATTEMPTS = 5;
	private final CartRepository carts;
	private final CartService cartService;
	private final CheckoutDatabase checkoutDatabase;
	private final MongoTemplate mongo;
	private final Validator validator;
	private final TransactionTemplate transactions;

	OrderService(CartRepository carts, CartService cartService, CheckoutDatabase checkoutDatabase, MongoTemplate mongo,
			Validator validator, MongoTransactionManager manager) {
		this.carts = carts;
		this.cartService = cartService;
		this.checkoutDatabase = checkoutDatabase;
		this.mongo = mongo;
		this.validator = validator;
		this.transactions = new TransactionTemplate(manager);
	}

	public CheckoutResult checkout(ObjectId userId, String key, CheckoutRequest request) {
		if (key == null || !KEY.matcher(key).matches()) {
			throw new BadRequestException("Idempotency-Key", "Vui lòng cung cấp khóa đặt hàng hợp lệ từ 1 đến 128 ký tự.");
		}
		CatalogRules.validate(validator, request);
		CheckoutConfirmation confirmation = CheckoutConfirmation.from(request);
		checkoutDatabase.requireAvailable();

		for (int attempt = 1; attempt <= TRANSACTION_ATTEMPTS; attempt++) {
			try {
				return Objects.requireNonNull(transactions.execute(status -> place(userId, key, confirmation)));
			} catch (RuntimeException ex) {
				if (hasLabel(ex, MongoException.UNKNOWN_TRANSACTION_COMMIT_RESULT_LABEL)) {
					return reconcileUnknownCommit(userId, key, confirmation);
				}
				if (ex instanceof DuplicateKeyException) {
					Order existing = checkoutDatabase.findCommitted(userId, key);
					if (existing != null) return replay(existing, confirmation);
				} else if (!hasLabel(ex, MongoException.TRANSIENT_TRANSACTION_ERROR_LABEL)) {
					throw ex;
				}
				if (attempt < TRANSACTION_ATTEMPTS) pauseBeforeRetry(attempt);
			}
		}
		throw new CheckoutUnavailableException("TRANSACTION_RETRY_REQUIRED",
				"Đặt hàng đang bận. Vui lòng gửi lại cùng nội dung và khóa đặt hàng.");
	}

	private CheckoutResult place(ObjectId userId, String key, CheckoutConfirmation confirmation) {
		Order existing = checkoutDatabase.findInTransaction(userId, key);
		if (existing != null) return replay(existing, confirmation);

		Cart cart = carts.findByUserId(userId).orElse(null);
		if (cart == null || cart.getItems().isEmpty()) {
			throw new ConflictException("CART_EMPTY", "Giỏ hàng đang trống.");
		}
		verifyItems(cart, confirmation);
		var products = cartService.loadProducts(cart);
		var view = cartService.view(cart, products);
		for (CartItemResponse line : view.items()) {
			if (line.issue() != null) {
				String code = switch (line.issue().type()) {
					case OUT_OF_STOCK -> "INSUFFICIENT_STOCK";
					case PRODUCT_INACTIVE -> "PRODUCT_UNAVAILABLE";
					default -> line.issue().type().name();
				};
				throw new ConflictException(code, line.issue().message());
			}
			var expected = confirmation.lines().get(LineKey.of(new ObjectId(line.productId()), line.sku()));
			if (line.price() <= 0 || expected.unitPrice() != line.price()) {
				throw new ConflictException("PRICE_CHANGED", "Giá sản phẩm đã thay đổi. Vui lòng xác nhận lại.");
			}
		}

		Order order = newOrder(userId, key, confirmation, view.items());
		for (OrderItem line : order.getItems()) decrement(products.get(line.getProductId()), line);
		cartService.clearConfirmed(cart, userId);
		checkoutDatabase.insert(order);
		return new CheckoutResult(response(order), false);
	}

	private void verifyItems(Cart cart, CheckoutConfirmation confirmation) {
		var seen = new HashSet<LineKey>();
		if (cart.getItems().size() != confirmation.lines().size()) throw changedCart();
		for (var item : cart.getItems()) {
			LineKey id = LineKey.of(item.getProductId(), item.getSku());
			var expected = confirmation.lines().get(id);
			if (!seen.add(id) || expected == null || expected.quantity() != item.getQuantity()) throw changedCart();
		}
	}

	private ConflictException changedCart() {
		return new ConflictException("CART_CHANGED", "Giỏ hàng vừa thay đổi. Vui lòng tải lại và xác nhận.");
	}

	private Order newOrder(ObjectId userId, String key, CheckoutConfirmation confirmation,
			List<CartItemResponse> lines) {
		Order order = new Order();
		ObjectId id = new ObjectId();
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		order.setId(id);
		order.setOrderCode("ORD" + id.toHexString().toUpperCase(Locale.ROOT));
		order.setUserId(userId);
		order.setIdempotencyKey(key);
		order.setRequestFingerprint(confirmation.fingerprint());
		order.setShippingAddress(confirmation.address());
		order.setPaymentMethod(PaymentMethod.COD);
		order.setStatus(OrderStatus.PENDING);
		order.setCreatedAt(now);
		order.setUpdatedAt(now);
		List<OrderItem> items = lines.stream().map(this::snapshot).toList();
		long subtotal = 0;
		try {
			for (OrderItem item : items) subtotal = Math.addExact(subtotal, item.getTotalPrice());
			order.setTotalAmount(Math.addExact(subtotal, OrderPricing.SHIPPING_FEE));
		} catch (ArithmeticException ex) {
			throw new ConflictException("AMOUNT_OVERFLOW", "Giá trị đơn hàng vượt giới hạn tính tiền.");
		}
		order.setItems(items);
		order.setSubtotal(subtotal);
		order.setShippingFee(OrderPricing.SHIPPING_FEE);
		return order;
	}

	private OrderItem snapshot(CartItemResponse line) {
		OrderItem item = new OrderItem();
		item.setProductId(new ObjectId(line.productId()));
		item.setSku(line.sku());
		item.setProductName(line.name());
		item.setImage(line.image());
		item.setSize(line.size());
		item.setColor(line.color());
		item.setUnitPrice(line.price());
		item.setQuantity(line.quantity());
		item.setTotalPrice(line.totalPrice());
		return item;
	}

	private void decrement(Product product, OrderItem item) {
		var variant = CartService.findVariant(product, CatalogRules.sku(item.getSku()));
		Criteria available = Criteria.where("sku").is(variant.getSku()).and("status").is(true)
				.and("stock").gte(item.getQuantity());
		var query = CatalogQueries.revision(product).addCriteria(Criteria.where("status").is(true)
				.and("price").is(item.getUnitPrice()).and("variants").elemMatch(available));
		Instant revision = CatalogQueries.nextRevision(product);
		Update update = new Update().inc("variants.$.stock", -item.getQuantity()).set("updatedAt", revision);
		if (mongo.updateFirst(query, update, Product.class).getModifiedCount() != 1) {
			throw new ConflictException("INSUFFICIENT_STOCK", "Sản phẩm hoặc tồn kho vừa thay đổi. Vui lòng tải lại giỏ.");
		}
		product.setUpdatedAt(revision);
	}

	private CheckoutResult reconcileUnknownCommit(ObjectId userId, String key, CheckoutConfirmation confirmation) {
		try {
			Order existing = checkoutDatabase.findCommitted(userId, key);
			if (existing != null) return replay(existing, confirmation);
		} catch (DataAccessResourceFailureException | MongoSocketException | MongoTimeoutException ex) {
			// The original transaction outcome is still unclear.
		}
		throw new CheckoutUnavailableException("CHECKOUT_COMMIT_UNKNOWN",
				"Chưa thể xác nhận kết quả đặt hàng. Vui lòng gửi lại cùng nội dung và khóa đặt hàng.");
	}

	private CheckoutResult replay(Order order, CheckoutConfirmation confirmation) {
		if (!confirmation.fingerprint().equals(order.getRequestFingerprint())) {
			throw new ConflictException("IDEMPOTENCY_CONFLICT", "Khóa đặt hàng đã được sử dụng với nội dung khác.");
		}
		return new CheckoutResult(response(order), true);
	}

	private boolean hasLabel(Throwable error, String label) {
		for (Throwable cause = error; cause != null; cause = cause.getCause()) {
			if (cause instanceof MongoException mongoError && mongoError.hasErrorLabel(label)) return true;
		}
		return false;
	}

	private void pauseBeforeRetry(int attempt) {
		try {
			Thread.sleep(15L * attempt);
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new CheckoutUnavailableException("TRANSACTION_RETRY_REQUIRED",
					"Đặt hàng bị gián đoạn. Vui lòng gửi lại cùng nội dung và khóa đặt hàng.");
		}
	}

	private OrderResponse response(Order order) {
		var items = order.getItems().stream().map(item -> new OrderItemResponse(item.getProductId().toHexString(),
				item.getSku(), item.getProductName(), item.getImage(), item.getSize(), item.getColor(),
				item.getUnitPrice(), item.getQuantity(), item.getTotalPrice())).toList();
		var address = order.getShippingAddress();
		var shipping = new ShippingAddressResponse(address.getRecipientName(), address.getPhone(),
				address.getAddress(), address.getProvince(), address.getNote());
		return new OrderResponse(order.getId().toHexString(), order.getOrderCode(), items, shipping, order.getSubtotal(),
				order.getShippingFee(), order.getTotalAmount(), order.getPaymentMethod(), order.getStatus(),
				order.getCreatedAt(), order.getUpdatedAt());
	}

	public record CheckoutResult(OrderResponse order, boolean replayed) {
	}
}
