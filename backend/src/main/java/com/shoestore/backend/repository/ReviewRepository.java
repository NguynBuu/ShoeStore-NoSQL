package com.shoestore.backend.repository;

import com.shoestore.backend.document.Review;
import java.util.List;
import java.util.Collection;
import java.util.Optional;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ReviewRepository extends MongoRepository<Review, ObjectId> {

	List<Review> findByProductId(ObjectId productId);

	List<Review> findByUserId(ObjectId userId);

	boolean existsByUserIdAndProductIdAndOrderId(ObjectId userId, ObjectId productId, ObjectId orderId);
	Optional<Review> findByIdAndUserId(ObjectId id, ObjectId userId);
	List<Review> findByUserIdAndProductIdOrderByCreatedAtDescIdDesc(ObjectId userId, ObjectId productId);
	List<Review> findByUserIdAndOrderIdAndProductIdIn(ObjectId userId, ObjectId orderId, Collection<ObjectId> products);
}
