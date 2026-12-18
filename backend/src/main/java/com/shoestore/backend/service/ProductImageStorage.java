package com.shoestore.backend.service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class ProductImageStorage {
	private static final Pattern FILENAME = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]*\\.(?:jpg|jpeg|png|webp)", Pattern.CASE_INSENSITIVE);
	private final Path root;

	public ProductImageStorage(@Value("${shoestore.uploads.directory}") String directory) {
		root = Path.of(directory).toAbsolutePath().normalize();
	}

	static boolean validFilename(String filename) {
		return filename != null && FILENAME.matcher(filename).matches() && !filename.contains("..");
	}

	public Optional<Path> find(String filename) {
		if (!validFilename(filename)) return Optional.empty();
		try {
			Path storage = root.toRealPath();
			Path products = storage.resolve("products").toRealPath();
			if (!products.getParent().equals(storage)) return Optional.empty();
			Path file = products.resolve(filename).toRealPath();
			return file.getParent().equals(products) && file.getFileName().toString().equals(filename)
					&& Files.isRegularFile(file) && Files.isReadable(file) ? Optional.of(file) : Optional.empty();
		} catch (IOException | SecurityException ex) {
			return Optional.empty();
		}
	}
}
