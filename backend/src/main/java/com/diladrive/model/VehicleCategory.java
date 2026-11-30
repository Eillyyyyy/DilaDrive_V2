package com.diladrive.model;

import java.math.BigDecimal;


import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "vehicle_category")
public class VehicleCategory extends UuidEntity {
    @Column(name = "name", nullable = false, unique = true, columnDefinition = "text")
    private String name;

    @Column(name = "max_passengers", nullable = false)
    private int maxPassengers;

    @Column(name = "rate_per_km", precision = 12, scale = 2)
    private BigDecimal ratePerKm;

    @Column(name = "extra_hour_rate", nullable = false, precision = 12, scale = 2)
    private BigDecimal extraHourRate;

    protected VehicleCategory() {
    }

    public String getName() {
        return name;
    }

    public int getMaxPassengers() { return maxPassengers; }
    public BigDecimal getExtraHourRate() { return extraHourRate; }

    public void configureRate(BigDecimal rate) {
        ratePerKm = rate;
    }

    public BigDecimal getRatePerKm() {
        return ratePerKm;
    }
}
