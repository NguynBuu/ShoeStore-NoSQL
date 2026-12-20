package com.shoestore.backend.dto.request;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.deser.std.StdScalarDeserializer;

public class CartIdentifierDeserializer extends StdScalarDeserializer<String> {
	public CartIdentifierDeserializer() {
		super(String.class);
	}

	@Override
	public String deserialize(JsonParser parser, DeserializationContext context) {
		if (parser.currentToken() != JsonToken.VALUE_STRING) {
			return context.reportInputMismatch(String.class, "ID sản phẩm và SKU phải là chuỗi JSON.");
		}
		return parser.getString();
	}
}
