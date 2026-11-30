package com.diladrive.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import com.diladrive.model.Quotation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface QuotationRepository extends JpaRepository<Quotation, UUID> {
    List<Quotation> findByBookingIdOrderByRevisionDesc(UUID bookingId);

    @Query("select q.booking.id from Quotation q where q.id = :id")
    Optional<UUID> findBookingId(UUID id);
}
