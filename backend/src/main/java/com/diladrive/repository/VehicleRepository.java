package com.diladrive.repository;

import java.util.UUID;
import java.util.Optional;
import java.time.LocalDate;
import com.diladrive.model.Vehicle;
import com.diladrive.model.Vehicle.Status;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.repository.Repository;

public interface VehicleRepository extends Repository<Vehicle, UUID> {
    <S extends Vehicle> S saveAndFlush(S vehicle);
    Optional<Vehicle> findById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from Vehicle v where v.id = :id")
    Optional<Vehicle> findForUpdate(UUID id);

    @EntityGraph(attributePaths = {"category", "driver", "driver.account"})
    @Query("""
            select v from Vehicle v left join v.driver d left join d.account a
            where (:category is null or v.category.id = :category)
              and (:status is null or v.status = :status)
              and (:valid is null or (:valid = true and v.roadtaxExpiryDate >= :today)
                   or (:valid = false and v.roadtaxExpiryDate < :today))
              and (lower(v.plateNumber) like :platePattern escape '!'
                   or lower(v.brand) like :pattern escape '!' or lower(v.model) like :pattern escape '!'
                   or lower(a.fullName) like :pattern escape '!')
            """)
    Page<Vehicle> search(UUID category, Status status, Boolean valid, LocalDate today,
                         String pattern, String platePattern, Pageable pageable);
}
