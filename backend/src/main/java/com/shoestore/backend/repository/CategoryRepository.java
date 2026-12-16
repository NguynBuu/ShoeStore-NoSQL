package com.shoestore.backend.repository;

import com.shoestore.backend.document.Category;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface CategoryRepository extends MongoRepository<Category, ObjectId> {

	List<Category> findByName(String name);

	boolean existsByName(String name);

	List<Category> findByStatusTrue();
}
