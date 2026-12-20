package com.shoestore.backend.dto.request;

import com.shoestore.backend.enums.UserStatus;
import jakarta.validation.constraints.NotNull;

public record UserStatusRequest(@NotNull(message = "Vui lòng chọn trạng thái.") UserStatus status) {
}
