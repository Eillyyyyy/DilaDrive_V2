import 'dart:async';
import 'package:diladrive_v2/views/shared/sign_in.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'harness.dart';

void main() {
  setUpAll(loadFonts);

  testWidgets('Shared sign in', (tester) async {
    final api = FixtureApi({});
    await mount(tester, SignIn(api.session()));
    await tester.enterText(find.byType(TextFormField).at(1), 'password');
    await tester.enterText(
        find.byType(TextFormField).at(0), 'aisyah@example.com');
    await tester.pumpAndSettle();
    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
    await shot(tester, 'Shared sign in');
  });

  testWidgets('Sign in loading and error', (tester) async {
    final api = FixtureApi({}, offline: true);
    final pending = Completer<void>();
    await mount(tester, SignIn(api.session()));
    await tester.enterText(
        find.byType(TextFormField).at(0), 'aisyah@example.com');
    await tester.enterText(find.byType(TextFormField).at(1), 'fixture-pass');
    await tester.tap(find.text('Sign In'));
    await tester.pumpAndSettle();
    expect(find.text("Can't reach the server."), findsOneWidget);
    // Retry while the next request is still running: the error stays and the
    // button shows the busy state.
    api.offline = false;
    api.routes['POST /auth/login'] =
        (_) => pending.future.then((_) => json({}, 401));
    await tester.tap(find.text('Retry'));
    await tester.pump();
    expect(find.text('Signing in…'), findsOneWidget);
    await shot(tester, 'Sign in loading and error');
    pending.complete();
    await tester.pumpAndSettle();
  });

  testWidgets('Register Individual and Corporate', (tester) async {
    final api = FixtureApi({});
    await mount(tester, Registration(api.repository()));
    await tester.enterText(find.byType(TextFormField).at(0), 'Aisyah Rahman');
    await tester.enterText(find.byType(TextFormField).at(2), '013-000');
    await tester.tap(find.byType(TextFormField).at(0));
    await tester.pumpAndSettle();
    expect(find.text('Enter a valid phone number.'), findsOneWidget);
    await shot(tester, 'Register Individual');
    await tester.tap(find.text('Corporate'));
    await tester.pumpAndSettle();
    await mount(tester, Registration(api.repository(), key: UniqueKey()),
        size: const Size(390, 1090));
    await tester.tap(find.text('Corporate'));
    await tester.pumpAndSettle();
    await tester.enterText(
        find.byType(TextFormField).at(0), 'Nusantara Contoh Logistics Sdn Bhd');
    await tester.pumpAndSettle();
    await shot(tester, 'Register Corporate');
  });

  testWidgets('Registration submitted (Pending)', (tester) async {
    await mount(
        tester,
        const RegistrationSubmitted(
            corporate: false, email: 'aisyah@example.com'));
    await shot(tester, 'Registration submitted (Pending)');
  });
}
