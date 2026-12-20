package com.shoestore.backend.exception;

import com.mongodb.MongoSocketException;
import com.mongodb.MongoTimeoutException;
import com.shoestore.backend.dto.response.ErrorResponse;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {
	private static final Logger LOG = LoggerFactory.getLogger(GlobalExceptionHandler.class);

	@ExceptionHandler(BadRequestException.class)
	ResponseEntity<ErrorResponse> badRequest(BadRequestException ex) {
		return ResponseEntity.badRequest().body(new ErrorResponse("VALIDATION_ERROR", ex.getMessage(), ex.getFieldErrors()));
	}

	@ExceptionHandler(ResourceNotFoundException.class)
	ResponseEntity<ErrorResponse> notFound(ResourceNotFoundException ex) {
		return error(HttpStatus.NOT_FOUND, "NOT_FOUND", ex.getMessage());
	}

	@ExceptionHandler(UnauthorizedException.class)
	ResponseEntity<ErrorResponse> unauthorized(UnauthorizedException ex) {
		return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
				.header(HttpHeaders.WWW_AUTHENTICATE, "Bearer")
				.cacheControl(CacheControl.noStore())
				.body(new ErrorResponse(ex.getCode(), ex.getMessage(), null));
	}

	@ExceptionHandler(ConflictException.class)
	ResponseEntity<ErrorResponse> conflict(ConflictException ex) {
		return error(HttpStatus.CONFLICT, ex.getCode(), ex.getMessage());
	}

	@ExceptionHandler(DuplicateKeyException.class)
	ResponseEntity<ErrorResponse> duplicate() {
		return error(HttpStatus.CONFLICT, "DUPLICATE_VALUE", "Dữ liệu đã tồn tại.");
	}

	@ExceptionHandler(CheckoutUnavailableException.class)
	ResponseEntity<ErrorResponse> checkoutUnavailable(CheckoutUnavailableException ex) {
		return error(HttpStatus.SERVICE_UNAVAILABLE, ex.getCode(), ex.getMessage());
	}

	@ExceptionHandler(ReviewIndexUnavailableException.class)
	ResponseEntity<ErrorResponse> reviewIndexUnavailable(ReviewIndexUnavailableException ex) {
		return error(HttpStatus.SERVICE_UNAVAILABLE, "REVIEW_INDEX_UNAVAILABLE", ex.getMessage());
	}

	@ExceptionHandler({DataAccessResourceFailureException.class, MongoSocketException.class, MongoTimeoutException.class})
	ResponseEntity<ErrorResponse> databaseUnavailable() {
		return error(HttpStatus.SERVICE_UNAVAILABLE, "DATABASE_UNAVAILABLE", "Không thể kết nối MongoDB.");
	}

	@ExceptionHandler(Exception.class)
	ResponseEntity<ErrorResponse> unexpected(Exception ex) {
		LOG.error("Xử lý yêu cầu thất bại ({})", ex.getClass().getSimpleName());
		return error(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Đã xảy ra lỗi hệ thống.");
	}

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		Map<String, String> errors = new LinkedHashMap<>();
		ex.getBindingResult().getFieldErrors().forEach(field -> errors.putIfAbsent(field.getField(),
				field.isBindingFailure() ? "Giá trị không đúng định dạng." : field.getDefaultMessage()));
		return new ResponseEntity<>(new ErrorResponse("VALIDATION_ERROR", "Dữ liệu không hợp lệ.", errors), headers, status);
	}

	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		ErrorResponse error = switch (status.value()) {
			case 400 -> new ErrorResponse("VALIDATION_ERROR", "Tham số hoặc nội dung yêu cầu không hợp lệ.", null);
			case 404 -> new ErrorResponse("NOT_FOUND", "Không tìm thấy tài nguyên.", null);
			case 405 -> new ErrorResponse("METHOD_NOT_ALLOWED", "Phương thức HTTP không được hỗ trợ.", null);
			case 500 -> new ErrorResponse("INTERNAL_ERROR", "Đã xảy ra lỗi hệ thống.", null);
			default -> new ErrorResponse("HTTP_" + status.value(), "Không thể xử lý yêu cầu.", null);
		};
		return super.handleExceptionInternal(ex, error, headers, status, request);
	}

	private ResponseEntity<ErrorResponse> error(HttpStatus status, String code, String message) {
		return ResponseEntity.status(status).body(new ErrorResponse(code, message, null));
	}
}
