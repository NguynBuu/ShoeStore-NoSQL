package com.shoestore.backend.service;

import com.shoestore.backend.enums.OrderStatus;
import com.shoestore.backend.exception.ConflictException;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

import static com.shoestore.backend.enums.OrderStatus.*;
import static org.junit.jupiter.api.Assertions.*;

class OrderTransitionsTest {
	@Test
	void allTargetsForBothRolesMatchTheLifecycle() {
		var admin = Map.of(PENDING, Set.of(CONFIRMED, CANCELLED), CONFIRMED, Set.of(SHIPPING, CANCELLED),
				SHIPPING, Set.of(COMPLETED));
		for (OrderStatus from : OrderStatus.values()) {
			for (OrderStatus to : OrderStatus.values()) {
				verify(from, to, true, from == to || from == PENDING && to == CANCELLED || from == SHIPPING && to == COMPLETED);
				verify(from, to, false, from == to || admin.getOrDefault(from, Set.of()).contains(to));
			}
		}
	}

	private void verify(OrderStatus from, OrderStatus to, boolean customer, boolean allowed) {
		if (allowed) {
			assertDoesNotThrow(() -> OrderTransitions.check(from, to, customer));
		} else {
			assertEquals("INVALID_ORDER_TRANSITION", assertThrows(ConflictException.class,
					() -> OrderTransitions.check(from, to, customer)).getCode());
		}
	}
}
