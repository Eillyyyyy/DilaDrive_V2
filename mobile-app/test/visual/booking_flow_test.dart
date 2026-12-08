import 'dart:convert';
import 'package:diladrive_v2/models/api_models.dart';
import 'package:diladrive_v2/views/customer/booking_form.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'fixtures.dart';
import 'harness.dart';

const suria = {
  'address': 'Suria KLCC, Kuala Lumpur City Centre, Kuala Lumpur',
  'latitude': 3.158,
  'longitude': 101.712
};
const klia = {
  'address': 'KLIA Terminal 1, Sepang, Selangor',
  'latitude': 2.745,
  'longitude': 101.707
};

Future<void> choose(WidgetTester tester, String row, String query) async {
  await tester.tap(find.text(row));
  await tester.pumpAndSettle();
  await tester.enterText(find.byType(TextField), query);
  await tester.tap(find.byTooltip('Search places'));
  await tester.pumpAndSettle();
  await tester.tap(find.textContaining(query == 'suria' ? 'Suria' : 'KLIA'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Use this location'));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(loadFonts);

  testWidgets('Customer booking flow', (tester) async {
    var estimates = 0;
    Map<String, dynamic>? created;
    final api = FixtureApi({
      '/locations/autocomplete': (request) =>
          [request.url.queryParameters['text'] == 'suria' ? suria : klia],
      'POST /locations/route': (request) {
        final body = jsonDecode(request.body) as Map;
        return {
          'distanceKm': 59.6,
          'durationMillis': 2700000,
          'airportRelated': true,
          'geometry': [
            [
              body['pickup'],
              {'latitude': 3.05, 'longitude': 101.69},
              {'latitude': 2.9, 'longitude': 101.72},
              body['dropoff'],
            ]
          ],
        };
      },
      'POST /bookings/estimate': (_) {
        estimates++;
        return {
          'distanceKm': 59.6,
          'recommendedCategoryId': 'sedan',
          'categories': [
            {
              'id': 'sedan',
              'name': 'Sedan',
              'maxPassengers': 4,
              'estimatedFare': 119.2
            },
            {
              'id': 'mpv',
              'name': 'MPV',
              'maxPassengers': 5,
              'estimatedFare': 154.96
            },
            {
              'id': 'van',
              'name': '10-Seater Van',
              'maxPassengers': 8,
              'estimatedFare': 208.6
            },
          ],
        };
      },
      'POST /bookings': (request) {
        created = jsonDecode(request.body) as Map<String, dynamic>;
        return json({
          ...upcomingBooking(),
          'id': 'b-new',
          'reference': 'BK-2026-0021',
          'status': 'PENDING',
          'pickupAt': created!['pickupAt'],
          'estimatedFare': 119.2,
        }, 201);
      },
    });
    await mount(tester, BookingForm(api.repository(), corporate: false));
    expect(find.text('Step 1 of 3 · Route'), findsOneWidget);
    await choose(tester, 'Pickup', 'suria');
    await choose(tester, 'Drop-off', 'klia');
    expect(find.text('59.60 km'), findsOneWidget);
    expect(find.textContaining('Airport transfer detected'), findsOneWidget);
    await shot(tester, 'Customer Route (map first)');

    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(find.text('Choose a pickup time to see vehicles and fares.'),
        findsOneWidget);
    await tester.tap(find.text('Select'));
    await tester.pumpAndSettle();
    // 09:00 as on the board when it is still ahead today; otherwise the
    // first open slot. (After 23:30 MYT today has no slots left.)
    final slots = pickupSlots(malaysiaNow(), malaysiaNow());
    final slot = slots.contains(540) ? 540 : slots.first;
    await tester.tap(find.text('${two(slot ~/ 60)}:${two(slot % 60)}').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('More passengers'));
    await tester.tap(find.text('0 large'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('More large bags'));
    await tester.pump();
    await tester.tap(find.byTooltip('More small bags'));
    await tester.pump();
    await tester.tap(find.byTooltip('More small bags'));
    await tester.pump();
    await tester.tap(find.text('Done'));
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pumpAndSettle();
    expect(find.text('Recommended'), findsOneWidget);
    expect(find.text('RM 119.20'), findsNWidgets(2));
    expect(estimates, greaterThanOrEqualTo(1));
    await shot(tester, 'Customer Date, vehicle, fare');

    await tester.tap(find.text('Submit booking request'));
    await tester.pumpAndSettle();
    expect(find.text('Confirm booking'), findsOneWidget);
    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();
    expect(created!['categoryId'], 'sedan');
    expect(created!['acceptedFare'], 119.2);
    expect(created!['passengers'], 2);
    expect(created!['luggage'], {'small': 2, 'medium': 0, 'large': 1});
    expect(created!.containsKey('flight'), isFalse);
    expect(find.text('Booking request submitted'), findsOneWidget);
    expect(find.text('BK-2026-0021'), findsOneWidget);
  });
}
