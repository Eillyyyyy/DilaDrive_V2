package com.diladrive.service;

import java.util.HashMap;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import java.time.Clock;

import com.diladrive.model.Account;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.AssignmentRepository;
import com.diladrive.repository.ResourceAvailabilityRepository;
import com.diladrive.repository.ResourceAvailabilityRepository.Candidate;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.model.Vehicle;
import com.diladrive.repository.VehicleRepository;
import org.springframework.stereotype.Component;

import static com.diladrive.exception.ServiceProblem.Kind.CONFLICT;

@Component
public class ReservationResources {
    private final ResourceAvailabilityRepository availability;
    private final AssignmentRepository assignments;
    private final AccountRepository accounts;
    private final VehicleRepository vehicles;
    private final Clock clock;

    public ReservationResources(ResourceAvailabilityRepository availability, AssignmentRepository assignments,
                                AccountRepository accounts, VehicleRepository vehicles, Clock clock) {
        this.availability = availability;
        this.assignments = assignments;
        this.accounts = accounts;
        this.vehicles = vehicles;
        this.clock = clock;
    }

    public java.util.List<Candidate> candidates(BookingPlan plan, UUID ignore) {
        return availability.suitable(plan.passengers(), plan.luggagePoints(), plan.serviceEndDate(),
                plan.pickup(), plan.until(), ignore, clock.instant());
    }

    public Candidate select(BookingPlan plan, UUID category, UUID requestedVehicle, UUID ignore) {
        return candidates(plan, ignore).stream()
                .filter(c -> category.equals(c.getCategoryId()))
                .filter(c -> requestedVehicle == null || requestedVehicle.equals(c.getVehicleId()))
                .findFirst().orElseThrow(ReservationResources::unavailable);
    }

    public Vehicle lockAndCheck(Candidate candidate, UUID oldDriver, UUID oldVehicle, UUID category,
                                BookingPlan plan, UUID ignore) {
        var driverIds = new TreeSet<UUID>();
        driverIds.add(candidate.getDriverId());
        if (oldDriver != null) driverIds.add(oldDriver);
        Map<UUID, Account> drivers = new HashMap<>();
        driverIds.forEach(id -> drivers.put(id, accounts.findForUpdate(id).orElseThrow(ReservationResources::unavailable)));
        var vehicleIds = new TreeSet<UUID>();
        vehicleIds.add(candidate.getVehicleId());
        if (oldVehicle != null) vehicleIds.add(oldVehicle);
        Map<UUID, Vehicle> locked = new HashMap<>();
        vehicleIds.forEach(id -> locked.put(id, vehicles.findForUpdate(id).orElseThrow(ReservationResources::unavailable)));

        Vehicle vehicle = locked.get(candidate.getVehicleId());
        Account account = drivers.get(candidate.getDriverId());
        var driver = vehicle.getDriver();
        if (driver == null || !candidate.getDriverId().equals(driver.getAccountId())
                || account.getRole() != Account.Role.DRIVER || account.getStatus() != Account.Status.ACTIVE
                || vehicle.getStatus() != Vehicle.Status.ACTIVE || !category.equals(vehicle.getCategory().getId())
                || vehicle.getPassengerCapacity() < plan.passengers() || vehicle.getLuggageCapacity() < plan.luggagePoints()
                || vehicle.getCategory().getMaxPassengers() < plan.passengers()
                || driver.getLicenceExpiryDate().isBefore(plan.serviceEndDate())
                || vehicle.getRoadtaxExpiryDate().isBefore(plan.serviceEndDate())
                || assignments.overlaps(vehicle.getId(), driver.getAccountId(), plan.pickup(), plan.until(), ignore, clock.instant())) {
            throw unavailable();
        }
        return vehicle;
    }

    private static ServiceProblem unavailable() {
        return new ServiceProblem(CONFLICT, "No suitable resource pair is available for that category and window");
    }
}
