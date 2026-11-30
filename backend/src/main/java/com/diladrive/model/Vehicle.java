package com.diladrive.model;

import java.time.LocalDate;


import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "vehicle")
public class Vehicle extends UuidEntity {
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "driver_id")
    private Driver driver;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private VehicleCategory category;

    @Column(name = "plate_number", nullable = false, unique = true, columnDefinition = "text")
    private String plateNumber;

    @Column(name = "brand", nullable = false, columnDefinition = "text")
    private String brand;

    @Column(name = "model", nullable = false, columnDefinition = "text")
    private String model;

    @Column(name = "passenger_capacity", nullable = false)
    private int passengerCapacity;

    @Column(name = "luggage_capacity", nullable = false)
    private int luggageCapacity;

    @Column(name = "roadtax_image_url", nullable = false, columnDefinition = "text")
    private String roadtaxImageUrl;

    @Column(name = "roadtax_expiry_date", nullable = false)
    private LocalDate roadtaxExpiryDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private Status status;

    protected Vehicle() {
    }

    public Vehicle(Driver driver, VehicleCategory category, String plate, String brand, String model, int passengers,
                   int luggage, LocalDate roadtaxExpiry, Status status, String roadtaxKey) {
        update(driver, category, plate, brand, model, passengers, luggage, roadtaxExpiry, status, roadtaxKey);
    }

    public void update(Driver driver, VehicleCategory category, String plate, String brand, String model, int passengers,
                       int luggage, LocalDate roadtaxExpiry, Status status, String roadtaxKey) {
        this.driver = driver;
        this.category = category;
        this.plateNumber = plate;
        this.brand = brand;
        this.model = model;
        this.passengerCapacity = passengers;
        this.luggageCapacity = luggage;
        this.roadtaxExpiryDate = roadtaxExpiry;
        this.status = status;
        this.roadtaxImageUrl = roadtaxKey;
    }

    public Driver getDriver() { return driver; }
    public VehicleCategory getCategory() { return category; }
    public String getPlateNumber() { return plateNumber; }
    public String getBrand() { return brand; }
    public String getModel() { return model; }
    public int getPassengerCapacity() { return passengerCapacity; }
    public int getLuggageCapacity() { return luggageCapacity; }
    public LocalDate getRoadtaxExpiryDate() { return roadtaxExpiryDate; }
    public String getRoadtaxImageKey() { return roadtaxImageUrl; }
    public Status getStatus() { return status; }

    public enum Status {
        ACTIVE, INACTIVE, MAINTENANCE
    }
}
