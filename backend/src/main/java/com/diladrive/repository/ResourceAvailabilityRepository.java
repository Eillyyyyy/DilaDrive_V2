package com.diladrive.repository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import com.diladrive.model.Vehicle;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface ResourceAvailabilityRepository extends Repository<Vehicle, UUID> {
    interface Candidate {
        UUID getVehicleId();
        UUID getDriverId();
        UUID getCategoryId();
    }

    @Query(value = """
            SELECT v.id AS "vehicleId", d.account_id AS "driverId", c.id AS "categoryId"
            FROM vehicle v JOIN driver d ON d.account_id=v.driver_id
            JOIN account w ON w.id=d.account_id JOIN vehicle_category c ON c.id=v.category_id
            WHERE v.status='ACTIVE' AND w.role='DRIVER' AND w.status='ACTIVE'
              AND c.rate_per_km IS NOT NULL AND c.max_passengers >= :passengers
              AND v.passenger_capacity >= :passengers AND v.luggage_capacity >= :luggage
              AND v.roadtax_expiry_date >= :endDate AND d.licence_expiry_date >= :endDate
              AND NOT EXISTS (SELECT 1 FROM assignment a
                  WHERE a.status IN ('HELD','CONFIRMED','COMPLETED') AND (a.vehicle_id=v.id OR a.driver_id=d.account_id)
                    AND ((a.reserved_from < :until AND a.reserved_until > :start)
                      OR (a.status='CONFIRMED' AND a.reserved_until<=:now AND EXISTS
                          (SELECT 1 FROM trip t WHERE t.assignment_id=a.id AND t.status<>'COMPLETED')))
                    AND (CAST(:ignore AS uuid) IS NULL OR a.id <> :ignore))
            ORDER BY c.max_passengers, v.passenger_capacity, v.luggage_capacity, v.id
            """, nativeQuery = true)
    List<Candidate> suitable(int passengers, long luggage, LocalDate endDate, Instant start, Instant until, UUID ignore, Instant now);
}
