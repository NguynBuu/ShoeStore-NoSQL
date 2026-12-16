package com.shoestore.backend.document;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.shoestore.backend.enums.Role;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "users")
@Getter
@Setter
public class User {

	@Id
	private ObjectId id;

	private String fullName;
	private String email;

	@JsonIgnore
	private String passwordHash;

	private String phone;
	private Role role;
	private Boolean status;
	private Instant createdAt;
	private Instant updatedAt;
}
