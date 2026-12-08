import 'package:flutter/material.dart';

/// Outline icons from the DilaDrive Mobile handoff, drawn from the same SVG
/// path data (24 × 24 grid, round caps and joins, 1.8 stroke by default).
enum DdIconData {
  bell(['M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4']),
  home(['M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z']),
  list(['M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01']),
  plus(['M12 5v14M5 12h14']),
  user(['circle 12 8 4', 'M4 21a8 8 0 0 1 16 0']),
  trips([
    'circle 6 18 2',
    'circle 18 6 2',
    'M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6'
  ]),
  clock(['circle 12 12 9', 'M12 7v5l3 2']),
  back(['M15 6l-6 6 6 6']),
  chevron(['M9 6l6 6-6 6']),
  search(['circle 11 11 7', 'M20 20l-4-4']),
  check(['M5 12l5 5 9-10']),
  close(['M6 6l12 12M18 6L6 18']),
  calendar(['rect 4 5 16 16 2', 'M4 10h16M9 3v4M15 3v4']),
  minus(['M6 12h12']),
  plusSmall(['M12 6v12M6 12h12']),
  plane(['M3 12l18-9-6 18-3-8z']),
  quote(['M4 4h16v16H4zM8 9h8M8 13h8M8 17h4']),
  file(['M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6']),
  fileShort(['M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h4']),
  invoice(['rect 4 3 16 18 2', 'M8 8h8M8 12h8M8 16h5']),
  shield(['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M9 12l2 2 4-4']),
  arrowRight(['M4 12h16M14 6l6 6-6 6']),
  lock(['rect 5 11 14 9 2', 'M8 11V8a4 4 0 0 1 8 0v3']),
  mail(['rect 3 5 18 14 2', 'M3 7l9 6 9-6']),
  eye(['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'circle 12 12 3']),
  eyeOff([
    'M3 3l18 18M10.6 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.4 6.4C3.7 8.2 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2'
  ]),
  offline([
    'M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0',
    'M4 4l16 16'
  ]),
  info(['circle 12 12 9', 'M12 11v5M12 8h.01']),
  camera(['M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z']),
  image(['rect 3 4 18 16 2', 'circle 9 10 2', 'M21 16l-5-5-8 9']),
  locate(
      ['circle 12 12 3', 'circle 12 12 8', 'M12 1v3M12 20v3M1 12h3M20 12h3']),
  // Vehicle silhouettes use a 48 × 48 grid.
  sedan([
    'M6 30v-6l5-9h22l6 9h3v6M6 30h36M13 36a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM35 36a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'
  ], 48),
  mpv([
    'M5 30v-8l5-8h20l8 8h5v8M5 30h38M12 36a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM36 36a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'
  ], 48),
  van([
    'M4 32V14h28l8 9h4v9M4 32h40M12 38a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM36 38a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'
  ], 48);

  const DdIconData(this.parts, [this.grid = 24]);
  final List<String> parts;
  final double grid;
}

class DdIcon extends StatelessWidget {
  const DdIcon(this.icon,
      {this.size = 20, this.color, this.stroke = 1.8, this.label, super.key});
  final DdIconData icon;
  final double size;
  final Color? color;
  final double stroke;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final paint = CustomPaint(
        size: Size.square(size),
        painter: _IconPainter(icon,
            color ?? IconTheme.of(context).color ?? Colors.black, stroke));
    return label == null
        ? ExcludeSemantics(child: paint)
        : Semantics(label: label, image: true, child: paint);
  }
}

class _IconPainter extends CustomPainter {
  _IconPainter(this.icon, this.color, this.stroke);
  final DdIconData icon;
  final Color color;
  final double stroke;
  static final _cache = <DdIconData, Path>{};

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / icon.grid;
    canvas.save();
    canvas.scale(scale);
    canvas.drawPath(
        _cache.putIfAbsent(icon, () => _build(icon.parts)),
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_IconPainter old) =>
      old.icon != icon || old.color != color || old.stroke != stroke;
}

Path _build(List<String> parts) {
  final path = Path();
  for (final part in parts) {
    final words = part.split(' ');
    if (words.first == 'circle') {
      final v = words.skip(1).map(double.parse).toList();
      path.addOval(Rect.fromCircle(center: Offset(v[0], v[1]), radius: v[2]));
    } else if (words.first == 'rect') {
      final v = words.skip(1).map(double.parse).toList();
      path.addRRect(RRect.fromRectAndRadius(
          Rect.fromLTWH(v[0], v[1], v[2], v[3]), Radius.circular(v[4])));
    } else {
      path.addPath(svgPath(part), Offset.zero);
    }
  }
  return path;
}

final _token =
    RegExp(r'[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d*\.\d+|\d+\.?)(?:e-?\d+)?');

/// Parses SVG path data (M, L, H, V, C, S, A and Z, absolute and relative).
Path svgPath(String data) {
  final tokens = _token.allMatches(data).map((m) => m.group(0)!).toList();
  final path = Path();
  var i = 0;
  var cmd = '';
  var x = 0.0, y = 0.0, sx = 0.0, sy = 0.0, cx = 0.0, cy = 0.0;
  bool isCmd(String t) => RegExp(r'^[A-Za-z]$').hasMatch(t);
  double n() => double.parse(tokens[i++]);
  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    final rel = cmd == cmd.toLowerCase();
    final ox = rel ? x : 0.0, oy = rel ? y : 0.0;
    switch (cmd.toUpperCase()) {
      case 'M':
        x = ox + n();
        y = oy + n();
        path.moveTo(x, y);
        sx = x;
        sy = y;
        cx = x;
        cy = y;
        cmd = rel ? 'l' : 'L';
      case 'L':
        x = ox + n();
        y = oy + n();
        path.lineTo(x, y);
        cx = x;
        cy = y;
      case 'H':
        x = ox + n();
        path.lineTo(x, y);
        cx = x;
        cy = y;
      case 'V':
        y = oy + n();
        path.lineTo(x, y);
        cx = x;
        cy = y;
      case 'C':
        final x1 = ox + n(), y1 = oy + n(), x2 = ox + n(), y2 = oy + n();
        x = ox + n();
        y = oy + n();
        path.cubicTo(x1, y1, x2, y2, x, y);
        cx = x2;
        cy = y2;
      case 'S':
        final x1 = 2 * x - cx, y1 = 2 * y - cy;
        final x2 = ox + n(), y2 = oy + n();
        x = ox + n();
        y = oy + n();
        path.cubicTo(x1, y1, x2, y2, x, y);
        cx = x2;
        cy = y2;
      case 'A':
        final rx = n(), ry = n(), rotation = n();
        final large = n() != 0, sweep = n() != 0;
        x = ox + n();
        y = oy + n();
        path.arcToPoint(Offset(x, y),
            radius: Radius.elliptical(rx, ry),
            rotation: rotation,
            largeArc: large,
            clockwise: sweep);
        cx = x;
        cy = y;
      case 'Z':
        path.close();
        x = sx;
        y = sy;
        cx = x;
        cy = y;
      default:
        i++;
    }
  }
  return path;
}
