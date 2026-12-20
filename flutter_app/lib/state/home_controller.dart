import 'package:flutter/foundation.dart';

class HomeController extends ChangeNotifier {
  static const planTab = 0;
  static const seasonTab = 1;

  int tab = planTab;

  // İstenen gün; null ise sunucunun varsayılan günü.
  String? planDate;

  // Plan ekranında o an görünen gün.
  String? shownDate;

  void openTab(int next) {
    tab = next;
    notifyListeners();
  }

  void openDay(String date) {
    planDate = date;
    tab = planTab;
    notifyListeners();
  }
}
