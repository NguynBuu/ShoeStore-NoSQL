package com.shoestore.backend.service;

import com.shoestore.backend.document.Cart;
import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.CartItem;
import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.dto.request.AddCartItemRequest;
import com.shoestore.backend.dto.request.UpdateCartItemRequest;
import com.shoestore.backend.exception.ConflictException;
import com.shoestore.backend.repository.CartRepository;
import com.shoestore.backend.repository.CategoryRepository;
import com.shoestore.backend.repository.ProductRepository;
import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.CollectionCallback;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CartServiceTest {
	private static final ValidatorFactory VALIDATION = Validation.buildDefaultValidatorFactory();
	private static final ObjectId CUSTOMER = new ObjectId();
	private static final ObjectId PRODUCT = new ObjectId();
	private static final ObjectId CATEGORY = new ObjectId();
	private static final String SKU = "TEST-SKU";

	private CartRepository carts;
	private MongoTemplate mongo;
	private CartService service;

	@BeforeEach
	void setup() {
		carts = mock(CartRepository.class);
		mongo = mock(MongoTemplate.class);
		ProductRepository products = mock(ProductRepository.class);
		CategoryRepository categories = mock(CategoryRepository.class);
		service = new CartService(carts, products, categories, mongo, VALIDATION.getValidator(),
				new CatalogImages(new ProductImageStorage("../uploads")));

		ProductVariant variant = new ProductVariant();
		variant.setSku(SKU);
		variant.setStatus(true);
		variant.setStock(10);
		Product product = new Product();
		product.setId(PRODUCT);
		product.setCategoryId(CATEGORY);
		product.setStatus(true);
		product.setPrice(125_000L);
		product.setVariants(List.of(variant));
		Category category = new Category();
		category.setId(CATEGORY);
		category.setStatus(true);
		when(products.findById(PRODUCT)).thenReturn(Optional.of(product));
		when(categories.findById(CATEGORY)).thenReturn(Optional.of(category));
		when(products.findAllById(List.of(PRODUCT))).thenReturn(List.of(product));
		when(categories.findAllById(List.of(CATEGORY))).thenReturn(List.of(category));
	}

	@AfterAll
	static void closeValidator() {
		VALIDATION.close();
	}

	@Test
	void retriesDuplicateFirstInsertAndAddsToWinningCart() {
		when(carts.findByUserId(CUSTOMER)).thenReturn(Optional.empty()).thenReturn(Optional.of(cart(2)));
		when(mongo.execute(eq(Cart.class), org.mockito.ArgumentMatchers.<CollectionCallback<?>>any()))
				.thenThrow(new DuplicateKeyException("first insert won"));
		when(mongo.findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Cart.class)))
				.thenReturn(cart(5));

		var response = service.add(CUSTOMER, new AddCartItemRequest(PRODUCT.toHexString(), SKU, 3));
		assertEquals(5, response.items().getFirst().quantity());
		assertEquals(625_000L + OrderPricing.SHIPPING_FEE, response.total());

		verify(mongo).execute(eq(Cart.class), org.mockito.ArgumentMatchers.<CollectionCallback<?>>any());
		var query = ArgumentCaptor.forClass(Query.class);
		var update = ArgumentCaptor.forClass(Update.class);
		verify(mongo).findAndModify(query.capture(), update.capture(), any(FindAndModifyOptions.class), eq(Cart.class));
		assertEquals(CUSTOMER, query.getValue().getQueryObject().getObjectId("userId"));
		assertEquals(Instant.EPOCH, query.getValue().getQueryObject().get("updatedAt"));
		assertEquals(new Document("$elemMatch", new Document("productId", PRODUCT).append("sku", SKU)),
				query.getValue().getQueryObject().get("items"));
		assertEquals(new Document("items.$.quantity", 3), update.getValue().getUpdateObject().get("$inc"));
	}

	@Test
	void additiveRetriesStopWhenEveryRevisionConflicts() {
		when(carts.findByUserId(CUSTOMER)).thenReturn(Optional.of(cart(2)));
		var failure = assertThrows(ConflictException.class,
				() -> service.add(CUSTOMER, new AddCartItemRequest(PRODUCT.toHexString(), SKU, 3)));
		assertEquals("CART_CHANGED", failure.getCode());
		verify(mongo, times(5)).findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Cart.class));
		verify(mongo, never()).execute(eq(Cart.class), org.mockito.ArgumentMatchers.<CollectionCallback<?>>any());
	}

	@Test
	void stalePutDoesNotRetryAbsoluteQuantityAgainstAnotherRevision() {
		when(carts.findByUserId(CUSTOMER)).thenReturn(Optional.of(cart(2)));
		var failure = assertThrows(ConflictException.class,
				() -> service.updateQuantity(CUSTOMER, PRODUCT.toHexString(), SKU, new UpdateCartItemRequest(4)));
		assertEquals("CART_CHANGED", failure.getCode());
		verify(mongo).findAndModify(any(Query.class), any(Update.class), any(FindAndModifyOptions.class), eq(Cart.class));
	}

	private Cart cart(int quantity) {
		CartItem line = new CartItem();
		line.setProductId(PRODUCT);
		line.setSku(SKU);
		line.setQuantity(quantity);
		Cart cart = new Cart();
		cart.setId(CUSTOMER);
		cart.setUserId(CUSTOMER);
		cart.setUpdatedAt(Instant.EPOCH);
		cart.setItems(List.of(line));
		return cart;
	}
}
