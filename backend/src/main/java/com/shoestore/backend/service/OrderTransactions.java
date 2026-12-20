package com.shoestore.backend.service;

import com.mongodb.MongoException;
import com.mongodb.ReadPreference;
import com.shoestore.backend.exception.CheckoutUnavailableException;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;

final class OrderTransactions {
	static final int ATTEMPTS = 5;

	private OrderTransactions() {
	}

	static void requirePrimary(MongoTemplate mongo, String message) {
		Document hello = mongo.executeCommand(new Document("hello", 1), ReadPreference.primary());
		if (hello.getString("setName") == null || !Boolean.TRUE.equals(hello.getBoolean("isWritablePrimary"))) {
			throw new CheckoutUnavailableException("TRANSACTION_UNAVAILABLE", message);
		}
	}

	static boolean hasLabel(Throwable error, String label) {
		for (Throwable cause = error; cause != null; cause = cause.getCause()) {
			if (cause instanceof MongoException mongoError && mongoError.hasErrorLabel(label)) return true;
		}
		return false;
	}

	static void pauseBeforeRetry(int attempt, String message) {
		try {
			Thread.sleep(15L * attempt);
		} catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new CheckoutUnavailableException("TRANSACTION_RETRY_REQUIRED", message);
		}
	}
}
