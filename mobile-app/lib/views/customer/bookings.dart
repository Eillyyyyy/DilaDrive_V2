import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../widgets/common.dart';
import '../shared/trips.dart';
import 'booking_form.dart';
import 'documents.dart';

class Bookings extends StatefulWidget {
  const Bookings(this.repo, {required this.corporate, super.key});
  final TransportRepository repo;
  final bool corporate;
  @override
  State<Bookings> createState() => _BookingsState();
}

class _BookingsState extends State<Bookings> {
  final search = TextEditingController();
  String reference = '';
  String status = '';
  bool past = false;
  int page = 0;
  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final day = dateOnly(malaysiaNow());
    return Column(children: [
      Padding(
          padding: const EdgeInsets.all(12),
          child: Column(children: [
            SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(value: false, label: Text('Upcoming')),
                  ButtonSegment(value: true, label: Text('Past'))
                ],
                selected: {
                  past
                },
                onSelectionChanged: (value) => setState(() {
                      past = value.single;
                      page = 0;
                    })),
            const SizedBox(height: 8),
            TextField(
                controller: search,
                decoration: InputDecoration(
                    labelText: 'Booking reference',
                    suffixIcon: IconButton(
                        tooltip: 'Search bookings',
                        icon: const Icon(Icons.search),
                        onPressed: () => setState(() {
                              reference = search.text.trim();
                              page = 0;
                            }))),
                onSubmitted: (value) => setState(() {
                      reference = value.trim();
                      page = 0;
                    })),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
                initialValue: status,
                decoration: const InputDecoration(labelText: 'Status'),
                items: [
                  for (final value in [
                    '',
                    'PENDING',
                    'ASSIGNED',
                    'IN_PROGRESS',
                    'COMPLETED',
                    'CANCELLED',
                    'REJECTED'
                  ])
                    DropdownMenuItem(
                        value: value,
                        child: Text(value.isEmpty
                            ? 'All statuses'
                            : statusLabel(value)))
                ],
                onChanged: (value) => setState(() {
                      status = value ?? '';
                      page = 0;
                    })),
          ])),
      Expanded(
          child: RemoteView<ApiPage>(
              key: ValueKey((past, status, reference, page)),
              load: () => widget.repo.page('/bookings', {
                    past ? 'to' : 'from': day,
                    'page': '$page',
                    if (reference.isNotEmpty) 'reference': reference,
                    if (status.isNotEmpty) 'status': status
                  }),
              builder: (context, data, reload) {
                final items = data.items.where((item) {
                  final pickup = DateTime.tryParse(text(item['pickupAt'], ''));
                  return pickup != null &&
                      past == !pickup.isAfter(DateTime.now());
                }).toList();
                return Content([
                  if (items.isEmpty) const Text('No bookings on this page.'),
                  for (final item in items)
                    BookingTile(item, onTap: () async {
                      await Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                              builder: (_) => BookingDetail(
                                  widget.repo, item['id'] as String,
                                  corporate: widget.corporate)));
                      if (context.mounted) reload();
                    }),
                  if (page > 0)
                    OutlinedButton(
                        onPressed: () => setState(() => page--),
                        child: const Text('Previous page')),
                  if (data.hasNext)
                    OutlinedButton(
                        onPressed: () => setState(() => page++),
                        child: const Text('Next page')),
                ]);
              })),
    ]);
  }
}

class BookingTile extends StatelessWidget {
  const BookingTile(this.booking, {required this.onTap, super.key});
  final Json booking;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Card(
      child: ListTile(
          title: Text(text(booking['reference'])),
          subtitle: Text(
              '${text(object(booking['pickup'])['address'])} → ${text(object(booking['dropoff'])['address'])}\n${malaysiaDisplay(booking['pickupAt'])}'),
          trailing: StatusBadge(booking['status']),
          isThreeLine: true,
          onTap: onTap));
}

class BookingDetail extends StatefulWidget {
  const BookingDetail(this.repo, this.id, {required this.corporate, super.key});
  final TransportRepository repo;
  final String id;
  final bool corporate;
  @override
  State<BookingDetail> createState() => _BookingDetailState();
}

class _BookingDetailState extends State<BookingDetail> {
  bool busy = false;
  String get route => '/bookings/${widget.id}';
  Future<(Json, Json?)> load() async {
    final booking = await widget.repo.get(route);
    final results = await widget.repo
        .page('/trips', {'reference': booking['reference'] as String});
    for (final trip in results.items) {
      if (trip['bookingId'] == widget.id) return (booking, trip);
    }
    return (booking, null);
  }

  Future<void> cancel(VoidCallback reload) async {
    if (!await confirm(context, 'Cancel booking?',
            'The reservation hold will be released.',
            action: 'Cancel booking') ||
        !mounted) {
      return;
    }
    setState(() => busy = true);
    try {
      await widget.repo.send('POST', '$route/cancel');
      if (mounted) {
        notify(context, 'Booking cancelled.');
        reload();
      }
    } catch (error) {
      if (mounted) notify(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Booking details')),
      body: RemoteView<(Json, Json?)>(
          load: load,
          builder: (context, pair, reload) {
            final (booking, trip) = pair;
            final resource = object(booking['assignedResource']);
            return Content([
              section(context, text(booking['reference'])),
              StatusBadge(booking['status']),
              Text(malaysiaDisplay(booking['pickupAt'])),
              Text(
                  '${object(booking['pickup'])['address']} → ${object(booking['dropoff'])['address']}'),
              Text(
                  '${booking['passengers']} passengers · ${object(booking['luggage']).entries.map((e) => '${e.value} ${e.key}').join(', ')} luggage'),
              Text(
                  '${text(object(booking['category'])['name'])} · ${money(booking['estimatedFare'])} estimated'),
              if (booking['specialRequest'] != null)
                Text(text(booking['specialRequest'])),
              if (booking['rejectionReason'] != null)
                Text('Reason: ${booking['rejectionReason']}'),
              if (resource.isNotEmpty)
                Text(
                    'Driver: ${text(resource['driverName'])} · Vehicle: ${text(resource['registrationNumber'])}'),
              if (trip != null) ...[
                if (trip['finalFare'] != null)
                  Text('Final fare: ${money(trip['finalFare'])}'),
                section(context, 'Trip progress'),
                TripTimeline(trip),
                OutlinedButton(
                    onPressed: () => Navigator.push(
                        context,
                        MaterialPageRoute<void>(
                            builder: (_) => TripDetail(
                                widget.repo, trip['id'] as String,
                                driver: false))),
                    child: const Text('Trip details')),
              ],
              ListTile(
                  leading: const Icon(Icons.request_quote_outlined),
                  title: const Text('Quotations'),
                  onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                          builder: (_) => Quotations(widget.repo, widget.id)))),
              ListTile(
                  leading: const Icon(Icons.folder_open),
                  title: const Text('Business documents'),
                  onTap: () => Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                          builder: (_) => Documents(widget.repo,
                              reference: booking['reference'] as String)))),
              if (booking['status'] == 'PENDING') ...[
                FilledButton(
                    onPressed: busy
                        ? null
                        : () async {
                            final updated = await Navigator.push<bool>(
                                context,
                                MaterialPageRoute(
                                    builder: (_) => BookingForm(widget.repo,
                                        corporate: widget.corporate,
                                        existing: booking)));
                            if (context.mounted && updated == true) reload();
                          },
                    child: const Text('Edit booking')),
                OutlinedButton(
                    onPressed: busy ? null : () => cancel(reload),
                    child: const Text('Cancel booking')),
              ],
            ]);
          }));
}
