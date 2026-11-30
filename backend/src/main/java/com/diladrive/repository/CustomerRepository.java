package com.diladrive.repository;

import java.util.UUID;
import java.util.Optional;
import com.diladrive.model.Customer;
import org.springframework.data.repository.Repository;

public interface CustomerRepository extends Repository<Customer, UUID> {
    <S extends Customer> S save(S customer);
    Optional<Customer> findById(UUID id);
}
