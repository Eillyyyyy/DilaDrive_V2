import 'dart:async';
import 'package:flutter/material.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../routes/destinations.dart';
import '../../widgets/common.dart';
import '../customer/booking_form.dart';
import '../customer/bookings.dart';
import '../customer/documents.dart';
import '../driver/driver_trips.dart';
import 'notifications.dart';
import 'profile.dart';
import 'trips.dart';

class MobileShell extends StatefulWidget {
  const MobileShell(this.session, {super.key});
  final SessionController session;
  @override
  State<MobileShell> createState() => _MobileShellState();
}

class _MobileShellState extends State<MobileShell> with WidgetsBindingObserver {
  int index = 0;
  int unread = 0;
  int homeVersion = 0;
  bool openingBooking = false;
  bool get customer => widget.session.session?.customer == true;
  Json get customerProfile => object(widget.session.profile['customer']);
  bool get corporate => customerProfile['type'] == 'CORPORATE';
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(refresh());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(refresh(reloadHome: true));
    }
  }

  Future<void> refresh({bool reloadHome = false}) async {
    try {
      await widget.session.refresh();
    } catch (_) {}
    await badge();
    if (mounted && reloadHome) setState(() => homeVersion++);
  }

  Future<void> badge() async {
    try {
      final value = await widget.session.repository.unread();
      if (mounted) setState(() => unread = value);
    } catch (_) {}
  }

  Future<void> inbox() async {
    await Navigator.push(
        context,
        MaterialPageRoute<void>(
            builder: (_) => Notifications(widget.session.repository,
                customer: customer,
                corporate: corporate,
                onRead: () => unawaited(badge()))));
    if (mounted) unawaited(badge());
  }

  Future<void> book() async {
    if (openingBooking) return;
    openingBooking = true;
    try {
      await widget.session.refresh();
      if (!mounted || widget.session.session == null) return;
      if (customerProfile['verificationStatus'] != 'VERIFIED') {
        await showDialog<void>(
            context: context,
            builder: (ctx) => AlertDialog(
                  title: const Text('Verification required'),
                  content: Text(text(customerProfile['rejectionReason'],
                      'You can book after an administrator verifies your account.')),
                  actions: [
                    TextButton(
                        onPressed: () => Navigator.pop(ctx),
                        child: const Text('OK'))
                  ],
                ));
        return;
      }
      final submitted = await Navigator.push<bool>(
          context,
          MaterialPageRoute(
              builder: (_) => BookingForm(widget.session.repository,
                  corporate: corporate)));
      if (mounted && submitted == true) {
        setState(() {
          index = 1;
          homeVersion++;
        });
      }
    } catch (e) {
      if (mounted) notify(context, e);
    } finally {
      openingBooking = false;
    }
  }

  void select(int selected) {
    if (customer && selected == 2) {
      unawaited(book());
      return;
    }
    setState(() => index = selected);
    unawaited(refresh());
  }

  void documents() => Navigator.push(
      context,
      MaterialPageRoute<void>(
          builder: (_) => Documents(widget.session.repository)));
  @override
  Widget build(BuildContext context) {
    final repo = widget.session.repository;
    final titles = customer
        ? ['Home', 'Bookings', 'Create booking', 'Profile']
        : ['Home', 'Trips', 'History', 'Profile'];
    return Scaffold(
        appBar: AppBar(
            title: Text(index == 0 ? 'DilaDrive' : titles[index]),
            actions: [
              if (index == 0)
                IconButton(
                    onPressed: inbox,
                    tooltip: unread == 0
                        ? 'Notifications'
                        : 'Notifications, $unread unread',
                    icon: Badge(
                        isLabelVisible: unread > 0,
                        label: Text('$unread'),
                        child: const Icon(Icons.notifications_outlined))),
            ]),
        body: KeyedSubtree(
            key: ValueKey(index),
            child: switch (index) {
              0 when customer => RemoteView<ApiPage>(
                  key: ValueKey(homeVersion),
                  load: () => repo.page('/bookings',
                      {'from': dateOnly(malaysiaNow()), 'size': '10'}),
                  builder: (context, data, reload) {
                    final items = data.items
                        .where((booking) => isUpcoming(booking, DateTime.now()))
                        .take(3);
                    final account = object(widget.session.profile['account']);
                    return Content([
                      section(context,
                          'Hello, ${text(account['fullName'], 'there')}'),
                      StatusBadge(customerProfile['verificationStatus']),
                      FilledButton.icon(
                          onPressed: book,
                          icon: const Icon(Icons.add),
                          label: const Text('Create a booking')),
                      section(context, 'Upcoming bookings'),
                      if (items.isEmpty) const Text('No upcoming bookings.'),
                      for (final booking in items)
                        BookingTile(booking, onTap: () async {
                          await Navigator.push(
                              context,
                              MaterialPageRoute<void>(
                                  builder: (_) => BookingDetail(
                                      repo, booking['id'] as String,
                                      corporate: corporate)));
                          if (context.mounted) reload();
                        }),
                    ]);
                  }),
              0 => TripList(repo, 'TODAY',
                  key: ValueKey(homeVersion), heading: 'Today’s trips'),
              1 when customer => Bookings(repo, corporate: corporate),
              1 => DriverTrips(repo),
              2 => TripList(repo, 'COMPLETED'),
              _ => Profile(widget.session,
                  notifications: inbox, documents: customer ? documents : null),
            }),
        bottomNavigationBar: NavigationBar(
            selectedIndex: index,
            onDestinationSelected: select,
            destinations: [
              const NavigationDestination(
                  icon: Icon(Icons.home_outlined), label: 'Home'),
              NavigationDestination(
                  icon: const Icon(Icons.route_outlined),
                  label: customer ? 'Bookings' : 'Trips'),
              NavigationDestination(
                  icon:
                      Icon(customer ? Icons.add_circle_outline : Icons.history),
                  label: customer ? 'Create Booking' : 'History'),
              const NavigationDestination(
                  icon: Icon(Icons.person_outline), label: 'Profile'),
            ]));
  }
}
