package com.shoestore.backend.controller;

import com.shoestore.backend.document.User;
import com.shoestore.backend.dto.request.ChangePasswordRequest;
import com.shoestore.backend.dto.request.ProfileRequest;
import com.shoestore.backend.dto.response.PublicUserResponse;
import com.shoestore.backend.security.JwtService;
import com.shoestore.backend.service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/users/me")
public class ProfileController {
	private final UserService users;
	private final JwtService jwt;

	public ProfileController(UserService users, JwtService jwt) {
		this.users = users;
		this.jwt = jwt;
	}

	@GetMapping
	public ResponseEntity<PublicUserResponse> profile(@AuthenticationPrincipal Jwt principal) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
				.body(users.profile(principal.getSubject(), revision(principal)));
	}

	@PutMapping
	public ResponseEntity<PublicUserResponse> update(@AuthenticationPrincipal Jwt principal,
			@Valid @RequestBody ProfileRequest request) {
		User user = users.updateProfile(principal.getSubject(), revision(principal), request);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore())
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwt.issue(user)).body(PublicUserResponse.from(user));
	}

	@PutMapping("/password")
	public ResponseEntity<Void> password(@AuthenticationPrincipal Jwt principal,
			@Valid @RequestBody ChangePasswordRequest request) {
		users.changePassword(principal.getSubject(), revision(principal), request);
		return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
	}

	private long revision(Jwt principal) {
		return ((Number) principal.getClaim("rev")).longValue();
	}
}
