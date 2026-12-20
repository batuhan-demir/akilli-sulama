"""Loaders for the precomputed analysis outputs shown in the dashboard."""

from pathlib import Path

import pandas as pd

OUTPUT_DIR = Path(__file__).resolve().parents[1] / "cikti"

SCENARIO_CALENDAR = "Takvim"
SCENARIO_OVERWATERING = "Takvim +%20"
SCENARIO_SMART = "Akıllı"

# Sezon yağışı bu eşiğin üstündeyse "yağışlı yıl" sayılır (2020-2026 ortancasına yakın bir sınır).
WET_SEASON_MM = 120


def load_water_balance() -> pd.DataFrame:
    """Season totals per hectare for every year and irrigation scenario."""
    return pd.read_csv(OUTPUT_DIR / "su_tasarrufu_detay.csv")


def water_scenario_means(detail: pd.DataFrame) -> pd.DataFrame:
    columns = ["cekilen_m3_ha", "derine_kayip_mm", "stres_gun"]

    return detail.groupby("senaryo")[columns].mean()


def pumped_by_year(detail: pd.DataFrame) -> pd.DataFrame:
    pumped = detail.pivot(index="yil", columns="senaryo", values="cekilen_m3_ha")
    pumped["yagis_mm"] = detail.groupby("yil")["yagis_mm"].first()

    return pumped


def wet_year_saving_pct(pumped: pd.DataFrame) -> float:
    """Average pumped-water reduction of smart vs calendar irrigation in wet seasons."""
    wet = pumped[pumped["yagis_mm"] >= WET_SEASON_MM]

    return float(100 * (1 - wet[SCENARIO_SMART] / wet[SCENARIO_CALENDAR]).mean())


def dry_year_saving_pct(pumped: pd.DataFrame) -> float:
    dry = pumped[pumped["yagis_mm"] < WET_SEASON_MM]

    return float(100 * (1 - dry[SCENARIO_SMART] / dry[SCENARIO_CALENDAR]).mean())


def load_yearly_forecast() -> pd.DataFrame:
    """Backtest of the season-ahead price-profile model, one row per test year."""
    return pd.read_csv(OUTPUT_DIR / "yillik_tahmin_v2_sonuc.csv").set_index("test_yili")


def net_aquifer_draw(detail: pd.DataFrame) -> pd.Series:
    """Mean pumped water minus deep percolation (which returns to the aquifer), m3 per hectare."""
    net = detail["cekilen_m3_ha"] - 10 * detail["derine_kayip_mm"]

    return net.groupby(detail["senaryo"]).mean()
