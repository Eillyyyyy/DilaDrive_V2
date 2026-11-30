import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../widgets/common.dart';
import 'route_picker.dart';

class BookingForm extends StatefulWidget {
  const BookingForm(this.repo,
      {required this.corporate, this.existing, super.key});
  final TransportRepository repo;
  final bool corporate;
  final Json? existing;
  @override
  State<BookingForm> createState() => _BookingFormState();
}

class _BookingFormState extends State<BookingForm> {
  late final Json original = widget.existing ?? {};
  late Json pickup = object(original['pickup']),
      dropoff = object(original['dropoff']);
  late final TextEditingController passengers =
      controller(original['passengers'], '1');
  late final luggage = <String, TextEditingController>{
    for (final size in ['small', 'medium', 'large'])
      size: controller(object(original['luggage'])[size], '0'),
  };
  late final notes = controller(original['specialRequest']);
  late final flight = controller(object(original['flight'])['number']);
  late final flightAt = controller(wireLocal(object(original['flight'])['at']));
  late final DateTime? originalPickup =
      DateTime.tryParse(text(original['pickupAt'], ''));
  late DateTime day =
      originalPickup == null ? malaysiaNow() : malaysiaNow(originalPickup);
  late int? minute = originalPickup == null ? null : day.hour * 60 + day.minute;
  late bool quotation = original['quotationRequired'] == true;
  late bool po = original['purchaseOrderRequired'] == true;
  late bool airport = flight.text.isNotEmpty;
  String? category;
  Json estimate = {};
  int step = 0;
  bool busy = false;
  Object? error;

  TextEditingController controller(Object? value, [String fallback = '']) =>
      TextEditingController(text: text(value, fallback));
  String? wireLocal(Object? input) {
    final parsed = DateTime.tryParse(text(input, ''));
    if (parsed == null) return null;
    final local = malaysiaNow(parsed);
    return mytSlot(local, local.hour * 60 + local.minute);
  }

  @override
  void dispose() {
    for (final c in [passengers, notes, flight, flightAt, ...luggage.values]) {
      c.dispose();
    }
    super.dispose();
  }

  Json booking({bool includeCategory = true}) => {
        'pickup': pickup,
        'dropoff': dropoff,
        'pickupAt': mytSlot(day, minute!),
        'passengers': int.parse(passengers.text.trim()),
        'luggage': {
          for (final entry in luggage.entries)
            entry.key: int.parse(entry.value.text.trim())
        },
        if (notes.text.trim().isNotEmpty) 'specialRequest': notes.text.trim(),
        if (airport && flight.text.trim().isNotEmpty)
          'flight': {
            'number': flight.text.trim(),
            'at': flightAt.text.trim(),
          },
        'quotationRequired': quotation,
        'purchaseOrderRequired': widget.corporate && po,
        if (includeCategory && category != null) 'categoryId': category,
      };
  bool get validDetails =>
      minute != null &&
      pickupSlots(day, malaysiaNow()).contains(minute) &&
      (int.tryParse(passengers.text.trim()) ?? 0) > 0 &&
      luggage.values.every((v) => (int.tryParse(v.text.trim()) ?? -1) >= 0) &&
      (!airport ||
          flight.text.trim().isEmpty && flightAt.text.trim().isEmpty ||
          flight.text.trim().isNotEmpty &&
              RegExp(r'^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$')
                  .hasMatch(flightAt.text.trim()) &&
              DateTime.tryParse(flightAt.text.trim()) != null);
  Json get selected => records(estimate['categories']).firstWhere(
      (item) => item['id'] == category,
      orElse: () => <String, dynamic>{});

  Future<void> date() async {
    final now = malaysiaNow();
    final today = DateTime(now.year, now.month, now.day);
    final current = DateTime(day.year, day.month, day.day);
    final result = await showDatePicker(
        context: context,
        initialDate: current.isBefore(today) ? today : current,
        firstDate: today,
        lastDate: DateTime(now.year + 5));
    if (result != null && mounted) {
      setState(() {
        day = result;
        minute = null;
      });
    }
  }

  Future<void> pick(bool first) async {
    final result = await Navigator.push<Json>(
        context,
        MaterialPageRoute(
            builder: (_) => RoutePicker(
                first ? 'Pickup location' : 'Drop-off location',
                first ? pickup : dropoff)));
    if (result != null && mounted) {
      setState(() {
        if (first) {
          pickup = result;
        } else {
          dropoff = result;
        }
      });
    }
  }

  Future<void> availability() async {
    if (!validDetails) {
      notify(context,
          'Check the pickup slot, passengers, luggage and flight details.');
      return;
    }
    await action(() async {
      final result = await widget.repo.estimate(booking(includeCategory: false),
          id: widget.existing?['id'] as String?);
      if (!mounted) return;
      final old = object(original['category'])['id'];
      final options = records(result['categories']);
      setState(() {
        estimate = result;
        category = options.any((item) => item['id'] == old)
            ? old as String
            : result['recommendedCategoryId'] as String?;
        step = 2;
      });
    });
  }

  Future<void> action(Future<void> Function() work) async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await work();
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> submit() async {
    if (!validDetails || selected.isEmpty) {
      notify(context, 'The selected time or category is no longer available.');
      return;
    }
    final quotedFare = selected['estimatedFare'];
    final changed = widget.existing != null &&
        (category != object(original['category'])['id'] ||
            quotedFare != original['estimatedFare']);
    if (changed &&
        !await confirm(context, 'Accept changed booking',
            'Use ${selected['name']} at ${money(quotedFare)}?',
            action: 'Accept and save')) {
      return;
    }
    if (!mounted) return;
    await action(() async {
      final id = widget.existing?['id'];
      final result = id == null
          ? await widget.repo.send('POST', '/bookings', booking())
          : await widget.repo.send('PUT', '/bookings/$id', {
              'booking': booking(),
              if (changed)
                'acceptance': {
                  'categoryId': category,
                  'estimatedFare': quotedFare
                },
            });
      if (!mounted) return;
      await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
                title:
                    Text(id == null ? 'Booking submitted' : 'Booking updated'),
                content: Text(
                    '${result['reference']} · ${statusLabel(result['status'])}'),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(ctx),
                      child: const Text('Done'))
                ],
              ));
      if (mounted) Navigator.pop(context, true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final times = pickupSlots(day, malaysiaNow());
    final titles = ['Route', 'Trip details', 'Vehicle', 'Review'];
    return Scaffold(
        appBar: AppBar(
            title: Text(
                widget.existing == null ? 'Create booking' : 'Edit booking')),
        body: Content([
          Text('Step ${step + 1} of 4'),
          section(context, titles[step]),
          if (error != null)
            Text(error.toString(),
                style: TextStyle(color: Theme.of(context).colorScheme.error)),
          if (busy) const LinearProgressIndicator(),
          if (step == 0) ...[
            Card(
                child: ListTile(
                    leading: const Icon(Icons.trip_origin),
                    title: const Text('Pickup'),
                    subtitle: Text(text(pickup['address'], 'Choose pickup')),
                    onTap: () => pick(true))),
            Card(
                child: ListTile(
                    leading: const Icon(Icons.location_on_outlined),
                    title: const Text('Drop-off'),
                    subtitle: Text(text(dropoff['address'], 'Choose drop-off')),
                    onTap: () => pick(false))),
            FilledButton(
                onPressed: pickup.isEmpty || dropoff.isEmpty
                    ? null
                    : () => setState(() => step = 1),
                child: const Text('Continue')),
          ],
          if (step == 1) ...[
            OutlinedButton(
                onPressed: date, child: Text('Pickup date · ${dateOnly(day)}')),
            DropdownButtonFormField<int>(
                key: ValueKey(dateOnly(day)),
                initialValue: times.contains(minute) ? minute : null,
                decoration:
                    const InputDecoration(labelText: 'Pickup time (MYT)'),
                items: [
                  for (final value in times)
                    DropdownMenuItem(
                        value: value,
                        child: Text('${two(value ~/ 60)}:${two(value % 60)}'))
                ],
                onChanged: (value) => setState(() => minute = value)),
            if (times.isEmpty)
              const Text('No remaining slots today. Choose another date.'),
            field(passengers, 'Passengers', keyboard: TextInputType.number),
            for (final entry in luggage.entries)
              field(entry.value, '${statusLabel(entry.key)} luggage',
                  keyboard: TextInputType.number),
            field(notes, 'Special requests'),
            SwitchListTile(
                value: airport,
                onChanged: (value) => setState(() => airport = value),
                title: const Text('Airport transfer'),
                subtitle: const Text(
                    'Flight details are optional and validated by the backend.')),
            if (airport) ...[
              field(flight, 'Flight number'),
              field(flightAt, 'Flight time (YYYY-MM-DDTHH:mm, MYT)')
            ],
            FilledButton(
                onPressed: busy ? null : availability,
                child: const Text('Check availability')),
          ],
          if (step == 2) ...[
            Text(
                'Road distance: ${(estimate['distanceKm'] as num?)?.toStringAsFixed(2) ?? '—'} km'),
            if (records(estimate['categories']).isEmpty)
              const Text('No suitable vehicles are available for this slot.'),
            for (final item in records(estimate['categories']))
              Card(
                  child: ListTile(
                      selected: item['id'] == category,
                      leading: Icon(item['id'] == category
                          ? Icons.check_circle
                          : Icons.directions_car_outlined),
                      title: Text(text(item['name'])),
                      subtitle: Text(
                          '${money(item['estimatedFare'])}${item['id'] == estimate['recommendedCategoryId'] ? ' · Recommended' : ''}'),
                      onTap: () =>
                          setState(() => category = item['id'] as String))),
            FilledButton(
                onPressed:
                    selected.isEmpty ? null : () => setState(() => step = 3),
                child: const Text('Review booking')),
          ],
          if (step == 3) ...[
            Text('${pickup['address']} → ${dropoff['address']}'),
            Text('${mytSlot(day, minute!).replaceFirst('T', ' ')} MYT'),
            Text(
                '${passengers.text} passengers · ${luggage.entries.map((entry) => '${entry.value.text} ${entry.key}').join(', ')} luggage'),
            Text('${selected['name']} · ${money(selected['estimatedFare'])}'),
            SwitchListTile(
                title: const Text('Request quotation'),
                value: quotation,
                onChanged:
                    busy ? null : (value) => setState(() => quotation = value)),
            if (widget.corporate)
              SwitchListTile(
                  title: const Text('Require purchase order'),
                  value: po,
                  onChanged:
                      busy ? null : (value) => setState(() => po = value)),
            const Text(
                'Actual toll, parking and extra service charges may be added after the trip.'),
            FilledButton(
                onPressed: busy ? null : submit,
                child: Text(widget.existing == null
                    ? 'Submit booking'
                    : 'Save changes')),
          ],
          if (step > 0)
            TextButton(
                onPressed: busy
                    ? null
                    : () => setState(() {
                          step--;
                          error = null;
                        }),
                child: const Text('Back')),
        ]));
  }
}
