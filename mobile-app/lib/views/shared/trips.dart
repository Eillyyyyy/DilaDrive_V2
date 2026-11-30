import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../widgets/common.dart';

class TripList extends StatelessWidget {
  const TripList(this.repo, this.scope, {super.key, this.heading});
  final TransportRepository repo;
  final String scope;
  final String? heading;
  @override
  Widget build(BuildContext context) => RemoteView<ApiPage>(
      load: () => repo.page('/trips', {'scope': scope}),
      builder: (context, data, reload) => Content([
            if (heading != null) section(context, heading!),
            if (data.items.isEmpty) const Text('No trips here yet.'),
            for (final item in data.items)
              Card(
                  child: ListTile(
                      title: Text(text(item['bookingReference'])),
                      subtitle: Text(
                          '${text(item['pickupAddress'])} → ${text(item['dropoffAddress'])}\n${malaysiaDisplay(item['pickupAt'])}'),
                      trailing: StatusBadge(item['status']),
                      isThreeLine: true,
                      onTap: () async {
                        await Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                                builder: (_) => TripDetail(
                                    repo, item['id'] as String,
                                    driver: true)));
                        if (context.mounted) reload();
                      })),
            if (data.hasNext)
              OutlinedButton(
                  onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                          builder: (_) => _MoreTrips(repo, scope))),
                  child: const Text('More trips')),
          ]));
}

class _MoreTrips extends StatefulWidget {
  const _MoreTrips(this.repo, this.scope);
  final TransportRepository repo;
  final String scope;
  @override
  State<_MoreTrips> createState() => _MoreTripsState();
}

class _MoreTripsState extends State<_MoreTrips> {
  int page = 1;
  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Trips')),
      body: RemoteView<ApiPage>(
          key: ValueKey(page),
          load: () => widget.repo
              .page('/trips', {'scope': widget.scope, 'page': '$page'}),
          builder: (context, data, reload) => Content([
                if (data.items.isEmpty) const Text('No trips on this page.'),
                for (final item in data.items)
                  ListTile(
                      title: Text(text(item['bookingReference'])),
                      subtitle: Text(malaysiaDisplay(item['pickupAt'])),
                      trailing: StatusBadge(item['status']),
                      onTap: () async {
                        await Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                                builder: (_) => TripDetail(
                                    widget.repo, item['id'] as String,
                                    driver: true)));
                        if (context.mounted) reload();
                      }),
                if (page > 1)
                  OutlinedButton(
                      onPressed: () => setState(() => page--),
                      child: const Text('Previous')),
                if (data.hasNext)
                  OutlinedButton(
                      onPressed: () => setState(() => page++),
                      child: const Text('Next')),
              ])));
}

class TripTimeline extends StatelessWidget {
  const TripTimeline(this.trip, {super.key});
  final Json trip;
  @override
  Widget build(BuildContext context) {
    final milestones = object(trip['milestones']);
    return Column(children: [
      for (final entry in const {
        'onTheWayAt': 'On The Way',
        'arrivedPickupAt': 'Arrived at Pickup',
        'pickedUpAt': 'Passenger Picked Up',
        'arrivedDestinationAt': 'Arrived at Destination',
        'completedAt': 'Completed',
      }.entries)
        ListTile(
            dense: true,
            leading: Icon(milestones[entry.key] == null
                ? Icons.radio_button_unchecked
                : Icons.check_circle_outline),
            title: Text(entry.value),
            subtitle: milestones[entry.key] == null
                ? null
                : Text(malaysiaDisplay(milestones[entry.key]))),
    ]);
  }
}

class TripDetail extends StatefulWidget {
  const TripDetail(this.repo, this.id, {required this.driver, super.key});
  final TransportRepository repo;
  final String id;
  final bool driver;
  @override
  State<TripDetail> createState() => _TripDetailState();
}

class _TripDetailState extends State<TripDetail> {
  XFile? image;
  bool busy = false;
  double? progress;
  String get route => '/trips/${widget.id}';
  Future<void> work(Future<void> Function() action) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await action();
    } catch (e) {
      if (mounted) notify(context, e);
    } finally {
      if (mounted) {
        setState(() {
          busy = false;
          progress = null;
        });
      }
    }
  }

  Future<void> pick(ImageSource source) async {
    try {
      final selected =
          await ImagePicker().pickImage(source: source, imageQuality: 85);
      if (mounted && selected != null) setState(() => image = selected);
    } catch (e) {
      if (mounted) notify(context, e);
    }
  }

  Future<void> navigate(String destination) async {
    final uri = Uri.https(
        'www.google.com', '/maps/search/', {'api': '1', 'query': destination});
    try {
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication) &&
          mounted) {
        notify(context, 'No map application is available.');
      }
    } catch (_) {
      if (mounted) notify(context, 'No map application is available.');
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Trip details')),
      body: RemoteView<Json>(
          load: () => widget.repo.get(route),
          builder: (context, trip, reload) {
            final status = text(trip['status']);
            final next = nextTripStatus(status);
            final proof = trip['proofAvailable'] == true;
            final customer = object(trip['customer']);
            final vehicle = object(trip['vehicle']);
            return Content([
              section(context, text(trip['bookingReference'])),
              StatusBadge(status),
              Text(malaysiaDisplay(trip['pickupAt'])),
              ListTile(
                  leading: const Icon(Icons.trip_origin),
                  title: Text(text(trip['pickupAddress']))),
              ListTile(
                  leading: const Icon(Icons.location_on_outlined),
                  title: Text(text(trip['dropoffAddress']))),
              if (widget.driver)
                OutlinedButton.icon(
                    onPressed: () => navigate(text([
                          'PICKED_UP',
                          'ARRIVED_DESTINATION',
                          'COMPLETED'
                        ].contains(status)
                            ? trip['dropoffAddress']
                            : trip['pickupAddress'])),
                    icon: const Icon(Icons.directions_outlined),
                    label: const Text('Open directions')),
              if (customer.isNotEmpty)
                Text(
                    'Customer: ${text(customer['name'])} · ${text(customer['phone'])}'),
              if (trip['driverName'] != null)
                Text('Driver: ${trip['driverName']}'),
              if (vehicle.isNotEmpty)
                Text(
                    'Vehicle: ${text(vehicle['registrationNumber'])} · ${text(vehicle['brand'])} ${text(vehicle['model'])}'),
              if (trip['passengers'] != null)
                Text('Passengers: ${trip['passengers']}'),
              if (trip['luggage'] case final Map luggage)
                Text(luggage.entries
                    .map((item) => '${item.value} ${item.key}')
                    .join(', ')),
              if (trip['specialRequest'] != null)
                Text(text(trip['specialRequest'])),
              if (trip['estimatedFare'] != null)
                Text('Estimated: ${money(trip['estimatedFare'])}'),
              if (trip['finalFare'] != null)
                Text('Final: ${money(trip['finalFare'])}'),
              section(context, 'Trip progress'),
              TripTimeline(trip),
              if (widget.driver && status == 'ARRIVED_DESTINATION') ...[
                section(context, 'Proof of service'),
                Text(proof
                    ? 'One proof image is on file.'
                    : 'Upload one image to complete the trip.'),
                Wrap(spacing: 8, children: [
                  OutlinedButton.icon(
                      onPressed: busy ? null : () => pick(ImageSource.camera),
                      icon: const Icon(Icons.photo_camera_outlined),
                      label: const Text('Camera')),
                  OutlinedButton.icon(
                      onPressed: busy ? null : () => pick(ImageSource.gallery),
                      icon: const Icon(Icons.photo_library_outlined),
                      label: const Text('Gallery')),
                ]),
                if (image case final chosen?) ...[
                  Image.file(File(chosen.path),
                      height: 220, fit: BoxFit.contain),
                  FilledButton(
                      onPressed: busy
                          ? null
                          : () => work(() async {
                                await widget.repo.api.image(
                                    'PUT', '$route/proof', 'image', chosen.path,
                                    progress: (value) {
                                  if (mounted) {
                                    setState(
                                        () => progress = value.clamp(0.0, 1.0));
                                  }
                                });
                                if (mounted) {
                                  setState(() => image = null);
                                  notify(this.context, 'Proof uploaded.');
                                  reload();
                                }
                              }),
                      child: const Text('Upload proof')),
                ],
                if (progress != null) LinearProgressIndicator(value: progress),
              ],
              if (widget.driver && proof)
                OutlinedButton(
                    onPressed: busy
                        ? null
                        : () => work(() async {
                              final image =
                                  await widget.repo.file('$route/proof');
                              if (context.mounted) {
                                await showDialog<void>(
                                    context: context,
                                    builder: (_) => Dialog(
                                        child: InteractiveViewer(
                                            child: Image.memory(image))));
                              }
                            }),
                    child: const Text('View uploaded proof')),
              if (widget.driver && next != null)
                FilledButton(
                    onPressed: busy || (next == 'COMPLETED' && !proof)
                        ? null
                        : () => work(() async {
                              await widget.repo.send(
                                  'PATCH', '$route/status', {'status': next});
                              if (mounted) reload();
                            }),
                    child: Text(busy ? 'Working…' : statusLabel(next))),
            ]);
          }));
}
