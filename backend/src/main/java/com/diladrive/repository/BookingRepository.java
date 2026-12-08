package com.diladrive.repository;

import java.util.UUID;
import java.util.Optional;
import java.time.Instant;
import jakarta.persistence.LockModeType;
import com.diladrive.model.Booking;
import com.diladrive.model.Booking.Status;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.repository.Repository;

public interface BookingRepository extends Repository<Booking, UUID> {
    Booking saveAndFlush(Booking booking);
    Optional<Booking> findById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from Booking b where b.id=:id")
    Optional<Booking> findForUpdate(UUID id);

    @EntityGraph(attributePaths = {"customer.account", "category"})
    @Query("""
            select b from Booking b where (:customer is null or b.customer.accountId = :customer)
                and (:status is null or b.status = :status)
                and (lower(b.reference) like :search escape '!' or lower(b.legacyReference) like :search escape '!')
                and (cast(:from as Instant) is null or b.pickupAt >= :from)
                and (cast(:until as Instant) is null or b.pickupAt < :until)
            """)
    Page<Booking> search(UUID customer, Status status, String search, Instant from, Instant until, Pageable pageable);
}
