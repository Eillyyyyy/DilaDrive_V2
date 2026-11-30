package com.diladrive.repository;

import java.util.UUID;
import java.util.Optional;
import com.diladrive.model.Invoice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {
    @Query("select i.trip.booking.id from Invoice i where i.id = :id")
    Optional<UUID> findBookingId(UUID id);
}
