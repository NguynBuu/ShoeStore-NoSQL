package com.shoestore.backend.service;

import com.shoestore.backend.dto.request.DashboardRequest;
import com.shoestore.backend.exception.BadRequestException;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class DashboardServiceTest {
	@Test
	void defaultRangeSpansExactly365DaysAndLeapYearAllows366ExplicitDays() {
		LocalDate today = LocalDate.of(2024, 12, 31);
		var defaultPeriod = DashboardService.period(new DashboardRequest(null, null), today);
		assertEquals(LocalDate.of(2024, 1, 2), defaultPeriod.from());
		assertEquals(today, defaultPeriod.to());
		assertDoesNotThrow(() -> DashboardService.period(new DashboardRequest("2024-01-01", "2024-12-31"), today));
		assertThrows(BadRequestException.class,
				() -> DashboardService.period(new DashboardRequest("2024-01-01", "2025-01-01"), today));
	}

	@Test
	void averageUsesExactLongInputRoundHalfUpAndZeroWhenEmpty() {
		assertEquals(0, DashboardService.averageOrderValue(0, 0));
		assertEquals(2, DashboardService.averageOrderValue(3, 2));
		assertEquals(4_611_686_018_427_387_904L, DashboardService.averageOrderValue(Long.MAX_VALUE, 2));
		assertEquals(9_007_199_254_740_993L, DashboardService.averageOrderValue(9_007_199_254_740_993L, 1));
	}
}
