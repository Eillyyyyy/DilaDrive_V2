package com.diladrive.repository;

import java.time.Instant;
import java.util.UUID;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import com.diladrive.model.Assignment;
import com.diladrive.model.Assignment.Status;
import org.springframework.data.repository.Repository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.EntityGraph;

public interface AssignmentRepository extends Repository<Assignment, UUID> {
    Assignment saveAndFlush(Assignment assignment);
    Optional<Assignment> findByBookingIdAndStatus(UUID bookingId, Status status);
    List<Assignment> findByBookingIdOrderByReservedFromAscIdAsc(UUID bookingId);

    @EntityGraph(attributePaths = {"vehicle", "driver.account"})
    List<Assignment> findByBookingIdInAndStatusIn(Collection<UUID> bookings, Collection<Status> statuses);

    @Query(value = """
            SELECT EXISTS (SELECT 1 FROM assignment a
             WHERE a.status IN ('HELD','CONFIRMED','COMPLETED') AND (a.vehicle_id=:vehicle OR a.driver_id=:driver)
               AND ((a.reserved_from < :until AND a.reserved_until > :start)
                 OR (a.status='CONFIRMED' AND a.reserved_until<=:now AND EXISTS
                     (SELECT 1 FROM trip t WHERE t.assignment_id=a.id AND t.status<>'COMPLETED')))
               AND (CAST(:ignore AS uuid) IS NULL OR a.id <> :ignore))
            """, nativeQuery = true)
    boolean overlaps(UUID vehicle, UUID driver, Instant start, Instant until, UUID ignore, Instant now);

    @Query(value = """
            SELECT EXISTS (SELECT 1 FROM assignment a JOIN trip t ON t.assignment_id=a.id
              WHERE a.id<>:current AND a.status='CONFIRMED' AND a.reserved_until<=:now AND t.status<>'COMPLETED'
                AND (a.vehicle_id=:vehicle OR a.driver_id=:driver))
            """, nativeQuery = true)
    boolean hasOverrun(UUID vehicle, UUID driver, UUID current, Instant now);
}
