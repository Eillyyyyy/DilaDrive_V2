import 'package:diladrive_v2/views/customer/bookings.dart';
import 'package:diladrive_v2/views/shared/mobile_shell.dart';
import 'package:diladrive_v2/widgets/dd.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'fixtures.dart';
import 'harness.dart';

Map<String, Object?> listed(String id, String reference, String status,
        String from, String to, int days, int hour, String category) =>
    {
      'id': id,
      'reference': reference,
      'status': status,
      'pickup': location(from),
      'dropoff': location(to),
      'pickupAt': iso(myt(mytToday.add(Duration(days: days)), hour)),
      'category': {'id': category, 'name': category},
      'passengers': 2,
      'luggage': {'small': 0, 'medium': 0, 'large': 2},
      'estimatedFare': 119.2,
    };

Map<String, Object?> inProgress() => {
      ...listed(
          'b1',
          'BK-2026-0006',
          'IN_PROGRESS',
          'Suria KLCC, Kuala Lumpur City Centre',
          'KLIA Terminal 1, Sepang, Selangor',
          0,
          6,
          'Sedan'),
      'flight': {'number': 'MH 001', 'at': iso(myt(mytToday, 9))},
      'assignedResource': {
        'driverId': 'd1',
        'driverName': 'Ahmad Faizal bin Rosli',
        'vehicleId': 'v1',
        'registrationNumber': 'VKL 4821'
      },
    };

void main() {
  setUpAll(loadFonts);

  testWidgets('Customer Bookings', (tester) async {
    final api = FixtureApi({
      ...customerRoutes(),
      '/bookings': (_) => page([
            listed(
                'b1',
                'BK-2026-0006',
                'IN_PROGRESS',
                'Suria KLCC, Kuala Lumpur',
                'KLIA Terminal 1, Sepang',
                1,
                6,
                'Sedan'),
            listed('b2', 'BK-2026-0014', 'ASSIGNED', 'KL Sentral, Kuala Lumpur',
                'KLIA Terminal 1, Sepang', 2, 9, 'Sedan'),
            listed(
                'b3',
                'BK-2026-0016',
                'PENDING',
                'Shah Alam City Centre, Selangor',
                'Jonker Street, Melaka',
                5,
                9,
                '14-Seater Van'),
            listed(
                'b4',
                'BK-2026-0020',
                'CANCELLED',
                'Mid Valley Megamall, Kuala Lumpur',
                'Genting Highlands, Pahang',
                4,
                9,
                'Sedan'),
          ]),
      '/business-documents': (_) => page([
            {
              'type': 'QUOTATION',
              'id': 'q1',
              'bookingId': 'b3',
              'status': 'ISSUED'
            }
          ]),
    });
    await mount(
        tester, MobileShell(signedIn(api, 'CUSTOMER', customerProfile)));
    await tester.tap(find.descendant(
        of: find.byType(DdTabBar), matching: find.text('Bookings')));
    await tester.pumpAndSettle();
    expect(find.text('Quotation waiting for your approval'), findsOneWidget);
    expect(find.text('Cancelled'), findsOneWidget);
    await shot(tester, 'Customer Bookings');

    // The reference search and status filter sit behind the search button.
    await tester.tap(find.byTooltip('Search and filter'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'BK-2026-0014');
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(
        api.requests.last.url.queryParameters['reference'] ??
            api.requests
                .lastWhere((r) => r.url.path.endsWith('/bookings'))
                .url
                .queryParameters['reference'],
        isNotNull);
    expect(find.text('Clear filters'), findsOneWidget);
  });

  testWidgets('Customer Booking in progress', (tester) async {
    final api = FixtureApi({
      '/bookings/b1': (_) => inProgress(),
      '/trips': (_) => page([
            {...activeTrip(), 'bookingId': 'b1'}
          ]),
    });
    await mountPushed(
        tester, BookingDetail(api.repository(), 'b1', corporate: false));
    expect(find.text('TRIP PROGRESS'), findsOneWidget);
    expect(find.text('Passenger Picked Up'), findsOneWidget);
    expect(find.text('Proton Persona · VKL 4821'), findsOneWidget);
    expect(find.text('Edit booking'), findsNothing);
    await shot(tester, 'Customer Booking in progress');
  });
}
