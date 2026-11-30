package com.diladrive.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record CategoryPrice(UUID id, String name, int maxPassengers, BigDecimal ratePerKm,
                            BigDecimal extraHourRate, BigDecimal extraMinuteRate) {}
