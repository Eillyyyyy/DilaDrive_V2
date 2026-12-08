import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../theme/app_theme.dart';
import 'dd_icons.dart';

export 'dd_icons.dart';

/// Reusable widgets that reproduce the DilaDrive Mobile handoff components.
/// Each one maps to a class in `design-reference/source/shared.css`.

const _cardShadow = [
  BoxShadow(color: Color(0x0d002b41), offset: Offset(0, 1), blurRadius: 2)
];

/// `.hdr`: white bar with a bottom border, optional back button and trailing.
class DdHeader extends StatelessWidget implements PreferredSizeWidget {
  const DdHeader(this.title,
      {this.subtitle,
      this.onBack,
      this.trailing,
      this.compact = false,
      this.backLabel = 'Back',
      super.key});
  final String title;
  final String? subtitle;
  final VoidCallback? onBack;
  final Widget? trailing;
  final String backLabel;

  /// Detail screens use 17px titles in the handoff, list screens 19px.
  final bool compact;

  @override
  // 16 + 44 (button or title + subtitle, 44.25) + 16 + 1 border.
  Size get preferredSize => Size.fromHeight(subtitle == null ? 77 : 78);

  @override
  Widget build(BuildContext context) {
    final back = onBack ??
        (Navigator.of(context).canPop()
            ? () => Navigator.of(context).maybePop()
            : null);
    return Material(
      color: AppColors.surface,
      child: SafeArea(
        bottom: false,
        child: Container(
          // A bare title (`<div class="hdr"><h1>`) is 61px; the back button makes it 76.
          constraints: BoxConstraints(minHeight: back != null ? 76 : 0),
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
          decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.border))),
          child: Row(children: [
            if (back != null)
              Transform.translate(
                offset: const Offset(-10, 0),
                child: DdIconButton(DdIconData.back,
                    label: backLabel,
                    onPressed: back,
                    color: AppColors.primary),
              ),
            if (back != null) const SizedBox(width: 2),
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Semantics(
                      header: true,
                      child: Text(title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppText.header
                              .copyWith(fontSize: compact ? 17 : 19)),
                    ),
                    if (subtitle != null)
                      Text(subtitle!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppText.xs.copyWith(color: AppColors.muted)),
                  ]),
            ),
            if (trailing != null) ...[const SizedBox(width: 12), trailing!],
          ]),
        ),
      ),
    );
  }
}

/// `.hdr.ocean`: greeting header on Home screens.
class DdOceanHeader extends StatelessWidget {
  const DdOceanHeader(
      {required this.overline,
      required this.title,
      this.subtitle,
      required this.unread,
      required this.onNotifications,
      super.key});
  final String overline;
  final String title;
  final String? subtitle;
  final int unread;
  final VoidCallback onNotifications;

  @override
  Widget build(BuildContext context) {
    const small =
        TextStyle(fontSize: 13, height: 1.5, color: AppColors.onOcean);
    return Container(
      color: AppColors.primary,
      child: SafeArea(
        bottom: false,
        child: Padding(
          // The first body card is pulled up 34px and clipped under this edge,
          // as in the handoff (`.body{overflow:hidden}` + `margin-top:-34px`).
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 22),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(overline, style: small),
                    const SizedBox(height: 2),
                    Text(title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                            fontSize: 22,
                            height: 1.5,
                            fontWeight: FontWeight.w700,
                            color: Colors.white)),
                    if (subtitle != null) ...[
                      const SizedBox(height: 2),
                      Text(subtitle!, style: small),
                    ],
                  ]),
            ),
            DdIconButton(DdIconData.bell,
                size: 22,
                color: Colors.white,
                label: unread == 0
                    ? 'Notifications'
                    : 'Notifications, $unread unread',
                dot: unread > 0,
                dotBorder: AppColors.primary,
                onPressed: onNotifications),
          ]),
        ),
      ),
    );
  }
}

/// `.ibtn`: 44px icon button with an optional unread dot.
class DdIconButton extends StatelessWidget {
  const DdIconButton(this.icon,
      {required this.label,
      required this.onPressed,
      this.color,
      this.size = 22,
      this.extent = 44,
      this.dot = false,
      this.dotBorder = Colors.white,
      this.decoration,
      super.key});
  final DdIconData icon;
  final String label;
  final VoidCallback? onPressed;
  final Color? color;
  final double size;
  final double extent;
  final bool dot;
  final Color dotBorder;
  final BoxDecoration? decoration;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        excludeSemantics: true,
        child: Tooltip(
          message: label,
          child: Material(
            color: Colors.transparent,
            borderRadius: BorderRadius.circular(10),
            child: InkWell(
              borderRadius: BorderRadius.circular(10),
              onTap: onPressed,
              child: Ink(
                width: extent,
                height: extent,
                decoration: decoration,
                child: Stack(alignment: Alignment.center, children: [
                  DdIcon(icon, size: size, color: color ?? AppColors.text),
                  if (dot)
                    Positioned(
                        top: 9,
                        right: 10,
                        child: Container(
                            width: 9,
                            height: 9,
                            decoration: BoxDecoration(
                                color: AppColors.unreadDot,
                                shape: BoxShape.circle,
                                border:
                                    Border.all(color: dotBorder, width: 2)))),
                ]),
              ),
            ),
          ),
        ),
      );
}

/// `.body`: scrollable screen body with 16/20 padding and a gap between children.
class DdBody extends StatelessWidget {
  const DdBody(this.children,
      {this.gap = 14,
      this.padding = const EdgeInsets.fromLTRB(20, 16, 20, 16),
      this.controller,
      this.physics,
      this.overlap = 0,
      super.key});
  final List<Widget> children;
  final double gap;
  final EdgeInsets padding;
  final ScrollController? controller;
  final ScrollPhysics? physics;

  /// `margin-top:-Npx` on the first card under an ocean header. The scroll
  /// area clips at its top edge, as `.body{overflow:hidden}` does.
  final double overlap;

  @override
  Widget build(BuildContext context) {
    final items = [
      for (var i = 0; i < children.length; i++) ...[
        if (i > 0) SizedBox(height: gap),
        children[i],
      ]
    ];
    final list = ListView(
      controller: controller,
      physics: physics,
      padding: padding,
      children: overlap == 0
          ? items
          : [
              Transform.translate(
                  offset: Offset(0, -overlap),
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: items)),
            ],
    );
    return overlap == 0 ? list : ClipRect(child: list);
  }
}

/// `.card`.
class DdCard extends StatelessWidget {
  const DdCard(
      {required this.child,
      this.padding = AppSpacing.cardPadding,
      this.onTap,
      this.flat = false,
      this.color = AppColors.surface,
      this.border,
      this.semanticLabel,
      super.key});
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final bool flat;
  final Color color;
  final BoxBorder? border;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(AppRadius.card);
    final body = Padding(padding: padding, child: child);
    return Container(
      decoration: BoxDecoration(
          color: color,
          borderRadius: radius,
          border: border ?? Border.all(color: AppColors.border),
          boxShadow: flat ? null : _cardShadow),
      child: ClipRRect(
        borderRadius: radius,
        child: onTap == null
            ? body
            : Material(
                color: Colors.transparent,
                child: InkWell(onTap: onTap, child: body)),
      ),
    );
  }
}

/// A column with a fixed gap, used for `display:flex;flex-direction:column;gap`.
class DdStack extends StatelessWidget {
  const DdStack(this.children,
      {this.gap = 10,
      this.crossAxisAlignment = CrossAxisAlignment.stretch,
      super.key});
  final List<Widget> children;
  final double gap;
  final CrossAxisAlignment crossAxisAlignment;
  @override
  Widget build(BuildContext context) => Column(
          crossAxisAlignment: crossAxisAlignment,
          mainAxisSize: MainAxisSize.min,
          children: [
            for (var i = 0; i < children.length; i++) ...[
              if (i > 0) SizedBox(height: gap),
              children[i],
            ]
          ]);
}

/// `.sec`: uppercase section label.
class DdSectionLabel extends StatelessWidget {
  const DdSectionLabel(this.text, {this.trailing, super.key});
  final String text;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) {
    final label = Semantics(
        header: true, child: Text(text.toUpperCase(), style: AppText.section));
    if (trailing == null) return label;
    return Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [label, trailing!]);
  }
}

/// Text link used for "All bookings", "Edit profile" and "Mark all read".
class DdLink extends StatelessWidget {
  const DdLink(this.text,
      {required this.onPressed, this.style = AppText.link, super.key});
  final String text;
  final VoidCallback? onPressed;
  final TextStyle style;
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: onPressed,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 44),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 2),
              child: Center(
                  widthFactor: 1,
                  child: Text(text,
                      style: onPressed == null
                          ? style.copyWith(color: AppColors.muted)
                          : style)),
            ),
          ),
        ),
      );
}

enum DdButtonKind { primary, secondary, danger }

/// `.btn` in its primary, secondary and danger forms. A null [onPressed]
/// shows the `.btn.off` state; [busy] adds the spinner from the loading board.
class DdButton extends StatelessWidget {
  const DdButton(this.label,
      {required this.onPressed,
      this.kind = DdButtonKind.primary,
      this.large = false,
      this.small = false,
      this.busy = false,
      this.expand = true,
      super.key});
  final String label;
  final VoidCallback? onPressed;
  final DdButtonKind kind;
  final bool large;
  final bool small;
  final bool busy;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !busy;
    final (bg, fg, side) = !enabled
        ? (AppColors.softBlue, AppColors.muted, Colors.transparent)
        : switch (kind) {
            DdButtonKind.primary => (
                AppColors.primary,
                Colors.white,
                Colors.transparent
              ),
            DdButtonKind.secondary => (
                AppColors.surface,
                AppColors.primary,
                AppColors.border
              ),
            DdButtonKind.danger => (
                AppColors.surface,
                AppColors.errorText,
                AppColors.dangerBorder
              ),
          };
    final height = small
        ? 44.0
        : large
            ? AppSizes.buttonLarge
            : AppSizes.button;
    final radius = BorderRadius.circular(AppRadius.control);
    return Semantics(
      button: true,
      enabled: enabled,
      child: Material(
        color: bg,
        shape: RoundedRectangleBorder(
            borderRadius: radius, side: BorderSide(color: side)),
        child: InkWell(
          borderRadius: radius,
          onTap: enabled ? onPressed : null,
          child: ConstrainedBox(
            constraints: BoxConstraints(
                minHeight: height, minWidth: expand ? double.infinity : 0),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Row(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (busy) ...[
                      SizedBox.square(
                          dimension: 20,
                          child: CircularProgressIndicator(
                              strokeWidth: 1.8,
                              color: fg,
                              backgroundColor: fg.withValues(alpha: .25))),
                      const SizedBox(width: 8),
                    ],
                    Flexible(
                      child: Text(label,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                              fontFamily: appFont,
                              fontSize: small ? 14 : 16,
                              height: 1.25,
                              fontWeight: FontWeight.w700,
                              color: fg)),
                    ),
                  ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// White bottom action bar used under detail screens (`border-top` + 12/20/22 padding).
class DdActionBar extends StatelessWidget {
  const DdActionBar(this.children, {this.row = false, super.key});
  final List<Widget> children;
  final bool row;
  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.border))),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 22),
            child: row
                ? Row(children: [
                    for (var i = 0; i < children.length; i++) ...[
                      if (i > 0) const SizedBox(width: 10),
                      children[i],
                    ]
                  ])
                : DdStack(children, gap: 8),
          ),
        ),
      );
}

/// Badge tone for a backend status value.
(Color, Color) statusTone(Object? status) => switch (status) {
      'PENDING' || 'DRAFT' || 'ISSUED' || 'PENDING_VERIFICATION' => (
          AppColors.pending,
          AppColors.pendingText
        ),
      'VERIFIED' ||
      'COMPLETED' ||
      'APPROVED' ||
      'ACTIVE' ||
      'PAID' ||
      'RECORDED' ||
      'GENERATED' =>
        (AppColors.success, AppColors.successText),
      'ASSIGNED' ||
      'IN_PROGRESS' ||
      'ON_THE_WAY' ||
      'ARRIVED_PICKUP' ||
      'PICKED_UP' ||
      'ARRIVED_DESTINATION' =>
        (AppColors.info, AppColors.infoText),
      'REJECTED' || 'EXPIRED' || 'ERROR' || 'FAILED' => (
          AppColors.error,
          AppColors.errorText
        ),
      _ => (AppColors.neutral, AppColors.neutralText),
    };

/// `.badge`.
class DdBadge extends StatelessWidget {
  const DdBadge(this.label, {required this.tone, super.key});
  final String label;
  final (Color, Color) tone;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 4),
        decoration: BoxDecoration(
            color: tone.$1, borderRadius: BorderRadius.circular(99)),
        child: Text(label,
            maxLines: 1,
            style: TextStyle(
                fontSize: 12.5,
                height: 1.5,
                fontWeight: FontWeight.w700,
                color: tone.$2)),
      );
}

/// `.alert` in its warn, bad and info tones.
enum DdAlertKind { warn, bad, info }

class DdAlert extends StatelessWidget {
  const DdAlert(this.message,
      {required this.icon,
      this.kind = DdAlertKind.info,
      this.title,
      this.action,
      this.padding = const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      super.key});
  final String message;
  final String? title;
  final DdIconData icon;
  final DdAlertKind kind;
  final Widget? action;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (kind) {
      DdAlertKind.warn => (AppColors.pending, AppColors.pendingText),
      DdAlertKind.bad => (AppColors.error, AppColors.errorText),
      DdAlertKind.info => (AppColors.info, AppColors.infoText),
    };
    final style = TextStyle(fontSize: 13, height: 1.5, color: fg);
    return Semantics(
      liveRegion: kind == DdAlertKind.bad,
      child: Container(
        padding: padding,
        decoration: BoxDecoration(
            color: bg, borderRadius: BorderRadius.circular(AppRadius.alert)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
              padding: const EdgeInsets.only(top: 1),
              child: DdIcon(icon, size: 18, color: fg)),
          const SizedBox(width: 10),
          Expanded(
            child: title == null
                ? Text(message, style: style)
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                        Text(title!,
                            style: style.copyWith(fontWeight: FontWeight.w600)),
                        Text(message, style: style.copyWith(fontSize: 14)),
                      ]),
          ),
          if (action != null) ...[const SizedBox(width: 10), action!],
        ]),
      ),
    );
  }
}

/// `.kv`: muted key on the left, bold value on the right.
class DdKeyValue extends StatelessWidget {
  const DdKeyValue(this.label, this.value,
      {this.strongLabel = false, this.boldValue = true, super.key});
  final String label;
  final String value;
  final bool strongLabel;
  final bool boldValue;
  @override
  Widget build(BuildContext context) {
    const base = TextStyle(fontSize: 14.5, height: 1.5);
    final valueStyle = base.copyWith(
        color: AppColors.text,
        fontFeatures: AppText.num,
        fontWeight: boldValue ? FontWeight.w700 : FontWeight.w400);
    final labelText = Text(label,
        style: base.copyWith(
            color: strongLabel ? AppColors.text : AppColors.muted));
    // Like CSS space-between: the value keeps its natural width (up to 65%)
    // and the label takes the rest.
    return LayoutBuilder(builder: (context, box) {
      final painter = TextPainter(
          text: TextSpan(
              text: value,
              style: DefaultTextStyle.of(context).style.merge(valueStyle)),
          textDirection: TextDirection.ltr,
          textScaler: MediaQuery.textScalerOf(context))
        ..layout();
      final width = (painter.width + 1).clamp(0.0, box.maxWidth * .65);
      painter.dispose();
      return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: labelText),
        const SizedBox(width: 16),
        SizedBox(
            width: width,
            child: Text(value, textAlign: TextAlign.right, style: valueStyle)),
      ]);
    });
  }
}

/// `.hr`.
class DdRule extends StatelessWidget {
  const DdRule({super.key});
  @override
  Widget build(BuildContext context) => const Padding(
      padding: EdgeInsets.symmetric(vertical: 2),
      child: Divider(height: 1, thickness: 1, color: AppColors.border));
}

/// `.route`: pickup ring, drop-off square and the connecting line.
class DdRoute extends StatelessWidget {
  const DdRoute(
      {required this.pickup,
      required this.dropoff,
      this.pickupDetail,
      this.dropoffDetail,
      super.key});
  final String pickup;
  final String dropoff;
  final String? pickupDetail;
  final String? dropoffDetail;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'From $pickup to $dropoff',
        excludeSemantics: true,
        child: Stack(children: [
          const Positioned(
              left: 5,
              top: 22,
              bottom: 22,
              child: SizedBox(
                  width: 2, child: ColoredBox(color: AppColors.border))),
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            _point(const DdPin(), pickup, pickupDetail),
            _point(const DdPin(end: true), dropoff, dropoffDetail),
          ]),
        ]),
      );

  Widget _point(Widget pin, String title, String? detail) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.only(top: 5), child: pin),
          const SizedBox(width: 12),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: AppText.bold),
              if (detail != null && detail.isNotEmpty)
                Text(detail,
                    style: AppText.xs.copyWith(color: AppColors.muted)),
            ]),
          ),
        ]),
      );
}

/// `.pin`: accent ring for pickup, ocean square for drop-off.
class DdPin extends StatelessWidget {
  const DdPin({this.end = false, super.key});
  final bool end;
  @override
  Widget build(BuildContext context) => Container(
        width: 12,
        height: 12,
        decoration: BoxDecoration(
            color: end ? AppColors.primary : Colors.white,
            borderRadius: BorderRadius.circular(end ? 3 : 99),
            border: end ? null : Border.all(color: AppColors.accent, width: 3)),
      );
}

enum DdStepState { done, now, todo }

/// `.step`: one milestone in a vertical timeline.
class DdStep {
  const DdStep(this.title, this.state, {this.time});
  final String title;
  final DdStepState state;
  final String? time;
}

class DdTimeline extends StatelessWidget {
  const DdTimeline(this.steps, {super.key});
  final List<DdStep> steps;
  @override
  Widget build(BuildContext context) => Column(children: [
        for (var i = 0; i < steps.length; i++)
          _row(steps[i], last: i == steps.length - 1),
      ]);

  Widget _row(DdStep step, {required bool last}) {
    final done = step.state == DdStepState.done;
    final marker = Container(
      width: 22,
      height: 22,
      decoration: BoxDecoration(
        color: done ? AppColors.accent : Colors.white,
        shape: BoxShape.circle,
        border: Border.all(
            width: 2,
            color: switch (step.state) {
              DdStepState.done => AppColors.accent,
              DdStepState.now => AppColors.primary,
              DdStepState.todo => AppColors.border,
            }),
        boxShadow: step.state == DdStepState.now
            ? const [BoxShadow(color: Color(0x24002b41), spreadRadius: 4)]
            : null,
      ),
      child: done
          ? const Center(
              child: DdIcon(DdIconData.check,
                  size: 13, color: Colors.white, stroke: 3))
          : null,
    );
    final state = switch (step.state) {
      DdStepState.done => 'completed',
      DdStepState.now => 'current',
      DdStepState.todo => 'not started',
    };
    return Semantics(
      label:
          '${step.title}, $state${step.time == null ? '' : ', ${step.time}'}',
      excludeSemantics: true,
      child: IntrinsicHeight(
        child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SizedBox(
            width: 22,
            child: Stack(children: [
              if (!last)
                Positioned(
                    left: 10,
                    top: 24,
                    bottom: 0,
                    child: SizedBox(
                        width: 2,
                        child: ColoredBox(
                            color:
                                done ? AppColors.accent : AppColors.border))),
              marker,
            ]),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: last ? 0 : 14),
              child:
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(
                  child: Text(step.title,
                      style: TextStyle(
                          fontSize: 15,
                          height: 22 / 15,
                          fontWeight: step.state == DdStepState.todo
                              ? FontWeight.w500
                              : FontWeight.w600,
                          color: step.state == DdStepState.todo
                              ? AppColors.muted
                              : AppColors.text)),
                ),
                if (step.time != null)
                  Text(step.time!,
                      style: AppText.xs.copyWith(
                          color: AppColors.muted, fontFeatures: AppText.num)),
              ]),
            ),
          ),
        ]),
      ),
    );
  }
}

/// `.seg`: two or more equal segments on a soft-blue track.
class DdSegmented<T> extends StatelessWidget {
  const DdSegmented(
      {required this.segments,
      required this.selected,
      required this.onChanged,
      super.key});
  final List<(T, String)> segments;
  final T selected;
  final ValueChanged<T>? onChanged;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(3),
        decoration: BoxDecoration(
            color: AppColors.softBlue, borderRadius: BorderRadius.circular(10)),
        child: Row(children: [
          for (final (value, label) in segments)
            Expanded(
              child: Semantics(
                selected: value == selected,
                button: true,
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: onChanged == null ? null : () => onChanged!(value),
                  child: Container(
                    constraints: const BoxConstraints(minHeight: 40),
                    alignment: Alignment.center,
                    decoration: value == selected
                        ? BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(8),
                            boxShadow: const [
                                BoxShadow(
                                    color: Color(0x1f002b41),
                                    offset: Offset(0, 1),
                                    blurRadius: 2)
                              ])
                        : null,
                    child: Text(label,
                        style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w600,
                            color: value == selected
                                ? AppColors.primary
                                : AppColors.muted)),
                  ),
                ),
              ),
            ),
        ]),
      );
}

/// `.chip`. A tappable chip is a filter or choice; [selected] fills it ocean.
class DdChip extends StatelessWidget {
  const DdChip(this.label, {this.selected = false, this.onTap, super.key});
  final String label;
  final bool selected;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Semantics(
        button: onTap != null,
        selected: selected,
        child: GestureDetector(
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minHeight: 38),
            padding: const EdgeInsets.symmetric(horizontal: 14),
            decoration: BoxDecoration(
                color: selected ? AppColors.primary : AppColors.surface,
                borderRadius: BorderRadius.circular(99),
                border: Border.all(
                    color: selected ? AppColors.primary : AppColors.border)),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Text(label,
                  style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: selected ? Colors.white : AppColors.text)),
            ]),
          ),
        ),
      );
}

/// `.avatar`: initials on soft blue.
class DdAvatar extends StatelessWidget {
  const DdAvatar(this.name, {this.size = 48, super.key});
  final String name;
  final double size;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: const BoxDecoration(
              color: AppColors.softBlue, shape: BoxShape.circle),
          child: Text(initials(name),
              style: TextStyle(
                  fontSize: size >= 56
                      ? 18
                      : size <= 36
                          ? 13
                          : 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary)),
        ),
      );
}

String initials(String name) {
  const skip = {'bin', 'binti', 'bt', 'b', 'a/l', 'a/p'};
  final words = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((w) => w.isNotEmpty && !skip.contains(w.toLowerCase()))
      .toList();
  if (words.isEmpty) return '';
  final first = words.first[0];
  final second = words.length > 1 ? words[1][0] : '';
  return (first + second).toUpperCase();
}

/// `.listrow`: icon, bold label and a trailing chevron or widget.
class DdListRow extends StatelessWidget {
  const DdListRow(
      {required this.icon,
      required this.label,
      this.trailing,
      this.onTap,
      this.padding = const EdgeInsets.symmetric(vertical: 6),
      super.key});
  final DdIconData icon;
  final String label;
  final Widget? trailing;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  @override
  Widget build(BuildContext context) => Semantics(
        button: onTap != null,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 52),
            child: Padding(
              padding: padding,
              child: Row(children: [
                DdIcon(icon, color: AppColors.secondary),
                const SizedBox(width: 12),
                Expanded(child: Text(label, style: AppText.bold)),
                trailing ??
                    const DdIcon(DdIconData.chevron, color: AppColors.muted),
              ]),
            ),
          ),
        ),
      );
}

/// `.nrow`: notification row inside a card.
class DdNotificationRow extends StatelessWidget {
  const DdNotificationRow(
      {required this.icon,
      required this.title,
      required this.message,
      required this.time,
      required this.unread,
      required this.onTap,
      this.last = false,
      super.key});
  final DdIconData icon;
  final String title;
  final String message;
  final String time;
  final bool unread;
  final VoidCallback? onTap;
  final bool last;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: unread ? 'Unread' : null,
        child: Material(
          color: unread ? AppColors.tint : AppColors.surface,
          child: InkWell(
            onTap: onTap,
            child: Container(
              constraints: const BoxConstraints(minHeight: 64),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              decoration: BoxDecoration(
                  border: last
                      ? null
                      : const Border(
                          bottom: BorderSide(color: AppColors.border))),
              child:
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Container(
                  width: 38,
                  height: 38,
                  alignment: Alignment.center,
                  decoration: const BoxDecoration(
                      color: AppColors.softBlue, shape: BoxShape.circle),
                  child: DdIcon(icon, size: 19, color: AppColors.secondary),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(title, style: AppText.bold),
                        Text(message,
                            style: AppText.sm.copyWith(color: AppColors.muted)),
                        const SizedBox(height: 2),
                        Text(time,
                            style: AppText.xs.copyWith(color: AppColors.muted)),
                      ]),
                ),
                if (unread) ...[
                  const SizedBox(width: 12),
                  Container(
                      margin: const EdgeInsets.only(top: 6),
                      width: 9,
                      height: 9,
                      decoration: const BoxDecoration(
                          color: AppColors.accent, shape: BoxShape.circle)),
                ],
              ]),
            ),
          ),
        ),
      );
}

/// `.field` label above an input.
class DdLabel extends StatelessWidget {
  const DdLabel(this.text, {this.optional = false, super.key});
  final String text;
  final bool optional;
  @override
  Widget build(BuildContext context) => Text.rich(TextSpan(
          style: const TextStyle(
              fontSize: 14,
              height: 1.5,
              fontWeight: FontWeight.w600,
              color: AppColors.text),
          children: [
            TextSpan(text: text),
            if (optional)
              const TextSpan(
                  text: ' (optional)',
                  style: TextStyle(
                      fontWeight: FontWeight.w400, color: AppColors.muted)),
          ]));
}

/// `.field` + `.input`: a labelled text field with the handoff focus ring,
/// error border and error text.
class DdTextField extends StatefulWidget {
  const DdTextField(
      {required this.label,
      required this.controller,
      this.hint,
      this.icon,
      this.optional = false,
      this.obscure = false,
      this.onToggleObscure,
      this.keyboard,
      this.validator,
      this.enabled = true,
      this.readOnly = false,
      this.helper,
      this.errorText,
      this.autofillHints,
      this.onChanged,
      this.onSubmitted,
      this.textInputAction,
      this.maxLines = 1,
      this.minHeight = AppSizes.input,
      this.maxLength,
      this.trailing,
      super.key});
  final String label;
  final TextEditingController controller;
  final String? hint;
  final DdIconData? icon;
  final bool optional;
  final bool obscure;
  final VoidCallback? onToggleObscure;
  final TextInputType? keyboard;
  final FormFieldValidator<String>? validator;
  final bool enabled;
  final bool readOnly;
  final String? helper;
  final String? errorText;
  final Iterable<String>? autofillHints;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final TextInputAction? textInputAction;
  final int maxLines;
  final double minHeight;

  /// Limits input length without showing a counter.
  final int? maxLength;

  /// An action inside the field, after the text (for example Search).
  final Widget? trailing;

  @override
  State<DdTextField> createState() => _DdTextFieldState();
}

class _DdTextFieldState extends State<DdTextField> {
  final focus = FocusNode();
  @override
  void initState() {
    super.initState();
    focus.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    focus.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FormField<String>(
        initialValue: widget.controller.text,
        // Errors appear once a field is edited, and for every field on submit.
        autovalidateMode: AutovalidateMode.onUserInteraction,
        validator: widget.validator == null
            ? null
            : (_) => widget.validator!(widget.controller.text),
        builder: (state) {
          final error = widget.errorText ?? state.errorText;
          final locked = widget.readOnly;
          final borderColor = error != null
              ? AppColors.inputError
              : focus.hasFocus && !locked
                  ? AppColors.accent
                  : AppColors.border;
          final multi = widget.maxLines > 1;
          return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                DdLabel(widget.label, optional: widget.optional),
                const SizedBox(height: 6),
                AnimatedContainer(
                  duration: const Duration(milliseconds: 120),
                  constraints: BoxConstraints(minHeight: widget.minHeight),
                  padding: EdgeInsets.symmetric(
                      horizontal: 14, vertical: multi ? 12 : 0),
                  decoration: BoxDecoration(
                    color: locked ? AppColors.softBlue : AppColors.surface,
                    borderRadius: BorderRadius.circular(AppRadius.control),
                    border: Border.all(color: borderColor),
                    boxShadow: focus.hasFocus && !locked && error == null
                        ? const [
                            BoxShadow(color: Color(0x2e006b91), spreadRadius: 3)
                          ]
                        : null,
                  ),
                  child: Row(
                      crossAxisAlignment: multi
                          ? CrossAxisAlignment.start
                          : CrossAxisAlignment.center,
                      children: [
                        if (widget.icon != null) ...[
                          DdIcon(widget.icon!, color: AppColors.muted),
                          const SizedBox(width: 10),
                        ],
                        Expanded(
                          child: TextFormField(
                            controller: widget.controller,
                            focusNode: focus,
                            enabled: widget.enabled,
                            readOnly: locked,
                            obscureText: widget.obscure,
                            keyboardType: widget.keyboard,
                            autofillHints: widget.autofillHints,
                            textInputAction: widget.textInputAction,
                            minLines: multi ? 2 : 1,
                            maxLines: widget.maxLines,
                            onFieldSubmitted: widget.onSubmitted,
                            inputFormatters: widget.maxLength == null
                                ? null
                                : [
                                    LengthLimitingTextInputFormatter(
                                        widget.maxLength)
                                  ],
                            onChanged: (value) {
                              state.didChange(value);
                              widget.onChanged?.call(value);
                            },
                            style: TextStyle(
                                fontFamily: appFont,
                                fontSize: 16,
                                fontWeight: FontWeight.w500,
                                letterSpacing: widget.obscure ? 3 : null,
                                color:
                                    locked ? AppColors.muted : AppColors.text),
                            decoration: InputDecoration(
                              isCollapsed: true,
                              filled: false,
                              hintText: widget.hint,
                              hintStyle: const TextStyle(
                                  fontFamily: appFont,
                                  fontSize: 16,
                                  fontWeight: FontWeight.w500,
                                  letterSpacing: 0,
                                  color: AppColors.muted),
                              border: InputBorder.none,
                              enabledBorder: InputBorder.none,
                              focusedBorder: InputBorder.none,
                              disabledBorder: InputBorder.none,
                              errorBorder: InputBorder.none,
                              focusedErrorBorder: InputBorder.none,
                              contentPadding: EdgeInsets.zero,
                            ),
                          ),
                        ),
                        if (widget.trailing != null)
                          Transform.translate(
                              offset: const Offset(8, 0),
                              child: widget.trailing),
                        if (widget.onToggleObscure != null)
                          Transform.translate(
                            offset: const Offset(8, 0),
                            child: DdIconButton(
                                widget.obscure
                                    ? DdIconData.eye
                                    : DdIconData.eyeOff,
                                extent: 40,
                                size: 22,
                                color: AppColors.muted,
                                label: widget.obscure
                                    ? 'Show password'
                                    : 'Hide password',
                                onPressed: widget.onToggleObscure),
                          ),
                        if (locked)
                          const DdIcon(DdIconData.lock,
                              color: AppColors.muted,
                              label: 'Cannot be changed'),
                      ]),
                ),
                if (error != null) ...[
                  const SizedBox(height: 6),
                  Text(error,
                      style: const TextStyle(
                          fontSize: 12.5,
                          height: 1.5,
                          color: AppColors.errorText)),
                ] else if (widget.helper != null) ...[
                  const SizedBox(height: 6),
                  Text(widget.helper!,
                      style: AppText.xs.copyWith(color: AppColors.muted)),
                ],
              ]);
        },
      );
}

/// A tappable `.input` showing a value with a leading icon (date and time pickers).
class DdInputButton extends StatelessWidget {
  const DdInputButton(
      {required this.label,
      required this.value,
      required this.icon,
      required this.onTap,
      this.placeholder = false,
      super.key});
  final String label;
  final String value;
  final DdIconData icon;
  final VoidCallback? onTap;
  final bool placeholder;
  @override
  Widget build(BuildContext context) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            DdLabel(label),
            const SizedBox(height: 6),
            Semantics(
              button: true,
              label: '$label, $value',
              excludeSemantics: true,
              child: Material(
                color: AppColors.surface,
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppRadius.control),
                    side: const BorderSide(color: AppColors.border)),
                child: InkWell(
                  borderRadius: BorderRadius.circular(AppRadius.control),
                  onTap: onTap,
                  child: Container(
                    constraints:
                        const BoxConstraints(minHeight: AppSizes.input),
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Row(children: [
                      DdIcon(icon, color: AppColors.muted),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(value,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w500,
                                color: placeholder || onTap == null
                                    ? AppColors.muted
                                    : AppColors.text)),
                      ),
                    ]),
                  ),
                ),
              ),
            ),
          ]);
}

/// Passenger counter from the trip details board.
class DdStepper extends StatelessWidget {
  const DdStepper(
      {required this.label,
      required this.value,
      required this.onChanged,
      this.min = 1,
      this.max = 99,
      this.noun = 'passengers',
      super.key});
  final String label;
  final int value;
  final ValueChanged<int>? onChanged;
  final int min;
  final int max;
  final String noun;
  @override
  Widget build(BuildContext context) => Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            DdLabel(label),
            const SizedBox(height: 6),
            Container(
              constraints: const BoxConstraints(minHeight: AppSizes.input),
              padding: const EdgeInsets.symmetric(horizontal: 6),
              decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(AppRadius.control),
                  border: Border.all(color: AppColors.border)),
              child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    DdIconButton(DdIconData.minus,
                        extent: 36,
                        label: 'Fewer $noun',
                        onPressed: onChanged == null || value <= min
                            ? null
                            : () => onChanged!(value - 1)),
                    Text('$value',
                        semanticsLabel: '$value $noun',
                        style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            fontFeatures: AppText.num)),
                    DdIconButton(DdIconData.plusSmall,
                        extent: 36,
                        label: 'More $noun',
                        onPressed: onChanged == null || value >= max
                            ? null
                            : () => onChanged!(value + 1)),
                  ]),
            ),
          ]);
}

/// `.vcard`: vehicle category choice.
class DdVehicleCard extends StatelessWidget {
  const DdVehicleCard(
      {required this.name,
      required this.detail,
      required this.price,
      required this.selected,
      required this.onTap,
      this.recommended = false,
      this.icon = DdIconData.sedan,
      super.key});
  final String name;
  final String detail;
  final String price;
  final bool selected;
  final bool recommended;
  final VoidCallback? onTap;
  final DdIconData icon;
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        selected: selected,
        child: Material(
          color: selected ? AppColors.tint : AppColors.surface,
          shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.control),
              side: BorderSide(
                  color: selected ? AppColors.primary : AppColors.border,
                  width: selected ? 2 : 1)),
          child: InkWell(
            borderRadius: BorderRadius.circular(AppRadius.control),
            onTap: onTap,
            child: Padding(
              padding: EdgeInsets.symmetric(
                  horizontal: selected ? 13 : 14, vertical: selected ? 11 : 12),
              child: Row(children: [
                Container(
                  width: 64,
                  height: 44,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                      color: AppColors.softBlue,
                      borderRadius: BorderRadius.circular(8)),
                  child: DdIcon(icon,
                      size: 34, stroke: 1.5, color: AppColors.secondary),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                            crossAxisAlignment: WrapCrossAlignment.center,
                            spacing: 4,
                            runSpacing: 2,
                            children: [
                              Text(name, style: AppText.bold),
                              if (recommended)
                                const DdBadge('Recommended', tone: (
                                  AppColors.success,
                                  AppColors.successText
                                )),
                            ]),
                        Text(detail,
                            style: AppText.xs.copyWith(color: AppColors.muted)),
                      ]),
                ),
                const SizedBox(width: 12),
                Text(price,
                    style: AppText.bold.copyWith(fontFeatures: AppText.num)),
              ]),
            ),
          ),
        ),
      );
}

/// `.doc` file card with a Download button.
class DdDocumentRow extends StatelessWidget {
  const DdDocumentRow(
      {required this.title,
      required this.kind,
      required this.onDownload,
      this.busy = false,
      super.key});
  final String title;
  final String kind;
  final VoidCallback? onDownload;
  final bool busy;
  @override
  Widget build(BuildContext context) => DdCard(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(children: [
          Container(
            width: 36,
            height: 42,
            alignment: Alignment.center,
            decoration: BoxDecoration(
                color: AppColors.tint,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppColors.border)),
            child: const DdIcon(DdIconData.file, color: AppColors.accent),
          ),
          const SizedBox(width: 10),
          Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Tooltip(
                  message: title,
                  child: Text(title,
                      maxLines: 1,
                      softWrap: false,
                      overflow: TextOverflow.ellipsis,
                      style: AppText.bold)),
              Text(kind, style: AppText.xs.copyWith(color: AppColors.muted)),
            ]),
          ),
          const SizedBox(width: 10),
          DdButton('Download',
              kind: DdButtonKind.secondary,
              small: true,
              expand: false,
              busy: busy,
              onPressed: onDownload),
        ]),
      );
}

/// `.drop`: dashed upload area.
class DdDropArea extends StatelessWidget {
  const DdDropArea(
      {required this.title,
      required this.subtitle,
      required this.onTap,
      this.minHeight = 220,
      this.semanticLabel,
      super.key});
  final String title;
  final String subtitle;
  final VoidCallback? onTap;
  final double minHeight;
  final String? semanticLabel;
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: semanticLabel ?? '$title, $subtitle',
        excludeSemantics: true,
        child: GestureDetector(
          onTap: onTap,
          child: CustomPaint(
            foregroundPainter: _DashedBorder(),
            child: Container(
              constraints: BoxConstraints(minHeight: minHeight),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 22),
              decoration: BoxDecoration(
                  color: AppColors.tint,
                  borderRadius: BorderRadius.circular(AppRadius.control)),
              child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const DdIcon(DdIconData.camera,
                        size: 28, color: AppColors.secondary),
                    const SizedBox(height: 6),
                    Text(title,
                        style:
                            AppText.bold.copyWith(color: AppColors.secondary)),
                    const SizedBox(height: 6),
                    Text(subtitle,
                        style: AppText.sm.copyWith(color: AppColors.muted)),
                  ]),
            ),
          ),
        ),
      );
}

class _DashedBorder extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final rrect = RRect.fromRectAndRadius(
        (Offset.zero & size).deflate(.75), const Radius.circular(12));
    final source = Path()..addRRect(rrect);
    final dashed = Path();
    for (final metric in source.computeMetrics()) {
      for (double d = 0; d < metric.length; d += 9) {
        dashed.addPath(metric.extractPath(d, d + 5), Offset.zero);
      }
    }
    canvas.drawPath(
        dashed,
        Paint()
          ..color = AppColors.dropBorder
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.5);
  }

  @override
  bool shouldRepaint(_DashedBorder oldDelegate) => false;
}

/// One destination in [DdTabBar].
class DdTab {
  const DdTab(this.label, this.icon, {this.create = false, this.dot = false});
  final String label;
  final DdIconData icon;
  final bool create;
  final bool dot;
}

/// `.tabbar`: Customer and Driver bottom navigation, including the raised
/// centre Book button and the unread dot.
class DdTabBar extends StatelessWidget {
  const DdTabBar(
      {required this.tabs,
      required this.selected,
      required this.onSelected,
      super.key});
  final List<DdTab> tabs;
  final int selected;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.border))),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 6, 8, 10),
            child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
              for (var i = 0; i < tabs.length; i++)
                Expanded(child: _tab(tabs[i], i == selected, i)),
            ]),
          ),
        ),
      );

  Widget _tab(DdTab tab, bool on, int index) {
    final color = on ? AppColors.primary : AppColors.muted;
    final Widget icon = tab.create
        ? SizedBox(
            // The 46px button rises 18px above the bar (`margin-top:-18px`).
            width: 46,
            height: 28,
            child: OverflowBox(
              maxHeight: 46,
              alignment: Alignment.bottomCenter,
              child: Container(
                width: 46,
                height: 46,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                    color: AppColors.primary,
                    borderRadius: BorderRadius.circular(14),
                    boxShadow: const [
                      BoxShadow(
                          color: Color(0x47002b41),
                          offset: Offset(0, 4),
                          blurRadius: 10)
                    ]),
                child: const DdIcon(DdIconData.plus,
                    size: 26, stroke: 2.2, color: Colors.white),
              ),
            ),
          )
        : Stack(clipBehavior: Clip.none, children: [
            DdIcon(tab.icon, size: 24, stroke: on ? 2.2 : 1.8, color: color),
            if (tab.dot)
              Positioned(
                  top: 0,
                  left: 17,
                  child: Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                          color: AppColors.unreadDot,
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 2)))),
          ]);
    return Semantics(
      button: true,
      selected: on,
      label: tab.dot ? '${tab.label}, unread' : tab.label,
      excludeSemantics: true,
      child: InkWell(
        onTap: () => onSelected(index),
        child: Container(
          constraints: const BoxConstraints(minHeight: 52),
          child: Column(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                icon,
                const SizedBox(height: 3),
                Text(tab.label,
                    maxLines: 1,
                    overflow: TextOverflow.visible,
                    softWrap: false,
                    style: TextStyle(
                        fontSize: 11,
                        height: 1.5,
                        fontWeight: on && !tab.create
                            ? FontWeight.w700
                            : FontWeight.w600,
                        color: tab.create ? AppColors.primary : color)),
              ]),
        ),
      ),
    );
  }
}

/// Loading state: a centred spinner in place of content.
class DdLoading extends StatelessWidget {
  const DdLoading({super.key});
  @override
  Widget build(BuildContext context) => const Center(
      child: Padding(
          padding: EdgeInsets.all(24),
          child: CircularProgressIndicator(strokeWidth: 2.4)));
}

/// Empty state: a muted line in a flat card.
class DdEmpty extends StatelessWidget {
  const DdEmpty(this.message, {super.key});
  final String message;
  @override
  Widget build(BuildContext context) => DdCard(
      flat: true,
      child: Text(message,
          textAlign: TextAlign.center,
          style: AppText.sm.copyWith(color: AppColors.muted)));
}

/// Error state: the `.alert.bad` banner with Retry from the loading board.
class DdErrorBanner extends StatelessWidget {
  const DdErrorBanner(this.error, {required this.onRetry, super.key});
  final Object error;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) {
    final offline = error.toString().toLowerCase().contains('reach') ||
        error.toString().toLowerCase().contains('connection');
    return DdAlert(error.toString(),
        kind: DdAlertKind.bad,
        icon: offline ? DdIconData.offline : DdIconData.info,
        action: onRetry == null
            ? null
            : DdLink('Retry',
                onPressed: onRetry,
                style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AppColors.errorText)));
  }
}

/// Inline buttons side by side with equal widths (`.row` of `.btn`).
class DdButtonRow extends StatelessWidget {
  const DdButtonRow(this.children, {super.key});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Row(children: [
        for (var i = 0; i < children.length; i++) ...[
          if (i > 0) const SizedBox(width: 10),
          Expanded(child: children[i]),
        ]
      ]);
}
