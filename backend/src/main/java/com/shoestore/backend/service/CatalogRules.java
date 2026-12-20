package com.shoestore.backend.service;

import com.shoestore.backend.exception.BadRequestException;
import jakarta.validation.Validator;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.bson.Document;
import org.bson.types.ObjectId;

final class CatalogRules {
	static final int LOW_STOCK_THRESHOLD = 5;
	static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private CatalogRules() {
	}

	static void validate(Validator validator, Object request) {
		if (request == null) throw new BadRequestException("request", "Vui lòng cung cấp dữ liệu.");
		Map<String, String> errors = new LinkedHashMap<>();
		validator.validate(request).forEach(error -> errors.putIfAbsent(
				error.getPropertyPath().toString(), error.getMessage()));
		if (!errors.isEmpty()) throw new BadRequestException(errors);
	}

	static ObjectId id(String value, String field) {
		if (value == null || !ObjectId.isValid(value)) {
			throw new BadRequestException(field, "ID phải gồm 24 ký tự hexadecimal.");
		}
		return new ObjectId(value);
	}

	static String clean(String value) {
		return value == null ? "" : Normalizer.normalize(value.replaceAll("(?U)\\s+", " ").trim(), Normalizer.Form.NFC);
	}

	static String key(String value) {
		String normalized = Normalizer.normalize(clean(value), Normalizer.Form.NFD);
		return normalized.replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).replace('đ', 'd');
	}

	static String sku(String value) {
		return clean(value).toUpperCase(Locale.ROOT);
	}

	static Pattern contains(String value) {
		return Pattern.compile(Pattern.quote(clean(value)), Pattern.CASE_INSENSITIVE);
	}

	static Pattern exact(String value) {
		return Pattern.compile("\\A" + Pattern.quote(value) + "\\z", Pattern.CASE_INSENSITIVE);
	}

	static int page(Integer value) {
		if (value == null) return 1;
		if (value < 1) throw new BadRequestException("page", "Trang bắt đầu từ 1.");
		return value;
	}

	static int size(Integer value) {
		if (value == null) return 10;
		if (value < 1 || value > 100) throw new BadRequestException("size", "Kích thước trang phải từ 1 đến 100.");
		return value;
	}

	static int limit(Integer value) {
		if (value == null) return 4;
		if (value < 1 || value > 24) throw new BadRequestException("limit", "Giới hạn phải từ 1 đến 24.");
		return value;
	}

	static String search(String value) {
		if (value != null && value.length() > 100) throw new BadRequestException("q", "Từ khóa tối đa 100 ký tự.");
		return clean(value);
	}

	static Document dateRange(LocalDate from, LocalDate to) {
		if (from != null && (from.getYear() < 1 || from.getYear() > 9999)) {
			throw new BadRequestException("from", "Ngày bắt đầu không hợp lệ.");
		}
		if (to != null && (to.getYear() < 1 || to.getYear() > 9999 || (from != null && to.isBefore(from)))) {
			throw new BadRequestException("to", "Ngày kết thúc phải hợp lệ và từ ngày bắt đầu trở đi.");
		}
		Document range = new Document();
		if (from != null) range.append("$gte", Date.from(from.atStartOfDay(BUSINESS_ZONE).toInstant()));
		if (to != null) range.append("$lt", Date.from(to.plusDays(1).atStartOfDay(BUSINESS_ZONE).toInstant()));
		return range;
	}
}
