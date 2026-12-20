package com.shoestore.backend.service;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.document.Review;
import com.shoestore.backend.document.User;
import com.shoestore.backend.dto.request.ChangePasswordRequest;
import com.shoestore.backend.dto.request.LoginRequest;
import com.shoestore.backend.dto.request.ProfileRequest;
import com.shoestore.backend.dto.request.RegisterRequest;
import com.shoestore.backend.dto.response.AdminUsersResponse;
import com.shoestore.backend.dto.response.PageResponse;
import com.shoestore.backend.dto.response.PublicUserResponse;
import com.shoestore.backend.enums.Role;
import com.shoestore.backend.enums.UserStatus;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.exception.ResourceNotFoundException;
import com.shoestore.backend.exception.UnauthorizedException;
import com.shoestore.backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class UserService {
	private static final Sort NEWEST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id"));
	private static final Pattern PHONE = Pattern.compile("(?:0|\\+84)[35789]\\d{8}");
	private static final int MAX_PASSWORD_BYTES = 72;

	private final UserRepository users;
	private final MongoTemplate mongo;
	private final CatalogQueries queries;
	private final PasswordEncoder passwords;
	private final String dummyPasswordHash;

	UserService(UserRepository users, MongoTemplate mongo, CatalogQueries queries, PasswordEncoder passwords) {
		this.users = users;
		this.mongo = mongo;
		this.queries = queries;
		this.passwords = passwords;
		dummyPasswordHash = passwords.encode(UUID.randomUUID().toString());
	}

	public PublicUserResponse register(RegisterRequest request) {
		String name = fullName(request.fullName());
		String phone = phone(request.phone());
		newPassword(request.password(), "password");
		String email = request.email();
		if (!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) {
			throw new BadRequestException("email", "Email không hợp lệ.");
		}
		if (users.findByEmailIgnoreCase(email).isPresent()) throw duplicateEmail();

		User user = new User();
		user.setFullName(name);
		user.setEmail(email);
		user.setPhone(phone);
		user.setPasswordHash(passwords.encode(request.password()));
		user.setRole(Role.CUSTOMER);
		user.setStatus(true);
		user.setCreatedAt(Instant.now().truncatedTo(ChronoUnit.MILLIS));
		user.setUpdatedAt(user.getCreatedAt());
		try {
			return PublicUserResponse.from(users.insert(user));
		} catch (DuplicateKeyException ex) {
			throw duplicateEmail();
		}
	}

	public User verifyCredentials(LoginRequest request) {
		if (overPasswordLimit(request.password())) throw invalidCredentials();
		String email = request.email().strip().toLowerCase(Locale.ROOT);
		User user = users.findByEmailIgnoreCase(email).orElse(null);
		String hash = user == null || user.getPasswordHash() == null ? dummyPasswordHash : user.getPasswordHash();
		boolean matches = passwords.matches(request.password(), hash);
		if (!matches || user == null || user.getPasswordHash() == null || user.getRole() == null
				|| !Boolean.TRUE.equals(user.getStatus())) {
			throw invalidCredentials();
		}
		return user;
	}

	public PublicUserResponse profile(String accountId, long revision) {
		return PublicUserResponse.from(currentUser(accountId, revision));
	}

	public User updateProfile(String accountId, long revision, ProfileRequest request) {
		String name = fullName(request.fullName());
		String phone = phone(request.phone());
		User user = currentUser(accountId, revision);
		Update change = Update.update("fullName", name).set("phone", phone);
		return applyChange(user, Criteria.where("status").is(true), change);
	}

	public void changePassword(String accountId, long revision, ChangePasswordRequest request) {
		newPassword(request.newPassword(), "newPassword");
		if (request.confirmPassword() != null && !request.newPassword().equals(request.confirmPassword())) {
			throw new BadRequestException("confirmPassword", "Mật khẩu xác nhận không khớp.");
		}
		User user = currentUser(accountId, revision);
		if (overPasswordLimit(request.currentPassword()) || user.getPasswordHash() == null
				|| !passwords.matches(request.currentPassword(), user.getPasswordHash())) {
			throw new BadRequestException("currentPassword", "Mật khẩu hiện tại không đúng.");
		}
		if (request.newPassword().equals(request.currentPassword())) {
			throw new BadRequestException("newPassword", "Mật khẩu mới phải khác mật khẩu hiện tại.");
		}
		applyChange(user, Criteria.where("status").is(true), Update.update("passwordHash", passwords.encode(request.newPassword())));
	}

	public AdminUsersResponse listCustomers(String keyword, UserStatus status, Integer page, Integer size) {
		int current = CatalogRules.page(page);
		int limit = CatalogRules.size(size);
		Query query = Query.query(Criteria.where("role").is(Role.CUSTOMER));
		String text = CatalogRules.search(keyword);
		if (!text.isEmpty()) {
			Pattern pattern = CatalogRules.contains(text);
			query.addCriteria(new Criteria().orOperator(Criteria.where("fullName").regex(pattern),
					Criteria.where("email").regex(pattern), Criteria.where("phone").regex(pattern)));
		}
		if (status != null) query.addCriteria(Criteria.where("status").is(status.active()));

		long total = mongo.count(query, User.class);
		query.fields().exclude("passwordHash");
		List<User> rows = mongo.find(query.with(NEWEST).skip((long) (current - 1) * limit).limit(limit), User.class);
		Map<ObjectId, Document> totals = orderTotals(rows.stream().map(User::getId).toList());
		List<AdminUsersResponse.Row> result = rows.stream().map(user -> {
			Document stats = totals.get(user.getId());
			return new AdminUsersResponse.Row(PublicUserResponse.from(user), metric(stats, "orderCount"), metric(stats, "totalSpent"));
		}).toList();
		long customers = mongo.count(Query.query(Criteria.where("role").is(Role.CUSTOMER)), User.class);
		long active = mongo.count(Query.query(Criteria.where("role").is(Role.CUSTOMER).and("status").is(true)), User.class);
		return new AdminUsersResponse(PageResponse.of(result, current, limit, total),
				new AdminUsersResponse.Summary(customers, active, customers - active));
	}

	public AdminUsersResponse.Detail customerDetail(String id) {
		User customer = requireCustomer(CatalogRules.id(id, "id"));
		ObjectId userId = customer.getId();
		Query orders = Query.query(Criteria.where("userId").is(userId)).with(NEWEST).limit(10);
		orders.fields().include("_id", "orderCode", "createdAt", "totalAmount", "status");
		List<AdminUsersResponse.OrderSummary> recent = mongo.find(orders, Order.class).stream()
				.map(order -> new AdminUsersResponse.OrderSummary(order.getId().toHexString(), order.getOrderCode(),
						order.getCreatedAt().toString(), order.getTotalAmount(), order.getStatus())).toList();
		Document stats = orderTotals(List.of(userId)).get(userId);
		long reviews = mongo.count(Query.query(Criteria.where("userId").is(userId).and("status").ne("DELETED")), Review.class);
		return new AdminUsersResponse.Detail(PublicUserResponse.from(customer), recent,
				new AdminUsersResponse.Stats(metric(stats, "orderCount"), metric(stats, "completed"),
						metric(stats, "totalSpent"), reviews));
	}

	public PublicUserResponse setCustomerStatus(String id, UserStatus status) {
		User customer = requireCustomer(CatalogRules.id(id, "id"));
		if (status == UserStatus.from(customer.getStatus())) return PublicUserResponse.from(customer);
		return PublicUserResponse.from(applyChange(customer, Criteria.where("role").is(Role.CUSTOMER),
				Update.update("status", status.active())));
	}

	private User requireCustomer(ObjectId id) {
		Query query = Query.query(Criteria.where("_id").is(id).and("role").is(Role.CUSTOMER));
		query.fields().exclude("passwordHash");
		User user = mongo.findOne(query, User.class);
		if (user == null) throw new ResourceNotFoundException("Không tìm thấy khách hàng.");
		return user;
	}

	private User currentUser(String id, long revision) {
		return users.findById(new ObjectId(id))
				.filter(user -> Boolean.TRUE.equals(user.getStatus())
						&& (user.getUpdatedAt() == null ? 0 : user.getUpdatedAt().toEpochMilli()) == revision)
				.orElseThrow(() -> new UnauthorizedException("UNAUTHORIZED", "Vui lòng đăng nhập lại."));
	}

	private User applyChange(User user, Criteria condition, Update change) {
		Query query = Query.query(Criteria.where("_id").is(user.getId()).and("updatedAt").is(user.getUpdatedAt()))
				.addCriteria(condition);
		Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
		if (user.getUpdatedAt() != null && !now.isAfter(user.getUpdatedAt())) now = user.getUpdatedAt().plusMillis(1);
		User result = mongo.findAndModify(query, change.set("updatedAt", now),
				FindAndModifyOptions.options().returnNew(true), User.class);
		if (result == null) throw new ConflictException("ACCOUNT_CHANGED", "Tài khoản vừa thay đổi. Vui lòng tải lại.");
		return result;
	}

	private Map<ObjectId, Document> orderTotals(List<ObjectId> ids) {
		if (ids.isEmpty()) return Map.of();
		Document completed = new Document("$eq", List.of("$status", "COMPLETED"));
		return queries.aggregate("orders", List.of(
				new Document("$match", new Document("userId", new Document("$in", ids))),
				new Document("$group", new Document("_id", "$userId").append("orderCount", new Document("$sum", 1))
						.append("completed", new Document("$sum", new Document("$cond", List.of(completed, 1, 0))))
						.append("totalSpent", new Document("$sum", new Document("$cond", List.of(completed, "$totalAmount", 0)))))),
				Document.class).stream().collect(Collectors.toMap(row -> row.getObjectId("_id"), Function.identity()));
	}

	private long metric(Document stats, String key) {
		return stats == null ? 0 : CatalogQueries.number(stats, key);
	}

	private String fullName(String value) {
		String name = CatalogRules.clean(value);
		if (name.length() < 2) throw new BadRequestException("fullName", "Họ tên phải có ít nhất 2 ký tự.");
		return name;
	}

	private String phone(String value) {
		String normalized = value.replaceAll("(?U)\\s+", "");
		if (!PHONE.matcher(normalized).matches()) throw new BadRequestException("phone", "Số điện thoại Việt Nam không hợp lệ.");
		return normalized;
	}

	private void newPassword(String value, String field) {
		if (value.codePointCount(0, value.length()) < 8 || overPasswordLimit(value)) {
			throw new BadRequestException(field, "Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte UTF-8.");
		}
	}

	private boolean overPasswordLimit(String value) {
		return value.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES;
	}

	private ConflictException duplicateEmail() {
		return new ConflictException("DUPLICATE_EMAIL", "Email này đã được đăng ký.");
	}

	private UnauthorizedException invalidCredentials() {
		return new UnauthorizedException("INVALID_CREDENTIALS", "Email hoặc mật khẩu không chính xác.");
	}
}
