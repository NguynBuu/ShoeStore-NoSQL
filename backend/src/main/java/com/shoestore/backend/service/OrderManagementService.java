package com.shoestore.backend.service;

import com.mongodb.MongoException;
import com.mongodb.MongoSocketException;
import com.mongodb.MongoTimeoutException;
import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.OrderItem;
import com.shoestore.backend.dto.request.CancelOrderRequest;
import com.shoestore.backend.dto.request.OrderSearchRequest;
import com.shoestore.backend.dto.request.UpdateOrderStatusRequest;
import com.shoestore.backend.dto.response.AdminOrderResponse;
import com.shoestore.backend.dto.response.OrderDetailResponse;
import com.shoestore.backend.dto.response.OrderPageResponse;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.enums.PaymentMethod;
import com.shoestore.backend.enums.PaymentStatus;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.repository.ProductRepository;
import jakarta.validation.Validator;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.bson.BsonType;
import org.bson.types.ObjectId;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class OrderManagementService {
	private static final String RETRY = "Hủy đơn đang bị gián đoạn. Vui lòng kiểm tra đơn rồi gửi lại yêu cầu.";
	private final OrderQueries orders;
	private final ProductRepository products;
	private final MongoTemplate mongo;
	private final Validator validator;
	private final ReviewService reviews;
	private final TransactionTemplate transactions;
	private final StripeCheckoutClient stripe;
	private final StripeRefundService refunds;

	OrderManagementService(OrderQueries orders, ProductRepository products, MongoTemplate mongo,
			Validator validator, MongoTransactionManager manager, ReviewService reviews, StripeCheckoutClient stripe, StripeRefundService refunds) {
		this.orders = orders;
		this.products = products;
		this.mongo = mongo;
		this.validator = validator;
		this.reviews = reviews;
		this.transactions = new TransactionTemplate(manager);
		this.stripe = stripe;
		this.refunds = refunds;
	}

	public OrderPageResponse<OrderDetailResponse> customerOrders(ObjectId owner, OrderSearchRequest search) {
		CatalogRules.validate(validator, search);
		return orders.forCustomer(owner, search);
	}

	public OrderPageResponse<AdminOrderResponse> adminOrders(OrderSearchRequest search) {
		CatalogRules.validate(validator, search);
		return orders.forAdmin(search);
	}

	public OrderDetailResponse customerOrder(ObjectId owner, String id) {
		Order order = requireForActor(CatalogRules.id(id, "id"), owner);
		return OrderResponses.detail(order, reviews.orderMetadata(order));
	}

	public AdminOrderResponse adminOrder(String id) {
		return admin(orders.require(CatalogRules.id(id, "id"), null));
	}

	public OrderDetailResponse cancelCustomer(ObjectId owner, String id, CancelOrderRequest request) {
		CatalogRules.validate(validator, request);
		return OrderResponses.detail(cancel(CatalogRules.id(id, "id"), owner, reason(request.reason())));
	}

	public OrderDetailResponse confirmReceived(ObjectId owner, String id) {
		Order order = complete(CatalogRules.id(id, "id"), owner);
		return OrderResponses.detail(order, reviews.orderMetadata(order));
	}

	public AdminOrderResponse changeStatus(String id, UpdateOrderStatusRequest request) {
		CatalogRules.validate(validator, request);
		ObjectId orderId = CatalogRules.id(id, "id");
		OrderStatus next;
		try {
			next = OrderStatus.valueOf(request.status());
		} catch (IllegalArgumentException ex) {
			throw new BadRequestException("status", "Trạng thái đơn hàng không hợp lệ.");
		}

		if (next == OrderStatus.CANCELLED) return admin(cancel(orderId, null, reason(request.reason())));
		if (next == OrderStatus.COMPLETED) return admin(complete(orderId, null));
		Order current = orders.require(orderId, null);
		OrderTransitions.check(current.getStatus(), next, false);
		if (current.getStatus() != next) requirePaidStripe(current);
		return admin(current.getStatus() == next ? current : updateStatus(current, null, next, null));
	}

	private Order complete(ObjectId orderId, ObjectId owner) {
		Order current = requireForActor(orderId, owner);
		OrderTransitions.check(current.getStatus(), OrderStatus.COMPLETED, owner != null);
		if (current.getStatus() == OrderStatus.COMPLETED) return current;
		requirePaidStripe(current);
		try {
			return updateStatus(current, owner, OrderStatus.COMPLETED, null);
		} catch (ConflictException ex) {
			// The other actor may have completed the same order concurrently.
			Order observed = requireForActor(orderId, owner);
			if (observed.getStatus() == OrderStatus.COMPLETED) return observed;
			throw ex;
		}
	}

	void cancelUnattachedStripe(ObjectId orderId) {
		cancel(orderId, null, "Không thể khởi tạo thanh toán Stripe Sandbox.", CancellationMode.UNATTACHED);
	}

	void cancelExpiredStripe(ObjectId orderId) {
		cancel(orderId, null, "Phiên thanh toán Stripe Sandbox đã hết hạn.", CancellationMode.EXPIRED);
	}

	private Order cancel(ObjectId orderId, ObjectId owner, String reason) {
		return cancel(orderId, owner, reason, CancellationMode.REQUEST);
	}

	private Order cancel(ObjectId orderId, ObjectId owner, String reason, CancellationMode mode) {
		Order current = requireForActor(orderId, owner);
		OrderTransitions.check(current.getStatus(), OrderStatus.CANCELLED, owner != null);
		if (current.getStatus() == OrderStatus.CANCELLED) return afterCancellation(current, mode);
		if (mode != CancellationMode.REQUEST && current.getPaymentMethod() != PaymentMethod.STRIPE) throw stripeChanged();
		StripeCancellation payment = prepareStripeCancellation(current, mode);
		Order cancelled = cancelInDatabase(orderId, owner, reason, payment);
		return afterCancellation(cancelled, mode);
	}

	private Order afterCancellation(Order order, CancellationMode mode) {
		if (mode == CancellationMode.REQUEST && order.getPaymentMethod() == PaymentMethod.STRIPE
				&& order.getPayment().getStatus() == PaymentStatus.REFUND_PENDING) return refunds.tryRefund(order);
		return order;
	}

	private StripeCancellation prepareStripeCancellation(Order order, CancellationMode mode) {
		if (order.getPaymentMethod() != PaymentMethod.STRIPE) return null;
		var payment = order.getPayment();
		if (payment == null) throw stripeChanged();
		String sessionId = payment.getCheckoutSessionId();
		if (mode == CancellationMode.UNATTACHED && sessionId != null) throw stripeChanged();
		String intent = null;
		if (payment.getStatus() == PaymentStatus.PAID) {
			intent = payment.getPaymentIntentId();
			if (intent == null) throw stripeChanged();
		} else if (payment.getStatus() == PaymentStatus.UNPAID) {
			if (sessionId != null) {
				var session = stripe.closeOrObservePaid(order);
				if (session.paid()) intent = session.paymentIntentId();
			}
		} else {
			throw stripeChanged();
		}
		if (intent != null && mode != CancellationMode.REQUEST) throw stripeChanged();
		return new StripeCancellation(sessionId, intent);
	}

	private enum CancellationMode { REQUEST, UNATTACHED, EXPIRED }

	private record StripeCancellation(String sessionId, String paidIntent) {}

	private Order cancelInDatabase(ObjectId orderId, ObjectId owner, String reason, StripeCancellation payment) {
		OrderTransactions.requirePrimary(mongo, "Hủy đơn và hoàn tồn cần MongoDB replica set có nút PRIMARY.");

		for (int attempt = 1; attempt <= OrderTransactions.ATTEMPTS; attempt++) {
			try {
				return Objects.requireNonNull(transactions.execute(status -> cancelInTransaction(orderId, owner, reason, payment)));
			} catch (RuntimeException ex) {
				if (OrderTransactions.hasLabel(ex, MongoException.UNKNOWN_TRANSACTION_COMMIT_RESULT_LABEL)) {
					return reconcileCancellation(orderId, owner);
				}
				if (!OrderTransactions.hasLabel(ex, MongoException.TRANSIENT_TRANSACTION_ERROR_LABEL)) throw ex;
				if (attempt < OrderTransactions.ATTEMPTS) OrderTransactions.pauseBeforeRetry(attempt, RETRY);
			}
		}
		throw new CheckoutUnavailableException("TRANSACTION_RETRY_REQUIRED", RETRY);
	}

	private Order cancelInTransaction(ObjectId orderId, ObjectId owner, String reason, StripeCancellation payment) {
		Order current = requireForActor(orderId, owner);
		OrderTransitions.check(current.getStatus(), OrderStatus.CANCELLED, owner != null);
		if (current.getStatus() == OrderStatus.CANCELLED) return current;
		if (current.getPaymentMethod() == PaymentMethod.STRIPE) {
			var currentPayment = current.getPayment();
			if (payment == null || currentPayment == null || !Objects.equals(payment.sessionId(), currentPayment.getCheckoutSessionId())) throw stripeChanged();
			if (currentPayment.getStatus() == PaymentStatus.PAID) {
				if (payment.paidIntent() == null || !payment.paidIntent().equals(currentPayment.getPaymentIntentId())) throw stripeChanged();
			} else if (currentPayment.getStatus() != PaymentStatus.UNPAID) throw stripeChanged();
		}

		if (current.getItems() == null || current.getItems().isEmpty()) throw restockUnavailable();
		Order cancelled = updateStatus(current, owner, OrderStatus.CANCELLED, reason, payment == null ? null : payment.paidIntent());
		var ids = current.getItems().stream().map(OrderItem::getProductId).distinct().toList();
		Map<ObjectId, Product> catalog = products.findAllById(ids).stream()
				.collect(Collectors.toMap(Product::getId, Function.identity()));
		for (OrderItem item : current.getItems()) restore(item, catalog.get(item.getProductId()));
		return cancelled;
	}

	private void restore(OrderItem item, Product product) {
		if (product == null || product.getVariants() == null || item.getSku() == null
				|| item.getQuantity() == null || item.getQuantity() <= 0
				|| product.getVariants().stream().filter(variant -> item.getSku().equals(variant.getSku())).count() != 1) {
			throw restockUnavailable();
		}
		int quantity = item.getQuantity();
		Criteria variant = Criteria.where("sku").is(item.getSku()).and("stock").type(BsonType.INT32.getValue())
				.gte(0).lte(Integer.MAX_VALUE - quantity);
		var query = CatalogQueries.revision(product).addCriteria(Criteria.where("variants").elemMatch(variant));
		Instant revision = CatalogQueries.nextRevision(product);
		Update update = new Update().inc("variants.$.stock", quantity).set("updatedAt", revision);
		if (mongo.updateFirst(query, update, Product.class).getModifiedCount() != 1) throw restockUnavailable();
		product.setUpdatedAt(revision);
	}

	private Order updateStatus(Order current, ObjectId owner, OrderStatus next, String reason) {
		return updateStatus(current, owner, next, reason, null);
	}

	private Order updateStatus(Order current, ObjectId owner, OrderStatus next, String reason, String paidIntent) {
		var query = OrderQueries.scope(current.getId(), owner).addCriteria(
				Criteria.where("status").is(current.getStatus()).and("updatedAt").is(current.getUpdatedAt()));
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		if (!now.isAfter(current.getUpdatedAt())) now = current.getUpdatedAt().plusMillis(1);
		Update update = new Update().set("status", next).set("updatedAt", now);
		if (next == OrderStatus.COMPLETED) {
			update.set("completedAt", now).unset("cancelledAt").unset("cancelReason");
		}
		if (next == OrderStatus.CANCELLED) {
			update.set("cancelledAt", now).set("cancelReason", reason).unset("completedAt");
		}
		if (current.getPaymentMethod() == PaymentMethod.COD
				&& (next == OrderStatus.COMPLETED || next == OrderStatus.CANCELLED)) {
			update.set("payment", OrderPayments.cod(current.getTotalAmount(), next, now));
		} else if (current.getPaymentMethod() == PaymentMethod.STRIPE && next == OrderStatus.CANCELLED) {
			if (paidIntent == null) {
				update.set("payment.status", PaymentStatus.VOIDED);
			} else {
				update.set("payment.status", PaymentStatus.REFUND_PENDING).set("payment.paymentIntentId", paidIntent)
						.set("payment.refundAttempt", 0);
				if (current.getPayment().getPaidAt() == null) update.set("payment.paidAt", now);
			}
		}
		Order changed = mongo.findAndModify(query, update, FindAndModifyOptions.options().returnNew(true), Order.class);
		if (changed == null) throw new ConflictException("ORDER_CHANGED", "Đơn hàng vừa thay đổi. Vui lòng tải lại.");
		return changed;
	}

	private void requirePaidStripe(Order order) {
		if (order.getPaymentMethod() == PaymentMethod.STRIPE
				&& (order.getPayment() == null || order.getPayment().getStatus() != PaymentStatus.PAID)) {
			throw new ConflictException("PAYMENT_REQUIRED", "Đơn Stripe chưa được xác minh thanh toán.");
		}
	}


	private ConflictException stripeChanged() {
		return new ConflictException("ORDER_CHANGED", "Phiên thanh toán vừa thay đổi. Vui lòng tải lại.");
	}

	private Order reconcileCancellation(ObjectId id, ObjectId owner) {
		try {
			Order observed = orders.findCommitted(id, owner);
			if (observed != null && observed.getStatus() == OrderStatus.CANCELLED) return observed;
		} catch (DataAccessResourceFailureException | MongoSocketException | MongoTimeoutException ex) {
			// A majority read could not confirm the commit.
		}
		throw new CheckoutUnavailableException("ORDER_CANCEL_COMMIT_UNKNOWN",
				"Chưa thể xác nhận kết quả hủy. Vui lòng kiểm tra đơn rồi gửi lại yêu cầu nếu cần.");
	}

	private AdminOrderResponse admin(Order order) {
		return OrderResponses.admin(order, orders.findCustomer(order.getUserId()));
	}

	private Order requireForActor(ObjectId id, ObjectId owner) {
		Order order = orders.require(id, owner);
		if (owner != null && !owner.equals(order.getUserId())) {
			throw new ResourceNotFoundException("Không tìm thấy đơn hàng.");
		}
		return order;
	}

	private String reason(String input) {
		String normalized = CatalogRules.clean(input);
		if (normalized.isEmpty()) throw new BadRequestException("reason", "Vui lòng nhập lý do hủy đơn.");
		return normalized;
	}

	private ConflictException restockUnavailable() {
		return new ConflictException("ORDER_RESTOCK_UNAVAILABLE",
				"Không thể hoàn tồn một biến thể trong đơn. Đơn hàng chưa bị hủy.");
	}
}
