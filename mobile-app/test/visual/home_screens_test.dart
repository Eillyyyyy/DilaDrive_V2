import 'package:diladrive_v2/views/customer/booking_form.dart';
import 'package:diladrive_v2/views/shared/mobile_shell.dart';
import 'package:flutter_test/flutter_test.dart';
import 'fixtures.dart';
import 'harness.dart';

void main() {
  setUpAll(loadFonts);

  testWidgets('Customer Home and Notifications', (tester) async {
    final api = FixtureApi(customerRoutes());
    await mount(
        tester, MobileShell(signedIn(api, 'CUSTOMER', customerProfile)));
    expect(find.text('Where to?'), findsOneWidget);
    expect(find.text('Quotation ready to review'), findsOneWidget);
    expect(find.text('KL Sentral'), findsOneWidget);
    expect(find.byTooltip('Notifications, 2 unread'), findsOneWidget);
    await shot(tester, 'Customer Home');

    await tester.tap(find.text('Book an airport or city transfer'));
    await tester.pumpAndSettle();
    expect(find.byType(BookingForm), findsOneWidget);
    await tester.tap(find.byTooltip('Back'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Mark all read'), findsOneWidget);
    expect(find.text('TODAY'), findsOneWidget);
    expect(find.text('EARLIER'), findsOneWidget);
    await shot(tester, 'Customer Notifications');
  });

  testWidgets('Customer Home without action or upcoming bookings',
      (tester) async {
    final routes = customerRoutes()
      ..['/bookings'] = ((_) => page([]))
      ..['/business-documents'] = (_) => page([]);
    final api = FixtureApi(routes);
    await mount(
        tester, MobileShell(signedIn(api, 'CUSTOMER', customerProfile)));
    expect(find.text('ACTION NEEDED'), findsNothing);
    expect(find.text('No upcoming bookings.'), findsOneWidget);
  });

  testWidgets('Driver Home and Notifications', (tester) async {
    final api = FixtureApi(driverRoutes());
    await mount(tester, MobileShell(signedIn(api, 'DRIVER', driverProfile)));
    expect(find.text('ACTIVE TRIP'), findsOneWidget);
    expect(find.text('Arrived at Destination'), findsOneWidget);
    expect(find.text('Current step: Passenger Picked Up'), findsOneWidget);
    expect(find.text('NEXT PICKUP'), findsOneWidget);
    expect(find.text('Proton Persona · VKL 4821'), findsOneWidget);
    await shot(tester, 'Driver Home');

    await tester.tap(find.text('Notifications'));
    await tester.pumpAndSettle();
    expect(find.text('Trip removed'), findsOneWidget);
    await shot(tester, 'Driver Notifications');
  });
}
