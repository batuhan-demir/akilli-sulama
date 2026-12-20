"""Headline electricity results recomputed from the raw EPIAS price files."""

from pathlib import Path

import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
NIGHT_HOURS = [22, 23, 0, 1, 2, 3, 4, 5, 6, 7]
PUMP_MW = 0.075


@pytest.fixture(scope="module")
def season_prices() -> pd.Series:
    frames = [pd.read_parquet(path) for path in sorted((ROOT / "data" / "epias" / "mcp").glob("*.parquet"))]
    table = pd.concat(frames)
    prices = table.set_index(pd.to_datetime(table["date"].str[:19]))["price"].sort_index()
    month_day = prices.index.month * 100 + prices.index.day

    return prices[(month_day >= 415) & (month_day <= 930)]


def season_saving(prices: pd.Series, year: int, hours: int) -> tuple[float, float]:
    season = prices[prices.index.year == year]
    night = season[season.index.hour.isin(NIGHT_HOURS)].sum() * PUMP_MW
    smart = season.groupby(season.index.normalize()).apply(lambda day: day.nsmallest(hours).mean()).sum() * PUMP_MW * 10

    return night - smart, 100 * (1 - smart / night)


def test_every_season_day_has_24_unique_hours(season_prices):
    assert not season_prices.index.duplicated().any()
    assert (season_prices.groupby(season_prices.index.normalize()).size() == 24).all()
    assert (season_prices >= 0).all()


@pytest.mark.parametrize(("year", "hours", "expected_pct"), [(2025, 10, 30.5), (2025, 6, 39.1), (2026, 10, 42.0), (2026, 6, 51.1)])
def test_season_saving_matches_reported_figures(season_prices, year, hours, expected_pct):
    _, saving_pct = season_saving(season_prices, year, hours)

    assert saving_pct == pytest.approx(expected_pct, abs=0.05)


def test_2025_saving_in_lira(season_prices):
    saving_tl, _ = season_saving(season_prices, 2025, 10)

    assert saving_tl == pytest.approx(109_840, abs=1)


def test_yearly_output_file_agrees_with_raw_data(season_prices):
    reported = pd.read_csv(ROOT / "cikti" / "elektrik_tasarrufu_yillik.csv", index_col=0)

    for year in reported.index:
        _, saving_pct = season_saving(season_prices, int(year), 10)

        assert reported.loc[year, "tasarruf_%"] == pytest.approx(saving_pct, abs=0.06)
