import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geocoding/geocoding.dart';
import 'package:latlong2/latlong.dart';
import '../../config/environment.dart';
import '../../models/api_models.dart';
import '../../widgets/common.dart';

class RoutePicker extends StatefulWidget {
  const RoutePicker(this.title, this.initial, {super.key});
  final String title;
  final Json initial;
  @override
  State<RoutePicker> createState() => _RoutePickerState();
}

class _RoutePickerState extends State<RoutePicker> {
  late final address =
      TextEditingController(text: text(widget.initial['address'], ''));
  late final lat =
      TextEditingController(text: text(widget.initial['latitude'], ''));
  late final lng =
      TextEditingController(text: text(widget.initial['longitude'], ''));
  final map = MapController();
  bool searching = false;
  LatLng? get point {
    final a = double.tryParse(lat.text), b = double.tryParse(lng.text);
    return a == null ||
            b == null ||
            !a.isFinite ||
            !b.isFinite ||
            a.abs() > 90 ||
            b.abs() > 180
        ? null
        : LatLng(a, b);
  }

  void pin(LatLng value) {
    setState(() {
      lat.text = value.latitude.toStringAsFixed(6);
      lng.text = value.longitude.toStringAsFixed(6);
    });
  }

  Future<void> search() async {
    if (address.text.trim().isEmpty) return;
    setState(() => searching = true);
    try {
      final result = await locationFromAddress(address.text.trim());
      if (!mounted) return;
      if (result.isEmpty) {
        notify(context, 'No matching place found.');
        return;
      }
      final options = result.take(10).toList();
      final selected = await showModalBottomSheet<Location>(
          context: context,
          builder: (ctx) => SafeArea(
                  child: ListView(
                children: [
                  for (final candidate in options)
                    ListTile(
                        leading: const Icon(Icons.place_outlined),
                        title: Text(
                            '${candidate.latitude.toStringAsFixed(6)}, ${candidate.longitude.toStringAsFixed(6)}'),
                        onTap: () => Navigator.pop(ctx, candidate))
                ],
              )));
      if (!mounted || selected == null) return;
      final place = LatLng(selected.latitude, selected.longitude);
      pin(place);
      if (Environment.mapTileUrl.isNotEmpty) map.move(place, 14);
    } catch (_) {
      if (mounted) {
        notify(context, 'Place search is unavailable on this device.');
      }
    } finally {
      if (mounted) setState(() => searching = false);
    }
  }

  @override
  void dispose() {
    address.dispose();
    lat.dispose();
    lng.dispose();
    map.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: Content([
        if (Environment.mapTileUrl.isNotEmpty) ...[
          SizedBox(
              height: 280,
              child: FlutterMap(
                  mapController: map,
                  options: MapOptions(
                      initialCenter: point ?? const LatLng(3.139, 101.687),
                      initialZoom: point == null ? 7 : 14,
                      onTap: (_, value) => pin(value)),
                  children: [
                    TileLayer(
                        urlTemplate: Environment.mapTileUrl,
                        userAgentPackageName: 'com.diladrive.v2'),
                    if (point case final selected?)
                      MarkerLayer(markers: [
                        Marker(
                            point: selected,
                            child: const Icon(Icons.place, size: 36)),
                      ]),
                  ])),
          if (Environment.mapAttribution.isNotEmpty)
            Text(Environment.mapAttribution),
        ] else
          const Text(
              'Map tiles are unconfigured. Enter an address and coordinates.'),
        field(address, 'Address or place'),
        if (Environment.placeSearch)
          OutlinedButton(
              onPressed: searching ? null : search,
              child: Text(searching ? 'Searching…' : 'Search places')),
        field(lat, 'Latitude',
            keyboard: const TextInputType.numberWithOptions(
                decimal: true, signed: true)),
        field(lng, 'Longitude',
            keyboard: const TextInputType.numberWithOptions(
                decimal: true, signed: true)),
        FilledButton(
            onPressed: () {
              final selected = point;
              if (selected == null || address.text.trim().isEmpty) {
                notify(context, 'Enter an address and valid coordinates.');
                return;
              }
              Navigator.pop(context, <String, dynamic>{
                'address': address.text.trim(),
                'latitude': double.parse(selected.latitude.toStringAsFixed(6)),
                'longitude': double.parse(selected.longitude.toStringAsFixed(6))
              });
            },
            child: const Text('Use this location')),
      ]));
}
