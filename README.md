# PDF Insight

Aplikacja webowa, która wczytuje plik PDF, tworzy jego krótkie podsumowanie i zamienia treść w
uporządkowane dane JSON (typ dokumentu, kluczowe punkty, organizacje, osoby, kwoty, daty, słowa kluczowe).

- **Demo:** `https://tobiaszgerczuk.github.io/pdf-insight/`
- **Zrzut ekranu:** `docs/screenshot.png`

## Jak to działa

```
Przeglądarka (React SPA, GitHub Pages)          Cloudflare Worker              Google Gemini
 1. walidacja pliku (PDF, ≤ 10 MB)
 2. odczyt tekstu (pdf.js, w przeglądarce)
 3. podział na fragmenty (> 30 tys. znaków)  ─► POST /analyze  ─ prompt + klucz ─►  generateContent
 4. walidacja odpowiedzi (Zod)               ◄─ JSON (walidowany, 1 retry) ◄──────
 5. widok, eksport .json, historia lokalna
```

GitHub Pages hostuje tylko pliki statyczne, więc wywołania AI przechodzą przez Worker. To on trzyma
klucz API (sekret Cloudflare). We frontendzie i w historii Gita nie ma żadnego klucza.

## Struktura

| Katalog           | Zawartość                                                                       |
| ----------------- | ------------------------------------------------------------------------------- |
| `src/components/` | UI: `Dropzone`, `ResultView`, `History`                                         |
| `src/hooks/`      | `useAnalysis` – maszyna stanów (idle / working / error / done)                  |
| `src/lib/`        | schemat Zod, odczyt PDF, chunking, wykrywanie injection, historia, formatowanie |
| `src/api/`        | klient Workera, łączenie wyników z fragmentów                                   |
| `worker/`         | Cloudflare Worker: CORS, limity, prompt, wywołanie Gemini, walidacja, retry     |

## Decyzje

- **Odczyt PDF w przeglądarce (pdf.js).** Backend dostaje tylko tekst, więc jest prostszy, a plik nie
  jest przechowywany. pdf.js ładuje się dynamicznie, dopiero przy pierwszej analizie.
- **Jeden schemat Zod dla frontendu i Workera** (`src/lib/schema.ts`). `fileName` i `pages` ustawia
  klient, bo je zna. Model ich nie zgaduje.
- **Walidacja w dwóch miejscach.** Worker waliduje odpowiedź modelu i przy błędzie robi 1 ponowną
  próbę, a potem zwraca błąd. Frontend waliduje wynik jeszcze raz przed wyświetleniem.
- **Prompt injection.** Treść PDF trafia do modelu w znacznikach `<document>` jako dane, a prompt
  systemowy zabrania wykonywania poleceń z dokumentu. Znacznik zamykający wewnątrz tekstu jest
  neutralizowany. Wynik musi przejść schemat, a interfejs ostrzega, gdy w dokumencie jest fragment
  wyglądający na polecenie dla AI (plik testowy zawiera taki na stronie 4). Brak `dangerouslySetInnerHTML`.
- **Długie dokumenty (F-08).** Tekst powyżej 30 tys. znaków jest dzielony na fragmenty (po akapitach),
  każdy analizowany osobno, a wyniki łączy dodatkowe wywołanie `merge`. Analizowane jest maks. 240 tys. znaków.
- **Historia (F-09).** 5 ostatnich wyników w `localStorage` (bez treści PDF). Przy odczycie każdy wpis
  jest ponownie walidowany.

## Bezpieczeństwo

- Klucz API tylko jako sekret Workera (`wrangler secret put`). `.env` i `.dev.vars` są w `.gitignore`.
- CORS ograniczony do domeny demo (`ALLOWED_ORIGINS`). Żądania z innych źródeł dostają 403.
  CORS chroni przeglądarkę, nie jest uwierzytelnianiem, dlatego dodatkowo działają limity.
- Limit żądań: 10/min na IP (binding Rate Limiting, a bez niego limiter w pamięci), limit rozmiaru
  żądania 400 kB, limit pliku 10 MB po stronie przeglądarki.
- Informacja w UI, że plik trafia do zewnętrznego API AI.

## Uruchomienie lokalne

```bash
npm install
cp .env.example .env                       # VITE_API_URL=http://localhost:8787
cp .dev.vars.example .dev.vars   # wpisz GEMINI_API_KEY (darmowy klucz z Google AI Studio)
npm run worker:dev                         # Worker na :8787 (w osobnym terminalu)
npm run dev                                # aplikacja na :5173
```

Skrypty: `npm run lint`, `npm run format:check`, `npm test`, `npm run typecheck`, `npm run build`.

## Wdrożenie

1. **Worker:** `npx wrangler login`, następnie w `wrangler.toml` ustaw `ALLOWED_ORIGINS` na
   `https://tobiaszgerczuk.github.io`, potem `npx wrangler secret put GEMINI_API_KEY` i `npm run worker:deploy`.
2. **GitHub:** w Settings → Pages wybierz źródło _GitHub Actions_. W Settings → Variables dodaj
   `VITE_API_URL` (adres Workera). Push na `main` uruchamia: lint → testy → build → deploy.

## Zmienne środowiskowe

| Zmienna           | Gdzie                         | Opis                                                           |
| ----------------- | ----------------------------- | -------------------------------------------------------------- |
| `VITE_API_URL`    | build frontendu (publiczna)   | adres Workera                                                  |
| `VITE_BASE`       | build frontendu (opcjonalnie) | ścieżka bazowa, domyślnie `/pdf-insight/`                      |
| `GEMINI_API_KEY`  | sekret Workera                | klucz API, nigdy we frontendzie                                |
| `GEMINI_MODELS`   | `wrangler.toml`               | modele po przecinku, próbowane po kolei (osobny limit każdego) |
| `ALLOWED_ORIGINS` | `wrangler.toml`               | dozwolone domeny, po przecinku                                 |

## Znane ograniczenia

- Brak OCR: skany bez warstwy tekstowej są odrzucane z komunikatem (F-10 nie jest zrobione).
  Strona 11 pliku testowego to skan, więc nie jest analizowana.
- Wykrywanie prompt injection jest heurystyką, a nie gwarancją. Główną obroną są izolacja treści w
  prompcie i walidacja schematu. Treść wpisana w dokument może mimo to wpłynąć na jakość podsumowania.
- Limiter w pamięci działa osobno w każdej instancji Workera. Pełny limit daje binding Rate Limiting.
- Podział na fragmenty może rozdzielić tabelę. Wtedy dane z jej części łączy krok `merge`.
- Poprawność merytoryczna zależy od modelu. Wynik warto zweryfikować z dokumentem.
