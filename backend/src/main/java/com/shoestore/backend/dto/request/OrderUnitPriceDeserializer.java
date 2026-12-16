package com.shoestore.backend.dto.request;

import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.deser.std.StdScalarDeserializer;

public class OrderUnitPriceDeserializer extends StdScalarDeserializer<Long> {
	public OrderUnitPriceDeserializer() {
		super(Long.class);
	}

	@Override
	public Long deserialize(JsonParser parser, DeserializationContext context) {
		if (parser.currentToken() != JsonToken.VALUE_NUMBER_INT) {
			return context.reportInputMismatch(Long.class, "Đơn giá phải là số nguyên JSON.");
		}
		return parser.getLongValue();
	}
}
