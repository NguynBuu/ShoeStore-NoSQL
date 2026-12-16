package com.shoestore.backend.security;

import com.shoestore.backend.document.User;
import com.shoestore.backend.repository.UserRepository;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.core.convert.converter.Converter;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

@Component
public class AccountJwtConverter implements Converter<Jwt, AbstractAuthenticationToken> {
	private final UserRepository users;

	AccountJwtConverter(UserRepository users) {
		this.users = users;
	}

	@Override
	public AbstractAuthenticationToken convert(Jwt jwt) {
		User user;
		try {
			user = users.findById(new ObjectId(jwt.getSubject())).orElseThrow(this::invalidToken);
		} catch (DataAccessResourceFailureException ex) {
			throw new OAuth2AuthenticationException(new OAuth2Error("database_unavailable"), ex);
		}
		if (!Boolean.TRUE.equals(user.getStatus()) || user.getRole() == null
				|| !user.getRole().name().equals(jwt.getClaim("role"))
				|| JwtService.revision(user) != ((Number) jwt.getClaim("rev")).longValue()) {
			throw invalidToken();
		}
		return new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())));
	}

	private OAuth2AuthenticationException invalidToken() {
		return new OAuth2AuthenticationException("invalid_token");
	}
}
