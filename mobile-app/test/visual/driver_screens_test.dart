import 'dart:convert';
import 'package:diladrive_v2/models/private_image.dart';
import 'package:diladrive_v2/services/private_image_picker.dart';
import 'package:diladrive_v2/views/shared/mobile_shell.dart';
import 'package:diladrive_v2/views/shared/trips.dart';
import 'package:diladrive_v2/widgets/dd.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image_picker/image_picker.dart';
import 'fixtures.dart';
import 'harness.dart';

/// A 1 × 1 PNG, as the photo picker would return.
final photo = base64Decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');

class _Picker extends PrivateImagePicker {
  @override
  Future<PrivateImage?> pick(ImageSource source) async =>
      PrivateImage(photo, 'jpg');
}

Map<String, Object?> completed(
        String id, String reference, String from, String stamp) =>
    {
      ...activeTrip(),
      'id': id,
      'bookingReference': reference,
      'status': 'COMPLETED',
      'pickupAddress': from,
      'pickupAt': stamp,
      'proofAvailable': true,
    };

Future<void> openTab(WidgetTester tester, String label) async {
  await tester.tap(
      find.descendant(of: find.byType(DdTabBar), matching: find.text(label)));
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(loadFonts);

  testWidgets('Driver Trips and History', (tester) async {
    final api = FixtureApi({
      ...driverRoutes(),
      '/trips': (request) => switch (request.url.queryParameters['scope']) {
            'ACTIVE' => page([
                activeTrip(),
                {
                  ...assignedTrip(),
                  'passengers': 2,
                  'luggage': {'small': 0, 'medium': 0, 'large': 4},
                },
              ]),
            'UPCOMING' => page([assignedTrip()]),
            'COMPLETED' => page([
                completed('t1', 'BK-2026-0001', 'KL Sentral, Kuala Lumpur',
                    '2026-11-10T09:00:00+08:00'),
                completed('t6', 'BK-2026-0006', 'Suria KLCC, Kuala Lumpur',
                    '2026-11-30T06:00:00+08:00'),
              ]),
            _ => page([]),
          },
    });
    await mount(tester, MobileShell(signedIn(api, 'DRIVER', driverProfile)));
    await openTab(tester, 'Trips');
    expect(find.text('LATER'), findsOneWidget);
    expect(find.text('In Progress'), findsOneWidget);
    await shot(tester, 'Driver Trips');

    await openTab(tester, 'History');
    expect(find.text('NOVEMBER 2026'), findsOneWidget);
    expect(find.text('BK-2026-0006 · 30 Nov'), findsOneWidget);
    expect(find.text('Pickup 06:00 · Proof uploaded'), findsOneWidget);
    await shot(tester, 'Driver History');

    await openTab(tester, 'Profile');
    expect(find.text('VEHICLE'), findsOneWidget);
    expect(find.text('Proton Persona'), findsOneWidget);
    expect(find.text('VKL 4821'), findsOneWidget);
    await shot(tester, 'Driver Profile');
  });

  testWidgets('Driver Active trip', (tester) async {
    final api = FixtureApi({'/trips/t-active': (_) => activeTrip()});
    await mountPushed(
        tester, TripDetail(api.repository(), 't-active', driver: true));
    expect(find.text('MILESTONES'), findsOneWidget);
    expect(find.text('Arrived at Destination'), findsNWidgets(2));
    expect(find.text('Report an incident'), findsNothing);
    await shot(tester, 'Driver Active trip');
  });

  testWidgets('Driver Proof of service', (tester) async {
    final trip = {
      ...activeTrip(),
      'status': 'ARRIVED_DESTINATION',
    };
    await mountPushed(
        tester,
        ProofOfService(FixtureApi({}).repository(), trip,
            imagePicker: _Picker()));
    await tester.tap(find.text('Take a photo'));
    await tester.pumpAndSettle();
    expect(find.text('Ready to upload'), findsOneWidget);
    await shot(tester, 'Driver Proof of service');
  });
}
