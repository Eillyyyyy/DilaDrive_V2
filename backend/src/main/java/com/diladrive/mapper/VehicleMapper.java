package com.diladrive.mapper;

import com.diladrive.dto.VehicleView;
import com.diladrive.model.Vehicle;
import org.springframework.stereotype.Component;

@Component
public class VehicleMapper {
    public VehicleView view(Vehicle vehicle) {
        var category = vehicle.getCategory();
        var driver = vehicle.getDriver();
        return new VehicleView(vehicle.getId(), vehicle.getPlateNumber(), vehicle.getBrand(), vehicle.getModel(),
                new VehicleView.Category(category.getId(), category.getName(), category.getMaxPassengers()),
                driver == null ? null : new VehicleView.AssignedDriver(driver.getAccountId(), driver.getAccount().getFullName()),
                vehicle.getPassengerCapacity(), vehicle.getLuggageCapacity(), vehicle.getRoadtaxExpiryDate(),
                vehicle.getStatus(), "/api/vehicles/" + vehicle.getId() + "/documents/roadtax");
    }
}
