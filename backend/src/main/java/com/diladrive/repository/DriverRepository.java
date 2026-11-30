package com.diladrive.repository;

import java.util.UUID;
import java.util.Optional;
import com.diladrive.model.Driver;
import org.springframework.data.repository.Repository;

public interface DriverRepository extends Repository<Driver, UUID> {
    <S extends Driver> S save(S driver);
    Optional<Driver> findById(UUID id);
}
