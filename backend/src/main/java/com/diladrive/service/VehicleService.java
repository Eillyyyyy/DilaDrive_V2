package com.diladrive.service;

import java.util.Locale;
import java.util.Objects;
import java.util.UUID;
import java.time.LocalDate;
import java.time.ZoneId;

import com.diladrive.model.Account;
import com.diladrive.model.Driver;
import com.diladrive.repository.DriverRepository;
import com.diladrive.repository.VehicleReservationRepository;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.storage.PrivateFiles;
import com.diladrive.util.SearchPattern;
import com.diladrive.model.VehicleCategory;
import com.diladrive.repository.VehicleCategoryRepository;
import com.diladrive.dto.VehicleInput;
import com.diladrive.dto.VehicleView;
import com.diladrive.dto.VehiclePage;
import com.diladrive.model.Vehicle;
import com.diladrive.mapper.VehicleMapper;
import com.diladrive.repository.VehicleRepository;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import static com.diladrive.exception.ServiceProblem.Kind.INVALID;
import static com.diladrive.exception.ServiceProblem.Kind.MISSING;
import static com.diladrive.exception.ServiceProblem.Kind.CONFLICT;

@Service
public class VehicleService {
    private static final ZoneId SERVICE_ZONE = ZoneId.of("Asia/Kuala_Lumpur");
    private final ActiveAccountService auth;
    private final VehicleRepository vehicles;
    private final DriverRepository drivers;
    private final VehicleCategoryRepository categories;
    private final PrivateFiles files;
    private final VehicleMapper mapper;
    private final VehicleReservationRepository reservations;

    public VehicleService(ActiveAccountService auth, VehicleRepository vehicles, DriverRepository drivers,
                          VehicleCategoryRepository categories, PrivateFiles files, VehicleMapper mapper,
                          VehicleReservationRepository reservations) {
        this.auth = auth;
        this.vehicles = vehicles;
        this.drivers = drivers;
        this.categories = categories;
        this.files = files;
        this.mapper = mapper;
        this.reservations = reservations;
    }

    @Transactional
    public VehicleView create(UUID actor, VehicleInput.Create request, MultipartFile roadtax) {
        auth.requireAdmin(actor);
        var driver = driver(request.driverId());
        var category = category(request.categoryId());
        validate(driver, category, request.passengerCapacity(), request.status());
        String plate = normalizePlate(request.registrationNumber());
        var vehicle = new Vehicle(driver, category, plate, request.brand().strip(), request.model().strip(),
                request.passengerCapacity(), request.luggageCapacity(), request.roadtaxExpiryDate(),
                request.status(), files.saveImage(roadtax));
        return mapper.view(vehicles.saveAndFlush(vehicle));
    }

    @Transactional(readOnly = true)
    public VehicleView view(UUID actor, UUID id) {
        auth.requireAdmin(actor);
        return mapper.view(find(id));
    }

    @Transactional(readOnly = true)
    public VehiclePage list(UUID actor, String search, UUID categoryId, Vehicle.Status status,
                            Boolean roadtaxValid, int page, int size) {
        auth.requireAdmin(actor);
        String plateSearch = search == null ? null : search.replaceAll("(?U)\\s+", "");
        var results = vehicles.search(categoryId, status, roadtaxValid, LocalDate.now(SERVICE_ZONE),
                SearchPattern.contains(search), SearchPattern.contains(plateSearch),
                PageRequest.of(page, size, Sort.by("plateNumber", "id"))).map(mapper::view);
        return new VehiclePage(results.getContent(), page, size, results.getTotalElements());
    }

    @Transactional(readOnly = true)
    public PrivateFiles.Image roadtax(UUID actor, UUID id) {
        auth.requireAdmin(actor);
        return files.readImage(find(id).getRoadtaxImageKey());
    }

    @Transactional
    public VehicleView update(UUID actor, UUID id, VehicleInput.Update request, MultipartFile image) {
        auth.requireAdmin(actor);
        var vehicle = vehicles.findForUpdate(id).orElseThrow(() -> new ServiceProblem(MISSING, "Vehicle not found"));
        var driver = request.driverId() == null ? vehicle.getDriver() : driver(request.driverId());
        var category = request.categoryId() == null ? vehicle.getCategory() : category(request.categoryId());
        var status = request.status() == null ? vehicle.getStatus() : request.status();
        int passengers = request.passengerCapacity() == null ? vehicle.getPassengerCapacity() : request.passengerCapacity();
        int luggage = request.luggageCapacity() == null ? vehicle.getLuggageCapacity() : request.luggageCapacity();
        var expiry = request.roadtaxExpiryDate() == null ? vehicle.getRoadtaxExpiryDate() : request.roadtaxExpiryDate();
        validate(driver, category, passengers, status);
        String plate = request.registrationNumber() == null ? vehicle.getPlateNumber() : normalizePlate(request.registrationNumber());
        String brand = nextLabel(request.brand(), vehicle.getBrand());
        String model = nextLabel(request.model(), vehicle.getModel());

        boolean changesAssignment = !Objects.equals(driverId(driver), driverId(vehicle.getDriver()))
                || !category.getId().equals(vehicle.getCategory().getId())
                || (status != vehicle.getStatus() && status != Vehicle.Status.ACTIVE);
        boolean reducesPassengers = passengers < vehicle.getPassengerCapacity();
        boolean reducesLuggage = luggage < vehicle.getLuggageCapacity();
        boolean shortensRoadtax = expiry.isBefore(vehicle.getRoadtaxExpiryDate());
        if ((changesAssignment || reducesPassengers || reducesLuggage || shortensRoadtax)
                && reservations.conflicts(id, changesAssignment, reducesPassengers, passengers, reducesLuggage,
                        luggage, shortensRoadtax, expiry)) {
            throw new ServiceProblem(CONFLICT, "This vehicle change conflicts with a HELD or CONFIRMED reservation");
        }

        String roadtaxKey = vehicle.getRoadtaxImageKey();
        if (image != null) {
            files.removeAfterCommit(roadtaxKey);
            roadtaxKey = files.saveImage(image);
        }
        vehicle.update(driver, category, plate, brand, model, passengers, luggage, expiry, status, roadtaxKey);
        return mapper.view(vehicles.saveAndFlush(vehicle));
    }

    private static UUID driverId(Driver driver) {
        return driver == null ? null : driver.getAccountId();
    }

    private static String nextLabel(String input, String current) {
        if (input == null) return current;
        if (input.isBlank()) throw new ServiceProblem(INVALID, "Brand and model must not be blank");
        return input.strip();
    }

    private Vehicle find(UUID id) {
        return vehicles.findById(id).orElseThrow(() -> new ServiceProblem(MISSING, "Vehicle not found"));
    }

    private Driver driver(UUID id) {
        var driver = drivers.findById(id).orElseThrow(() -> new ServiceProblem(INVALID, "An existing Driver is required"));
        if (driver.getAccount().getRole() != Account.Role.DRIVER) {
            throw new ServiceProblem(INVALID, "An existing Driver is required");
        }
        return driver;
    }

    private VehicleCategory category(UUID id) {
        return categories.findById(id).orElseThrow(() -> new ServiceProblem(INVALID, "Vehicle category does not exist"));
    }

    private void validate(Driver driver, VehicleCategory category, int passengers, Vehicle.Status status) {
        if (driver != null && driver.getAccount().getRole() != Account.Role.DRIVER) {
            throw new ServiceProblem(INVALID, "An existing Driver is required");
        }
        if (status == Vehicle.Status.ACTIVE && (driver == null || driver.getAccount().getStatus() != Account.Status.ACTIVE)) {
            throw new ServiceProblem(INVALID, "Active vehicles require an active Driver");
        }
        if (passengers > category.getMaxPassengers()) {
            throw new ServiceProblem(INVALID, "Passenger capacity exceeds the category maximum");
        }
    }

    static String normalizePlate(String registration) {
        String normalized = registration.toUpperCase(Locale.ROOT).replaceAll("(?U)\\s+", "");
        if (normalized.isBlank() || normalized.chars().anyMatch(Character::isISOControl)) {
            throw new ServiceProblem(INVALID, "Vehicle registration number is invalid");
        }
        return normalized;
    }
}
