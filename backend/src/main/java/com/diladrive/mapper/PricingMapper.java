package com.diladrive.mapper;

import java.math.BigDecimal;
import com.diladrive.dto.CategoryPrice;
import com.diladrive.model.VehicleCategory;
import org.springframework.stereotype.Component;

@Component
public class PricingMapper {
    public CategoryPrice view(VehicleCategory category) {
        return new CategoryPrice(category.getId(), category.getName(), category.getMaxPassengers(),
                category.getRatePerKm(), category.getExtraHourRate(),
                category.getExtraHourRate().divide(BigDecimal.valueOf(60)));
    }
}
