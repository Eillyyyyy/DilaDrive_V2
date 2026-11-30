package com.diladrive.dto;

import java.util.List;

public record VehiclePage(List<VehicleView> items, int page, int size, long total) {}
