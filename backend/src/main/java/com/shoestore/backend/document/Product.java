package com.shoestore.backend.document;

import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.enums.Gender;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import lombok.Getter;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "products")
@Getter
@Setter
public class Product {

	@Id
	private ObjectId id;

	private ObjectId categoryId;
	private String name;
	private String brand;
	private String description;
	private Gender gender;
	private Long price;
	private Map<String, Object> attributes;
	private List<String> images;
	private List<ProductVariant> variants;
	private Boolean status;
	private Instant createdAt;
	private Instant updatedAt;
}
