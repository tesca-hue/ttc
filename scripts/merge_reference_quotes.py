#!/usr/bin/env python3
"""Merge the companiesmarketcap reference observations (fetched 19 Dec 2026
via the web reader) into the equity quote seeds. Prices are USD on that
source; SGX rows are restated into SGD at the observed USD/SGD reference
rate so the whole SGX column is one currency. Real, dated observations —
used only as the labelled REFERENCE layer."""
import json
import os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED = os.path.join(BASE, "data", "_seed")
OBSERVED = "2026-12-19T00:45:00Z"
FX_SGD = 1.301914  # observed USD/SGD reference rate (ExchangeRate-API, 18 Dec 2026)

# symbol -> (price USD, today change %)  — companiesmarketcap.com, 19 Dec 2026
US_PRICES = {
    "AAPL": (338.11, 2.85), "GOOGL": (277.30, 0.73), "MSFT": (450.30, 2.53),
    "NVDA": (138.13, 0.26), "AMZN": (266.05, 2.55), "AVGO": (391.39, 0.60),
    "META": (712.59, 1.25), "TSLA": (391.20, 4.04), "BRK-B": (577.00, 1.83),
    "LLY": (1315.00, 0.75), "WMT": (122.49, 1.97), "MU": (787.57, 8.40),
    "AMD": (508.66, 0.29), "JPM": (306.08, 1.72), "V": (431.34, 1.82),
    "XOM": (154.04, 2.60), "JNJ": (254.95, 0.80), "MA": (660.54, 2.29),
    "CSCO": (131.93, 5.36), "ABBV": (287.60, 0.96), "PLTR": (205.02, 5.25),
    "COST": (1041.00, 2.13), "PG": (175.05, 1.83), "PANW": (494.12, 6.04),
    "KO": (94.16, 1.48), "CVX": (200.25, 1.78), "ORCL": (120.97, 0.80),
    "GE": (337.48, 1.70), "MRK": (137.72, 0.12), "HD": (334.08, 1.20),
    "BAC": (46.87, 1.65), "UNH": (350.84, 0.48), "INTC": (57.65, 1.60),
    "ANET": (225.60, 2.70), "PM": (182.78, 2.16), "RTX": (202.39, 2.95),
    "TXN": (294.70, 1.31), "TMO": (720.37, 1.17), "CRWD": (258.58, 7.25),
    "IBM": (281.66, 4.00), "MS": (169.75, 1.16), "CAT": (574.84, 0.91),
    "AMGN": (477.81, 1.24), "NFLX": (62.14, 2.75), "AMAT": (320.28, 1.93),
    "LRCX": (194.27, 2.69), "GS": (826.48, 1.47), "WFC": (78.84, 2.46),
    "DIS": (129.52, 2.49), "DELL": (352.08, 0.66),
}

# yahoo .SI symbol -> (price USD, today change %)  — companiesmarketcap.com, 19 Dec 2026
SGX_PRICES = {
    "D05.SI": (45.51, 0.44), "O39.SI": (18.68, 0.66), "Z74.SI": (3.22, 0.72),
    "U11.SI": (25.72, 0.78), "S63.SI": (6.88, 0.56), "S68.SI": (15.39, 0.86),
    "C6L.SI": (5.17, 1.75), "F34.SI": (2.17, 0.00), "C38U.SI": (1.69, 0.46),
    "9CI.SI": (1.68, 1.86), "A17U.SI": (1.63, 1.92), "BN4.SI": (6.52, 1.67),
    "C07.SI": (19.30, 0.68), "U96.SI": (4.87, 2.42), "G13.SI": (0.41, 3.88),
    "N2IU.SI": (0.86, 2.75), "U14.SI": (5.29, 1.17), "C09.SI": (4.70, 2.17),
    "S58.SI": (2.71, 0.00), "M44U.SI": (0.76, 1.02), "ME8U.SI": (1.25, 1.24),
    "5E2.SI": (1.01, 1.55), "V03.SI": (10.91, 1.28), "K71U.SI": (0.62, 1.26),
    "T82U.SI": (0.95, 1.64), "CJLU.SI": (0.71, 1.10), "U06.SI": (1.86, 1.22),
    "HMN.SI": (0.63, 1.24), "S59.SI": (2.11, 0.73), "OV8.SI": (1.57, 0.00),
    "BUOU.SI": (0.59, 1.97), "E5H.SI": (0.18, 4.17), "VC2.SI": (0.59, 0.65),
    "H02.SI": (9.36, 1.67), "H15.SI": (3.84, 0.20), "C52.SI": (0.92, 3.45),
    "NS8U.SI": (0.21, 4.55), "AIY.SI": (5.43, 0.43), "P15.SI": (0.36, 0.00),
    "AP4.SI": (0.55, 2.04), "Z25.SI": (0.29, 1.32), "S08.SI": (0.21, 1.89),
}


def quote(price_usd, chg_pct, convert_sgd=False):
    price = price_usd * FX_SGD if convert_sgd else price_usd
    prev = price / (1.0 + chg_pct / 100.0) if chg_pct else price
    return {
        "price": round(price, 4),
        "previous_close": round(prev, 4),
        "open": None, "high": None, "low": None,
        "volume": None,
        "market_cap": None,  # reference caps come from the universe table
        "fifty_two_week_high": None, "fifty_two_week_low": None,
        "market_state": None,
        "_observed_at": OBSERVED,
        "_source": "companiesmarketcap.com (delayed, observed 19 Dec 2026)",
    }


def merge(group, prices, convert_sgd):
    path = os.path.join(SEED, f"quotes_{group}.json")
    data = {}
    try:
        with open(path) as f:
            data = json.load(f)
    except Exception:
        pass
    added = 0
    for sym, (p, chg) in prices.items():
        if sym not in data and p:
            data[sym] = quote(p, chg, convert_sgd)
            added += 1
    with open(path, "w") as f:
        json.dump(data, f)
    print(f"{group}: merged {added} reference quotes (total {len(data)})")


merge("us", US_PRICES, convert_sgd=False)
merge("sgx", SGX_PRICES, convert_sgd=True)
