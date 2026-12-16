package com.shoestore.backend.repository;

import com.shoestore.backend.document.Product;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface ProductRepository extends MongoRepository<Product, ObjectId> {

	List<Product> findByCategoryId(ObjectId categoryId);

	List<Product> findByStatus(Boolean status);

	List<Product> findByVariants_Sku(String sku);
}
