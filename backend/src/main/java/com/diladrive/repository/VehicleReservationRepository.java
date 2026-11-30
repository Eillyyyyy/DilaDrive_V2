package com.diladrive.repository;

import java.time.LocalDate;
import java.util.UUID;

import com.diladrive.model.Assignment;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface VehicleReservationRepository extends Repository<Assignment, UUID> {
    @Query(value = """
            SELECT EXISTS (
                SELECT 1 FROM assignment a JOIN booking b ON b.id = a.booking_id
                WHERE a.vehicle_id = :vehicleId AND a.status IN ('HELD', 'CONFIRMED')
                  AND (:changesAssignment
                    OR (:reducesPassengers AND b.passengers > :passengers)
                    OR (:reducesLuggage AND b.luggage_small + CAST(2 AS bigint)*b.luggage_medium
                                                          + CAST(3 AS bigint)*b.luggage_large > :luggage)
                    OR (:shortensRoadtax AND CAST(b.estimated_end_at AT TIME ZONE 'Asia/Kuala_Lumpur' AS date) > :expiry))
            )
            """, nativeQuery = true)
    boolean conflicts(UUID vehicleId, boolean changesAssignment, boolean reducesPassengers, int passengers,
                      boolean reducesLuggage, int luggage, boolean shortensRoadtax, LocalDate expiry);
}
