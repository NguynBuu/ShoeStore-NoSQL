package com.shoestore.backend.service;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
final class CatalogImages {
	private static final Map<String, String> MAPPED = Map.of(
			"/images/sp001-side.jpg", "/images/products/nike-air-force-1.jpg");
	private static final Pattern SEED_PLACEHOLDER = Pattern.compile("/images/sp\\d{3}-(front|side)\\.jpg");
	private static final String PLACEHOLDER = "data:image/svg+xml;base64," + Base64.getEncoder().encodeToString("""
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">
			  <rect width="480" height="360" fill="#f3f0ea"/>
			  <text x="240" y="180" fill="#42564b" text-anchor="middle"
			        dominant-baseline="middle" font-family="sans-serif" font-size="21">Ảnh đang cập nhật</text>
			</svg>
			""".getBytes(StandardCharsets.UTF_8));

	private final ProductImageStorage storage;

	CatalogImages(ProductImageStorage storage) {
		this.storage = storage;
	}

	List<String> resolve(List<String> images) {
		List<String> resolved = images == null ? List.of() : images.stream()
				.filter(CatalogImages::validPath)
				.filter(path -> !SEED_PLACEHOLDER.matcher(path).matches() || MAPPED.containsKey(path))
				.map(path -> MAPPED.getOrDefault(path, path))
				.filter(path -> !path.startsWith("/uploads/") || storage.find(path.substring("/uploads/products/".length())).isPresent())
				.distinct().toList();
		return resolved.isEmpty() ? List.of(PLACEHOLDER) : resolved;
	}

	static boolean validPath(String image) {
		if (image == null || image.indexOf('\\') >= 0) return false;
		try {
			URI uri = URI.create(image);
			String scheme = uri.getScheme();
			if (scheme == null) {
				String path = uri.getPath();
				if (image.startsWith("/uploads/")) {
					return image.startsWith("/uploads/products/")
							&& ProductImageStorage.validFilename(image.substring("/uploads/products/".length()));
				}
				return uri.getAuthority() == null && path != null && path.startsWith("/images/")
						&& !List.of(path.split("/")).contains("..");
			}
			return ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))
					&& uri.getHost() != null && uri.getUserInfo() == null;
		} catch (IllegalArgumentException ex) {
			return false;
		}
	}
}
