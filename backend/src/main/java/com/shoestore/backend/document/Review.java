package com.shoestore.backend.document;

import com.shoestore.backend.enums.ReviewStatus;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "reviews")
@Getter
@Setter
public class Review {

	@Id
	private ObjectId id;

	private ObjectId userId;
	private ObjectId productId;
	private ObjectId orderId;
	private Integer rating;
	private String comment;
	private ReviewStatus status;
	private Instant createdAt;
	private Instant updatedAt;
}
