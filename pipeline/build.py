"""
Processa os dados brutos (fetch.py) e gera os arquivos do site em site/data/.

Saídas
- indices.json : séries mensais dos índices (valor e anomalia padronizada), previsões, plumas NMME,
                 GEFS de 15 dias e Niño semanal
- fields.json  : grades, máscaras de oceano, meses e escalas dos campos
- sst4.b64.txt : arquivo de anomalias mensais de TSM (ERSST v5, grade 4°, 1950-presente)
- sst2.b64.txt : últimos 24 meses de anomalia de TSM na grade 2°
- hov.b64.txt  : faixa equatorial 5S-5N na grade 2°, todos os meses (Hovmöller)
- nmme.b64.txt : anomalias previstas pelo NMME (TSM, chuva, T2m, z200) na grade 2°
- c3s.b64.txt  : anomalias previstas pelos modelos europeus do Copernicus C3S (TSM, chuva, T2m) na grade 2°
- prec.b64.txt : anomalias de chuva observada sobre continentes (PREC/L 2.5°)
- land.json    : contorno dos continentes (Natural Earth 110m, simplificado)
Os campos são inteiros de 8 bits (valor = inteiro × passo; -128 = sem dado) codificados em base64.

Todas as anomalias usam a climatologia 1991-2020.

Uso:
    python pipeline/build.py --cache cache --out site/data
"""
import argparse
import base64
import datetime as dt
import json
import math
import pathlib
import re

import netCDF4 as nc
import numpy as np
import pandas as pd

B0, B1 = 1991, 2020
FIRST_YEAR = 1950
Q = 0.05  # passo de quantização (°C ou mm/dia) dos campos int8

# -------------------------------------------------------------------------- catálogo
# id: (nome, categoria, unidade, descrição, fonte)
CAT = {
    "n34": ("Niño 3.4", "ENOS", "°C", "TSM no Pacífico equatorial central (5N-5S, 170W-120W). Índice-chave do ENOS.", "ERSST v5"),
    "oni": ("ONI", "ENOS", "°C", "Média móvel de 3 meses do Niño 3.4, centrada no mês (critério oficial NOAA, ±0,5).", "NOAA CPC"),
    "n12": ("Niño 1+2", "ENOS", "°C", "TSM costeira de Peru e Equador (0-10S, 90W-80W). El Niño costeiro.", "ERSST v5"),
    "n3": ("Niño 3", "ENOS", "°C", "Pacífico equatorial leste (5N-5S, 150W-90W).", "ERSST v5"),
    "n4": ("Niño 4", "ENOS", "°C", "Pacífico equatorial oeste-central (5N-5S, 160E-150W). El Niño central (Modoki).", "ERSST v5"),
    "tni": ("TNI", "ENOS", "σ", "Trans-Niño: Niño 1+2 padronizado − Niño 4 padronizado. Positivo = El Niño de leste; negativo = central.", "calculado"),
    "soi": ("SOI", "ENOS", "σ", "Índice de Oscilação Sul padronizado (Taiti − Darwin). Negativo = El Niño.", "NOAA CPC"),
    "mei": ("MEI v2", "ENOS", "σ", "Índice multivariado do ENOS (bimestral, atribuído ao 2º mês).", "NOAA PSL"),
    "hc": ("Conteúdo de calor", "ENOS", "°C", "Anomalia média da temperatura nos 300 m superiores do Pacífico equatorial (180-100W, GODAS). Antecede o Niño 3.4 em alguns meses.", "NOAA CPC"),
    "pdo": ("PDO", "Pacífico", "σ", "Oscilação Decadal do Pacífico.", "NOAA NCEI"),
    "tna": ("TNA", "Atlântico", "°C", "Atlântico Norte tropical (5.5N-23.5N, 57.5W-15W).", "ERSST v5"),
    "tsa": ("TSA", "Atlântico", "°C", "Atlântico Sul tropical (0-20S, 30W-10E).", "ERSST v5"),
    "atldip": ("Dipolo do Atlântico", "Atlântico", "°C", "TNA − TSA. Positivo desloca a ZCIT para o norte (seca no Norte/Nordeste do Brasil).", "calculado"),
    "atl3": ("Atlântico 3", "Atlântico", "°C", "Atlântico equatorial (3N-3S, 20W-0). 'Niño do Atlântico'.", "ERSST v5"),
    "saodi": ("SAODI", "Atlântico", "°C", "Dipolo do Atlântico Sul (Nnamchi et al., 2011): 0-15S/20W-10E − 25-40S/40W-10W.", "ERSST v5"),
    "swatl": ("Atlântico Sudoeste", "Atlântico", "°C", "Costa Sul/Sudeste do Brasil (20-35S, 50W-35W). Modula a ZCAS e frentes.", "ERSST v5"),
    "sasdi": ("SASDI", "Atlântico", "°C", "Dipolo Subtropical do Atlântico Sul (Morioka et al., 2011).", "UNIFEI"),
    "itsmrg2": ("TSM RG2", "Atlântico", "°C", "TSM na região ciclogenética entre Uruguai e Sul do Brasil.", "UNIFEI"),
    "itsmrg2_rg3": ("TSM RG2+RG3", "Atlântico", "°C", "TSM entre o sul da Argentina e o Sul do Brasil.", "UNIFEI"),
    "iasas": ("IASAS", "Atlântico", "Pa", "Intensidade do Anticiclone Subtropical do Atlântico Sul (ERA5).", "UNIFEI"),
    "amo": ("AMO", "Atlântico", "°C", "Atlântico Norte (0-60N, 80W-0) menos a TSM global 60S-60N (Trenberth & Shea, 2006).", "ERSST v5"),
    "dmi": ("IOD (DMI)", "Índico", "°C", "Dipolo do Índico: 10S-10N/50E-70E − 10S-0/90E-110E.", "ERSST v5"),
    "siod": ("SIOD", "Índico", "°C", "Dipolo Subtropical do Índico (Behera & Yamagata, 2001).", "ERSST v5"),
    "gsst": ("TSM global", "Global", "°C", "TSM média entre 60S e 60N.", "ERSST v5"),
    "aao": ("AAO / SAM", "Atmosfera HS", "σ", "Modo Anular Sul. Negativo favorece frentes e chuva no sul da América do Sul.", "NOAA CPC"),
    "ao": ("AO", "Atmosfera HN", "σ", "Oscilação Ártica.", "NOAA CPC"),
    "nao": ("NAO", "Atmosfera HN", "σ", "Oscilação do Atlântico Norte.", "NOAA CPC"),
    "pna": ("PNA", "Atmosfera HN", "σ", "Padrão Pacífico-América do Norte.", "NOAA CPC"),
    "wp": ("WP", "Atmosfera HN", "σ", "Padrão do Pacífico Oeste.", "NOAA CPC"),
    "epnp": ("EP-NP", "Atmosfera HN", "σ", "Padrão Pacífico Leste-Norte (não definido em dez-jan).", "NOAA CPC"),
    "ea": ("EA", "Atmosfera HN", "σ", "Padrão do Atlântico Leste.", "NOAA CPC"),
    "eawr": ("EA/WR", "Atmosfera HN", "σ", "Atlântico Leste/Rússia Ocidental.", "NOAA CPC"),
    "sca": ("SCA", "Atmosfera HN", "σ", "Padrão da Escandinávia.", "NOAA CPC"),
    "pol": ("POL", "Atmosfera HN", "σ", "Padrão Polar/Eurásia.", "NOAA CPC"),
    "qbo": ("QBO 30 hPa", "Estratosfera", "m/s", "Vento zonal equatorial em 30 hPa. Positivo = fase de oeste.", "NOAA CPC"),
}

# caixas de TSM: lista de (peso, lat_sul, lat_norte, lon_oeste, lon_leste) com longitude 0-360
BOX = {
    "n34": [(1, -5, 5, 190, 240)],
    "n12": [(1, -10, 0, 270, 280)],
    "n3": [(1, -5, 5, 210, 270)],
    "n4": [(1, -5, 5, 160, 210)],
    "tna": [(1, 5.5, 23.5, 302.5, 345)],
    "tsa": [(1, -20, 0, 330, 370)],
    "atl3": [(1, -3, 3, 340, 360)],
    "saodi": [(1, -15, 0, 340, 370), (-1, -40, -25, 320, 350)],
    "swatl": [(1, -35, -20, 310, 325)],
    "dmi": [(1, -10, 10, 50, 70), (-1, -10, 0, 90, 110)],
    "siod": [(1, -37, -27, 55, 65), (-1, -28, -18, 90, 100)],
    "gsst": [(1, -60, 60, 0, 360)],
    "_natl": [(1, 0, 60, 280, 360)],
}
# caixas desenhadas no mapa do site (id -> lista de retângulos)
MAPBOX = {k: [[b[1], b[2], b[3], b[4]] for b in v] for k, v in BOX.items() if not k.startswith("_") and k != "gsst"}


def ym(y, m):
    return y * 12 + m - 1


def ym_str(k):
    return f"{k // 12}-{k % 12 + 1:02d}"


def rnd(x, d=3):
    if x is None:
        return None
    x = float(x)
    if math.isnan(x) or math.isinf(x):
        return None
    return round(x, d)


def pack(s, k0, k1, d=3):
    return [rnd(s.get(k), d) for k in range(k0, k1 + 1)]


# -------------------------------------------------------------------------- leitura de índices

def read_table12(path, missing=-90, year_re=r"^\s*(\d{4})\s+(.*)$", last_block=False):
    """Tabelas 'ano + 12 meses'. Com last_block=True vale a última ocorrência de cada ano."""
    out = {}
    for line in pathlib.Path(path).read_text(errors="ignore").splitlines():
        m = re.match(year_re, line)
        if not m:
            continue
        y = int(m.group(1))
        vals = re.findall(r"-?\d+\.\d+", m.group(2))
        if len(vals) < 12:
            continue
        for i, v in enumerate(vals[:12]):
            v = float(v)
            if v > missing and abs(v) < 99:  # 99.99, -99.9 e -999 marcam falta de dado
                out[ym(y, i + 1)] = v
            elif last_block:
                out.pop(ym(y, i + 1), None)
    return out


def read_cpc3(path):
    out = {}
    for line in pathlib.Path(path).read_text().splitlines():
        p = line.split()
        if len(p) == 3 and p[0].isdigit():
            v = float(p[2])
            if abs(v) < 90:
                out[ym(int(p[0]), int(p[1]))] = v
    return out


def read_tele(path):
    cols = {"ea": 3, "wp": 4, "epnp": 5, "eawr": 7, "sca": 8, "pol": 10}
    out = {k: {} for k in cols}
    for line in pathlib.Path(path).read_text().splitlines():
        p = line.split()
        if len(p) < 3 or not p[0].isdigit() or len(p[0]) != 4:
            continue
        vals = re.findall(r"-?\d+\.\d+", line[7:])
        if len(vals) < 10:
            continue
        y, m = int(p[0]), int(p[1])
        for k, c in cols.items():
            v = float(vals[c - 2])
            if v > -99:
                out[k][ym(y, m)] = v
    return out


def read_qbo(path):
    """Primeiro bloco (vento original em m/s)."""
    txt = pathlib.Path(path).read_text().split("ANOMALY")[0]
    tmp = pathlib.Path(path).with_suffix(".orig.tmp")
    tmp.write_text(txt)
    out = read_table12(tmp, missing=-900)
    tmp.unlink()
    return out


def read_oni(path):
    seas = ["DJF", "JFM", "FMA", "MAM", "AMJ", "MJJ", "JJA", "JAS", "ASO", "SON", "OND", "NDJ"]
    out = {}
    for line in pathlib.Path(path).read_text().splitlines():
        p = line.split()
        if len(p) >= 4 and p[0] in seas:
            out[ym(int(p[1]), seas.index(p[0]) + 1)] = float(p[3])
    return out


def read_mei(path):
    out = {}
    for line in pathlib.Path(path).read_text().splitlines():
        p = line.split()
        if len(p) == 13 and p[0].isdigit():
            for i, v in enumerate(p[1:]):
                v = float(v)
                if v > -900:
                    out[ym(int(p[0]), i + 1)] = v  # DJ -> jan, JF -> fev, ...
    return out


def read_unifei(path):
    out = {}
    try:
        data = json.loads(pathlib.Path(path).read_text())
    except Exception:
        return out
    epoch = dt.datetime(1970, 1, 1)
    for t, v in data:
        if v is None or abs(float(v)) > 900:
            continue
        x = epoch + dt.timedelta(milliseconds=t, hours=12)
        out[ym(x.year, x.month)] = float(v)
    return out


def read_heat(path):
    out = {}
    for line in pathlib.Path(path).read_text().splitlines():
        p = line.split()
        if len(p) == 5 and p[0].isdigit():
            out[ym(int(p[0]), int(p[1]))] = float(p[4])  # 180W-100W
    return out


def read_romi(path, days=120):
    rows = []
    for line in pathlib.Path(path).read_text().splitlines():
        p = line.split()
        if len(p) >= 7 and p[0].isdigit():
            pc1, pc2, amp = float(p[4]), float(p[5]), float(p[6])
            if abs(amp) < 90:
                rows.append((f"{int(p[0])}-{int(p[1]):02d}-{int(p[2]):02d}", pc1, pc2, amp))
    rows = rows[-days:]
    # diagrama de fase no padrão RMM (Kiladis et al., 2014): x = PC2, y = -PC1
    return {"dates": [r[0] for r in rows], "x": [round(r[2], 3) for r in rows],
            "y": [round(-r[1], 3) for r in rows], "amp": [round(r[3], 3) for r in rows]}


def read_weekly(path):
    rows = []
    for line in pathlib.Path(path).read_text().splitlines():
        m = re.match(r"^\s*(\d{2}[A-Z]{3}\d{4})\s+(.*)$", line)
        if not m:
            continue
        nums = re.findall(r"-?\d+\.\d", m.group(2))
        if len(nums) >= 8:
            d = dt.datetime.strptime(m.group(1), "%d%b%Y").date()
            rows.append((d.isoformat(), [float(nums[i]) for i in (1, 3, 5, 7)]))
    return rows


# -------------------------------------------------------------------------- campos

def load_ersst(path):
    ds = nc.Dataset(path)
    t = ds.variables["time"]
    dates = nc.num2date(t[:], t.units)
    keep = np.array([d.year >= FIRST_YEAR for d in dates])
    months = [ym(d.year, d.month) for d, k in zip(dates, keep) if k]
    lat = np.array(ds.variables["lat"][:], dtype=float)
    lon = np.array(ds.variables["lon"][:], dtype=float)
    sst = np.ma.filled(ds.variables["sst"][np.where(keep)[0], :, :].astype(float), np.nan)
    if lat[0] < lat[-1]:  # garantir norte -> sul
        lat = lat[::-1]
        sst = sst[:, ::-1, :]
    return months, lat, lon, sst


def anomalies(months, sst):
    anom = np.full_like(sst, np.nan)
    clim = np.zeros((12,) + sst.shape[1:])
    for m in range(12):
        idx = [i for i, k in enumerate(months) if k % 12 == m]
        base = [i for i in idx if B0 <= months[i] // 12 <= B1]
        with np.errstate(all="ignore"):
            clim[m] = np.nanmean(sst[base], axis=0)
        anom[idx] = sst[idx] - clim[m]
    return anom, clim


def box_series(anom, lat, lon, boxes, ocean=None):
    """Média ponderada por cos(lat) da anomalia em uma ou mais caixas (diferença se peso -1)."""
    lon360 = np.mod(lon, 360)
    total = 0
    for w, la0, la1, lo0, lo1 in boxes:
        la = (lat >= la0) & (lat <= la1)
        if lo1 <= 360:
            lo = (lon360 >= lo0) & (lon360 <= lo1)
        else:
            lo = (lon360 >= lo0) | (lon360 <= lo1 - 360)
        sub = anom[:, la][:, :, lo]
        wt = np.cos(np.deg2rad(lat[la]))[None, :, None] * np.ones(sub.shape)
        if ocean is not None:
            wt = wt * ocean[la][:, lo][None]
        valid = ~np.isnan(sub)
        wt = np.where(valid, wt, 0)
        with np.errstate(all="ignore"):
            s = np.nansum(np.where(valid, sub, 0) * wt, axis=(1, 2)) / wt.sum(axis=(1, 2))
        total = total + w * s
    return total


def standardize(series):
    z, st = {}, {}
    for m in range(12):
        ks = [k for k in series if k % 12 == m]
        base = [series[k] for k in ks if B0 <= k // 12 <= B1]
        if len(base) < 15:
            base = [series[k] for k in ks]
        if len(base) < 5:
            continue
        mu, sd = float(np.mean(base)), float(np.std(base, ddof=1)) or 1.0
        st[m] = (mu, sd)
        for k in ks:
            z[k] = (series[k] - mu) / sd
    return z, st


def q8(a, scale):
    q = np.round(np.asarray(a, dtype=float) / scale)
    q = np.clip(q, -127, 127)
    q[np.isnan(a)] = -128
    return q.astype(np.int8)


def save_i8(arr, path):
    """Campos int8 gravados em base64 (texto): servem em qualquer hospedagem estática."""
    pathlib.Path(path).write_text(base64.b64encode(np.ascontiguousarray(arr, dtype=np.int8).tobytes()).decode("ascii"))


def nmme_read(path, scale=1.0):
    ds = nc.Dataset(path)
    t = ds.variables["target"][:]
    fld = np.ma.filled(ds.variables["fcst"][:].astype(float), np.nan) * scale
    keep = [i for i in range(fld.shape[0]) if np.nanmax(np.abs(np.nan_to_num(fld[i]))) > 1e-9]
    lat = np.array(ds.variables["lat"][:], dtype=float)
    lon = np.array(ds.variables["lon"][:], dtype=float)
    if lat[0] < lat[-1]:
        lat, fld = lat[::-1], fld[:, ::-1, :]
    return [ym(1960, 1) + int(round(t[i])) for i in keep], lat, lon, fld[keep]


C3S_NAMES = {"ecmwf": "ECMWF", "ukmo": "Met Office", "meteo_france": "Météo-France", "dwd": "DWD", "cmcc": "CMCC"}


def c3s_read(path, k_init):
    """Lê um netCDF do C3S (média do conjunto, anomalia mensal por prazo).
    Devolve meses-alvo, lat (decrescente), lon (0-360 crescente) e campo [prazo, lat, lon]."""
    ds = nc.Dataset(path)
    cand = [v for n, v in ds.variables.items() if v.ndim >= 3 and n not in ds.dimensions]
    var = max(cand, key=lambda v: v.ndim)
    dims = list(var.dimensions)
    latn = next(d for d in dims if d.lower().startswith("lat"))
    lonn = next(d for d in dims if d.lower().startswith("lon"))
    other = [d for d in dims if d not in (latn, lonn)]
    a = np.ma.filled(var[:].astype(float), np.nan)
    a = np.transpose(a, [dims.index(d) for d in other] + [dims.index(latn), dims.index(lonn)])
    a = a.reshape(-1, a.shape[-2], a.shape[-1])
    leads = list(range(1, a.shape[0] + 1))
    lead_dim = next((d for d in other if len(ds.dimensions[d]) == a.shape[0]), None)
    if lead_dim in ds.variables:
        lv = np.array(ds.variables[lead_dim][:]).ravel()
        if len(lv) == a.shape[0] and np.all((lv >= 1) & (lv <= 12)):
            leads = [int(x) for x in lv]
    units = getattr(var, "units", "")
    if units.replace(" ", "") in ("ms**-1", "m/s", "ms-1"):
        a = a * 86400000.0  # taxa de chuva em m/s -> mm/dia
    lat = np.array(ds.variables[latn][:], dtype=float)
    lon = np.mod(np.array(ds.variables[lonn][:], dtype=float), 360)
    if lat[0] < lat[-1]:
        lat, a = lat[::-1], a[:, ::-1, :]
    o = np.argsort(lon)
    lon, a = lon[o], a[:, :, o]
    print(f"  C3S {path.name}: var {var.name} {dims} -> {a.shape}, unidade {units or '?'}, prazos {leads}")
    return [k_init + L - 1 for L in leads], lat, lon, a


def sst_box_indices(fld, glat, glon, tg, s12, s4):
    r = {k: box_series(fld, glat, glon, boxes) for k, boxes in BOX.items()}
    r["amo"] = r["_natl"] - r["gsst"]
    r["atldip"] = r["tna"] - r["tsa"]
    r["tni"] = np.array([(r["n12"][i] - s12[t % 12][0]) / s12[t % 12][1] - (r["n4"][i] - s4[t % 12][0]) / s4[t % 12][1]
                         for i, t in enumerate(tg)])
    return {k: {t: float(v[i]) for i, t in enumerate(tg) if np.isfinite(v[i])} for k, v in r.items() if not k.startswith("_")}


# -------------------------------------------------------------------------- GEFS

def read_gefs(path):
    df = pd.read_csv(path)
    col = [c for c in df.columns if c.endswith("_index")][0]
    df["time"] = pd.to_datetime(df["time"])
    df["valid_time"] = pd.to_datetime(df["valid_time"])
    obs = df[df["lead"] == 0].groupby("time")[col].mean().sort_index()
    init = df["time"].max()
    piv = df[(df["time"] == init) & (df["lead"] > 0)].pivot_table(index="valid_time", columns="member", values=col)
    cy, cm = init.year, init.month
    dobs = obs[(obs.index.year == cy) & (obs.index.month == cm)]
    est = []
    for mbr in piv.columns:
        f = piv[mbr]
        f = f[(f.index.year == cy) & (f.index.month == cm) & (f.index > init)]
        est.append(pd.concat([dobs, f]).mean())
    last = obs.iloc[-45:]
    return {
        "init": init.strftime("%Y-%m-%d"),
        "obs_dates": [d.strftime("%Y-%m-%d") for d in last.index], "obs": [rnd(v, 2) for v in last.values],
        "fc_dates": [d.strftime("%Y-%m-%d") for d in piv.index],
        "fc_mean": [rnd(v, 2) for v in piv.mean(axis=1)],
        "fc_p10": [rnd(v, 2) for v in piv.quantile(0.1, axis=1)],
        "fc_p90": [rnd(v, 2) for v in piv.quantile(0.9, axis=1)],
        "month": f"{cy}-{cm:02d}", "month_est": rnd(np.mean(est), 2), "month_sd": rnd(np.std(est, ddof=1), 2),
        "days_obs": int(len(dobs)),
    }


# -------------------------------------------------------------------------- contorno

def land_rings(path, tol=0.35):
    gj = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    rings = []
    for f in gj["features"]:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            for ring in poly[:1]:  # só o contorno externo
                out = [ring[0]]
                for p in ring[1:]:
                    if abs(p[0] - out[-1][0]) + abs(p[1] - out[-1][1]) >= tol:
                        out.append(p)
                if len(out) >= 4:
                    rings.append([v for p in out for v in (round(p[0], 1), round(p[1], 1))])
    return rings


# -------------------------------------------------------------------------- principal

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="cache")
    ap.add_argument("--out", default="site/data")
    a = ap.parse_args()
    C = pathlib.Path(a.cache)
    O = pathlib.Path(a.out)
    O.mkdir(parents=True, exist_ok=True)
    status = {}

    # ---- ERSST
    months, lat, lon, sst = load_ersst(C / "ersst.sst.mnmean.nc")
    anom, _ = anomalies(months, sst)
    valid_frac = np.mean(~np.isnan(anom), axis=0)
    ocean2 = (valid_frac > 0.95) & ~np.isnan(anom[-1])
    k_last = months[-1]
    status["ERSST v5"] = ym_str(k_last)

    obs = {}
    for k, boxes in BOX.items():
        s = box_series(anom, lat, lon, boxes)
        obs[k] = {months[i]: float(v) for i, v in enumerate(s) if not np.isnan(v)}
    obs["amo"] = {k: obs["_natl"][k] - obs["gsst"][k] for k in obs["_natl"] if k in obs["gsst"]}
    del obs["_natl"]
    obs["tna"] = obs["tna"]
    obs["atldip"] = {k: obs["tna"][k] - obs["tsa"][k] for k in obs["tna"] if k in obs["tsa"]}
    z12, s12 = standardize(obs["n12"])
    z4, s4 = standardize(obs["n4"])
    obs["tni"] = {k: z12[k] - z4[k] for k in z12 if k in z4}

    # ---- demais índices
    def safe(name, fn, *args):
        try:
            r = fn(*args)
            if r and name in CAT:
                status[CAT[name][0]] = ym_str(max(r))
            return r
        except Exception as e:  # fonte com problema não derruba o build
            print(f"  aviso: {name}: {e}")
            return {}

    obs["oni"] = safe("oni", read_oni, C / "cpc.oni.txt")
    obs["soi"] = safe("soi", read_table12, C / "cpc.soi.txt", -90, r"^\s*(\d{4})(.*)$", True)
    obs["mei"] = safe("mei", read_mei, C / "psl.meiv2.txt")
    obs["pdo"] = safe("pdo", read_table12, C / "ncei.pdo.txt", -90)
    for k in ["ao", "aao", "nao", "pna"]:
        obs[k] = safe(k, read_cpc3, C / f"cpc.{k}.txt")
    tele = safe("tele", read_tele, C / "cpc.tele_index.nh") or {}
    for k in ["wp", "epnp", "ea", "eawr", "sca", "pol"]:
        obs[k] = tele.get(k, {})
    if tele.get("wp"):
        status["Padrões CPC (WP, EA...)"] = ym_str(max(tele["wp"]))
    obs["qbo"] = safe("qbo", read_qbo, C / "cpc.qbo.u30.txt")
    obs["hc"] = safe("hc", read_heat, C / "cpc.heat_content.txt")
    for k in ["iasas", "itsmrg2", "itsmrg2_rg3", "sasdi"]:
        obs[k] = safe(k, read_unifei, C / f"unifei.{k}.json")
    obs = {k: v for k, v in obs.items() if v}
    weekly = read_weekly(C / "cpc.wksst.txt")[-16:] if (C / "cpc.wksst.txt").exists() else []

    stats = {k: standardize(v)[1] for k, v in obs.items()}

    # ---- NMME
    init = (C / "nmme" / "INIT").read_text().strip()
    tg, nlat, nlon, nsst = nmme_read(C / "nmme" / f"NMME.tmpsfc.{init}.nc")
    status["NMME"] = f"{init[:4]}-{init[4:]}"
    # máscara de oceano do ERSST levada para a grade de 1° do NMME (vizinho mais próximo)
    li = np.clip(np.round((lat[0] - nlat) / 2).astype(int), 0, len(lat) - 1)
    lj = np.mod(np.round(nlon / 2).astype(int), len(lon))
    ocean1 = ocean2[li][:, lj].astype(float)
    nsst_o = np.where(ocean1[None] > 0, nsst, np.nan)

    def nmme_boxes(fld):
        r = {}
        for k, boxes in BOX.items():
            r[k] = box_series(fld, nlat, nlon, boxes)
        r["amo"] = r["_natl"] - r["gsst"]
        r["atldip"] = r["tna"] - r["tsa"]
        r["tni"] = np.array([(r["n12"][i] - s12[t % 12][0]) / s12[t % 12][1] - (r["n4"][i] - s4[t % 12][0]) / s4[t % 12][1]
                             for i, t in enumerate(tg)])
        return {k: {t: float(v[i]) for i, t in enumerate(tg)} for k, v in r.items() if not k.startswith("_")}

    nm_mean = nmme_boxes(nsst_o)
    members = {}
    for mdl in ["CFSv2", "CanESM5", "GEM5.2_NEMO", "NCAR_CCSM4", "NCAR_CESM1"]:
        f = C / "nmme" / f"{mdl}.tmpsfc.{init}.nc"
        if f.exists():
            t2, _, _, fm = nmme_read(f)
            fm = np.where(ocean1[None] > 0, fm, np.nan)
            n = min(len(t2), len(tg))
            tg_save = tg
            r = {}
            for k, boxes in BOX.items():
                r[k] = box_series(fm[:n], nlat, nlon, boxes)
            r["amo"] = r["_natl"] - r["gsst"]
            r["atldip"] = r["tna"] - r["tsa"]
            members[mdl] = {k: {tg_save[i]: float(v[i]) for i in range(n)} for k, v in r.items() if not k.startswith("_")}
    t0, t1 = tg[0], tg[-1]

    # ---- previsões por índice
    fc = {}
    for k in nm_mean:
        if k not in obs:
            continue
        lo = max(obs[k]) + 1
        vals = {t: v for t, v in nm_mean[k].items() if t >= lo}
        mem = {m: [rnd(members[m][k].get(t), 3) for t in range(t0, t1 + 1)] for m in members if k in members[m]}
        sd = {}
        for t in vals:
            xs = [members[m][k][t] for m in members if k in members[m] and t in members[m][k]]
            sd[t] = float(np.std(xs, ddof=1)) if len(xs) > 2 else None
        fc[k] = {"vals": vals, "meth": {t: "NMME" for t in vals}, "sd": sd, "members": mem}

    n34_path = dict(obs["n34"])
    n34_path.update(nm_mean["n34"])
    if "oni" in obs:
        lo = max(obs["oni"])
        bias = obs["oni"][lo] - np.mean([n34_path[lo + d] for d in (-1, 0, 1)])
        vals = {t: float(np.mean([n34_path[t + d] for d in (-1, 0, 1)]) + bias)
                for t in range(lo + 1, t1) if all((t + d) in n34_path for d in (-1, 0, 1))}
        fc["oni"] = {"vals": vals, "meth": {t: "NMME (média 3 meses)" for t in vals}, "sd": {t: fc["n34"]["sd"].get(t) for t in vals}}

    gefs = {}
    for k in ["ao", "aao", "nao", "pna"]:
        f = C / f"gefs.{k}.csv"
        if f.exists():
            try:
                gefs[k] = read_gefs(f)
            except Exception as e:
                print(f"  aviso GEFS {k}: {e}")
    if gefs:
        status["GEFS"] = max(g["init"] for g in gefs.values())

    def regress(k):
        ser = obs[k]
        lo = max(ser)
        start = dict(ser)
        vals, meth, sd = {}, {}, {}
        g = gefs.get(k)
        if g:
            gm = int(g["month"][:4]) * 12 + int(g["month"][5:]) - 1
            if gm == lo + 1:
                vals[gm], meth[gm], sd[gm] = g["month_est"], "GEFS", g["month_sd"]
                start[gm] = g["month_est"]
                lo = gm
        x0 = start[lo]
        for t in range(lo + 1, t1 + 1):
            L = t - lo
            X, Y = [], []
            for y in range(1982, 2026):
                tt = ym(y, t % 12 + 1)
                if tt in ser and (tt - L) in ser and tt in obs["n34"]:
                    X.append([1.0, ser[tt - L], obs["n34"][tt]])
                    Y.append(ser[tt])
            if len(Y) < 15 or t not in n34_path:
                continue
            X, Y = np.array(X), np.array(Y)
            coef, *_ = np.linalg.lstsq(X, Y, rcond=None)
            res = Y - X @ coef
            vals[t] = float(coef @ np.array([1.0, x0, n34_path[t]]))
            meth[t] = "Regressão"
            sd[t] = float(np.sqrt(np.sum(res ** 2) / max(1, len(Y) - 3)))
        return {"vals": vals, "meth": meth, "sd": sd}

    for k in obs:
        # índice parado há mais de 2 meses: sem previsão (seria extrapolação longa demais)
        if k not in fc and max(obs[k]) >= k_last - 2:
            fc[k] = regress(k)

    # ---- modelos europeus (Copernicus C3S)
    c3s_out, c3s_fld = None, []
    cdir = C / "c3s"
    if (cdir / "INIT").exists():
        try:
            cinit = (cdir / "INIT").read_text().strip()
            ck0 = ym(int(cinit[:4]), int(cinit[4:]))
            # as anomalias do C3S usam a climatologia dos hindcasts 1993-2016; a TSM é levada para a
            # base 1991-2020 somando a média 1993-2016 da anomalia observada (ERSST) de cada mês e ponto
            yrs = np.array([1993 <= t // 12 <= 2016 for t in months])
            mon = np.array([t % 12 for t in months])
            with np.errstate(all="ignore"):
                shift2 = np.stack([np.nanmean(anom[yrs & (mon == mm)], axis=0) for mm in range(12)])
            models, mfld = [], {}
            for c in C3S_NAMES:
                fs = sorted(cdir.glob(f"{c}.*.tmpsfc.{cinit}.nc"))
                if not fs:
                    continue
                system = fs[-1].name.split(".")[1]
                tgc, clat, clon, fsst = c3s_read(fs[-1], ck0)
                ci = np.clip(np.round((lat[0] - clat) / 2).astype(int), 0, len(lat) - 1)
                cj = np.mod(np.round(clon / 2).astype(int), len(lon))
                oc = ocean2[ci][:, cj]
                fsst = np.where(oc[None], fsst + np.stack([shift2[t % 12][ci][:, cj] for t in tgc]), np.nan)
                ent = {"id": c, "name": C3S_NAMES[c], "sys": system, "tg": tgc, "lat": clat, "lon": clon,
                       "sst": fsst, "idx": sst_box_indices(fsst, clat, clon, tgc, s12, s4)}
                for v in ("prate", "tmp2m"):
                    fv_ = cdir / f"{c}.{system}.{v}.{cinit}.nc"
                    if fv_.exists():
                        tv_, vlat, vlon, fld_ = c3s_read(fv_, ck0)
                        if vlat.shape == clat.shape and vlon.shape == clon.shape and tv_ == tgc:
                            ent[v] = fld_
                models.append(ent)
            if models:
                tgc = models[0]["tg"]
                models = [m for m in models if m["tg"] == tgc and m["sst"].shape == models[0]["sst"].shape]
                clat, clon = models[0]["lat"], models[0]["lon"]
                with np.errstate(all="ignore"):
                    mean_sst = np.nanmean(np.stack([m["sst"] for m in models]), axis=0)
                mean_idx = sst_box_indices(mean_sst, clat, clon, tgc, s12, s4)
                cidx = {}
                for k, vals in mean_idx.items():
                    if k not in obs:
                        continue
                    cidx[k] = {"start": ym_str(tgc[0]), "mean": [rnd(vals.get(t), 3) for t in tgc],
                               "members": {m["id"]: [rnd(m["idx"][k].get(t), 3) for t in tgc] for m in models}}
                # ONI: média de 3 meses do caminho observado + C3S, com o mesmo ajuste de viés do NMME
                if "oni" in obs:
                    path_eu = dict(obs["n34"])
                    path_eu.update(mean_idx["n34"])
                    lo = max(obs["oni"])
                    bias = obs["oni"][lo] - np.mean([path_eu[lo + d] for d in (-1, 0, 1)])
                    ts = [t for t in range(lo + 1, tgc[-1]) if all((t + d) in path_eu for d in (-1, 0, 1))]
                    if ts:
                        cidx["oni"] = {"start": ym_str(ts[0]), "members": {},
                                       "mean": [rnd(float(np.mean([path_eu[t + d] for d in (-1, 0, 1)]) + bias), 3) for t in ts]}
                c3s_out = {"init": ym_str(ck0), "start": ym_str(tgc[0]), "n": len(tgc),
                           "models": [{"id": m["id"], "name": m["name"], "sys": m["sys"]} for m in models],
                           "idx": cidx}
                status["C3S (Europa)"] = ym_str(ck0)
                # campos para os mapas (grade 2°): média europeia de TSM, chuva e T2m e TSM de cada modelo
                ii_c = np.abs(clat[None, :] - lat[:, None]).argmin(axis=1)
                jj_c = np.abs((clon[None, :] - lon[:, None] + 180) % 360 - 180).argmin(axis=1)
                to2 = lambda f: f[:, ii_c][:, :, jj_c]
                c3s_fld.append(("tmpsfc", "mean", to2(mean_sst), len(models)))
                for v in ("prate", "tmp2m"):
                    have = [m[v] for m in models if v in m]
                    if have:
                        with np.errstate(all="ignore"):
                            c3s_fld.append((v, "mean", to2(np.nanmean(np.stack(have), axis=0)), len(have)))
                for m in models:
                    c3s_fld.append(("tmpsfc", m["id"], to2(m["sst"]), 1))
                print(f"  C3S {cinit}: {', '.join(m['name'] for m in models)}")
        except Exception as e:
            print(f"  aviso C3S: {e}")
            c3s_out, c3s_fld = None, []

    # ---- empacotar índices
    idx = {}
    for k, (name, cat, unit, desc, src) in CAT.items():
        if k not in obs:
            continue
        ser = obs[k]
        z, st = standardize(ser)
        k0, k1 = max(ym(FIRST_YEAR, 1), min(ser)), max(ser)
        f = fc.get(k, {"vals": {}})
        item = {"name": name, "cat": cat, "unit": unit, "desc": desc, "src": src,
                "start": ym_str(k0), "last": ym_str(k1),
                "v": pack(ser, k0, k1, 3), "z": pack(z, k0, k1, 2),
                "mu": [rnd(st[m][0], 3) if m in st else None for m in range(12)],
                "sd": [rnd(st[m][1], 3) if m in st else None for m in range(12)],
                "box": MAPBOX.get(k), "fc": None}
        if f["vals"]:
            fk0, fk1 = min(f["vals"]), max(f["vals"])
            fz = {t: (v - st[t % 12][0]) / st[t % 12][1] for t, v in f["vals"].items() if t % 12 in st}
            fsd = {t: s / st[t % 12][1] for t, s in f.get("sd", {}).items() if s is not None and t % 12 in st}
            item["fc"] = {"start": ym_str(fk0), "v": pack(f["vals"], fk0, fk1, 3), "z": pack(fz, fk0, fk1, 2),
                          "sdz": pack(fsd, fk0, fk1, 2), "meth": [f["meth"].get(t) for t in range(fk0, fk1 + 1)],
                          "members": f.get("members"), "mstart": ym_str(t0) if f.get("members") else None}
        idx[k] = item

    # ---- campos binários
    # grade 2°: últimos 24 meses (só oceano)
    ocean_idx2 = np.where(ocean2.ravel())[0]
    rec = anom[-24:].reshape(24, -1)[:, ocean_idx2]
    save_i8(q8(rec, Q), O / "sst2.b64.txt")

    # grade 4°: médias 2x2 da grade 2°, |lat| <= 76
    nr, ncol = (len(lat) - 1) // 2, len(lon) // 2
    a4 = np.nanmean(anom[:, :nr * 2, :ncol * 2].reshape(len(months), nr, 2, ncol, 2), axis=(2, 4))
    lat4 = lat[:nr * 2].reshape(nr, 2).mean(axis=1)
    lon4 = lon[:ncol * 2].reshape(ncol, 2).mean(axis=1)
    cnt = np.sum(~np.isnan(anom[:, :nr * 2, :ncol * 2].reshape(len(months), nr, 2, ncol, 2)), axis=(2, 4))
    a4[cnt < 2] = np.nan
    ocean4 = (np.mean(~np.isnan(a4), axis=0) > 0.95) & (np.abs(lat4)[:, None] <= 76)
    ocean_idx4 = np.where(ocean4.ravel())[0]
    save_i8(q8(a4.reshape(len(months), -1)[:, ocean_idx4], Q), O / "sst4.b64.txt")

    # faixa equatorial (5S-5N) na grade 2°, todos os meses: diagrama de Hovmöller
    band = np.abs(lat) <= 5
    with np.errstate(all="ignore"):
        eq = np.nanmean(anom[:, band, :], axis=1)
    save_i8(q8(eq, Q), O / "hov.b64.txt")

    # NMME na grade 2° (amostragem no ponto de grade par)
    ii = np.clip(np.round(nlat[0] - lat).astype(int), 0, len(nlat) - 1)
    jj = np.mod(np.round(lon).astype(int), len(nlon))
    nm_vars = {"tmpsfc": (1.0, Q), "prate": (86400.0, Q), "tmp2m": (1.0, Q), "z200": (1.0, 1.0)}
    blobs, nm_meta = [], []
    for v, (scale, qs) in nm_vars.items():
        f = C / "nmme" / f"NMME.{v}.{init}.nc"
        if not f.exists():
            continue
        tv, _, _, fld = nmme_read(f, scale)
        g2 = fld[:, ii][:, :, jj]
        if v == "tmpsfc":
            g2 = np.where(ocean2[None], g2, np.nan)
        blobs.append(q8(g2.reshape(len(tv), -1), qs))
        nm_meta.append({"var": v, "start": ym_str(tv[0]), "n": len(tv), "q": qs})
    save_i8(np.concatenate([b.ravel() for b in blobs]), O / "nmme.b64.txt")

    c3s_meta, cblobs = [], []
    for v, src, f2, nmod in c3s_fld:
        if v == "tmpsfc":
            f2 = np.where(ocean2[None], f2, np.nan)
        cblobs.append(q8(f2.reshape(f2.shape[0], -1), Q))
        c3s_meta.append({"var": v, "src": src, "nm": nmod, "start": c3s_out["start"], "n": int(f2.shape[0]), "q": Q})
    save_i8(np.concatenate([b.ravel() for b in cblobs]) if cblobs else np.zeros(0, np.int8), O / "c3s.b64.txt")

    # chuva observada sobre continentes (PREC/L 2.5°), anomalia em mm/dia
    prec_meta = None
    pf = C / "precl.mon.mean.nc"
    if pf.exists():
        try:
            ds = nc.Dataset(pf)
            t = ds.variables["time"]
            pd_ = nc.num2date(t[:], t.units)
            keep = np.array([d.year >= FIRST_YEAR for d in pd_])
            pm = [ym(d.year, d.month) for d, k in zip(pd_, keep) if k]
            plat = np.array(ds.variables["lat"][:], dtype=float)
            plon = np.array(ds.variables["lon"][:], dtype=float)
            pr = np.ma.filled(ds.variables["precip"][np.where(keep)[0]].astype(float), np.nan)
            if plat[0] < plat[-1]:
                plat, pr = plat[::-1], pr[:, ::-1, :]
            pan, pcl = anomalies(pm, pr)
            land = (np.mean(~np.isnan(pr), axis=0) > 0.9) & (plat[:, None] >= -60) & (plat[:, None] <= 80)
            li_ = np.where(land.ravel())[0]
            save_i8(q8(pan.reshape(len(pm), -1)[:, li_], 0.1), O / "prec.b64.txt")
            prec_meta = {"lat0": float(plat[0]), "dlat": float(plat[1] - plat[0]), "nlat": len(plat),
                         "lon0": float(plon[0]), "dlon": float(plon[1] - plon[0]), "nlon": len(plon),
                         "land": li_.tolist(), "start": ym_str(pm[0]), "n": len(pm), "q": 0.1,
                         "clim": [[rnd(v, 1) for v in pcl[m].ravel()[li_]] for m in range(12)]}
            status["PREC/L"] = ym_str(pm[-1])
        except Exception as e:
            print(f"  aviso PREC/L: {e}")

    fields = {
        "prec": prec_meta,
        "q": Q,
        "g2": {"lat0": float(lat[0]), "dlat": float(lat[1] - lat[0]), "nlat": len(lat),
               "lon0": float(lon[0]), "dlon": float(lon[1] - lon[0]), "nlon": len(lon),
               "ocean": ocean_idx2.tolist()},
        "g4": {"lat0": float(lat4[0]), "dlat": float(lat4[1] - lat4[0]), "nlat": nr,
               "lon0": float(lon4[0]), "dlon": float(lon4[1] - lon4[0]), "nlon": ncol,
               "ocean": ocean_idx4.tolist()},
        "sst4": {"start": ym_str(months[0]), "n": len(months)},
        "sst2": {"start": ym_str(months[-24]), "n": 24},
        "hov": {"start": ym_str(months[0]), "n": len(months), "nlon": len(lon)},
        "nmme": {"init": status["NMME"], "vars": nm_meta},
        "c3s": {"init": c3s_out["init"], "vars": c3s_meta, "models": c3s_out["models"]} if c3s_out else None,
    }
    (O / "fields.json").write_text(json.dumps(fields, separators=(",", ":")))

    land = C / "ne_110m_land.geojson"
    if land.exists():
        (O / "land.json").write_text(json.dumps(land_rings(land), separators=(",", ":")))

    meta = {
        "generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "status": status, "nmme_init": status["NMME"], "horizon": [ym_str(t0), ym_str(t1)],
        "last_field": ym_str(k_last),
    }
    mjo = None
    if (C / "psl.romi.txt").exists():
        try:
            mjo = read_romi(C / "psl.romi.txt")
            status["MJO (ROMI)"] = mjo["dates"][-1]
        except Exception as e:
            print(f"  aviso ROMI: {e}")
    out = {"meta": meta, "idx": idx, "gefs": gefs, "mjo": mjo, "c3s": c3s_out,
           "weekly": {"labels": ["Niño 1+2", "Niño 3", "Niño 3.4", "Niño 4"], "rows": weekly}}
    (O / "indices.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for f in sorted(O.iterdir()):
        print(f"  {f.name}: {f.stat().st_size // 1024} KB")
    print(json.dumps(meta, ensure_ascii=False))


if __name__ == "__main__":
    main()
