package com.shoestore.backend.repository;

import com.shoestore.backend.document.Cart;
import java.util.Optional;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface CartRepository extends MongoRepository<Cart, ObjectId> {

	Optional<Cart> findByUserId(ObjectId userId);
}
