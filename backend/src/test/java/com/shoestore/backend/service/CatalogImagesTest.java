package com.shoestore.backend.service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

class CatalogImagesTest {
	@TempDir Path root;

	@Test
	void uploadedPathsUseConfiguredStorageAndMissingFilesUsePlaceholder() throws Exception {
		var products = Files.createDirectory(root.resolve("products"));
		Files.write(products.resolve("present.jpg"), new byte[] {1, 2, 3});
		Files.write(root.resolve("private.jpg"), new byte[] {4});
		var storage = new ProductImageStorage(root.toString());
		var images = new CatalogImages(storage);
		assertEquals(List.of("/uploads/products/present.jpg"), images.resolve(List.of("/uploads/products/present.jpg")));
		assertTrue(images.resolve(List.of("/uploads/products/missing.jpg")).getFirst().startsWith("data:image/svg+xml;base64,"));
		assertTrue(images.resolve(List.of()).getFirst().startsWith("data:image/svg+xml;base64,"));
		assertTrue(storage.find("../private.jpg").isEmpty());
		assertTrue(storage.find("..\\private.jpg").isEmpty());
		assertTrue(storage.find("private.jpg").isEmpty());
		assertFalse(CatalogImages.validPath("/uploads/products/%2e%2e/private.jpg"));
		assertFalse(CatalogImages.validPath("/uploads/products/present.jpg?x=1"));
		assertFalse(CatalogImages.validPath("/uploads/private.jpg"));
		assertTrue(CatalogImages.validPath("/uploads/products/present.jpg"));
		assertTrue(CatalogImages.validPath("/images/products/mock.jpg"));
		assertTrue(CatalogImages.validPath("https://example.org/image.jpg"));
	}
}
