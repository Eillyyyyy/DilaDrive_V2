package com.diladrive.dto;

import java.math.BigDecimal;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class PricingInputTest {
    @Test
    void acceptsOnlyPositiveValuesWithinDatabasePrecision() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            assertTrue(validator.validate(new PricingInput(new BigDecimal("0.01"))).isEmpty());
            for (String invalid : new String[]{"0", "-1", "0.001", "10000000000.00"}) {
                assertFalse(validator.validate(new PricingInput(new BigDecimal(invalid))).isEmpty());
            }
        }
    }
}
