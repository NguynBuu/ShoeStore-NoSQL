package com.shoestore.backend.document;

import com.shoestore.backend.document.embedded.CartItem;
import java.time.Instant;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "carts")
@Getter
@Setter
public class Cart {

	@Id
	private ObjectId id;

	private ObjectId userId;
	private List<CartItem> items;
	private Instant updatedAt;
}
