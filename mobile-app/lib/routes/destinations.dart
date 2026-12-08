import 'package:flutter/material.dart';
import '../models/api_models.dart';
import '../repositories/transport_repository.dart';
import '../views/customer/bookings.dart';
import '../views/customer/documents.dart';
import '../views/shared/trips.dart';

final _recordRoute = RegExp(
    r'^/(bookings|trips|quotations|purchase-orders|invoices|receipts|business-documents/(?:QUOTATION|PURCHASE_ORDER|INVOICE|RECEIPT))/([a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12})$');

Widget? notificationDestination(String? target, TransportRepository repo,
    {required bool customer, required bool corporate}) {
  if (target == null) return null;
  final match = _recordRoute.firstMatch(target);
  if (match == null) return null;
  final id = match.group(2)!;
  return switch (match.group(1)) {
    'bookings' when customer => BookingDetail(repo, id, corporate: corporate),
    'trips' => TripDetail(repo, id, driver: !customer, corporate: corporate),
    'quotations' ||
    'business-documents/QUOTATION' when customer =>
      QuotationDetail(repo, id),
    'purchase-orders' ||
    'business-documents/PURCHASE_ORDER' when customer && corporate =>
      DocumentDetail(repo, 'PURCHASE_ORDER', id),
    'invoices' ||
    'business-documents/INVOICE' when customer =>
      DocumentDetail(repo, 'INVOICE', id),
    'receipts' ||
    'business-documents/RECEIPT' when customer =>
      DocumentDetail(repo, 'RECEIPT', id),
    _ => null,
  };
}

bool isUpcoming(Json booking, DateTime now) {
  final date = DateTime.tryParse(text(booking['pickupAt'], ''));
  return date != null &&
      date.isAfter(now) &&
      !['CANCELLED', 'REJECTED', 'COMPLETED'].contains(booking['status']);
}
