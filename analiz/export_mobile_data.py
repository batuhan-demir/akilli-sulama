"""Exports the figures the mobile prototype shows, so every number on screen comes from the analyses.

Output: mobil/data.js (a classic script that defines window.APP_DATA) and backend/data/app-data.json.
"""

import json
import sys
from pathlib import Path

import holidays
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]

sys.path.insert(0, str(ROOT / "app"))

import tariff  # noqa: E402
from on_analiz import PTF_DIR, SON_SEZON  # noqa: E402
from su_tasarrufu import hava, sezon, simule  # noqa: E402
from yillik_tahmin import veri  # noqa: E402
from yillik_tahmin_v2 import lgbm  # noqa: E402

OUTPUT = ROOT / "mobil" / "data.js"
API_OUTPUT = ROOT / "backend" / "data" / "app-data.json"
LIVE_FORECAST_DAYS = 7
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


def season_prices(year: int) -> dict[str, list[float]]:
    """Hourly day-ahead market price (PTF, TL/MWh) for every day of the irrigation season."""
    table = pd.concat([pd.read_parquet(path) for path in sorted(PTF_DIR.glob(f"{year}-*.parquet"))])
    prices = table.set_index(pd.to_datetime(table["date"].str[:19]))["price"].sort_index()
    prices = prices[~prices.index.duplicated()]
    season = prices.loc[f"{year}-{SEASON_START}":f"{year}-{SEASON_END} 23:00"]

    return {day.strftime("%Y-%m-%d"): [round(float(value), 2) for value in values]
            for day, values in season.groupby(season.index.normalize())}


def forecast_hour_ranking(year: int) -> dict[str, list[int]]:
    """Hours of each day ordered from cheapest to dearest, as predicted using earlier years only."""
    history = veri()
    train = history[history["yil"] < year]
    test = history[(history["yil"] == year) & history["sezon"]]
    scores = lgbm(train, test, True)
    ranked = pd.DataFrame({"gun": test["gun"], "saat": test["saat"], "skor": scores}).sort_values(["gun", "skor"])

    return {day.strftime("%Y-%m-%d"): [int(hour) for hour in rows["saat"]] for day, rows in ranked.groupby("gun")}


def live_forecast(days: int) -> dict:
    """Cheapest-hour ranking for the days right after the last published price, trained on everything before them."""
    history = veri()
    last_day = history.index.max().normalize()
    hours = pd.date_range(last_day + pd.Timedelta(days=1), periods=days * 24, freq="h")
    public_holidays = holidays.Turkey(years=sorted(set(hours.year)))
    future = pd.DataFrame({
        "gun": hours.normalize(), "yil": hours.year, "ay": hours.month, "saat": hours.hour, "hgun": hours.dayofweek,
        "tatil": [int(hour.date() in public_holidays) for hour in hours],
    }, index=hours)
    scores = lgbm(history, future, True)
    ranked = future.assign(skor=scores).sort_values(["gun", "skor"])

    return {"basedOn": last_day.strftime("%Y-%m-%d"),
            "ranking": {day.strftime("%Y-%m-%d"): [int(hour) for hour in rows["saat"]] for day, rows in ranked.groupby("gun")}}


def forecast_backtest(year: int) -> dict:
    result = pd.read_csv(ROOT / "cikti" / "yillik_tahmin_v2_sonuc.csv").set_index("test_yili").loc[year]

    return {"model": round(float(result["tasarruf_lgbm_dogrusal"]), 1), "lastYearRule": round(float(result["tasarruf_naif"]), 1),
            "knownPrice": round(float(result["tasarruf_kahin"]), 1)}


def previous_season_check() -> dict:
    """Hourly contract vs regulated night tariff in the previous season, for a 75 kW pump running 10 hours."""
    yearly = pd.read_csv(ROOT / "cikti" / "elektrik_tasarrufu_yillik.csv", index_col=0)
    year = tariff.PREVIOUS_SEASON
    season_kwh = 75 * 10 * len(season_prices(year))

    return {"year": year, "marketSmartTl": round(float(yearly.loc[year, "Akıllı (en ucuz 10 saat)"])),
            "regulatedNightTl": round(tariff.previous_season_night_first_tl(season_kwh, 10))}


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
        "prices": season_prices(SON_SEZON),
        "forecastRanking": forecast_hour_ranking(SON_SEZON),
        "forecastBacktest": forecast_backtest(SON_SEZON),
        "previousSeason": previous_season_check(),
        "liveForecast": live_forecast(LIVE_FORECAST_DAYS),
    }

    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(f"window.APP_DATA = {payload};\n", encoding="utf-8")
    API_OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    API_OUTPUT.write_text(payload + "\n", encoding="utf-8")

    irrigation_count = sum(day["irrigate"] for day in soil)
    print(f"{OUTPUT.relative_to(ROOT)}: {len(soil)} gün, {irrigation_count} sulama günü")


if __name__ == "__main__":
    main()
