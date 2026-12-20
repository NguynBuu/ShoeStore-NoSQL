package com.shoestore.backend.repository;

import com.shoestore.backend.document.Order;
import com.shoestore.backend.enums.OrderStatus;
import java.util.List;
import java.util.Optional;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface OrderRepository extends MongoRepository<Order, ObjectId> {

	Optional<Order> findByOrderCode(String orderCode);
	Optional<Order> findByIdAndUserId(ObjectId id, ObjectId userId);

	List<Order> findByUserId(ObjectId userId);

	List<Order> findByStatus(OrderStatus status);
}
