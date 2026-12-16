"""
Baixa os dados brutos do Monitor de Teleconexões.

Todas as fontes são públicas e não exigem cadastro. Arquivos grandes só são
baixados de novo quando o servidor indica que mudaram (Last-Modified/ETag).
Se uma fonte falhar, o arquivo anterior em cache é mantido e o build segue.

Uso:
    python pipeline/fetch.py --cache cache
"""
import argparse
import datetime as dt
import json
import pathlib
import sys
import time

import requests

try:  # redes com inspeção SSL: usa o repositório de certificados do sistema
    import truststore

    truststore.inject_into_ssl()
except ImportError:
    pass

CPC = "https://www.cpc.ncep.noaa.gov"
FTP = "https://ftp.cpc.ncep.noaa.gov"

STATIC = {
    # campos de TSM (ERSST v5, NOAA/NCEI via PSL)
    "ersst.sst.mnmean.nc": "https://downloads.psl.noaa.gov/Datasets/noaa.ersst.v5/sst.mnmean.nc",
    # chuva observada sobre continentes (NOAA PREC/L, 2.5°, 1948-presente)
    "precl.mon.mean.nc": "https://downloads.psl.noaa.gov/Datasets/precl/2.5deg/precip.mon.mean.2.5x2.5.nc",
    # índices
    "cpc.oni.txt": f"{CPC}/data/indices/oni.ascii.txt",
    "cpc.soi.txt": f"{CPC}/data/indices/soi",
    "cpc.wksst.txt": f"{CPC}/data/indices/wksst9120.for",
    "cpc.ao.txt": f"{CPC}/products/precip/CWlink/daily_ao_index/monthly.ao.index.b50.current.ascii",
    "cpc.aao.txt": f"{CPC}/products/precip/CWlink/daily_ao_index/aao/monthly.aao.index.b79.current.ascii",
    "cpc.nao.txt": f"{CPC}/products/precip/CWlink/pna/norm.nao.monthly.b5001.current.ascii",
    "cpc.pna.txt": f"{CPC}/products/precip/CWlink/pna/norm.pna.monthly.b5001.current.ascii",
    "cpc.tele_index.nh": f"{FTP}/wd52dg/data/indices/tele_index.nh",
    "cpc.qbo.u30.txt": f"{CPC}/data/indices/qbo.u30.index",
    "psl.meiv2.txt": "https://psl.noaa.gov/enso/mei/data/meiv2.data",
    "ncei.pdo.txt": "https://www.ncei.noaa.gov/pub/data/cmb/ersst/v5/index/ersst.v5.pdo.dat",
    "cpc.heat_content.txt": f"{CPC}/products/analysis_monitoring/ocean/index/heat_content_index.txt",
    "psl.romi.txt": "https://psl.noaa.gov/mjo/mjoindex/romi.cpcolr.1x.txt",
    # previsões GEFS (15 dias) dos índices atmosféricos
    "gefs.ao.csv": f"{FTP}/cwlinks/norm.daily.ao.gefs.z1000.120days.csv",
    "gefs.aao.csv": f"{FTP}/cwlinks/norm.daily.aao.gefs.z700.120days.csv",
    "gefs.nao.csv": f"{FTP}/cwlinks/norm.daily.nao.gefs.z500.120days.csv",
    "gefs.pna.csv": f"{FTP}/cwlinks/norm.daily.pna.gefs.z500.120days.csv",
    # contorno dos continentes (Natural Earth, domínio público)
    "ne_110m_land.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson",
}
# índices regionais calculados pelo grupo da UNIFEI (Souza & Reboita, 2021)
UNIFEI = ["iasas", "itsmrg2", "itsmrg2_rg3", "sasdi"]
NMME_VARS = ["tmpsfc", "prate", "tmp2m", "z200"]
NMME_MODELS = ["CFSv2", "CanESM5", "GEM5.2_NEMO", "NCAR_CCSM4", "NCAR_CESM1"]

S = requests.Session()
S.headers["User-Agent"] = "monitor-teleconexoes (open source; +https://github.com)"


def get(url, dest, state, min_bytes=40, retries=3):
    """Baixa url em dest; usa ETag/Last-Modified para não repetir downloads grandes."""
    dest = pathlib.Path(dest)
    hdr = {}
    st = state.get(url, {})
    if dest.exists() and st:
        if st.get("etag"):
            hdr["If-None-Match"] = st["etag"]
        if st.get("lm"):
            hdr["If-Modified-Since"] = st["lm"]
    for k in range(retries):
        try:
            # 30 s para conectar, 120 s sem receber bytes: fonte travada falha rápido e o build segue com o cache
            r = S.get(url, timeout=(30, 120), headers=hdr, stream=True)
            if r.status_code == 304:
                return "sem mudança"
            if r.status_code == 200:
                tmp = dest.with_suffix(dest.suffix + ".part")
                n = 0
                with open(tmp, "wb") as fh:
                    for chunk in r.iter_content(1 << 20):
                        fh.write(chunk)
                        n += len(chunk)
                if n < min_bytes:
                    tmp.unlink(missing_ok=True)
                    return "vazio (mantido o anterior)"
                tmp.replace(dest)
                state[url] = {"etag": r.headers.get("ETag"), "lm": r.headers.get("Last-Modified")}
                return f"ok ({n // 1024} KB)"
            if r.status_code == 404:
                return "404"
        except requests.RequestException as e:
            print(f"    erro: {e}", file=sys.stderr)
        time.sleep(3 * (k + 1))
    return "falhou (mantido o anterior)" if dest.exists() else "falhou"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="cache")
    ap.add_argument("--skip-unifei", action="store_true")
    a = ap.parse_args()
    cache = pathlib.Path(a.cache)
    cache.mkdir(parents=True, exist_ok=True)
    (cache / "nmme").mkdir(exist_ok=True)
    stf = cache / "_http_state.json"
    state = json.loads(stf.read_text()) if stf.exists() else {}

    for name, url in STATIC.items():
        print(f"{name}: {get(url, cache / name, state, 10000 if name.endswith('.nc') else 40)}")

    if not a.skip_unifei:
        # o servidor da UNIFEI não responde a conexões de fora do Brasil (ex.: GitHub Actions):
        # uma tentativa só e, se falhar, pula os demais em vez de esperar o timeout de cada um
        for i in UNIFEI:
            url = f"https://meteorologia.unifei.edu.br/teleconexoes/api.php?id={i}"
            res = get(url, cache / f"unifei.{i}.json", state, retries=1)
            print(f"unifei.{i}: {res}")
            if res.startswith("falhou"):
                print("  UNIFEI inacessível daqui: demais índices da UNIFEI pulados")
                break

    # NMME: inicialização mais recente disponível (sai por volta do dia 8)
    today = dt.date.today()
    y, m = today.year, today.month
    for _ in range(3):
        init = f"{y}{m:02d}"
        base = f"{FTP}/NMME/realtime_anom/ENSMEAN/{init}0800"
        res = get(f"{base}/NMME.tmpsfc.{init}.ENSMEAN.anom.nc", cache / "nmme" / f"NMME.tmpsfc.{init}.nc", state, 10000)
        if res.startswith("ok") or res == "sem mudança":
            for v in NMME_VARS[1:]:
                print(f"NMME.{v}.{init}: {get(f'{base}/NMME.{v}.{init}.ENSMEAN.anom.nc', cache / 'nmme' / f'NMME.{v}.{init}.nc', state, 10000)}")
            for mdl in NMME_MODELS:
                print(f"{mdl}.tmpsfc.{init}: {get(f'{base}/{mdl}.tmpsfc.{init}.ENSMEAN.anom.nc', cache / 'nmme' / f'{mdl}.tmpsfc.{init}.nc', state, 10000)}")
            (cache / "nmme" / "INIT").write_text(init)
            print(f"NMME init {init}: {res}")
            break
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)

    stf.write_text(json.dumps(state, indent=1))


if __name__ == "__main__":
    main()
