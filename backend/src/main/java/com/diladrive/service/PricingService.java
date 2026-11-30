package com.diladrive.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.dto.CategoryPrice;
import com.diladrive.mapper.PricingMapper;
import com.diladrive.repository.VehicleCategoryRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PricingService {
    private final ActiveAccountService auth;
    private final VehicleCategoryRepository categories;
    private final PricingMapper mapper;

    public PricingService(ActiveAccountService auth, VehicleCategoryRepository categories, PricingMapper mapper) {
        this.auth = auth;
        this.categories = categories;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<CategoryPrice> list(UUID actor) {
        auth.requireAdmin(actor);
        return categories.findAllByOrderByMaxPassengersAscNameAsc().stream().map(mapper::view).toList();
    }

    @Transactional
    public CategoryPrice configure(UUID actor, UUID categoryId, BigDecimal rate) {
        auth.requireAdmin(actor);
        var category = categories.findById(categoryId)
                .orElseThrow(() -> new ServiceProblem(ServiceProblem.Kind.MISSING, "Vehicle category not found"));
        category.configureRate(rate);
        return mapper.view(category);
    }
}
