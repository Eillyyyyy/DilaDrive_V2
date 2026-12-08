import 'dart:async';
import 'package:flutter/material.dart';
import '../../controllers/push_controller.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../models/push_notice.dart';
import '../../routes/destinations.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import '../customer/booking_form.dart';
import '../customer/bookings.dart';
import '../customer/customer_home.dart';
import '../customer/documents.dart';
import '../driver/driver_trips.dart';
import '../driver/driver_profile.dart';
import 'notifications.dart';
import 'profile.dart';

class MobileShell extends StatefulWidget {
  const MobileShell(this.session, {this.push, super.key});
  final SessionController session;
  final PushController? push;

  @override
  State<MobileShell> createState() => _MobileShellState();
}

class _MobileShellState extends State<MobileShell> with WidgetsBindingObserver {
  // Both roles have five tabs: Notifications is tab 3 and Profile tab 4.
  static const inboxTab = 3;
  static const profileTab = 4;

  int index = 0;
  int unread = 0;
  int homeVersion = 0;
  int driverVersion = 0;
  bool openingBooking = false;
  int inboxVersion = 0;
  int pushSeen = 0;
  bool deniedNoticeShown = false;
  bool get corporate => customerProfile['type'] == 'CORPORATE';
  bool get customer => widget.session.session?.customer == true;
  Json get customerProfile => object(widget.session.profile['customer']);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(badge());
    pushSeen = widget.push?.inboxVersion ?? 0;
    widget.push?.addListener(onPush);
    // A tap that launched the app is waiting once the shell exists.
    WidgetsBinding.instance.addPostFrameCallback((_) => onPush());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    widget.push?.removeListener(onPush);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    if (!customer) setState(() => driverVersion++);
    unawaited(refresh());
  }

  Future<void> refresh() async {
    try {
      await widget.session.refresh();
      await badge();
    } catch (error) {
      if (mounted && widget.session.session != null) notify(context, error);
    }
  }

  Future<void> badge() async {
    try {
      final value = await widget.session.repository.unread();
      if (mounted) setState(() => unread = value);
    } catch (_) {
      // The inbox displays retryable notification errors.
    }
  }

  void onPush() {
    final push = widget.push;
    if (push == null || !mounted) return;
    if (push.inboxVersion != pushSeen) {
      // A message arrived in the foreground: refresh the badge, inbox and driver lists.
      pushSeen = push.inboxVersion;
      unawaited(badge());
      setState(() {
        inboxVersion++;
        if (!customer) driverVersion++;
      });
    }
    if (push.permissionDenied && !deniedNoticeShown) {
      deniedNoticeShown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          notify(context,
              'Notifications are turned off. Updates still appear in your Notifications inbox.');
        }
      });
      WidgetsBinding.instance.ensureVisualUpdate();
    }
    final notice = push.takeTap();
    if (notice != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => openNotice(notice));
      WidgetsBinding.instance.ensureVisualUpdate();
    }
  }

  /// Opens the record behind a tapped push for the signed-in account.
  Future<void> openNotice(PushNotice notice) async {
    final repo = widget.session.repository;
    try {
      await repo.read(notice.notificationId);
    } catch (_) {
      // Opening the record still proceeds; the inbox shows it as unread.
    }
    unawaited(badge());
    if (!mounted || widget.session.session == null) return;
    if (notice.type == 'ACCOUNT_VERIFICATION') {
      select(profileTab);
      return;
    }
    // A removed Driver can no longer open the trip, so it goes to the inbox.
    final destination = notice.type == 'DRIVER_REMOVED'
        ? null
        : notificationDestination(notice.targetRoute, repo,
            customer: customer, corporate: corporate);
    if (destination == null) {
      await inbox();
      return;
    }
    await Navigator.push<void>(
        context, MaterialPageRoute(builder: (_) => destination));
    if (mounted) {
      setState(() {
        homeVersion++;
        driverVersion++;
      });
    }
  }

  Future<void> inbox() async => select(inboxTab);

  Notifications notificationInbox() => Notifications(widget.session.repository,
      key: ValueKey('inbox-$inboxVersion'),
      customer: customer,
      corporate: corporate,
      onVerification: () => select(profileTab),
      onBack: () => select(0),
      embedded: true,
      onRead: badge);

  void openUnavailable(String title, String message) {
    Navigator.push<void>(
        context,
        MaterialPageRoute(
            builder: (_) => Scaffold(
                  appBar: DdHeader(title),
                  body: DdBody([DdAlert(message, icon: DdIconData.info)]),
                )));
  }

  Future<void> book() async {
    if (openingBooking) return;
    openingBooking = true;
    try {
      await widget.session.refresh();
      if (!mounted || widget.session.session == null) return;
      if (customerProfile['verificationStatus'] == 'VERIFIED') {
        final changed = await Navigator.push<bool>(
            context,
            MaterialPageRoute(
                builder: (_) => BookingForm(widget.session.repository,
                    corporate: corporate)));
        if (mounted && changed == true) setState(() => homeVersion++);
        return;
      }
      openUnavailable(
          'Create Booking',
          switch (customerProfile['verificationStatus']) {
            'REJECTED' => text(customerProfile['rejectionReason'],
                'Your account verification was rejected.'),
            _ =>
              'An administrator must verify your account before you can book.',
          });
    } catch (error) {
      if (mounted && widget.session.session != null) notify(context, error);
    } finally {
      openingBooking = false;
    }
  }

  void select(int value) {
    if (customer && value == 2) {
      unawaited(book());
      return;
    }
    setState(() => index = value);
    unawaited(refresh());
  }

  Widget page() {
    final repo = widget.session.repository;
    final name =
        text(object(widget.session.profile['account'])['fullName'], 'Driver');
    if (customer) {
      return switch (index) {
        0 => CustomerHome(widget.session,
            key: ValueKey(homeVersion),
            onBook: book,
            corporate: corporate,
            unread: unread,
            onNotifications: inbox,
            onBookings: () => select(1)),
        1 => Bookings(repo, corporate: corporate),
        inboxTab => notificationInbox(),
        _ => Profile(widget.session,
            notifications: inbox,
            unread: unread,
            documents: () => Navigator.push<void>(
                context,
                MaterialPageRoute(
                    builder: (_) => Documents(repo, corporate: corporate)))),
      };
    }
    return switch (index) {
      0 => DriverHome(repo,
          key: ValueKey(driverVersion),
          name: name,
          unread: unread,
          onNotifications: inbox),
      1 => DriverTrips(repo, key: ValueKey(driverVersion)),
      2 => DriverTrips(repo, key: ValueKey(driverVersion), history: true),
      inboxTab => notificationInbox(),
      _ => DriverProfile(widget.session),
    };
  }

  @override
  Widget build(BuildContext context) {
    final dot = unread > 0;
    return Scaffold(
      body: KeyedSubtree(key: ValueKey(index), child: page()),
      bottomNavigationBar: DdTabBar(
        selected: index,
        onSelected: select,
        tabs: customer
            ? [
                const DdTab('Home', DdIconData.home),
                const DdTab('Bookings', DdIconData.list),
                const DdTab('Book', DdIconData.plus, create: true),
                DdTab('Notifications', DdIconData.bell, dot: dot),
                const DdTab('Profile', DdIconData.user),
              ]
            : [
                const DdTab('Home', DdIconData.home),
                const DdTab('Trips', DdIconData.trips),
                const DdTab('History', DdIconData.clock),
                DdTab('Notifications', DdIconData.bell, dot: dot),
                const DdTab('Profile', DdIconData.user),
              ],
      ),
    );
  }
}
