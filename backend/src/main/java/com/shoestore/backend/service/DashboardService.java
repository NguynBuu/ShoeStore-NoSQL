package com.shoestore.backend.service;

import com.shoestore.backend.dto.request.DashboardRequest;
import com.shoestore.backend.dto.response.DashboardResponse;
import com.shoestore.backend.dto.response.DashboardResponse.Kpis;
import com.shoestore.backend.dto.response.DashboardResponse.RevenueMonth;
import com.shoestore.backend.dto.response.DashboardResponse.StatusCount;
import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.exception.BadRequestException;
import com.shoestore.backend.exception.ConflictException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class DashboardService {
	private static final int DEFAULT_DAYS = 365;
	private static final int MAX_DAYS = 366;
	private static final Pattern DATE = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
	private final DashboardQueries queries;

	DashboardService(DashboardQueries queries) {
		this.queries = queries;
	}

	public DashboardResponse stats(DashboardRequest request) {
		Period period = period(request, LocalDate.now(CatalogRules.BUSINESS_ZONE));
		var range = CatalogRules.dateRange(period.from(), period.to());
		try {
			var completed = queries.completed(range);
			var created = queries.created(range);
			var products = queries.productCounts();
			var customers = queries.customerCounts(range);
			var alerts = queries.stockAlerts();
			List<StatusCount> status = Arrays.stream(OrderStatus.values())
					.map(state -> new StatusCount(state, created.counts().getOrDefault(state, 0L))).toList();
			long totalOrders = status.stream().mapToLong(StatusCount::count).reduce(0L, Math::addExact);
			long revenue = completed.months().stream().mapToLong(DashboardQueries.Month::revenue).reduce(0L, Math::addExact);
			long completedOrders = completed.months().stream().mapToLong(DashboardQueries.Month::orders).reduce(0L, Math::addExact);
			var kpis = new Kpis(revenue, completedOrders, totalOrders, averageOrderValue(revenue, completedOrders),
					products.total(), products.active(), customers.total(), customers.inPeriod());
			return new DashboardResponse(period.from(), period.to(), kpis, monthly(period, completed.months()), status,
					completed.topProducts(), created.recentOrders(), alerts.stream().filter(row -> row.stock() > 0).toList(),
					alerts.stream().filter(row -> row.stock() == 0).toList());
		} catch (ArithmeticException ex) {
			throw new ConflictException("DASHBOARD_TOTAL_OUT_OF_RANGE", "Tổng thống kê vượt giới hạn số nguyên 64 bit.");
		}
	}

	static Period period(DashboardRequest request, LocalDate today) {
		if (request.from() == null && request.to() == null) {
			return new Period(today.minusDays(DEFAULT_DAYS - 1L), today);
		}
		if (request.from() == null) throw new BadRequestException("from", "Vui lòng cung cấp ngày bắt đầu.");
		if (request.to() == null) throw new BadRequestException("to", "Vui lòng cung cấp ngày kết thúc.");
		LocalDate from = parseDay(request.from(), "from");
		LocalDate to = parseDay(request.to(), "to");
		long elapsed = ChronoUnit.DAYS.between(from, to);
		if (elapsed < 0) throw new BadRequestException("to", "Ngày kết thúc phải từ ngày bắt đầu trở đi.");
		if (elapsed >= MAX_DAYS) throw new BadRequestException("to", "Khoảng thời gian tối đa 366 ngày.");
		return new Period(from, to);
	}

	private static LocalDate parseDay(String value, String field) {
		if (DATE.matcher(value).matches()) {
			try {
				LocalDate date = LocalDate.parse(value);
				if (date.getYear() > 0) return date;
			} catch (DateTimeParseException ignored) {
			}
		}
		throw new BadRequestException(field, "Ngày phải hợp lệ và có định dạng YYYY-MM-DD.");
	}

	static long averageOrderValue(long revenue, long orderCount) {
		return orderCount == 0 ? 0 : BigDecimal.valueOf(revenue)
				.divide(BigDecimal.valueOf(orderCount), 0, RoundingMode.HALF_UP).longValueExact();
	}

	private List<RevenueMonth> monthly(Period period, List<DashboardQueries.Month> rows) {
		var byMonth = rows.stream().collect(Collectors.toMap(
				row -> YearMonth.from(row.start().toInstant().atZone(CatalogRules.BUSINESS_ZONE)), Function.identity()));
		YearMonth last = YearMonth.from(period.to());
		List<RevenueMonth> filled = new ArrayList<>();
		for (YearMonth month = YearMonth.from(period.from()); !month.isAfter(last); month = month.plusMonths(1)) {
			var known = byMonth.get(month);
			String label = String.format(Locale.ROOT, "T%d/%02d", month.getMonthValue(), month.getYear() % 100);
			filled.add(new RevenueMonth(month.toString(), label, known == null ? 0 : known.revenue(),
					known == null ? 0 : known.orders()));
		}
		return filled;
	}

	record Period(LocalDate from, LocalDate to) {
	}
}
