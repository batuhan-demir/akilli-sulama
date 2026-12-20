String formatTl(num value) {
  final rounded = value.round();
  final digits = rounded.abs().toString();
  final buffer = StringBuffer(rounded < 0 ? '-' : '');

  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) {
      buffer.write('.');
    }

    buffer.write(digits[i]);
  }

  return '$buffer TL';
}

String formatPercent(num value) {
  return '%${value.toStringAsFixed(1).replaceAll('.', ',')}';
}

String tariffLabel(String type) {
  switch (type) {
    case 'three':
      return 'EPDK üç zamanlı';
    case 'ptf':
      return "PTF'ye endeksli sözleşme";
    default:
      return 'EPDK tek zamanlı';
  }
}

String habitLabel(String habit) {
  switch (habit) {
    case 'day':
      return "Gündüz, 08:00'den sonra";
    case 'evening':
      return "Akşam, 14:00'ten sonra";
    default:
      return "Gece, 22:00'den sonra";
  }
}
