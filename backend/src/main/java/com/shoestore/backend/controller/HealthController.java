package com.shoestore.backend.controller;

import com.mongodb.MongoException;
import com.mongodb.client.MongoDatabase;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.bson.Document;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

	private final MongoTemplate mongoTemplate;

	public HealthController(MongoTemplate mongoTemplate) {
		this.mongoTemplate = mongoTemplate;
	}

	@GetMapping("/api/health")
	public ResponseEntity<Map<String, String>> health() {
		MongoDatabase database = mongoTemplate.getDb();
		try {
			database.withTimeout(2, TimeUnit.SECONDS).runCommand(new Document("ping", 1));
		} catch (MongoException exception) {
			return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of(
					"status", "DOWN",
					"database", database.getName(),
					"mongodb", "DISCONNECTED",
					"message", "Không thể kết nối MongoDB."));
		}
		return ResponseEntity.ok(Map.of(
				"status", "UP",
				"database", database.getName(),
				"mongodb", "CONNECTED"));
	}
}
