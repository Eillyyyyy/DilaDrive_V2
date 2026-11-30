package com.diladrive.repository;

import java.util.Optional;
import java.util.List;
import java.util.UUID;
import java.math.BigDecimal;
import com.diladrive.model.VehicleCategory;
import org.springframework.data.repository.Repository;
import org.springframework.data.jpa.repository.Query;

public interface VehicleCategoryRepository extends Repository<VehicleCategory, UUID> {
    interface RateCheck {
        UUID getId();
        BigDecimal getRatePerKm();
    }

    Optional<VehicleCategory> findById(UUID id);
    @Query("select c.id as id, c.ratePerKm as ratePerKm from VehicleCategory c where c.id=:id")
    Optional<RateCheck> findRateCheck(UUID id);
    List<VehicleCategory> findAllByOrderByMaxPassengersAscNameAsc();
}
