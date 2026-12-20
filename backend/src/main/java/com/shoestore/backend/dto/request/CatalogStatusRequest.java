package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.CatalogStatus;
import jakarta.validation.constraints.NotNull;

public record CatalogStatusRequest(@NotNull(message = "Vui lòng chọn trạng thái.") CatalogStatus status) {
}
