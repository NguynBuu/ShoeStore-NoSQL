package com.shoestore.backend.controller;

import com.shoestore.backend.service.ProductImageStorage;
import java.util.Locale;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ProductImageController {
	private final ProductImageStorage storage;

	public ProductImageController(ProductImageStorage storage) {
		this.storage = storage;
	}

	@GetMapping("/uploads/products/{filename}")
	public ResponseEntity<Resource> image(@PathVariable String filename) {
		return storage.find(filename).map(path -> {
			String extension = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
			MediaType type = switch (extension) {
				case "png" -> MediaType.IMAGE_PNG;
				case "webp" -> MediaType.parseMediaType("image/webp");
				default -> MediaType.IMAGE_JPEG;
			};
			return ResponseEntity.ok().contentType(type).body((Resource) new FileSystemResource(path));
		}).orElseGet(() -> ResponseEntity.notFound().build());
	}
}
