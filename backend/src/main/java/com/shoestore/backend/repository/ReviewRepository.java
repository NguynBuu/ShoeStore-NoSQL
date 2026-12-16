package com.shoestore.backend.repository;

import com.shoestore.backend.document.Review;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ReviewRepository extends MongoRepository<Review, ObjectId> {

	List<Review> findByProductId(ObjectId productId);

	List<Review> findByUserId(ObjectId userId);

	boolean existsByUserIdAndProductIdAndOrderId(ObjectId userId, ObjectId productId, ObjectId orderId);
}
