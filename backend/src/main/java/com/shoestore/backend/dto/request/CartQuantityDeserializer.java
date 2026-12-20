package com.shoestore.backend.dto.request;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.deser.std.StdScalarDeserializer;

public class CartQuantityDeserializer extends StdScalarDeserializer<Integer> {
	public CartQuantityDeserializer() {
		super(Integer.class);
	}

	@Override
	public Integer deserialize(JsonParser parser, DeserializationContext context) {
		if (parser.currentToken() != JsonToken.VALUE_NUMBER_INT) {
			return context.reportInputMismatch(Integer.class, "Số lượng phải là số nguyên JSON.");
		}
		return parser.getIntValue();
	}
}
