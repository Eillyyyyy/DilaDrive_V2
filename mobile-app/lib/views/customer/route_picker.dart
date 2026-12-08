import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../config/environment.dart';
import '../../models/api_models.dart';
import '../../services/place_lookup.dart';
import '../../theme/app_theme.dart';
import '../../widgets/dd.dart';

LatLng? _point(Json place) => validBookingLocation(place)
    ? LatLng((place['latitude'] as num).toDouble(),
        (place['longitude'] as num).toDouble())
    : null;

List<List<LatLng>> roadPaths(Json? route) {
  final geometry = route?['geometry'];
  if (geometry is! List) return const [];
  return [
    for (final segment in geometry)
      if (records(segment) case final points
          when points.length >= 2 && points.every(validCoordinates))
        points
            .map((p) => LatLng((p['latitude'] as num).toDouble(),
                (p['longitude'] as num).toDouble()))
            .toList(),
  ];
}

bool hasValidRoadRoute(Json? route) {
  final distance = route?['distanceKm'];
  final duration = route?['durationMillis'];
  return distance is num &&
      distance.isFinite &&
      distance > 0 &&
      duration is num &&
      duration.isFinite &&
      duration > 0 &&
      roadPaths(route).isNotEmpty;
}

/// Map ground, the road route and both pins.
class BookingLocationsMap extends StatelessWidget {
  const BookingLocationsMap(
      {required this.pickup,
      required this.dropoff,
      this.route,
      this.padding = const EdgeInsets.all(28),
      super.key});
  final Json pickup;
  final Json dropoff;
  final Json? route;

  /// Room kept clear of overlays when the camera fits the route.
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final from = _point(pickup);
    final to = _point(dropoff);
    final points = [if (from != null) from, if (to != null) to];
    final paths = roadPaths(route);
    final bounds = [...points, ...paths.expand((points) => points)];
    final tiles = Environment.mapTileUrl.isNotEmpty;
    return Stack(children: [
      Positioned.fill(
        child: FlutterMap(
          key: ValueKey((points.join(','), route)),
          options: MapOptions(
            backgroundColor: AppColors.mapGround,
            initialCenter:
                points.isEmpty ? const LatLng(3.139, 101.687) : points.first,
            initialZoom: points.isEmpty ? 9 : 14,
            initialCameraFit: bounds.length < 2
                ? null
                : CameraFit.coordinates(
                    coordinates: bounds, padding: padding, maxZoom: 15),
          ),
          children: [
            if (tiles)
              TileLayer(
                  urlTemplate: Environment.mapTileUrl,
                  userAgentPackageName: 'com.diladrive.app'),
            PolylineLayer(polylines: [
              for (final path in paths)
                Polyline(
                    points: path,
                    color: AppColors.accent,
                    strokeWidth: 5,
                    strokeCap: StrokeCap.round,
                    strokeJoin: StrokeJoin.round),
            ]),
            MarkerLayer(markers: [
              if (from != null)
                Marker(
                    point: from,
                    width: 22,
                    height: 22,
                    child: Container(
                        decoration: BoxDecoration(
                            color: Colors.white,
                            shape: BoxShape.circle,
                            border: Border.all(
                                color: AppColors.accent, width: 5)))),
              if (to != null)
                Marker(
                    point: to,
                    width: 24,
                    height: 24,
                    child: Container(
                        decoration: BoxDecoration(
                            color: AppColors.primary,
                            borderRadius: BorderRadius.circular(5)))),
            ]),
          ],
        ),
      ),
      if (!tiles && paths.isEmpty)
        const Center(
          child: Text('Map tiles are unavailable in this build.',
              textAlign: TextAlign.center, style: AppText.sm),
        ),
      const Positioned(left: 8, bottom: 6, child: MapAttribution()),
    ]);
  }
}

/// Place search for one end of the route.
class RoutePicker extends StatefulWidget {
  const RoutePicker(this.title, this.initial,
      {this.lookup = const PlaceLookup(), super.key});
  final String title;
  final Json initial;
  final PlaceLookup lookup;
  @override
  State<RoutePicker> createState() => _RoutePickerState();
}

class _RoutePickerState extends State<RoutePicker> {
  final query = TextEditingController();
  final map = MapController();
  PlaceLookup get lookup => widget.lookup;
  late Json selected = widget.initial;
  List<Json> results = [];
  bool busy = false;
  String? message;
  Timer? debounce;
  int revision = 0;
  String? searched;

  LatLng? get point => _point(selected);

  Future<void> resolve(Future<void> Function(int) action) async {
    if (!lookup.available) return;
    final current = ++revision;
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await action(current);
    } catch (error) {
      if (mounted && current == revision) {
        setState(() => message = error is ApiFailure
            ? error.message
            : 'Location service is unavailable. Try again.');
      }
    } finally {
      if (mounted && current == revision) setState(() => busy = false);
    }
  }

  Future<void> search() async {
    debounce?.cancel();
    final address = query.text.trim();
    if (address.length < 3 || address == searched && busy) return;
    searched = address;
    await resolve((current) async {
      final matches =
          (await lookup.search(address)).where(validBookingLocation).toList();
      if (!mounted || current != revision) return;
      setState(() {
        results = matches;
        if (matches.isEmpty) message = 'No matching addresses found.';
      });
    });
  }

  void scheduleSearch(String input) {
    debounce?.cancel();
    revision++;
    searched = null;
    setState(() {
      busy = false;
      message = null;
      results = [];
      selected = {};
    });
    if (input.trim().length >= 3) {
      debounce = Timer(const Duration(milliseconds: 500), search);
    }
  }

  void choosePin(LatLng pin) {
    debounce?.cancel();
    setState(() {
      selected = {};
      results = [];
    });
    resolve((current) async {
      final location = await lookup.locate(pin.latitude, pin.longitude);
      if (!validBookingLocation(location)) {
        throw const ApiFailure(
            0, 'No valid address was found for this map pin.');
      }
      if (mounted && current == revision) setState(() => selected = location);
    });
  }

  @override
  void dispose() {
    debounce?.cancel();
    query.dispose();
    map.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: DdHeader(widget.title, compact: true),
        body: DdBody([
          if (Environment.mapTileUrl.isNotEmpty)
            ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.card),
              child: SizedBox(
                height: 240,
                child: Stack(children: [
                  FlutterMap(
                    mapController: map,
                    options: MapOptions(
                      backgroundColor: AppColors.mapGround,
                      initialCenter: point ?? const LatLng(3.139, 101.687),
                      initialZoom: point == null ? 7 : 14,
                      onTap:
                          lookup.available ? (_, pin) => choosePin(pin) : null,
                    ),
                    children: [
                      TileLayer(
                          urlTemplate: Environment.mapTileUrl,
                          userAgentPackageName: 'com.diladrive.app'),
                      if (point case final pin?)
                        MarkerLayer(markers: [
                          Marker(
                              point: pin,
                              width: 22,
                              height: 22,
                              child: Container(
                                  decoration: BoxDecoration(
                                      color: Colors.white,
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                          color: AppColors.accent, width: 5)))),
                        ]),
                    ],
                  ),
                  const Positioned(left: 8, bottom: 6, child: MapAttribution()),
                ]),
              ),
            ),
          DdTextField(
            label: 'Search for a place',
            controller: query,
            icon: DdIconData.search,
            hint: 'Name, street or landmark',
            maxLength: 160,
            textInputAction: TextInputAction.search,
            onSubmitted: (_) => search(),
            onChanged: scheduleSearch,
            trailing: DdIconButton(DdIconData.arrowRight,
                extent: 40,
                size: 20,
                color: AppColors.accent,
                label: 'Search places',
                onPressed: lookup.available && !busy ? search : null),
          ),
          if (!lookup.available)
            const DdAlert(
                'Place search is unavailable on this platform or configuration.',
                icon: DdIconData.info,
                kind: DdAlertKind.warn),
          if (busy) const LinearProgressIndicator(minHeight: 3),
          if (message != null)
            DdAlert(message!, icon: DdIconData.info, kind: DdAlertKind.warn),
          if (results.isNotEmpty)
            DdCard(
              padding: EdgeInsets.zero,
              child: Column(children: [
                for (var i = 0; i < results.length; i++)
                  DdListRow(
                      icon: DdIconData.search,
                      label: text(results[i]['address']),
                      padding: EdgeInsets.fromLTRB(16, 12, 16, 12),
                      onTap: busy
                          ? null
                          : () {
                              setState(() {
                                selected = results[i];
                                query.text = text(selected['address'], '');
                                results = [];
                                message = null;
                              });
                              FocusScope.of(context).unfocus();
                              if (Environment.mapTileUrl.isNotEmpty &&
                                  point != null) {
                                map.move(point!, 14);
                              }
                            }),
              ]),
            ),
          if (point != null)
            DdCard(
                child: Row(children: [
              const DdPin(),
              const SizedBox(width: 12),
              Expanded(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                    Text(placeName(selected['address']), style: AppText.bold),
                    Text(text(selected['address']),
                        style: AppText.xs.copyWith(color: AppColors.muted)),
                  ])),
            ])),
          DdButton('Use this location',
              onPressed: busy || point == null
                  ? null
                  : () => Navigator.pop(context, selected)),
        ]),
      );
}

/// Required credits for the place, routing and map data providers.
class MapAttribution extends StatelessWidget {
  const MapAttribution({super.key});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.85),
            borderRadius: BorderRadius.circular(4)),
        child: Wrap(spacing: 6, children: [
          for (final (label, url) in [
            ('Geoapify', 'https://www.geoapify.com/'),
            ('© OpenStreetMap', 'https://www.openstreetmap.org/copyright'),
            ('© OpenMapTiles', 'https://openmaptiles.org/'),
          ])
            Semantics(
              link: true,
              child: GestureDetector(
                onTap: () => launchUrl(Uri.parse(url)),
                child: Text(label,
                    style: const TextStyle(
                        fontSize: 10, height: 1.4, color: AppColors.muted)),
              ),
            ),
        ]),
      );
}
