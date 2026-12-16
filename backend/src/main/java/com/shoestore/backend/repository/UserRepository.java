package com.shoestore.backend.repository;

import com.shoestore.backend.document.User;
import com.shoestore.backend.enums.Role;
import java.util.List;
import java.util.Optional;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface UserRepository extends MongoRepository<User, ObjectId> {

	Optional<User> findByEmail(String email);

	Optional<User> findByEmailIgnoreCase(String email);

	boolean existsByEmail(String email);

	List<User> findByRoleAndStatus(Role role, Boolean status);
}
