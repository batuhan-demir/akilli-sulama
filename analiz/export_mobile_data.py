"""Exports the figures the mobile prototype shows, so every number on screen comes from the analyses.

Output: mobil/data.js (a classic script that defines window.APP_DATA).
"""

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]

sys.path.insert(0, str(ROOT / "app"))

import tariff  # noqa: E402
from on_analiz import SON_SEZON  # noqa: E402
from su_tasarrufu import hava, sezon, simule  # noqa: E402

OUTPUT = ROOT / "mobil" / "data.js"
SEASON_START, SEASON_END = "04-15", "09-30"


def daily_soil_water(year: int) -> list[dict]:
    """Smart-irrigation soil state for every day of the season."""
    log: list[dict] = []
    simule(sezon(hava(), year), None, log)
    days = pd.DataFrame(log)
    irrigation_days = days.loc[days["net_mm"] > 0, "gun"]

    records = []

    for row in days.itertuples():
        upcoming = irrigation_days[irrigation_days >= row.gun]
        days_to_next = int((upcoming.iloc[0] - row.gun).days) if len(upcoming) else None
        records.append({
            "date": row.gun.strftime("%Y-%m-%d"),
            "irrigate": bool(row.net_mm > 0),
            "irrigationMm": round(float(row.net_mm), 1),
            "deficitMm": round(float(row.eksik_mm), 1),
            "thresholdMm": round(float(row.esik_mm), 1),
            "capacityMm": round(float(row.kapasite_mm), 1),
            "rainMm": round(float(row.yagis_mm), 1),
            "daysToNext": days_to_next,
        })

    return records


def main() -> None:
    soil = daily_soil_water(SON_SEZON)
    data = {
        "season": SON_SEZON,
        "seasonDays": len(soil),
        "tariff": {
            "source": tariff.SOURCE,
            "single": tariff.SINGLE_RATE,
            "night": tariff.BAND_RATES["Gece"],
            "day": tariff.BAND_RATES["Gündüz"],
            "peak": tariff.BAND_RATES["Puant"],
            "distribution": tariff.DISTRIBUTION_RATE,
        },
        "soil": soil,
        "soilModel": "FAO-56 toprak su dengesi · Konya, şeker pancarı · model tahmini",
    }

    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text("window.APP_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
                      encoding="utf-8")

    irrigation_count = sum(day["irrigate"] for day in soil)
    print(f"{OUTPUT.relative_to(ROOT)}: {len(soil)} gün, {irrigation_count} sulama günü")


if __name__ == "__main__":
    main()
