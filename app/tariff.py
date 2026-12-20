"""Regulated agricultural electricity tariff and season cost comparison.

Rates are TL/kWh, taxes excluded, for low-voltage single-term agricultural subscribers.
"""

from datetime import date

import pandas as pd

SOURCE = ("EPDK Kurul Kararı 14461 · Resmî Gazete 4.4.2026, sayı 33214 · alçak gerilim tek terim, "
          "tarımsal faaliyetler, vergiler hariç")
VALID_FROM = date(2026, 4, 4)

SINGLE_RATE = 2.333838
BAND_RATES = {"Gece": 0.894874, "Gündüz": 2.428304, "Puant": 4.228933}
DISTRIBUTION_RATE = 2.037247

BAND_ORDER = ["Gece", "Gündüz", "Puant"]
BAND_HOURS = {"Gece": 8, "Gündüz": 11, "Puant": 5}

GROUP_REGULATED = "Düzenlenmiş tarife (bugün geçerli)"
GROUP_MARKET = "Saatlik fiyatlı sözleşme (PTF)"

KEY_SINGLE, KEY_HABIT, KEY_NIGHT_FIRST, KEY_POND = "single", "habit", "night_first", "pond"
KEY_MARKET, KEY_MARKET_POND = "market", "market_pond"

# 5 Nisan 2025 - 3 Nisan 2026 tarifesi (EPDK Kurul Kararı 13426). İkincil kaynaktan alındı, Resmî Gazete'den okunmadı.
PREVIOUS_SEASON = 2025
PREVIOUS_BAND_RATES = {"Gece": 0.662611, "Gündüz": 2.025660, "Puant": 3.626219}


def band_of(hour: int) -> str:
    if hour >= 22 or hour < 6:
        return "Gece"

    if hour < 17:
        return "Gündüz"

    return "Puant"


def habit_rate(hours: list[int]) -> float:
    """Average energy rate when the pump runs in the given clock hours."""
    return sum(BAND_RATES[band_of(hour)] for hour in hours) / len(hours)


def cheapest_bands_rate(pump_hours: int) -> float:
    """Average energy rate when the cheapest tariff bands are filled first."""
    remaining = pump_hours
    cost = 0.0

    for band in BAND_ORDER:
        used = min(remaining, BAND_HOURS[band])
        cost += used * BAND_RATES[band]
        remaining -= used

    return cost / pump_hours


def season_comparison(season_kwh: float, pump_hours: int, habit_hours: list[int], habit_label: str,
                      market_smart_tl: float, market_pond_tl: float | None, pond_hours: int | None) -> pd.DataFrame:
    """Season energy cost of the same pumped water under each tariff and schedule, indexed by scenario key."""
    night_first_tl = season_kwh * cheapest_bands_rate(pump_hours)
    habit_tl = season_kwh * habit_rate(habit_hours)
    fits_in_night = pump_hours <= BAND_HOURS["Gece"]

    rows = [(KEY_SINGLE, "Tek zamanlı tarife (saat fark etmez)", GROUP_REGULATED, season_kwh * SINGLE_RATE)]

    if habit_tl - night_first_tl > 1:
        rows.append((KEY_HABIT, f"Üç zamanlı · {habit_label}", GROUP_REGULATED, habit_tl))

    night_first_label = "Üç zamanlı · tamamı gece" if fits_in_night else "Üç zamanlı · önce gece, puanttan kaçın"
    rows.append((KEY_NIGHT_FIRST, night_first_label, GROUP_REGULATED, night_first_tl))

    if not fits_in_night:
        pond_label = f"Üç zamanlı + havuz · tamamı gece ({BAND_HOURS['Gece']} saat)"
        rows.append((KEY_POND, pond_label, GROUP_REGULATED, season_kwh * BAND_RATES["Gece"]))

    rows.append((KEY_MARKET, "Saatlik sözleşme · her gün en ucuz saatler", GROUP_MARKET, market_smart_tl))

    if market_pond_tl is not None:
        rows.append((KEY_MARKET_POND, f"Saatlik sözleşme + havuz ({pond_hours} saat)", GROUP_MARKET, market_pond_tl))

    table = pd.DataFrame(rows, columns=["anahtar", "senaryo", "grup", "enerji_tl"]).set_index("anahtar")
    table["dagitim_tl"] = season_kwh * DISTRIBUTION_RATE
    table["toplam_tl"] = table["enerji_tl"] + table["dagitim_tl"]

    return table


def previous_season_night_first_tl(season_kwh: float, pump_hours: int) -> float:
    """Night-first cost under the tariff that applied during the previous (2025) season."""
    remaining = pump_hours
    cost = 0.0

    for band in BAND_ORDER:
        used = min(remaining, BAND_HOURS[band])
        cost += used * PREVIOUS_BAND_RATES[band]
        remaining -= used

    return season_kwh * cost / pump_hours
