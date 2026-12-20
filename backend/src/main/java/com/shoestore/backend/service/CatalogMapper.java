package com.shoestore.backend.service;

import com.shoestore.backend.document.Category;
import com.shoestore.backend.document.Product;
import com.shoestore.backend.document.embedded.ProductVariant;
import com.shoestore.backend.dto.response.*;
import com.shoestore.backend.dto.response.ProductDetailResponse.ProductData;
import com.shoestore.backend.dto.response.ProductDetailResponse.RatingSummary;
import com.shoestore.backend.enums.CatalogStatus;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
final class CatalogMapper {
	static final RatingSummary NO_RATINGS = new RatingSummary(0, 0, Map.of(1, 0L, 2, 0L, 3, 0L, 4, 0L, 5, 0L));

	private final CatalogImages images;

	CatalogMapper(CatalogImages images) {
		this.images = images;
	}

	CategoryResponse category(Category category, long productCount, List<String> coverImages) {
		return new CategoryResponse(category.getId().toHexString(), category.getName(), category.getDescription(),
				CatalogStatus.from(category.getStatus()), iso(category.getCreatedAt()), productCount,
				this.images.resolve(coverImages).getFirst());
	}

	ProductCardResponse card(Product product, Category category, RatingSummary rating, long sold) {
		List<ProductVariant> active = product.getVariants().stream().filter(v -> Boolean.TRUE.equals(v.getStatus())).toList();
		long totalStock = active.stream().mapToLong(ProductVariant::getStock).sum();
		return new ProductCardResponse(product.getId().toHexString(), product.getCategoryId().toHexString(),
				category == null ? null : category.getName(), product.getName(), product.getBrand(), product.getGender(),
				product.getPrice(), this.images.resolve(product.getImages()).getFirst(), CatalogStatus.from(product.getStatus()),
				iso(product.getCreatedAt()), rating.average(), rating.count(), sold, totalStock, totalStock > 0,
				totalStock > 0 && totalStock <= CatalogRules.LOW_STOCK_THRESHOLD * 2,
				active.stream().map(ProductVariant::getColor).distinct().toList(),
				active.stream().map(ProductVariant::getSize).distinct().sorted().toList());
	}

	ProductData product(Product product, Category category, boolean publicView) {
		List<String> images = publicView ? this.images.resolve(product.getImages()) : product.getImages();
		return new ProductData(product.getId().toHexString(), product.getCategoryId().toHexString(),
				category == null ? null : category.getName(), product.getName(), product.getBrand(),
				product.getDescription(), product.getGender(), product.getPrice(), product.getAttributes(), images,
				product.getVariants().stream().map(CatalogMapper::variant).toList(), CatalogStatus.from(product.getStatus()),
				iso(product.getCreatedAt()), iso(product.getUpdatedAt()));
	}

	static VariantResponse variant(ProductVariant variant) {
		return new VariantResponse(variant.getSku(), variant.getSize(), variant.getColor(), variant.getStock(),
				CatalogStatus.from(variant.getStatus()));
	}

	private static String iso(Instant time) {
		return time == null ? null : time.toString();
	}
}
