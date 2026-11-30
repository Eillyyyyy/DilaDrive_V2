import 'package:flutter/material.dart';
import '../../repositories/transport_repository.dart';
import '../shared/trips.dart';

class DriverTrips extends StatefulWidget {
  const DriverTrips(this.repo, {super.key});
  final TransportRepository repo;
  @override
  State<DriverTrips> createState() => _DriverTripsState();
}

class _DriverTripsState extends State<DriverTrips> {
  String scope = 'UPCOMING';
  @override
  Widget build(BuildContext context) => Column(children: [
        Padding(
            padding: const EdgeInsets.all(12),
            child: SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'UPCOMING', label: Text('Upcoming')),
                  ButtonSegment(value: 'ACTIVE', label: Text('Active')),
                ],
                selected: {
                  scope
                },
                onSelectionChanged: (value) =>
                    setState(() => scope = value.single))),
        Expanded(child: TripList(widget.repo, scope, key: ValueKey(scope))),
      ]);
}
