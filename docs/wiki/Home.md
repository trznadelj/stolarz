# Stolarz — wiki

**Stolarz** to polska aplikacja webowa (PWA) do projektowania mebli na wymiar i aranżacji pomieszczeń: szafki, szafy (w tym przesuwne), komody, regały, biurka, stoły, kuchnie, łóżka. Wizualizacja 3D, rzut 2D, kontrola poprawności (DRC), lista elementów (BOM), oferta, rozkrój płyt i instrukcja składania.

- **Demo online:** <https://trznadelj.github.io/stolarz/>
- **Repozytorium:** <https://github.com/trznadelj/stolarz>
- **Strona projektu (README):** <https://github.com/trznadelj/stolarz#readme>
- **Status, ograniczenia i plan rozwoju:** [docs/ROADMAP.md](https://github.com/trznadelj/stolarz/blob/main/docs/ROADMAP.md)

<a href="https://raw.githubusercontent.com/trznadelj/stolarz/main/docs/renders/kuchnia-wow-20261227.png"><img src="https://raw.githubusercontent.com/trznadelj/stolarz/main/docs/renders/kuchnia-wow-20261227.png" alt="Render kuchni w Stolarzu" width="720"></a>

*Kuchnia WOW (2026) — przykładowa kuchnia (900×625, zrzut z bieżącej sceny).*

## Strony wiki

- **[Instalacja](Instalacja)** — uruchomienie lokalne, PWA / TWA na Androidzie, testy.
- **[Funkcje](Funkcje)** — tryby pracy, modelowanie, render, szablony, DRC, BOM, rozkrój, instrukcja składania, VR.
- **[Linia komend](Linia-komend)** — polecenia, składnia i przykłady.
- **[FAQ](FAQ)** — licencja, offline, zapis danych, eksport, ray tracing, tekstury Kronospan.

## Szybki start

```bash
cd stolarz
node server.js   # http://localhost:3000
```

Wymagania: Node.js >= 22.5. Frontend z `public/` działa też na dowolnym serwerze statycznym (bez zapisu projektów na serwerze). Szczegóły: [Instalacja](Instalacja).
