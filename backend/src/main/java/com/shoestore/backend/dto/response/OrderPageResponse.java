package com.shoestore.backend.dto.response;

import com.shoestore.backend.enums.OrderStatus;
import java.util.Map;

public record OrderPageResponse<T>(PageResponse<T> page, Map<OrderStatus, Long> counts, long total) {
}
