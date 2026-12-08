package com.diladrive.repository;

import java.util.UUID;
import java.util.Optional;
import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;

import com.diladrive.model.Trip;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface TripRepository extends Repository<Trip, UUID> {
    Trip saveAndFlush(Trip trip);
    Optional<Trip> findById(UUID id);
    @Query("select t.booking.id from Trip t where t.id=:id")
    Optional<UUID> findBookingId(UUID id);

    @Query(value="SELECT EXISTS (SELECT 1 FROM invoice WHERE trip_id=:id)", nativeQuery=true)
    boolean hasInvoice(UUID id);

    @EntityGraph(attributePaths={"booking.category","booking.customer.account","assignment.vehicle","assignment.driver.account"})
    @Query("""
            select t from Trip t where (:customer is null or t.booking.customer.accountId=:customer)
              and (:driver is null or t.assignment.driver.accountId=:driver)
              and (:status is null or t.status=:status)
              and (:bookingId is null or t.booking.id=:bookingId)
              and (lower(t.booking.reference) like :reference escape '!'
                   or lower(t.booking.legacyReference) like :reference escape '!')
              and (cast(:from as Instant) is null or t.booking.pickupAt>=:from)
              and (cast(:until as Instant) is null or t.booking.pickupAt<:until)
              and (cast(:scopeFrom as Instant) is null or t.booking.pickupAt>=:scopeFrom)
              and (cast(:scopeUntil as Instant) is null or t.booking.pickupAt<:scopeUntil)
              and (:active=false or t.status<>'COMPLETED') and (:completed=false or t.status='COMPLETED')
            """)
    Page<Trip> search(UUID customer, UUID driver, Trip.Status status, String reference, UUID bookingId, Instant from, Instant until,
                      Instant scopeFrom, Instant scopeUntil, boolean active, boolean completed, Pageable pageable);
    Optional<Trip> findByBookingId(UUID bookingId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Trip t where t.booking.id=:bookingId")
    Optional<Trip> findForUpdate(UUID bookingId);
}
