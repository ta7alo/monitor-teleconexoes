# Monitor de Teleconexões

Ferramenta aberta e gratuita para meteorologistas acompanharem o sistema oceano-atmosfera: índices de teleconexão, mapas de TSM, previsões de modelos, MJO e anos análogos, em uma única página que se atualiza sozinha todos os dias.

**Acesse:** https://ta7alo.github.io/monitor-teleconexoes/

O site é estático (HTML + JavaScript, sem bibliotecas externas) e os dados são baixados e processados por dois scripts em Python. No GitHub, um workflow do Actions roda esses scripts todo dia e publica o resultado no GitHub Pages, sem servidor e sem custo.

## O que a ferramenta mostra

| Seção | Conteúdo |
|---|---|
| **Panorama** | Leitura automática da situação: ENOS, subsuperfície, Atlântico, Índico, PDO, TSM global, modos atmosféricos, MJO, QBO e análogos. Tabela com 35 índices: último valor, anomalia padronizada, variação em 3 meses, evolução recente e previsão. |
| **Oceano** | Mapas de anomalia de TSM (ERSST v5, desde 1950), chuva observada (PREC/L) e campos previstos pelo NMME (TSM, chuva, T2m, altura de 200 hPa). Caixas dos índices sobre o mapa, série histórica do ponto clicado e diagrama de Hovmöller equatorial (Pacífico, Atlântico, Índico) com a previsão do NMME emendada. |
| **Índices** | Série completa de cada índice com previsão e faixa de incerteza, região do índice no mapa, tabela mensal e download em CSV. |
| **Anos análogos** | Busca por índices (distância ponderada), por padrão espacial de TSM (correlação de mapas) ou pelos dois; janela observada mais meses previstos; opção de remover o aquecimento global. Mostra ranking, trajetórias, tabela índice por índice, mapas lado a lado (agora × análogo × diferença), correlação espacial mês a mês e chuva composta dos análogos comparada com a chuva prevista pelo NMME. |
| **Teleconexões** | Mapas de correlação ou regressão entre qualquer índice e a TSM ou a chuva, por estação e com defasagem, com pontos de significância. Matriz de correlação entre índices, também com defasagem. |
| **Previsões** | Tabela de índices previstos (NMME, GEFS ou regressão). Comparação **NMME × modelos europeus** (ECMWF, Met Office, Météo-France, DWD e CMCC): pluma por índice, tabela mês a mês e mapas lado a lado com a diferença. Niño semanal, previsões GEFS de 15 dias para AAO, AO, NAO e PNA e diagrama de fase da MJO. |
| **Validação** | Teste retroativo do método de análogos desde 1982 contra persistência e persistência amortecida. |

## Fontes de dados

Todas públicas e sem cadastro. Os créditos são das instituições abaixo.

- **TSM:** NOAA ERSST v5 (NCEI, distribuído pela NOAA PSL). Os índices de TSM (Niños, TNA, TSA, Atlântico 3, dipolos, IOD, SIOD, AMO, TSM global) são calculados aqui, na grade do ERSST.
- **Índices:** NOAA CPC (ONI, SOI, AO, AAO, NAO, PNA, WP, EP-NP, EA, EA/WR, SCA, POL, QBO, conteúdo de calor GODAS, Niño semanal), NOAA PSL (MEI v2), NOAA NCEI (PDO).
- **Índices regionais da UNIFEI:** IASAS, TSM RG2, TSM RG2+RG3 e SASDI ([meteorologia.unifei.edu.br/teleconexoes](https://meteorologia.unifei.edu.br/teleconexoes/indices)). O servidor da UNIFEI não aceita conexões dos servidores do GitHub, então esses quatro índices só aparecem quando o pipeline roda a partir do Brasil; o site público segue sem eles.
- **Previsões:** NMME (NOAA CPC), média do conjunto e modelos CFSv2, CanESM5, GEM5.2-NEMO, CCSM4 e CESM1; GEFS para os modos anulares e PNA (NOAA CPC).
- **Modelos europeus:** Copernicus Climate Change Service (C3S), conjunto *seasonal-postprocessed-single-levels*: média do conjunto de ECMWF, Met Office, Météo-France, DWD e CMCC. Exige uma chave gratuita (veja abaixo). Contém informação modificada do Copernicus Climate Change Service; nem a Comissão Europeia nem o ECMWF respondem pelo uso feito aqui.
- **Chuva observada:** NOAA PREC/L, 2,5° (NOAA PSL).
- **MJO:** índice ROMI em tempo real (NOAA PSL).
- **Contorno dos continentes:** Natural Earth (domínio público).

## Rodar no seu computador

Requer Python 3.10 ou mais novo.

```bash
pip install -r requirements.txt
python pipeline/fetch.py --cache cache          # baixa ~220 MB na primeira vez; depois só o que mudou
python pipeline/build.py --cache cache --out site/data
python -m http.server 8000 --directory site     # abra http://localhost:8000
```

## Publicar a sua própria cópia, de graça, no GitHub Pages

1. Faça um *fork* deste repositório (ou crie um repositório público e envie esta pasta inteira, inclusive `.github/`).
2. Em **Settings → Pages**, em *Build and deployment*, escolha **Source: GitHub Actions**.
3. Na aba **Actions**, abra *Atualizar dados e publicar* e clique em **Run workflow**. A primeira execução leva uns 5 minutos.
4. O site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/` e passa a se atualizar todo dia às 07:15 (Brasília).
5. Troque o endereço em `<meta name="repo" content="...">` no `site/index.html` pelo do seu repositório.

### Modelos europeus (opcional, gratuito)

Os modelos europeus vêm do Climate Data Store do Copernicus, que pede cadastro. Sem a chave, o site funciona normalmente, só sem essa comparação.

1. Crie uma conta gratuita em [cds.climate.copernicus.eu](https://cds.climate.copernicus.eu).
2. Abra o conjunto [Seasonal forecast anomalies on single levels](https://cds.climate.copernicus.eu/datasets/seasonal-postprocessed-single-levels?tab=download), vá ao fim do formulário e aceite a licença (*Licence to use Copernicus Products*).
3. Na sua página de perfil do CDS, copie o **Personal Access Token**.
4. No GitHub, em **Settings → Secrets and variables → Actions → New repository secret**, crie o secret `CDSAPI_KEY` com esse token.
5. Rode o workflow de novo na aba **Actions**. O C3S publica as previsões no dia 13 de cada mês; o pipeline baixa uma vez por mês.

Para rodar no seu computador, defina a variável de ambiente `CDSAPI_KEY` ou crie o arquivo `~/.cdsapirc` com a linha `key: SEU-TOKEN`.

Se uma fonte sair do ar, o processamento segue com o último arquivo baixado e a seção "Dados e método" marca a fonte como atrasada. Se o processamento falhar, o site anterior continua publicado.

O GitHub pausa agendamentos de repositórios sem commits por 60 dias. O workflow tenta se manter ativo sozinho; se mesmo assim pausar, basta reativar na aba Actions.

## Método, em resumo

- Anomalias em relação a 1991–2020, por mês do ano; anomalia padronizada divide pelo desvio-padrão daquele mês.
- Análogos por índices: distância euclidiana ponderada entre as anomalias padronizadas de agora e de cada ano; similaridade = 100·exp(−d²/2).
- Análogos por TSM: correlação espacial centrada, ponderada pela área, na grade de 4°.
- Meses à frente: entram com peso ajustável, usando a previsão do NMME (índices e campo de TSM).
- Modelos europeus: as anomalias do C3S são relativas aos hindcasts de 1993–2016. Na TSM, somamos a média 1993–2016 da anomalia observada (ERSST) de cada mês e ponto, o que leva tudo para a base 1991–2020 do NMME e do ERSST. Chuva e temperatura a 2 m ficam na base original.
- Previsões por regressão (índices sem previsão direta): X(t) = a + b·X(t0) + c·Niño 3.4(t), ajustada em 1982–2025 por mês e prazo.
- Remover aquecimento global: nos índices, retira a tendência linear; nos mapas, subtrai a média de 60°S a 60°N de cada mês.

## Estrutura

```
pipeline/fetch.py      baixa os dados (com cache e downloads condicionais)
pipeline/build.py      calcula índices, previsões e campos; grava site/data/
site/index.html        página
site/js/core.js        mapas, gráficos, cores e carregamento
site/js/app.js         seções e cálculos no navegador (análogos, correlações, validação)
.github/workflows/     atualização diária e publicação
```

## Aviso

Ferramenta de apoio à análise, sem caráter de previsão oficial. Confira sempre as fontes primárias antes de decisões.

## Licença

Código sob licença MIT (arquivo `LICENSE`). Os dados pertencem às instituições citadas e seguem os termos de uso de cada uma.
