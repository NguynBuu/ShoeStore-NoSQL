package com.shoestore.backend.service;

import com.shoestore.backend.exception.BadRequestException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ReviewServiceTest {
	@Test
	void trimsOnlyOuterWhitespaceAndKeepsCommentFormatting() {
		assertEquals("12345\n67890", ReviewService.normalizedComment("\u00a0\t12345\n67890\u2003"));
		assertEquals("a".repeat(500), ReviewService.normalizedComment("a".repeat(500)));
	}

	@Test
	void rejectsCommentsUnderTenCharactersAfterTrimming() {
		for (String value : new String[]{" \u00a0 ", " 123456789 "}) {
			var error = assertThrows(BadRequestException.class, () -> ReviewService.normalizedComment(value));
			assertTrue(error.getFieldErrors().containsKey("comment"));
		}
	}
}
