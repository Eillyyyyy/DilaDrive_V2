import 'package:diladrive_v2/controllers/session_controller.dart';
import 'package:diladrive_v2/models/api_models.dart';
import 'package:http/http.dart' as http;
import 'harness.dart';

/// Synthetic records shaped like the backend DTOs, chosen to mirror the
/// handoff boards. They exist only in tests.

String iso(DateTime value) => value.toUtc().toIso8601String();

/// A Malaysia-time wall clock on [day] (a MYT date) as a UTC instant.
DateTime myt(DateTime day, int hour, [int minute = 0]) =>
    DateTime.utc(day.year, day.month, day.day, hour, minute)
        .subtract(const Duration(hours: 8));

DateTime get mytToday => malaysiaNow();
DateTime get mytTomorrow => malaysiaNow().add(const Duration(days: 1));

Map<String, Object?> page(List<Object?> items) =>
    {'items': items, 'page': 0, 'size': 20, 'total': items.length};

Map<String, Object?> location(String address) =>
    {'address': address, 'latitude': 3.1, 'longitude': 101.6};

const customerProfile = {
  'account': {
    'fullName': 'Aisyah Rahman',
    'email': 'aisyah@example.com',
    'phone': '012-345 6789',
    'role': 'CUSTOMER'
  },
  'customer': {'type': 'INDIVIDUAL', 'verificationStatus': 'VERIFIED'},
};

const driverProfile = {
  'account': {
    'fullName': 'Ahmad Faizal',
    'email': 'faizal@example.com',
    'phone': '013-222 4821',
    'role': 'DRIVER'
  },
  'driver': {'licenceNumber': 'D 1234567', 'licenceExpiryDate': '2028-06-30'},
};

Map<String, Object?> upcomingBooking() => {
      'id': 'b-upcoming',
      'reference': 'BK-2026-0014',
      'status': 'ASSIGNED',
      'pickup': location('KL Sentral, Kuala Lumpur'),
      'dropoff': location('KLIA Terminal 1, Sepang'),
      'pickupAt': iso(myt(mytTomorrow, 9)),
      'passengers': 2,
      'luggage': {'small': 0, 'medium': 1, 'large': 1},
      'category': {'id': 'c1', 'name': 'Sedan'},
      'estimatedFare': 98.0,
      'assignedResource': {
        'driverId': 'd1',
        'driverName': 'Ahmad Faizal bin Rosli',
        'vehicleId': 'v1',
        'registrationNumber': 'VKL 4821'
      },
    };

/// Routes for Customer Home, Notifications and the shell.
Map<String, Object Function(http.Request)> customerRoutes() => {
      '/accounts/me': (_) => customerProfile,
      '/notifications/unread-count': (_) => {'unreadCount': 2},
      '/bookings': (_) => page([upcomingBooking()]),
      '/business-documents': (_) => page([
            {
              'type': 'QUOTATION',
              'id': 'q1',
              'bookingId': 'b-quote',
              'bookingReference': 'BK-2026-0016',
              'reference': 'QT-2026-0004',
              'amount': 722.87,
              'documentAt': iso(DateTime.now()),
              'status': 'ISSUED'
            }
          ]),
      '/bookings/b-quote': (_) => {
            'id': 'b-quote',
            'reference': 'BK-2026-0016',
            'status': 'PENDING',
            'estimatedFare': 722.87,
            'pickup': location('Shah Alam, Selangor'),
            'dropoff': location('Jonker Street, Melaka'),
          },
      '/business-documents/QUOTATION/q1': (_) => {
            'type': 'QUOTATION',
            'document': {'validUntil': '2026-12-07T15:59:00Z'}
          },
      '/notifications': (_) {
        final now = DateTime.now();
        return page([
          {
            'id': 'n1',
            'type': 'QUOTATION_ISSUED',
            'title': 'Quotation issued',
            'message': 'QT-2026-0004 for BK-2026-0016.',
            'read': false,
            'createdAt': iso(now.subtract(const Duration(minutes: 10))),
            'targetRoute': '/business-documents/QUOTATION/q1'
          },
          {
            'id': 'n2',
            'type': 'TRIP_PICKED_UP',
            'title': 'Trip update: Passenger Picked Up',
            'message': 'BK-2026-0006',
            'read': false,
            'createdAt': iso(sameDayEarlier(now)),
            'targetRoute': '/bookings/b-upcoming'
          },
          {
            'id': 'n3',
            'type': 'DRIVER_ASSIGNED',
            'title': 'Booking confirmed',
            'message': 'BK-2026-0014: Ahmad Faizal bin Rosli, VKL 4821.',
            'read': true,
            'createdAt': '2026-11-29T02:00:00Z',
            'targetRoute': '/bookings/b-upcoming'
          },
          {
            'id': 'n4',
            'type': 'INVOICE_GENERATED',
            'title': 'Invoice generated',
            'message': 'INV-2026-0001 for BK-2026-0001.',
            'read': true,
            'createdAt': '2026-11-10T02:00:00Z',
          },
          {
            'id': 'n5',
            'type': 'ACCOUNT_VERIFICATION',
            'title': 'Account verified',
            'message': 'You can now create bookings.',
            'read': true,
            'createdAt': '2026-11-02T02:00:00Z',
          },
        ]);
      },
    };

/// An earlier time on the same Malaysia-time day (at least one hour ago
/// when possible), for the "Today" group.
DateTime sameDayEarlier(DateTime now) {
  final start = myt(malaysiaNow(now), 0, 1);
  final candidate = now.subtract(const Duration(hours: 2));
  return candidate.isBefore(start) ? start : candidate;
}

Map<String, Object?> activeTrip() => {
      'id': 't-active',
      'bookingId': 'b-active',
      'bookingReference': 'BK-2026-0006',
      'status': 'PICKED_UP',
      'customer': {'name': 'Aisyah Rahman', 'phone': '012-345 6789'},
      'driverName': 'Ahmad Faizal',
      'vehicle': {
        'registrationNumber': 'VKL 4821',
        'brand': 'Proton',
        'model': 'Persona'
      },
      'pickupAt': iso(myt(mytToday, 6)),
      'pickupAddress': 'Suria KLCC, Kuala Lumpur',
      'dropoffAddress': 'KLIA Terminal 1, Sepang',
      'passengers': 2,
      'luggage': {'small': 0, 'medium': 0, 'large': 2},
      'flight': {'number': 'MH 001', 'at': iso(myt(mytToday, 9))},
      'milestones': {
        'onTheWayAt': iso(myt(mytToday, 5, 20)),
        'arrivedPickupAt': iso(myt(mytToday, 5, 52)),
        'pickedUpAt': iso(myt(mytToday, 6, 1)),
      },
      'proofAvailable': false,
    };

Map<String, Object?> assignedTrip() => {
      'id': 't-next',
      'bookingId': 'b-upcoming',
      'bookingReference': 'BK-2026-0014',
      'status': 'ASSIGNED',
      'customer': {'name': 'Nurul Huda', 'phone': '012-000 1111'},
      'vehicle': {
        'registrationNumber': 'VKL 4821',
        'brand': 'Proton',
        'model': 'Persona'
      },
      'pickupAt': iso(myt(mytTomorrow, 9)),
      'pickupAddress': 'KL Sentral, Kuala Lumpur',
      'dropoffAddress': 'KLIA Terminal 1, Sepang',
      'passengers': 1,
      'luggage': {'small': 1, 'medium': 0, 'large': 0},
      'milestones': {},
      'proofAvailable': false,
    };

Map<String, Object Function(http.Request)> driverRoutes() => {
      '/accounts/me': (_) => driverProfile,
      '/notifications/unread-count': (_) => {'unreadCount': 1},
      '/trips': (request) => switch (request.url.queryParameters['scope']) {
            'ACTIVE' => page([activeTrip()]),
            'UPCOMING' => page([assignedTrip()]),
            _ => page([]),
          },
      '/notifications': (_) => page([
            {
              'id': 'd1',
              'type': 'DRIVER_ASSIGNED',
              'title': 'New trip assigned',
              'message': 'BK-2026-0014 has been added to your trips.',
              'read': false,
              'createdAt':
                  iso(DateTime.now().subtract(const Duration(minutes: 20))),
              'targetRoute': '/trips/t-next'
            },
            {
              'id': 'd2',
              'type': 'DRIVER_REMOVED',
              'title': 'Trip removed',
              'message': 'BK-2026-0012 was reassigned to another driver.',
              'read': true,
              'createdAt': '2026-11-29T02:00:00Z',
            },
            {
              'id': 'd3',
              'type': 'DRIVER_ASSIGNED',
              'title': 'New trip assigned',
              'message': 'BK-2026-0006 has been added to your trips.',
              'read': true,
              'createdAt': '2026-11-28T02:00:00Z',
              'targetRoute': '/trips/t-active'
            },
          ]),
    };

/// A signed-in session over [api] for [role] with [profile].
SessionController signedIn(
    FixtureApi api, String role, Map<String, Object?> profile) {
  final controller = api.session(profile: Map<String, dynamic>.from(profile));
  controller.repository.api.token = 'fixture-token';
  controller.session = MobileSession('fixture-token', role);
  return controller;
}
