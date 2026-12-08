import 'package:diladrive_v2/views/shared/mobile_shell.dart';
import 'package:diladrive_v2/widgets/dd.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'fixtures.dart';
import 'harness.dart';

void main() {
  setUpAll(loadFonts);

  testWidgets('Customer Profile and Edit profile', (tester) async {
    final api = FixtureApi(customerRoutes());
    await mount(
        tester, MobileShell(signedIn(api, 'CUSTOMER', customerProfile)));
    await tester.tap(find.descendant(
        of: find.byType(DdTabBar), matching: find.text('Profile')));
    await tester.pumpAndSettle();
    expect(find.text('Individual customer'), findsOneWidget);
    expect(find.text('Verified'), findsOneWidget);
    expect(find.text('2 new'), findsOneWidget);
    expect(find.text('Quotations and invoices'), findsOneWidget);
    await shot(tester, 'Customer Profile');

    await tester.tap(find.text('Edit profile'));
    await tester.pumpAndSettle();
    // The sign-in email is shown locked; there is no password change.
    final email = tester.widget<TextField>(find.descendant(
        of: find.widgetWithText(DdTextField, 'Email'),
        matching: find.byType(TextField)));
    expect(email.readOnly, isTrue);
    expect(find.text('Change password'), findsNothing);
    await shot(tester, 'Customer Edit profile');
  });
}
