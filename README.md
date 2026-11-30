# CraftForge

**Polski** | [English](README.en.md)

Desktopowy edytor złożeń 3D do projektowania konstrukcji takich jak hulajnoga elektryczna czy lekki motocykl elektryczny.
Wczytujesz gotowe modele (silnik, sterownik, koła, akumulator), dodajesz profile ramy, ustawiasz wymiary z dokładnością do milimetra,
łączysz części spoinami i śrubami. Program na bieżąco liczy masę i tworzy zestawienie materiałów.

## Zrzuty ekranu

![Złożenie](docs/screenshot.png)

![Zestawienie materiałów](docs/bom.png)

## Uruchomienie

```bash
npm install          # pierwszy raz
npm run dev          # tryb deweloperski (Vite + Electron, przeładowanie na żywo)
npm run build && npm start   # wersja produkcyjna
npm run dist         # paczka AppImage w katalogu release/
npm run test:smoke   # test automatyczny (Electron w xvfb, zrzuty w test-output/)
```

Wymaga Node 20+. Electron 39 to ostatnia wersja zgodna z Node 20; nowsze wymagają Node 22.

## Co potrafi

- **Import modeli**: STEP/STP, IGES (OpenCascade w WebAssembly) oraz STL, OBJ, GLB/glTF. Pliki można też przeciągnąć na okno.
  Przy imporcie wybierasz jednostkę pliku i oś pionową, a program od razu pokazuje wymiary w mm.
- **Profile parametryczne**: blacha, pręt, rura okrągła, profil zamknięty, kątownik. Wymiary edytujesz w mm, a masa liczy się analitycznie.
- **Wymiary i położenie**: pozycja, obrót i wymiary obwiedni w mm, z blokadą proporcji lub bez. W polach można wpisywać działania, np. `450+2*15`.
- **Gizmo**: przesuwanie (W) i obrót (E) z krokiem siatki i kąta, w osiach globalnych lub lokalnych (Q).
- **Dopasuj (A)**: przykłada powierzchnię jednej części do powierzchni drugiej (styk lub wyrównanie, opcjonalny odstęp).
- **Spaw (J)**: spoina pachwinowa, czołowa lub obwodowa. Rura przyspawana końcem dostaje automatycznie spoinę obwodową.
- **Śruba (B)**: przebija pakiet blach wzdłuż normalnej, mierzy jego grubość i dobiera normową długość śruby
  (ISO 4017 + nakrętka ISO 4032 + podkładki ISO 7089, M4-M16).
- **Zespoły**: części połączone spoinami lub śrubami poruszają się razem.
- **Pomiar (M)**: odległość między punktami z Δx/Δy/Δz. Przy wskazywaniu można przyciągać do wierzchołka lub środka krawędzi.
- **Masa i BOM**: objętość z siatki × gęstość materiału albo masa podana ręcznie (dla kupnych komponentów).
  Zestawienie obejmuje części, elementy złączne i długości spoin. Eksport do CSV (Excel, średniki).
- **Projekt** `.cforge` (jeden plik z osadzonymi modelami), cofanie i ponawianie (100 kroków).
- **Eksport**: STL, OBJ, GLB (całość albo zaznaczony zespół) oraz zrzut ekranu PNG.

Układ: 1 jednostka = 1 mm, oś Z w górę (jak w programach CAD).

## Struktura

```
electron/        proces główny (okna, dialogi plików, protokół app://, CSP) i preload
public/          worker STEP (OpenCascade kopiowany tu przy npm install)
src/store.ts     stan dokumentu, historia, zespoły sztywne
src/actions.ts   operacje: import, dopasuj, spaw, śruba, zapis, eksport
src/lib/         geometria, importery, eksportery, BOM, normy śrub, materiały
src/components/  interfejs (widok 3D, pasek, drzewo, inspektor, BOM)
scripts/         tryb dev, test dymny, generator testowego STEP
```
