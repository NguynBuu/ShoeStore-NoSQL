package com.shoestore.backend.controller;

import com.shoestore.backend.document.User;
import com.shoestore.backend.dto.request.LoginRequest;
import com.shoestore.backend.dto.request.RegisterRequest;
import com.shoestore.backend.dto.response.AuthResponse;
import com.shoestore.backend.dto.response.PublicUserResponse;
import com.shoestore.backend.security.JwtService;
import com.shoestore.backend.service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
	private final UserService users;
	private final JwtService jwt;

	public AuthController(UserService users, JwtService jwt) {
		this.users = users;
		this.jwt = jwt;
	}

	@PostMapping("/register")
	public ResponseEntity<PublicUserResponse> register(@Valid @RequestBody RegisterRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(users.register(request));
	}

	@PostMapping("/login")
	public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
		User user = users.verifyCredentials(request);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
				.body(new AuthResponse(jwt.issue(user), "Bearer", jwt.expiresIn(), PublicUserResponse.from(user)));
	}
}
