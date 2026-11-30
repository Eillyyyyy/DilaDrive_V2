import 'package:flutter/material.dart';
import '../models/api_models.dart';
import '../repositories/transport_repository.dart';
import '../views/customer/bookings.dart';
import '../views/shared/trips.dart';

Widget? notificationDestination(String? target, TransportRepository repo,
    {required bool customer, required bool corporate}) {
  if (target == null) return null;
  final match =
      RegExp(r'^/(bookings|trips)/([0-9a-fA-F-]{36})$').firstMatch(target);
  if (match == null) return null;
  final id = match.group(2)!;
  return switch (match.group(1)) {
    'bookings' when customer => BookingDetail(repo, id, corporate: corporate),
    'trips' => TripDetail(repo, id, driver: !customer),
    _ => null,
  };
}

bool isUpcoming(Json booking, DateTime now) {
  final date = DateTime.tryParse(text(booking['pickupAt'], ''));
  return date != null &&
      date.isAfter(now) &&
      !['CANCELLED', 'REJECTED', 'COMPLETED'].contains(booking['status']);
}
